import {
  Heart,
  ListPlus,
  Pause,
  Play,
  PlusCircle,
  Sparkles,
  Upload,
  Zap,
} from 'lucide-react';
import { STEERING_CHIPS } from '../data/catalog';
import type { AppView, SteeringChipId, Track } from '../types/music';
import { getArtistSlug } from '../utils/artists';
import { getTrackArtworkUrl } from '../utils/artwork';
import { formatTime } from '../utils/lrcParser';
import { ARC_PRESETS } from '../utils/vibeArc';

interface BrowseViewsProps {
  view: AppView;
  catalog: Track[];
  currentTrackId: string;
  isPlaying: boolean;
  likedIds: string[];
  searchQuery: string;
  activeChip: SteeringChipId;
  onPlayTrack: (track: Track) => void;
  onPlayNext: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onToggleLike: (trackId: string) => void;
  onSelectArtist: (artistName: string) => void;
  onSelectChip: (chip: SteeringChipId) => void;
  onTriggerLocalImport: () => void;
  onLaunchArcPreset: (prompt: string) => void;
}

function TrackCard({
  track,
  isActive,
  isPlaying,
  isLiked,
  onPlay,
  onPlayNext,
  onAddToQueue,
  onToggleLike,
  onSelectArtist,
}: {
  track: Track;
  isActive: boolean;
  isPlaying: boolean;
  isLiked: boolean;
  onPlay: () => void;
  onPlayNext: () => void;
  onAddToQueue: () => void;
  onToggleLike: () => void;
  onSelectArtist: () => void;
}) {
  const art = getTrackArtworkUrl(track, 280);

  return (
    <div
      className={`group flex flex-col rounded-2xl border p-2.5 transition ${
        isActive
          ? 'border-white/25 bg-white/[0.1]'
          : 'border-white/[0.07] bg-white/[0.03] hover:border-white/15 hover:bg-white/[0.07]'
      }`}
    >
      <div className="relative aspect-square w-full overflow-hidden rounded-xl">
        <img
          src={art}
          alt={track.title}
          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
        />
        <button
          type="button"
          onClick={onPlay}
          aria-label={isActive && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
          className="absolute inset-0 flex items-center justify-center bg-black/15 opacity-100 transition md:bg-black/0 md:opacity-0 md:group-hover:bg-black/35 md:group-hover:opacity-100 focus:opacity-100"
        >
          <span
            className="flex h-10 w-10 items-center justify-center rounded-full text-black shadow-xl transition hover:scale-105 md:h-11 md:w-11"
            style={{ background: 'linear-gradient(135deg, var(--va-accent), var(--va-primary))' }}
          >
            {isActive && isPlaying ? (
              <Pause className="h-4 w-4 fill-current md:h-5 md:w-5" />
            ) : (
              <Play className="ml-0.5 h-4 w-4 fill-current md:h-5 md:w-5" />
            )}
          </span>
        </button>
        <span className="font-mono-tech absolute bottom-2 right-2 rounded-full bg-black/65 px-2 py-0.5 text-[10px] text-zinc-100 backdrop-blur">
          {formatTime(track.duration)}
        </span>
        {isActive && isPlaying && (
          <span
            className="absolute left-2 top-2 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-black"
            style={{ background: 'var(--va-accent)' }}
          >
            Playing
          </span>
        )}
      </div>

      <div className="mt-2.5 min-w-0 flex-1">
        <div className="truncate text-sm font-semibold text-white">{track.title}</div>
        <a
          href={`#/artist/${getArtistSlug(track.artist)}`}
          onClick={(e) => {
            e.preventDefault();
            onSelectArtist();
          }}
          className="block truncate text-xs text-zinc-400 underline-offset-2 transition hover:text-zinc-100 hover:underline"
        >
          {track.artist}
        </a>
        <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-zinc-400">
          <span className="rounded bg-white/[0.06] px-1.5 py-0.5">{track.genre}</span>
          <span className="font-mono-tech">{track.bpm} BPM</span>
          <span className="ml-auto flex items-center gap-0.5" title="Track energy">
            <Zap className="h-2.5 w-2.5 shrink-0" style={{ color: 'var(--va-accent)' }} aria-hidden="true" />
            <span>{Math.round(track.energy * 100)}%</span>
          </span>
        </div>
      </div>

      <div className="mt-2.5 flex items-center gap-1 border-t border-white/[0.06] pt-2">
        <button
          type="button"
          onClick={onPlayNext}
          title="Play Next (INSERT_AFTER_CURRENT_VIDEO)"
          className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-white/[0.05] py-1.5 text-[10px] font-medium text-zinc-200 transition hover:bg-white/[0.12]"
        >
          <PlusCircle className="h-3 w-3" />
          Next
        </button>
        <button
          type="button"
          onClick={onAddToQueue}
          title="Add to Queue (INSERT_AT_END)"
          className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-white/[0.05] py-1.5 text-[10px] font-medium text-zinc-200 transition hover:bg-white/[0.12]"
        >
          <ListPlus className="h-3 w-3" />
          Queue
        </button>
        <button
          type="button"
          onClick={onToggleLike}
          aria-label={isLiked ? `Unlike ${track.title}` : `Like ${track.title}`}
          className={`flex h-7 w-7 items-center justify-center rounded-lg transition ${
            isLiked
              ? 'bg-rose-500/20 text-rose-300'
              : 'bg-white/[0.05] text-zinc-400 hover:bg-white/[0.12] hover:text-white'
          }`}
        >
          <Heart className={`h-3.5 w-3.5 ${isLiked ? 'fill-current' : ''}`} />
        </button>
      </div>
    </div>
  );
}

export function BrowseViews({
  view,
  catalog,
  currentTrackId,
  isPlaying,
  likedIds,
  searchQuery,
  activeChip,
  onPlayTrack,
  onPlayNext,
  onAddToQueue,
  onToggleLike,
  onSelectArtist,
  onSelectChip,
  onTriggerLocalImport,
  onLaunchArcPreset,
}: BrowseViewsProps) {
  const q = searchQuery.trim().toLowerCase();

  let tracks = catalog;
  if (view === 'search' && q) {
    tracks = catalog.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q) ||
        t.genre.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.tags.some((tg) => tg.includes(q)) ||
        String(t.bpm).includes(q) ||
        String(t.year).includes(q) ||
        (q.length >= 3 && 'instrumental'.includes(q) && !t.isVocal) ||
        (q.length >= 3 && 'vocal'.includes(q) && t.isVocal),
    );
  } else if (view === 'library') {
    tracks = catalog.filter((t) => likedIds.includes(t.id) || t.isLocal);
  } else if (view === 'explore' && activeChip !== 'all') {
    tracks = catalog.filter((t) => {
      if (activeChip === 'instrumental') return !t.isVocal;
      if (activeChip === 'vocal') return t.isVocal;
      return t.tags.includes(activeChip);
    });
  }

  return (
    <div className="va-scroll h-full overflow-y-auto px-4 py-5 md:px-6">
      {/* View Header */}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            {view === 'home'
              ? 'Studio Feed'
              : view === 'explore'
                ? 'Explore Moods & Energy'
                : view === 'library'
                  ? 'Your Library'
                  : 'Search Catalog'}
          </h1>
          <p className="mt-0.5 text-xs text-zinc-400">
            {view === 'home'
              ? 'Playback stays 100% persistent while you browse, search, or import local audio.'
              : view === 'explore'
                ? 'Filter original Web Audio tracks by mood chip — clicking a chip also steers your automix tail.'
                : view === 'library'
                  ? 'Liked tracks & dropped-in local .mp3/.wav/.lrc files (stored locally in this browser).'
                  : q
                    ? `${tracks.length} matching result(s) for "${searchQuery}"`
                    : 'Type a title, genre, mood tag, vocal type, or BPM in the search bar.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onTriggerLocalImport}
          className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-white/[0.12]"
        >
          <Upload className="h-3.5 w-3.5" style={{ color: 'var(--va-accent)' }} />
          Import .mp3 / .wav / .lrc
        </button>
      </div>

      {/* Home Quick Arc Cards */}
      {view === 'home' && (
        <div className="mb-6 grid gap-3 sm:grid-cols-3">
          {[
            {
              title: ARC_PRESETS[0].shortLabel,
              desc: 'Chill instrumental start → focused electronic peak',
              prompt: ARC_PRESETS[0].prompt,
            },
            {
              title: ARC_PRESETS[1].shortLabel,
              desc: 'Late-night synth drive descending into calm ambient',
              prompt: ARC_PRESETS[1].prompt,
            },
            {
              title: ARC_PRESETS[2].shortLabel,
              desc: 'Bright steady indie pulse for afternoons',
              prompt: ARC_PRESETS[2].prompt,
            },
          ].map((arc) => (
            <button
              key={arc.title}
              type="button"
              onClick={() => onLaunchArcPreset(arc.prompt)}
              className="va-glass-tint group rounded-2xl p-4 text-left transition hover:scale-[1.01] hover:border-white/25"
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-bold text-white">{arc.title}</span>
                <Sparkles className="h-4 w-4 transition group-hover:rotate-12" style={{ color: 'var(--va-accent)' }} />
              </div>
              <p className="mt-1 text-xs text-zinc-300/80">{arc.desc}</p>
              <div className="mt-2.5 text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--va-accent)' }}>
                Launch Arc →
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Explore Filter Chips */}
      {view === 'explore' && (
        <div className="va-scroll-x-hide mb-5 flex gap-2 overflow-x-auto pb-1">
          {STEERING_CHIPS.map((chip) => {
            const active = activeChip === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => onSelectChip(chip.id)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'va-chip-active'
                    : 'border border-white/10 bg-white/[0.05] text-zinc-300 hover:bg-white/[0.1]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Catalog Grid */}
      {tracks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-10 text-center text-sm text-zinc-400">
          {view === 'library'
            ? 'No liked or local tracks yet. Heart any track or drop in an .mp3/.wav file.'
            : 'No matching tracks found.'}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {tracks.map((track) => (
            <TrackCard
              key={track.id}
              track={track}
              isActive={track.id === currentTrackId}
              isPlaying={isPlaying}
              isLiked={likedIds.includes(track.id)}
              onPlay={() => onPlayTrack(track)}
              onPlayNext={() => onPlayNext(track)}
              onAddToQueue={() => onAddToQueue(track)}
              onToggleLike={() => onToggleLike(track.id)}
              onSelectArtist={() => onSelectArtist(track.artist)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
