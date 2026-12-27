import {
  ChevronDown,
  ChevronUp,
  Heart,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useState } from 'react';
import type { PlayerUiState, RepeatMode, Track } from '../types/music';
import { getArtistSlug } from '../utils/artists';
import { formatTime } from '../utils/lrcParser';

interface PlayerBarProps {
  track: Track;
  artworkUrl: string;
  isPlaying: boolean;
  isLiked: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  playbackRate: number;
  repeatMode: RepeatMode;
  isShuffled: boolean;
  playerUiState: PlayerUiState;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeekTo: (seconds: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onCyclePlaybackRate: () => void;
  onCycleRepeat: () => void;
  onShuffle: () => void;
  onToggleLike: () => void;
  onSelectArtist: (artistName: string) => void;
  onTogglePlayerPage: () => void;
  onToggleFullscreen: () => void;
}

export function PlayerBar({
  track,
  artworkUrl,
  isPlaying,
  isLiked,
  currentTime,
  duration,
  volume,
  muted,
  playbackRate,
  repeatMode,
  isShuffled,
  playerUiState,
  onTogglePlay,
  onPrev,
  onNext,
  onSeekTo,
  onVolumeChange,
  onToggleMute,
  onCyclePlaybackRate,
  onCycleRepeat,
  onShuffle,
  onToggleLike,
  onSelectArtist,
  onTogglePlayerPage,
  onToggleFullscreen,
}: PlayerBarProps) {
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubValue, setScrubValue] = useState(0);

  const displayTime = isScrubbing ? scrubValue : currentTime;
  const pct = duration > 0 ? Math.min(100, (displayTime / duration) * 100) : 0;
  const isPageOpen =
    playerUiState === 'PLAYER_PAGE_OPEN' || playerUiState === 'FULLSCREEN';
  const isFullscreen = playerUiState === 'FULLSCREEN';

