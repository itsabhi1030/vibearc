import type { SynthRecipe, Track } from '../types/music';

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function getScaleMidi(recipe: SynthRecipe, degree: number, octaveOffset = 0): number {
  const len = recipe.scaleIntervals.length;
  const wrapped = ((degree % len) + len) % len;
  const octaveDelta = Math.floor(degree / len) + octaveOffset;
  return recipe.rootMidi + recipe.scaleIntervals[wrapped] + octaveDelta * 12;
}

/**
 * Generates a procedural stereo convolution reverb impulse response.
 */
function createImpulseResponse(
  ctx: AudioContext,
  duration = 2.2,
  decay = 2.6,
): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const t = i / length;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * 0.42;
    }
  }
  return buffer;
}

/**
 * Dual-mode playback engine:
 * - Polyphonic Web Audio synthesizer (pads, bass, arps, percussion, reverb, compressor)
 * - HTMLAudioElement bridge for local .mp3/.wav/.ogg/.m4a files
 * Guards async play()/resume() with a generation token so rapid play/pause/skip
 * spam cannot leak zombie playback, and supports safe React StrictMode teardown.
 */
export class VibeArcAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterFilter: BiquadFilterNode | null = null;
  private reverbGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private localAudio: HTMLAudioElement | null = null;
  private localSourceNode: MediaElementAudioSourceNode | null = null;

  private activeTrack: Track | null = null;
  private isPlaying = false;
  private volume = 0.72;
  private muted = false;
  private playbackRate = 1;
  private playGeneration = 0;

  private synthOffsetSec = 0;
  private synthStartedCtxTime = 0;
  private stepTimer: number | null = null;
  private nextStepTime = 0;
  private stepIndex = 0;
  private endedFired = false;
  private endedTimer: number | null = null;

  private onEndedCallback: (() => void) | null = null;
  private onDurationCallback: ((duration: number) => void) | null = null;
  private onErrorCallback: ((message: string) => void) | null = null;

  setOnEnded(cb: () => void): void {
    this.onEndedCallback = cb;
  }

  setOnDurationChange(cb: (duration: number) => void): void {
    this.onDurationCallback = cb;
  }

  setOnError(cb: (message: string) => void): void {
    this.onErrorCallback = cb;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx && this.ctx.state !== 'closed') return this.ctx;

    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;

    const ctx = new AudioCtor();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 18;
    compressor.ratio.value = 3.5;
    compressor.attack.value = 0.015;
    compressor.release.value = 0.22;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2200;
    filter.Q.value = 0.7;

    const dry = ctx.createGain();
    dry.gain.value = 0.85;

    const reverb = ctx.createConvolver();
    reverb.buffer = createImpulseResponse(ctx, 2.2, 2.6);

    const reverbGain = ctx.createGain();
    reverbGain.gain.value = 0.35;

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : Math.pow(this.volume, 1.4) * 0.62;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.78;
    analyser.minDecibels = -92;
    analyser.maxDecibels = -18;

    filter.connect(dry);
    filter.connect(reverb);
    reverb.connect(reverbGain);
    dry.connect(compressor);
    reverbGain.connect(compressor);
    compressor.connect(master);
    master.connect(analyser);
    analyser.connect(ctx.destination);

    const nLen = Math.floor(ctx.sampleRate * 0.5);
    const nBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
    const nData = nBuf.getChannelData(0);
    for (let i = 0; i < nLen; i++) {
      nData[i] = Math.random() * 2 - 1;
    }

    this.ctx = ctx;
    this.masterFilter = filter;
    this.dryGain = dry;
    this.reverbGain = reverbGain;
    this.masterGain = master;
    this.analyser = analyser;
    this.noiseBuffer = nBuf;
    return ctx;
  }

  private ensureLocalAudio(): HTMLAudioElement {
    if (!this.localAudio) {
      const el = new Audio();
      el.crossOrigin = 'anonymous';
      el.preload = 'metadata';
      el.addEventListener('ended', () => {
        if (this.activeTrack?.isLocal) {
          this.isPlaying = false;
          this.onEndedCallback?.();
        }
      });
      el.addEventListener('loadedmetadata', () => {
        if (this.activeTrack?.isLocal && Number.isFinite(el.duration) && el.duration > 0) {
          this.onDurationCallback?.(el.duration);
        }
      });
      el.addEventListener('error', () => {
        if (this.activeTrack?.isLocal) {
          this.isPlaying = false;
          this.onErrorCallback?.(`Could not decode local audio "${this.activeTrack.title}".`);
        }
      });
      this.localAudio = el;
    }
    return this.localAudio;
  }

  private connectLocalSourceIfReady(): void {
    if (!this.ctx || !this.localAudio || !this.analyser || this.localSourceNode) return;
    try {
      this.localSourceNode = this.ctx.createMediaElementSource(this.localAudio);
      this.localSourceNode.connect(this.analyser);
    } catch {
      // May throw if element is already routed to another context
    }
  }

  loadTrack(track: Track, autoPlay: boolean): void {
    this.playGeneration += 1;
    const prevWasLocal = Boolean(this.activeTrack?.isLocal);
    this.clearEndedTimer();
    this.stopScheduler();
    this.fadeOutMasterGain();
    this.isPlaying = false;

    if (prevWasLocal && this.localAudio) {
      this.localAudio.pause();
      try {
        this.localAudio.currentTime = 0;
      } catch {
        // Ignore if not seekable yet
      }
    }

    this.activeTrack = track;
    this.synthOffsetSec = 0;
    this.stepIndex = 0;
    this.endedFired = false;

    if (track.isLocal && track.localAudioUrl) {
      const el = this.ensureLocalAudio();
      el.src = track.localAudioUrl;
      el.playbackRate = this.playbackRate;
      el.volume = this.muted ? 0 : this.volume;
      this.connectLocalSourceIfReady();
      if (autoPlay) {
        void this.play();
      }
      return;
    }

    if (this.ctx && this.masterFilter && track.synth) {
      const now = this.ctx.currentTime;
      this.masterFilter.frequency.setTargetAtTime(track.synth.filterCutoff, now, 0.2);
      if (this.reverbGain && this.dryGain) {
        this.reverbGain.gain.setTargetAtTime(track.synth.reverbMix * 0.65, now, 0.2);
        this.dryGain.gain.setTargetAtTime(1 - track.synth.reverbMix * 0.28, now, 0.2);
      }
    }

    if (autoPlay) {
      void this.play();
    }
  }

  async play(): Promise<void> {
    if (!this.activeTrack) return;
    const gen = ++this.playGeneration;
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // Autoplay restriction — wait for next explicit user gesture
      }
    }
    // Abort cleanly if pause() / loadTrack() / dispose() fired while awaiting resume()
    if (gen !== this.playGeneration || !this.activeTrack) return;

    if (this.activeTrack.isLocal && this.activeTrack.localAudioUrl) {
      const el = this.ensureLocalAudio();
      this.connectLocalSourceIfReady();
      el.playbackRate = this.playbackRate;
      el.volume = this.muted ? 0 : this.volume;
      try {
        await el.play();
        if (gen !== this.playGeneration) {
          el.pause();
          return;
        }
        this.isPlaying = true;
      } catch {
        if (gen === this.playGeneration) {
          this.isPlaying = false;
          this.onErrorCallback?.(`Playback blocked or unsupported format for "${this.activeTrack.title}".`);
        }
      }
      return;
    }

    if (!ctx || !this.activeTrack.synth) return;

    this.endedFired = false;
    this.isPlaying = true;
    this.synthStartedCtxTime = ctx.currentTime;
    this.nextStepTime = ctx.currentTime + 0.02;

    const recipe = this.activeTrack.synth;
    if (this.masterFilter) {
      this.masterFilter.frequency.setTargetAtTime(recipe.filterCutoff, ctx.currentTime, 0.15);
    }
    if (this.reverbGain && this.dryGain) {
      this.reverbGain.gain.setTargetAtTime(recipe.reverbMix * 0.65, ctx.currentTime, 0.15);
      this.dryGain.gain.setTargetAtTime(1 - recipe.reverbMix * 0.28, ctx.currentTime, 0.15);
    }
    this.applyMasterGain();
    // Schedule immediately on play gesture so analyser lights up on frame 1
    this.scheduleAhead();
    this.startScheduler();
  }

  pause(): void {
    this.playGeneration += 1;
    this.clearEndedTimer();
    if (!this.activeTrack) return;
    if (this.activeTrack.isLocal && this.localAudio) {
      this.localAudio.pause();
      this.isPlaying = false;
      return;
    }
    if (this.isPlaying && this.ctx) {
      this.synthOffsetSec = this.getCurrentTime();
    }
    this.isPlaying = false;
    this.stopScheduler();
    this.fadeOutMasterGain();
  }

  seekTo(seconds: number): void {
    if (!this.activeTrack || !Number.isFinite(seconds)) return;
    const dur = this.getDuration();
    const clamped = Math.max(0, Math.min(dur > 0 ? dur : seconds, seconds));
    this.endedFired = false;
    this.clearEndedTimer();

    if (this.activeTrack.isLocal && this.localAudio) {
      try {
        this.localAudio.currentTime = clamped;
      } catch {
        // Ignore seek before metadata loaded
      }
      return;
    }

    this.synthOffsetSec = clamped;
    if (this.ctx) {
      this.synthStartedCtxTime = this.ctx.currentTime;
      if (this.activeTrack.synth) {
        const baseSixteenth = 60 / this.activeTrack.synth.bpm / 4;
        this.stepIndex = Math.floor(clamped / baseSixteenth);
        this.nextStepTime = this.ctx.currentTime + 0.02;
      }
    }
  }

  setVolume(vol: number): void {
    if (!Number.isFinite(vol)) return;
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.localAudio) {
      this.localAudio.volume = this.muted ? 0 : this.volume;
    }
    this.applyMasterGain();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.localAudio) {
      this.localAudio.volume = this.muted ? 0 : this.volume;
    }
    this.applyMasterGain();
  }

  setPlaybackRate(rate: number): void {
    if (!Number.isFinite(rate) || rate <= 0) return;
    const safe = Math.max(0.5, Math.min(2, rate));
    if (this.activeTrack && !this.activeTrack.isLocal && this.isPlaying && this.ctx) {
      this.synthOffsetSec = this.getCurrentTime();
      this.synthStartedCtxTime = this.ctx.currentTime;
    }
    this.playbackRate = safe;
    if (this.localAudio) {
      this.localAudio.playbackRate = safe;
    }
  }

  getCurrentTime(): number {
    if (!this.activeTrack) return 0;
    if (this.activeTrack.isLocal && this.localAudio) {
      return Number.isFinite(this.localAudio.currentTime) ? this.localAudio.currentTime : 0;
    }
    if (!this.isPlaying || !this.ctx) return this.synthOffsetSec;
    const elapsed = (this.ctx.currentTime - this.synthStartedCtxTime) * this.playbackRate;
    const total = this.synthOffsetSec + Math.max(0, elapsed);
    const dur = this.activeTrack.duration;
    if (dur > 0 && total >= dur) {
      if (!this.endedFired) {
        const endGen = this.playGeneration;
        this.endedFired = true;
        this.isPlaying = false;
        this.synthOffsetSec = dur;
        this.stopScheduler();
        this.clearEndedTimer();
        this.endedTimer = window.setTimeout(() => {
          this.endedTimer = null;
          if (this.playGeneration === endGen) {
            this.onEndedCallback?.();
          }
        }, 0);
      }
      return dur;
    }
    return total;
  }

  getDuration(): number {
    if (!this.activeTrack) return 0;
    if (
      this.activeTrack.isLocal &&
      this.localAudio &&
      Number.isFinite(this.localAudio.duration) &&
      this.localAudio.duration > 0
    ) {
      return this.localAudio.duration;
    }
    return this.activeTrack.duration;
  }

  getFrequencyData(target: Uint8Array<ArrayBuffer>): { active: boolean; ctxRunning: boolean; peak: number } {
    const ctxRunning = this.ctx?.state === 'running';
    if (!this.analyser || !this.isPlaying || !ctxRunning) {
      target.fill(0);
      return { active: false, ctxRunning: Boolean(ctxRunning), peak: 0 };
    }
    this.analyser.getByteFrequencyData(target);
    let peak = 0;
    for (let i = 0; i < target.length; i++) {
      if (target[i] > peak) peak = target[i];
    }
    return { active: peak > 2, ctxRunning: true, peak };
  }

  private applyMasterGain(): void {
    if (!this.masterGain || !this.ctx) return;
    const curved = this.muted ? 0 : Math.pow(this.volume, 1.4) * 0.62;
    this.masterGain.gain.setTargetAtTime(curved, this.ctx.currentTime, 0.04);
  }

  private fadeOutMasterGain(): void {
    if (!this.masterGain || !this.ctx) return;
    this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.025);
  }

  private clearEndedTimer(): void {
    if (this.endedTimer !== null) {
      window.clearTimeout(this.endedTimer);
      this.endedTimer = null;
    }
  }

  private startScheduler(): void {
    this.stopScheduler();
    this.stepTimer = window.setInterval(() => {
      this.scheduleAhead();
    }, 35);
  }

  private stopScheduler(): void {
    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
  }

  private scheduleAhead(): void {
    if (!this.ctx || !this.isPlaying || !this.activeTrack?.synth) return;
    const recipe = this.activeTrack.synth;
    const effectiveBpm = recipe.bpm * this.playbackRate;
    const sixteenth = 60 / effectiveBpm / 4;
    const lookahead = 0.14;

    if (this.nextStepTime < this.ctx.currentTime - 0.05) {
      this.nextStepTime = this.ctx.currentTime + 0.02;
    }

    while (this.nextStepTime < this.ctx.currentTime + lookahead) {
      const swingOffset = this.stepIndex % 2 === 1 ? sixteenth * recipe.swing : 0;
      this.playStep(this.stepIndex, this.nextStepTime + swingOffset, sixteenth, recipe);
      this.nextStepTime += sixteenth;
      this.stepIndex += 1;
    }
  }

  private playStep(step: number, time: number, stepSec: number, recipe: SynthRecipe): void {
    if (!this.ctx || !this.masterFilter) return;
    const stepInBar = step % 16;
    const bar = Math.floor(step / 16);
    const progIdx = Math.floor(bar / 2) % recipe.chordProgressions.length;
    const chord = recipe.chordProgressions[progIdx];

    if (stepInBar === 0 && bar % 2 === 0) {
      this.triggerPad(chord, time, stepSec * 32, recipe);
    }

    if (recipe.bassLevel > 0.05) {
      const isBassHit =
        recipe.style === 'synthwave' || recipe.style === 'techno'
          ? stepInBar % 2 === 0
          : recipe.style === 'house'
            ? stepInBar === 0 || stepInBar === 6 || stepInBar === 10 || stepInBar === 14
            : recipe.style === 'dnb'
              ? stepInBar === 0 || stepInBar === 10
              : stepInBar === 0 || stepInBar === 8;

      if (isBassHit) {
        const bassMidi = getScaleMidi(recipe, chord[0], -1);
        this.triggerBass(
          midiToHz(bassMidi),
          time,
          stepSec * (recipe.style === 'synthwave' ? 1.6 : 4.2),
          recipe.bassLevel * 0.22,
          recipe.style === 'ambient' || recipe.style === 'classical' ? 'sine' : 'triangle',
        );
      }
    }

    const arpHit =
      recipe.arpDensity > 0.8
        ? stepInBar % 2 === 0 || stepInBar % 4 === 3
        : recipe.arpDensity > 0.5
          ? stepInBar % 2 === 0
          : recipe.arpDensity > 0.3
            ? stepInBar % 4 === 0 || stepInBar === 10
            : stepInBar === 0 || stepInBar === 12;

    if (arpHit && Math.sin((step + 1) * 12.9898) * 0.5 + 0.5 < recipe.arpDensity + 0.18) {
      const chordDegree = chord[(step + bar) % chord.length];
      const oct = stepInBar % 8 >= 4 ? 2 : 1;
      const freq = midiToHz(getScaleMidi(recipe, chordDegree, oct));
      this.triggerPluck(freq, time, stepSec * (recipe.style === 'classical' ? 8 : 3.4), recipe);
    }

    if (recipe.drumLevel > 0.05) {
      const kick =
        recipe.style === 'house' || recipe.style === 'techno'
          ? stepInBar % 4 === 0
          : recipe.style === 'dnb'
            ? stepInBar === 0 || stepInBar === 10
            : recipe.style === 'synthwave'
              ? stepInBar === 0 || stepInBar === 8
              : stepInBar === 0 || stepInBar === 9;
      if (kick) {
        this.triggerKick(time, recipe.drumLevel * 0.38);
      }

      const snare =
        recipe.style === 'dnb'
          ? stepInBar === 4 || stepInBar === 12
          : recipe.style === 'house' ||
              recipe.style === 'synthwave' ||
              recipe.style === 'lofi' ||
              recipe.style === 'indie'
            ? stepInBar === 4 || stepInBar === 12
            : stepInBar === 8;
      if (snare && recipe.drumLevel > 0.25) {
        this.triggerSnare(time, recipe.drumLevel * 0.09);
      }

      const hat =
        recipe.style === 'dnb' || recipe.style === 'house'
          ? stepInBar % 2 === 0
          : stepInBar % 4 === 2;
      if (hat && recipe.drumLevel > 0.2) {
        this.triggerHat(time, recipe.drumLevel * 0.05);
      }
    }
  }

  private triggerPad(chord: number[], time: number, dur: number, recipe: SynthRecipe): void {
    if (!this.ctx || !this.masterFilter) return;
    const attack = Math.min(1.4, dur * 0.28);
    const gainPerVoice = (0.065 * recipe.padWarmth) / Math.max(2, chord.length);

    for (const deg of chord) {
      const freq = midiToHz(getScaleMidi(recipe, deg, 0));
      for (const detune of [-7, 7]) {
        const osc = this.ctx.createOscillator();
        osc.type = recipe.style === 'synthwave' ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq, time);
        osc.detune.setValueAtTime(detune, time);

        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, time);
        g.gain.linearRampToValueAtTime(gainPerVoice, time + attack);
        g.gain.setValueAtTime(gainPerVoice * 0.85, time + dur - attack * 0.6);
        g.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.55);

        osc.connect(g);
        g.connect(this.masterFilter);
        osc.start(time);
        osc.stop(time + dur + 0.6);
      }
    }
  }

  private triggerBass(
    freq: number,
    time: number,
    dur: number,
    level: number,
    type: OscillatorType,
  ): void {
    if (!this.ctx || !this.masterFilter) return;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(level, time + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(g);
    g.connect(this.masterFilter);
    osc.start(time);
    osc.stop(time + dur + 0.05);
  }

  private triggerPluck(freq: number, time: number, dur: number, recipe: SynthRecipe): void {
    if (!this.ctx || !this.masterFilter) return;
    const osc = this.ctx.createOscillator();
    osc.type =
      recipe.style === 'classical' || recipe.style === 'ambient' || recipe.style === 'jazz'
        ? 'sine'
        : 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    const peak = recipe.style === 'ambient' ? 0.055 : 0.085;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(peak, time + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(g);
    g.connect(this.masterFilter);
    osc.start(time);
    osc.stop(time + dur + 0.06);
  }

  private triggerKick(time: number, level: number): void {
    if (!this.ctx || !this.masterFilter) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(level, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.24);

    osc.connect(g);
    g.connect(this.masterFilter);
    osc.start(time);
    osc.stop(time + 0.26);
  }

  private triggerSnare(time: number, level: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterFilter) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1850, time);
    bp.Q.value = 1.4;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(level, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterFilter);
    src.start(time);
    src.stop(time + 0.14);
  }

  private triggerHat(time: number, level: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterFilter) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(5200, time);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(level, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);

    src.connect(hp);
    hp.connect(g);
    g.connect(this.masterFilter);
    src.start(time);
    src.stop(time + 0.06);
  }

  /**
   * Safely stops playback and resets audio nodes so singleton reuse after
   * React 19 StrictMode unmount/remount or HMR works cleanly without leaking contexts.
   */
  dispose(): void {
    this.playGeneration += 1;
    this.isPlaying = false;
    this.clearEndedTimer();
    this.stopScheduler();
    if (this.localAudio) {
      this.localAudio.pause();
      this.localAudio.removeAttribute('src');
      this.localAudio.load();
      // Reset element ref too: createMediaElementSource() may only run once per element
      this.localAudio = null;
    }
    this.localSourceNode = null;
    if (this.ctx) {
      const ctx = this.ctx;
      this.ctx = null;
      this.masterFilter = null;
      this.masterGain = null;
      this.dryGain = null;
      this.reverbGain = null;
      this.analyser = null;
      this.noiseBuffer = null;
      if (ctx.state !== 'closed') {
        void ctx.close().catch(() => {});
      }
    }
  }
}

export const audioEngine = new VibeArcAudioEngine();
