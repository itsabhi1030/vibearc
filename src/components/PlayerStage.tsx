import {
  Heart,
  Maximize2,
  Minimize2,
  Music2,
  Pause,
  Play,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { ExtractedPalette, PlayerUiState, Track } from '../types/music';
import { getArtistSlug } from '../utils/artists';
import { audioEngine } from '../utils/audioEngine';

interface PlayerStageProps {
  track: Track;
  artworkUrl: string;
  palette: ExtractedPalette;
  isPlaying: boolean;
  isLiked: boolean;
  playerUiState: PlayerUiState;
  currentTime: number;
  duration: number;
  onTogglePlay: () => void;
  onToggleLike: () => void;
  onToggleFullscreen: () => void;
  onOpenLyrics: () => void;
  onSelectArtist: (artistName: string) => void;
  onTriggerLrcAttach: () => void;
}

const BAR_COUNT = 36;

/**
 * Expanded Now Playing stage featuring cover art, DPR-scaled live audio spectrum,
 * track metadata pills, and quick actions.
 */
export function PlayerStage({
  track,
  artworkUrl,
  palette,
  isPlaying,
  isLiked,
  playerUiState,
  currentTime,
  duration,
  onTogglePlay,
  onToggleLike,
  onToggleFullscreen,
  onOpenLyrics,
  onSelectArtist,
  onTriggerLrcAttach,
}: PlayerStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const smoothedRef = useRef<Float32Array>(new Float32Array(BAR_COUNT));
  const phaseRef = useRef(0);
  const isFullscreen = playerUiState === 'FULLSCREEN';

  // Live DPR-scaled FFT spectrum visualizer with smooth attack/decay
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const fftData = new Uint8Array(new ArrayBuffer(128));
    let rafId = 0;

    const syncCanvasSize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const targetW = Math.max(120, Math.round(rect.width * dpr));
      const targetH = Math.max(24, Math.round(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      return { w: rect.width || 320, h: rect.height || 36, dpr };
    };

    const draw = () => {
      const { w, h, dpr } = syncCanvasSize();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const gap = 3;
      const barW = Math.max(2, (w - gap * (BAR_COUNT - 1)) / BAR_COUNT);
      const { active: hasLiveFft } = audioEngine.getFrequencyData(fftData);
      const smoothed = smoothedRef.current;
      phaseRef.current += 0.085;
      const tempoPulse = 0.5 + 0.5 * Math.sin(phaseRef.current * (track.bpm / 96));

      for (let i = 0; i < BAR_COUNT; i++) {
        let target = 0.1;
        if (isPlaying && !reduceMotion) {
          if (hasLiveFft) {
            const binStart = 1 + Math.floor((i / BAR_COUNT) * 38);
            const raw =
              (fftData[binStart] * 0.65 +
                fftData[Math.min(fftData.length - 1, binStart + 1)] * 0.35) /
              255;
            const centerWeight = 0.72 + 0.28 * Math.sin((i / (BAR_COUNT - 1)) * Math.PI);
            const boosted = Math.pow(raw, 0.58) * 1.25 * centerWeight;
            const waveFloor =
              (0.26 + 0.2 * (Math.sin(i * 0.5 + phaseRef.current * 1.25) * 0.5 + 0.5)) *
              centerWeight;
            target = Math.max(waveFloor, Math.min(1, boosted));
          } else {
            const centerWeight = 0.7 + 0.3 * Math.sin((i / (BAR_COUNT - 1)) * Math.PI);
            const wave = Math.sin(i * 0.48 + phaseRef.current * 1.35) * 0.5 + 0.5;
            const shimmer = Math.cos(i * 0.27 - phaseRef.current * 0.9) * 0.5 + 0.5;
            target =
              (0.28 +
                (0.36 + track.energy * 0.32) *
                  (wave * 0.65 + shimmer * 0.35) *
                  (0.75 + 0.25 * tempoPulse)) *
              centerWeight;
          }
        } else if (isPlaying && reduceMotion) {
          target = 0.26 + 0.24 * (Math.sin(i * 0.55) * 0.5 + 0.5);
        }

        // Fast attack, smooth decay
        const prev = smoothed[i];
        smoothed[i] = target > prev ? prev + (target - prev) * 0.42 : prev + (target - prev) * 0.16;

        const barH = Math.max(3, smoothed[i] * h);
        const x = i * (barW + gap);
        const y = (h - barH) * 0.5; // Center-aligned studio waveform symmetry

        const grad = ctx.createLinearGradient(0, y, 0, y + barH);
        grad.addColorStop(0, palette.accentCss);
        grad.addColorStop(1, palette.primaryCss);
        ctx.fillStyle = grad;
        ctx.globalAlpha = isPlaying ? 0.9 : 0.28;
        ctx.beginPath();
        ctx.roundRect(x, y, barW, barH, Math.min(barW / 2, 3));
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (isPlaying && !reduceMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isPlaying, palette.accentCss, palette.primaryCss, track.bpm, track.energy, track.id]);

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="va-scroll flex h-full min-h-0 flex-col items-center overflow-y-auto px-4 py-2 md:px-8">
      <div
        className={`my-auto flex w-full flex-col items-center ${
          isFullscreen ? 'max-w-3xl gap-5' : 'max-w-xl gap-2.5 xl:gap-3.5'
        }`}
      >
        {/* Artwork Vinyl/Glass Card */}
        <div
          className={`group relative w-full ${
            isFullscreen
              ? 'max-w-[min(360px,46vh)]'
              : 'max-w-[min(220px,25vh)] lg:max-w-[min(330px,31vh)]'
          }`}
        >
          <div
            className="va-ambient-transition absolute -inset-4 rounded-[36px] blur-2xl"
            style={{
              background: `radial-gradient(circle, ${palette.glowCss} 0%, transparent 72%)`,
              opacity: isPlaying ? 0.92 : 0.55,
            }}
            aria-hidden="true"
          />
          <div className="relative overflow-hidden rounded-[26px] border border-white/15 bg-black/50 shadow-2xl shadow-black/70">
            <img
              src={artworkUrl}
              alt={`${track.title} album art`}
              className={`aspect-square w-full object-cover transition-transform duration-700 ${
                isPlaying ? 'scale-[1.025]' : 'scale-100'
              }`}
            />

            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
              className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition group-hover:bg-black/28 group-hover:opacity-100 focus:opacity-100"
            >
              <span
                className="flex h-16 w-16 items-center justify-center rounded-full text-black shadow-2xl transition hover:scale-105"
                style={{
                  background: 'linear-gradient(135deg, var(--va-accent), var(--va-primary))',
                }}
              >
                {isPlaying ? (
                  <Pause className="h-7 w-7 fill-current" />
                ) : (
                  <Play className="ml-0.5 h-7 w-7 fill-current" />
                )}
              </span>
            </button>

            <div className="absolute bottom-0 left-0 right-0 h-1 bg-black/45">
              <div
                className="h-full transition-[width] duration-200"
                style={{
                  width: `${progressPct}%`,
                  background: 'linear-gradient(90deg, var(--va-primary), var(--va-accent))',
                }}
              />
            </div>

            {track.isLocal && (
              <span className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 text-[10px] font-medium text-emerald-300 backdrop-blur-md">
                <Music2 className="h-3 w-3" /> Local Audio
              </span>
            )}
          </div>
        </div>

        {/* Metadata */}
        <div className="w-full text-center">
          <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-medium text-zinc-300">
            <span className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-0.5">
              {track.genre}
            </span>
            <span className="font-mono-tech rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-0.5">
              {track.bpm} BPM
            </span>
            <span className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-0.5">
              {Math.round(track.energy * 100)}% energy
            </span>
            <span className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-0.5">
              {track.isVocal ? 'Vocal' : 'Instrumental'}
            </span>
          </div>

          <h1 className="font-display mt-1.5 text-lg font-bold tracking-tight text-white md:text-xl xl:text-2xl">
            {track.title}
          </h1>
          <p className="mt-0.5 text-[11px] text-zinc-300 xl:text-sm">
            <a
              href={`#/artist/${getArtistSlug(track.artist)}`}
              onClick={(e) => {
                e.preventDefault();
                onSelectArtist(track.artist);
              }}
              className="underline-offset-2 transition hover:text-white hover:underline"
            >
              {track.artist}
            </a>{' '}
            <span className="text-zinc-500">·</span> {track.album}{' '}
            <span className="text-zinc-500">·</span> {track.year}
          </p>
        </div>

        {/* DPR-scaled live studio spectrum */}
        <canvas
          ref={canvasRef}
          className="h-[34px] w-full max-w-[300px] xl:h-[42px] xl:max-w-[340px]"
          aria-hidden="true"
        />

        {/* Quick stage action pills */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={onTogglePlay}
            className="flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-black transition hover:brightness-110 sm:gap-2 sm:px-5 sm:text-sm"
            style={{
              background: 'linear-gradient(135deg, var(--va-accent), var(--va-primary))',
              boxShadow: '0 8px 28px -10px var(--va-glow)',
            }}
          >
            {isPlaying ? (
              <Pause className="h-4 w-4 fill-current" />
            ) : (
              <Play className="h-4 w-4 fill-current" />
            )}
            {isPlaying ? 'Pause' : 'Play'}
          </button>

          <button
            type="button"
            onClick={onToggleLike}
            className={`flex h-10 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition sm:px-4 ${
              isLiked
                ? 'border-rose-400/40 bg-rose-500/20 text-rose-200'
                : 'border-white/10 bg-white/[0.05] text-zinc-200 hover:bg-white/[0.1]'
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${isLiked ? 'fill-current' : ''}`} />
            {isLiked ? 'Liked' : 'Like'}
          </button>

          <button
            type="button"
            onClick={onOpenLyrics}
            className="flex h-10 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-3 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.1] sm:px-4"
          >
            <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--va-accent)' }} />
            <span className="sm:hidden">Lyrics</span>
            <span className="hidden sm:inline">Synced Lyrics</span>
          </button>

          {track.isLocal && (
            <button
              type="button"
              onClick={onTriggerLrcAttach}
              className="flex h-10 items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-4 text-xs font-medium text-emerald-200 transition hover:bg-emerald-500/20"
            >
              <Upload className="h-3.5 w-3.5" />
              Attach .lrc
            </button>
          )}

          <button
            type="button"
            onClick={onToggleFullscreen}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.05] text-zinc-200 transition hover:bg-white/[0.1]"
            title={isFullscreen ? 'Exit fullscreen stage' : 'Fullscreen stage'}
            aria-label={isFullscreen ? 'Exit fullscreen stage' : 'Fullscreen stage'}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}