  return (
    <footer
      className="va-glass relative z-30 shrink-0 border-t border-white/[0.09]"
      style={{ height: 'var(--va-player-bar-height)' }}
      aria-label="Persistent player bar"
    >
      {/* Top edge interactive scrubber (mirrors ytmusic-player-bar progress slider) */}
      <div className="group absolute -top-[7px] left-0 right-0 flex h-[14px] items-center">
        <div className="pointer-events-none absolute left-0 right-0 h-[3px] bg-white/10 transition-[height] group-hover:h-[5px]">
          <div
            className="h-full"
            style={{
              width: `${pct}%`,
              background: 'linear-gradient(90deg, var(--va-primary), var(--va-accent))',
              boxShadow: '0 0 12px var(--va-glow)',
            }}
          />
        </div>
        <input
          type="range"
          min={0}
          max={Math.max(1, duration)}
          step={0.1}
          value={displayTime}
          aria-label="Seek slider"
          aria-valuetext={`${formatTime(displayTime)} of ${formatTime(duration)}`}
          onPointerDown={() => {
            setIsScrubbing(true);
            setScrubValue(currentTime);
          }}
          onChange={(e) => {
            const val = Number(e.target.value);
            setScrubValue(val);
            onSeekTo(val);
          }}
          onPointerUp={() => setIsScrubbing(false)}
          onPointerCancel={() => setIsScrubbing(false)}
          onBlur={() => setIsScrubbing(false)}
          className="va-slider relative z-10 h-full w-full"
        />
      </div>

      <div className="flex h-full items-center justify-between gap-2 px-3 md:px-5">
        {/* Left: Transport Controls */}
        <div className="flex items-center gap-1 md:gap-2">
          <button
            type="button"
            onClick={onPrev}
            title="Previous (seeks to 0:00 if > 5s)"
            aria-label="Previous track"
            className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-200 transition hover:bg-white/10 hover:text-white"
          >
            <SkipBack className="h-4 w-4 fill-current" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            title="Play / Pause (Space)"
            className="flex h-10 w-10 items-center justify-center rounded-full text-black shadow-lg transition hover:scale-105"
            style={{
              background: 'linear-gradient(135deg, var(--va-accent), var(--va-primary))',
              boxShadow: '0 6px 20px -6px var(--va-glow)',
            }}
          >
            {isPlaying ? (
              <Pause className="h-5 w-5 fill-current" />
            ) : (
              <Play className="ml-0.5 h-5 w-5 fill-current" />
            )}
          </button>

          <button
            type="button"
            onClick={onNext}
            title="Next track"
            aria-label="Next track"
            className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-200 transition hover:bg-white/10 hover:text-white"
          >
            <SkipForward className="h-4 w-4 fill-current" />
          </button>

          <span className="font-mono-tech ml-1 hidden text-[11px] tabular-nums text-zinc-400 sm:inline">
            {formatTime(displayTime)} / {formatTime(duration)}
          </span>
        </div>

        {/* Center: Track Metadata (title/art button and artist link kept as siblings) */}
        <div className="flex min-w-0 flex-1 items-center justify-center gap-3 px-1">
          <div className="flex min-w-0 max-w-md items-center gap-3 rounded-xl px-2 py-1 text-left transition hover:bg-white/[0.06]">
            <button
              type="button"
              onClick={onTogglePlayerPage}
              className="shrink-0 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
              title={isPageOpen ? 'Collapse to mini-bar view' : 'Expand Now Playing stage'}
              aria-label={isPageOpen ? 'Collapse to mini-bar view' : 'Expand Now Playing stage'}
            >
              <img
                src={artworkUrl}
                alt=""
                className="h-11 w-11 rounded-lg border border-white/15 object-cover shadow"
              />
            </button>
            <div className="min-w-0">
              <button
                type="button"
                onClick={onTogglePlayerPage}
                className="block max-w-full truncate text-left text-xs font-semibold text-white hover:underline md:text-sm"
                title={isPageOpen ? 'Collapse to mini-bar view' : 'Expand Now Playing stage'}
              >
                {track.title}
              </button>
              <div className="truncate text-[11px] text-zinc-400">
                <a
                  href={`#/artist/${getArtistSlug(track.artist)}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onSelectArtist(track.artist);
                  }}
                  className="underline-offset-2 transition hover:text-zinc-100 hover:underline"
                >
                  {track.artist}
                </a>{' '}
                · {track.album} · {track.year}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleLike}
            aria-label={isLiked ? 'Unlike track' : 'Like track'}
            className={`hidden h-8 w-8 shrink-0 items-center justify-center rounded-full transition sm:flex ${
              isLiked
                ? 'text-rose-400 hover:bg-rose-500/15'
                : 'text-zinc-400 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Heart className={`h-4 w-4 ${isLiked ? 'fill-current' : ''}`} />
          </button>
        </div>

        {/* Right: Speed, Volume, Repeat, Shuffle, Expand */}
        <div className="flex items-center gap-1 md:gap-1.5">
          <button
            type="button"
            onClick={onCyclePlaybackRate}
            title="Cycle playback speed (persisted)"
            className="font-mono-tech hidden h-8 rounded-full border border-white/10 bg-white/[0.04] px-2 text-[10px] font-medium text-zinc-300 transition hover:bg-white/[0.12] lg:inline-flex lg:items-center"
          >
            {playbackRate}x
          </button>

          <div className="hidden items-center gap-1.5 md:flex">
            <button
              type="button"
              onClick={onToggleMute}
              title="Mute / Unmute (m)"
              aria-label={muted ? 'Unmute' : 'Mute'}
              className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-300 transition hover:bg-white/10 hover:text-white"
            >
              {muted || volume === 0 ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
            <div className="relative flex w-20 items-center">
              <div className="pointer-events-none h-1 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full bg-white"
                  style={{ width: `${(muted ? 0 : volume) * 100}%` }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={muted ? 0 : volume}
                aria-label="Volume"
                aria-valuetext={muted || volume === 0 ? 'Muted' : `${Math.round(volume * 100)}%`}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                className="va-slider absolute inset-0 w-full opacity-90 transition hover:opacity-100 focus:opacity-100"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={onCycleRepeat}
            title={`Repeat: ${repeatMode} (r)`}
            aria-label={`Repeat mode ${repeatMode}`}
            className={`hidden h-8 w-8 items-center justify-center rounded-full transition sm:flex ${
              repeatMode !== 'NONE'
                ? 'bg-white/[0.12]'
                : 'text-zinc-400 hover:bg-white/10 hover:text-white'
            }`}
            style={repeatMode !== 'NONE' ? { color: 'var(--va-accent)' } : undefined}
          >
            {repeatMode === 'ONE' ? (
              <Repeat1 className="h-4 w-4" />
            ) : (
              <Repeat className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onShuffle}
            title="Shuffle upcoming (pins current at index 0)"
            aria-label="Shuffle queue"
            className={`hidden h-8 w-8 items-center justify-center rounded-full transition sm:flex ${
              isShuffled
                ? 'bg-white/[0.12]'
                : 'text-zinc-400 hover:bg-white/10 hover:text-white'
            }`}
            style={isShuffled ? { color: 'var(--va-accent)' } : undefined}
          >
            <Shuffle className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleFullscreen}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen stage'}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen stage'}
            className="hidden h-8 w-8 items-center justify-center rounded-full text-zinc-300 transition hover:bg-white/10 hover:text-white lg:flex"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onTogglePlayerPage}
            title={isPageOpen ? 'Collapse player page' : 'Open player page'}
            aria-label={isPageOpen ? 'Collapse player page' : 'Open player page'}
            className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-200 transition hover:bg-white/10 hover:text-white"
          >
            {isPageOpen ? <ChevronDown className="h-5 w-5" /> : <ChevronUp className="h-5 w-5" />}
          </button>
        </div>
      </div>
    </footer>
  );
}
