import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  GripVertical,
  Info,
  ListMusic,
  Play,
  Plus,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { STEERING_CHIPS } from '../data/catalog';
import type { QueueState } from '../state/queueReducer';
import type {
  ExtractedPalette,
  SidePanelTab,
  SteeringChipId,
  Track,
} from '../types/music';
import { getArtistSlug } from '../utils/artists';
import { getTrackArtworkUrl } from '../utils/artwork';
import { formatTime } from '../utils/lrcParser';
import { ArcSparkline } from './ArcSparkline';

interface QueuePanelProps {
  queue: QueueState;
  catalogMap: Record<string, Track>;
  currentTrack: Track;
  palette: ExtractedPalette;
  activeTab: SidePanelTab;
  currentTime: number;
  isPlaying: boolean;
  onSelectTab: (tab: SidePanelTab) => void;
  onPlayIndex: (index: number) => void;
  onPlayTrackNow: (track: Track) => void;
  onPlayNext: (track: Track) => void;
  onMoveItem: (fromIndex: number, toIndex: number) => void;
  onRemoveItem: (index: number) => void;
  onRemoveAutomixItem: (uid: string) => void;
  onShiftAutoplay: () => void;
  onToggleAutoplay: () => void;
  onShuffle: () => void;
  onSelectChip: (chip: SteeringChipId) => void;
  onSeekTo: (seconds: number) => void;
  onSelectArtist: (artistName: string) => void;
  onTriggerLrcAttach: () => void;
}

export function QueuePanel({
  queue,
  catalogMap,
  currentTrack,
  palette,
  activeTab,
  currentTime,
  isPlaying,
  onSelectTab,
  onPlayIndex,
  onPlayTrackNow,
  onPlayNext,
  onMoveItem,
  onRemoveItem,
  onRemoveAutomixItem,
  onShiftAutoplay,
  onToggleAutoplay,
  onShuffle,
  onSelectChip,
  onSeekTo,
  onSelectArtist,
  onTriggerLrcAttach,
}: QueuePanelProps) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [lyricsLockTrackId, setLyricsLockTrackId] = useState<string | null>(null);
  const [chipScrollSaved, setChipScrollSaved] = useState(0);

  const userScrolledLyrics = lyricsLockTrackId === currentTrack.id;

  const chipRowRef = useRef<HTMLDivElement | null>(null);
  const activeLyricRef = useRef<HTMLButtonElement | null>(null);
  const lyricsScrollRef = useRef<HTMLDivElement | null>(null);
  const programmaticScrollRef = useRef(false);

  // Determine active lyric cue index
  const cues = currentTrack.lyrics;
  let activeCueIdx = -1;
  for (let i = 0; i < cues.length; i++) {
    if (currentTime >= cues[i].time) activeCueIdx = i;
    else break;
  }

  // Smart auto-scroll respecting prefers-reduced-motion
  useEffect(() => {
    if (activeTab !== 'lyrics' || userScrolledLyrics || activeCueIdx < 0) return;
    const el = activeLyricRef.current;
    if (!el) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    programmaticScrollRef.current = true;
    el.scrollIntoView({
      behavior: reduce ? 'instant' : 'smooth',
      block: 'center',
    });
    const timer = window.setTimeout(() => {
      programmaticScrollRef.current = false;
    }, 350);
    return () => window.clearTimeout(timer);
  }, [activeCueIdx, activeTab, userScrolledLyrics]);

  // Preserve chip cloud scrollLeft across chip re-renders (mirrors YT Music observation!)
  useEffect(() => {
    if (chipRowRef.current && chipScrollSaved > 0) {
      chipRowRef.current.scrollLeft = chipScrollSaved;
    }
  }, [queue.activeChip, chipScrollSaved]);

  const handleLyricsWheelOrTouch = () => {
    if (!programmaticScrollRef.current) {
      setLyricsLockTrackId(currentTrack.id);
    }
  };

  const tabs: Array<{ id: SidePanelTab; label: string }> = [
    { id: 'up-next', label: 'UP NEXT' },
    { id: 'lyrics', label: 'LYRICS' },
    { id: 'arc', label: 'ARC' },
    { id: 'details', label: 'DETAILS' },
  ];

  const handleDragStart = (idx: number, e: React.DragEvent) => {
    setDragIndex(idx);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(idx));
  };

  const handleDrop = (targetIdx: number, e: React.DragEvent) => {
    e.preventDefault();
    if (dragIndex !== null && dragIndex !== targetIdx) {
      onMoveItem(dragIndex, targetIdx);
    }
    setDragIndex(null);
    setDropIndex(null);
  };

  return (
    <aside className="va-glass flex h-full w-full flex-col overflow-hidden rounded-2xl border border-white/[0.08]">
      {/* Tab Header */}
      <div
        className="grid shrink-0 grid-cols-4 border-b border-white/[0.08]"
        role="tablist"
        aria-label="Queue and lyrics panel tabs"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          const href = tab.id === 'up-next' ? '#/now-playing' : `#/now-playing/${tab.id}`;
          return (
            <a
              key={tab.id}
              href={href}
              role="tab"
              aria-selected={active}
              onClick={(e) => {
                e.preventDefault();
                onSelectTab(tab.id);
              }}
              className={`relative block py-3 text-center text-[11px] font-semibold tracking-[0.08em] transition ${
                active ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {tab.label}
              {active && (
                <span
                  className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full"
                  style={{ background: 'var(--va-accent)' }}
                />
              )}
            </a>
          );
        })}
      </div>

      {/* UP NEXT — 3-Zone Queue Architecture */}
      {activeTab === 'up-next' && (
        <div className="va-scroll flex-1 overflow-y-auto px-3 py-3">
          {/* Header + Autoplay switch */}
          <div className="mb-3 flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <div className="text-[10px] font-medium uppercase tracking-[0.12em] text-zinc-400">
                Playing from
              </div>
              <div className="truncate text-sm font-semibold text-white">
                {queue.contextLabel}
              </div>
            </div>
            <button
              type="button"
              onClick={onShuffle}
              title="Pin current track at index 0 & Fisher-Yates shuffle upcoming"
              className="flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition hover:bg-white/[0.12]"
            >
              <Shuffle className="h-3 w-3" />
              Shuffle
            </button>
          </div>

          <div className="mb-3 flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2">
            <div className="min-w-0 pr-2">
              <div className="text-xs font-semibold text-zinc-100">Auto-play</div>
              <div className="truncate text-[10px] text-zinc-400">
                Add steered tracks to end of queue
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={queue.autoplay}
              aria-label="Toggle auto-play"
              onClick={onToggleAutoplay}
              className={`relative h-5 w-9 shrink-0 rounded-full transition ${
                queue.autoplay ? '' : 'bg-zinc-700'
              }`}
              style={queue.autoplay ? { background: 'var(--va-accent)' } : undefined}
            >
              <span
                className={`absolute left-0 top-[3px] h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
                  queue.autoplay ? 'translate-x-[19px]' : 'translate-x-[3px]'
                }`}
              />
            </button>
          </div>

          {/* Zone 1: Primary Queue (queue.items) */}
          <div className="mb-1.5 flex items-center justify-between px-1">
            <span className="font-mono-tech text-[10px] uppercase tracking-wider text-zinc-400">
              Zone 1 · Primary Queue ({queue.items.length})
            </span>
            <span className="text-[10px] text-zinc-500">Drag or arrows</span>
          </div>

          <div className="space-y-1">
            {queue.items.map((item, idx) => {
              const track = catalogMap[item.trackId];
              if (!track) return null;
              const isSelected = idx === queue.selectedItemIndex;
              const isDropTarget = dropIndex === idx && dragIndex !== idx;
              const art = getTrackArtworkUrl(track, 96);

              return (
                <div
                  key={item.uid}
                  draggable
                  onDragStart={(e) => handleDragStart(idx, e)}
                  onDragOver={(e) => {
                    if (dragIndex === null) return;
                    e.preventDefault();
                    setDropIndex(idx);
                  }}
                  onDragLeave={() => {
                    if (dropIndex === idx) setDropIndex(null);
                  }}
                  onDrop={(e) => handleDrop(idx, e)}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDropIndex(null);
                  }}
                  className={`group flex items-center gap-2 rounded-xl px-2 py-1.5 transition ${
                    isSelected
                      ? 'bg-white/[0.12] ring-1 ring-white/15'
                      : 'hover:bg-white/[0.06]'
                  } ${isDropTarget ? 'border-t-2 border-cyan-300' : 'border-t-2 border-transparent'} ${
                    dragIndex === idx ? 'opacity-45' : ''
                  }`}
                >
                  <span
                    className="cursor-grab text-zinc-600 transition group-hover:text-zinc-300 active:cursor-grabbing"
                    title="Drag to reorder (MOVE_ITEM)"
                  >
                    <GripVertical className="h-3.5 w-3.5" />
                  </span>

                  <button
                    type="button"
                    onClick={() => onPlayIndex(idx)}
                    className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg"
                    aria-label={`Play ${track.title}`}
                  >
                    <img src={art} alt="" className="h-full w-full object-cover" />
                    {isSelected && isPlaying ? (
                      <span className="absolute inset-0 flex items-end justify-center gap-0.5 bg-black/50 pb-2">
                        <span className="va-eq-bar h-3.5 w-0.5 rounded-full bg-white" />
                        <span
                          className="va-eq-bar h-4 w-0.5 rounded-full bg-white"
                          style={{ animationDelay: '-0.3s' }}
                        />
                        <span
                          className="va-eq-bar h-2.5 w-0.5 rounded-full bg-white"
                          style={{ animationDelay: '-0.55s' }}
                        />
                      </span>
                    ) : (
                      <span className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition group-hover:opacity-100">
                        <Play className="h-3.5 w-3.5 fill-white text-white" />
                      </span>
                    )}
                  </button>

                  <div className="min-w-0 flex-1 text-left">
                    <button
                      type="button"
                      onClick={() => onPlayIndex(idx)}
                      className={`block max-w-full truncate text-left text-xs font-semibold hover:underline ${
                        isSelected ? 'text-white' : 'text-zinc-200'
                      }`}
                    >
                      {track.title}
                    </button>
                    <a
                      href={`#/artist/${getArtistSlug(track.artist)}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onSelectArtist(track.artist);
                      }}
                      className="block truncate text-[11px] text-zinc-400 underline-offset-2 transition hover:text-zinc-100 hover:underline"
                    >
                      {track.artist}
                    </a>
                    {isSelected ? (
                      <span
                        className="mt-0.5 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-black"
                        style={{ background: 'var(--va-accent)' }}
                      >
                        <Sparkles className="h-2.5 w-2.5 shrink-0" />
                        Now playing
                      </span>
                    ) : (
                      item.whyHere &&
                      item.whyHere !== 'Now playing' && (
                        <span
                          className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate rounded-full border border-white/10 bg-white/[0.05] px-1.5 py-0.5 text-[9px] font-medium"
                          style={{ color: 'var(--va-accent)' }}
                        >
                          <Sparkles className="h-2.5 w-2.5 shrink-0" />
                          <span className="truncate">{item.whyHere}</span>
                        </span>
                      )
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5">
                    <span className="font-mono-tech hidden text-[10px] text-zinc-500 lg:inline lg:group-hover:hidden lg:group-focus-within:hidden">
                      {formatTime(track.duration)}
                    </span>
                    <div className="flex items-center gap-0.5 lg:hidden lg:group-hover:flex lg:group-focus-within:flex">
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => onMoveItem(idx, idx - 1)}
                          title="Move up"
                          aria-label={`Move ${track.title} up`}
                          className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-400 hover:bg-white/10 hover:text-white"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                      )}
                      {idx < queue.items.length - 1 && (
                        <button
                          type="button"
                          onClick={() => onMoveItem(idx, idx + 1)}
                          title="Move down"
                          aria-label={`Move ${track.title} down`}
                          className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-400 hover:bg-white/10 hover:text-white"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                      )}
                      {queue.items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onRemoveItem(idx)}
                          title="Remove from queue"
                          aria-label={`Remove ${track.title}`}
                          className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-400 hover:bg-white/10 hover:text-rose-300"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Zone 2: Inline Steering Chip Cloud (mirroring REA subHeaderChipCloud placement!) */}
          <div className="my-4 border-y border-white/[0.08] py-3">
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="font-mono-tech text-[10px] uppercase tracking-wider text-zinc-400">
                Zone 2 · Steering Chips ({STEERING_CHIPS.length})
              </span>
              <button
                type="button"
                onClick={onShiftAutoplay}
                disabled={queue.automixItems.length === 0}
                className="flex items-center gap-1 rounded-full bg-white/[0.07] px-2 py-0.5 text-[10px] font-medium text-zinc-200 transition hover:bg-white/[0.14] disabled:opacity-40"
                title="SHIFT_AUTOPLAY_ITEMS: promote next automix track into primary queue"
              >
                <ArrowUpRight className="h-3 w-3" />
                Promote
              </button>
            </div>

            <div
              ref={chipRowRef}
              onScroll={(e) => setChipScrollSaved(e.currentTarget.scrollLeft)}
              className="va-scroll-x-hide flex gap-1.5 overflow-x-auto pb-1"
              role="listbox"
              aria-label="Queue steering chips"
            >
              {STEERING_CHIPS.map((chip) => {
                const selected = queue.activeChip === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    title={chip.description}
                    onClick={() => onSelectChip(chip.id)}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
                      selected
                        ? 'va-chip-active'
                        : 'border border-white/10 bg-white/[0.05] text-zinc-300 hover:bg-white/[0.11] hover:text-white'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Zone 3: Automix / Auto-play Pool */}
          <div className="mb-1.5 flex items-center justify-between px-1">
            <span className="font-mono-tech text-[10px] uppercase tracking-wider text-zinc-400">
              Zone 3 · Automix Pool ({queue.automixItems.length})
            </span>
            <span className="text-[10px] text-zinc-500">
              {queue.autoplay ? 'Active' : 'Paused'}
            </span>
          </div>

          {queue.automixItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 p-4 text-center text-xs text-zinc-400">
              Automix pool is empty. Tap any steering chip above to repopulate.
            </div>
          ) : (
            <div className="space-y-1">
              {queue.automixItems.map((item) => {
                const track = catalogMap[item.trackId];
                if (!track) return null;
                const art = getTrackArtworkUrl(track, 96);
                return (
                  <div
                    key={item.uid}
                    className="group flex items-center gap-2 rounded-xl px-2 py-1.5 opacity-85 transition hover:bg-white/[0.06] hover:opacity-100"
                  >
                    <button
                      type="button"
                      onClick={() => onPlayTrackNow(track)}
                      className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg"
                      aria-label={`Play ${track.title}`}
                    >
                      <img src={art} alt="" className="h-full w-full object-cover" />
                      <span className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition group-hover:opacity-100">
                        <Play className="h-3.5 w-3.5 fill-white text-white" />
                      </span>
                    </button>

                    <div className="min-w-0 flex-1 text-left">
                      <button
                        type="button"
                        onClick={() => onPlayTrackNow(track)}
                        className="block max-w-full truncate text-left text-xs font-medium text-zinc-200 hover:text-white hover:underline"
                      >
                        {track.title}
                      </button>
                      <div className="truncate text-[10px] text-zinc-400">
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
                        · {track.bpm} BPM
                      </div>
                      {item.whyHere && (
                        <div className="mt-0.5 truncate text-[9px] text-zinc-400">
                          {item.whyHere}
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1 opacity-100 transition lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100">
                      <button
                        type="button"
                        onClick={() => onPlayNext(track)}
                        title="Play Next (INSERT_AFTER_CURRENT_VIDEO)"
                        aria-label={`Play ${track.title} next`}
                        className="flex h-6 w-6 items-center justify-center rounded-md bg-white/[0.08] text-zinc-200 hover:bg-white/[0.18]"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveAutomixItem(item.uid)}
                        title="Dismiss from automix"
                        aria-label={`Dismiss ${track.title}`}
                        className="flex h-6 w-6 items-center justify-center rounded-md bg-white/[0.08] text-zinc-400 hover:bg-rose-500/20 hover:text-rose-200"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* LYRICS — Time-synced with click + Enter/Space [data-time] seeking */}
      {activeTab === 'lyrics' && (
        <div className="relative flex flex-1 flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-2.5">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-zinc-200">
                Synced Cues · {cues.length} lines
              </div>
              <div className="text-[10px] text-zinc-400">
                Click any line or press Enter/Space to seek
              </div>
            </div>
            <button
              type="button"
              onClick={onTriggerLrcAttach}
              className="flex shrink-0 items-center gap-1 rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[10px] font-medium text-zinc-200 hover:bg-white/[0.12]"
              title="Import a local .lrc file for this track"
            >
              <Upload className="h-3 w-3" />
              .lrc
            </button>
          </div>

          <div
            ref={lyricsScrollRef}
            onWheel={handleLyricsWheelOrTouch}
            onTouchMove={handleLyricsWheelOrTouch}
            className="va-scroll flex-1 space-y-2.5 overflow-y-auto px-4 py-6"
          >
            {cues.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-xs text-zinc-400">
                <ListMusic className="h-7 w-7 opacity-50" />
                <p>No lyric cues loaded for this track yet.</p>
                <button
                  type="button"
                  onClick={onTriggerLrcAttach}
                  className="rounded-full border border-white/15 bg-white/[0.07] px-3 py-1.5 text-zinc-100 hover:bg-white/[0.14]"
                >
                  Import .lrc file
                </button>
              </div>
            ) : (
              cues.map((cue, idx) => {
                const isActive = idx === activeCueIdx;
                const isPast = activeCueIdx > idx;
                return (
                  <button
                    key={`${cue.time}_${idx}`}
                    ref={isActive ? activeLyricRef : undefined}
                    type="button"
                    data-time={cue.time}
                    tabIndex={0}
                    onClick={() => {
                      setLyricsLockTrackId(null);
                      onSeekTo(cue.time);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        e.stopPropagation();
                        setLyricsLockTrackId(null);
                        onSeekTo(cue.time);
                      }
                    }}
                    className={`group block w-full rounded-xl px-3 py-2.5 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
                      isActive
                        ? 'bg-white/[0.1] shadow-lg'
                        : 'hover:bg-white/[0.05]'
                    }`}
                    style={
                      isActive
                        ? { boxShadow: `inset 2px 0 0 ${palette.accentCss}` }
                        : undefined
                    }
                  >
                    <div className="flex items-center gap-2 text-[10px] font-medium">
                      <span
                        className="font-mono-tech tabular-nums"
                        style={{ color: isActive ? palette.accentCss : '#71717a' }}
                      >
                        {formatTime(cue.time)}
                      </span>
                      {cue.section && (
                        <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-zinc-400">
                          {cue.section}
                        </span>
                      )}
                    </div>
                    <div
                      className={`mt-1 font-display text-[17px] leading-snug transition ${
                        isActive
                          ? 'scale-[1.01] origin-left font-bold text-white'
                          : isPast
                            ? 'font-medium text-zinc-400'
                            : 'font-medium text-zinc-300/80 group-hover:text-white'
                      }`}
                    >
                      {cue.text}
                    </div>
                    {/* Inline vibe / annotation tooltip */}
                    <div
                      className={`mt-1 flex items-center gap-1 text-[10px] transition ${
                        isActive
                          ? 'text-zinc-200 opacity-100'
                          : 'text-zinc-500 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
                      }`}
                    >
                      <Info className="h-2.5 w-2.5 shrink-0" />
                      <span>{cue.annotation}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {userScrolledLyrics && cues.length > 0 && (
            <button
              type="button"
              onClick={() => setLyricsLockTrackId(null)}
              className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/15 bg-black/80 px-3 py-1.5 text-[11px] font-semibold text-white shadow-xl backdrop-blur-md transition hover:bg-black"
            >
              <RotateCcw className="h-3 w-3" style={{ color: 'var(--va-accent)' }} />
              Re-sync lyrics
            </button>
          )}
        </div>
      )}

      {/* ARC — Energy Curve & Stage Breakdown */}
      {activeTab === 'arc' && (
        <div className="va-scroll flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {!queue.lastArcPlan ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
              <Sparkles className="h-8 w-8 text-zinc-500" />
              <p className="text-sm font-semibold text-zinc-200">No active Vibe-Arc yet</p>
              <p className="max-w-xs text-xs text-zinc-400">
                Use the AI Vibe-Arc prompt bar above (or click any preset pill) to sculpt an
                energy trajectory across your upcoming queue without interrupting the active track.
              </p>
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="font-mono-tech rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase text-black"
                    style={{ background: 'var(--va-accent)' }}
                  >
                    {queue.lastArcPlan.engine === 'gemini' ? 'Gemini Enhanced' : 'Local NLP Scorer'}
                  </span>
                  <span className="font-mono-tech text-[10px] uppercase text-zinc-400">
                    Shape: {queue.lastArcPlan.shape}
                  </span>
                </div>
                <p className="mt-2 text-xs text-zinc-200">{queue.lastArcPlan.summary}</p>
                <div className="mt-3">
                  <ArcSparkline
                    plan={queue.lastArcPlan}
                    height={110}
                    onSelectTrack={(trackId) => {
                      const t = catalogMap[trackId];
                      if (t) onPlayTrackNow(t);
                    }}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="font-mono-tech text-[10px] uppercase tracking-wider text-zinc-400">
                  Arc Track Sequence
                </div>
                {queue.lastArcPlan.points.map((pt, i) => (
                  <button
                    key={`${pt.trackId}_${i}`}
                    type="button"
                    onClick={() => {
                      const t = catalogMap[pt.trackId];
                      if (t) onPlayTrackNow(t);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2 text-left transition hover:bg-white/[0.08]"
                  >
                    <span className="font-mono-tech flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-[10px] font-semibold text-zinc-200">
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold text-white">{pt.title}</div>
                      <div className="truncate text-[10px]" style={{ color: 'var(--va-accent)' }}>
                        {pt.reason}
                      </div>
                    </div>
                    <div className="font-mono-tech shrink-0 text-right text-[10px] text-zinc-400">
                      <div>{Math.round(pt.actualEnergy * 100)}%</div>
                      <div className="text-[9px] text-zinc-500">
                        tgt {Math.round(pt.targetEnergy * 100)}%
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* DETAILS — Audio Telemetry & Extracted Cover Swatches */}
      {activeTab === 'details' && (
        <div className="va-scroll flex-1 space-y-4 overflow-y-auto px-4 py-4">
          <div className="grid grid-cols-2 gap-2">
            {[
              { label: 'Genre', value: currentTrack.genre },
              { label: 'Tempo', value: `${currentTrack.bpm} BPM` },
              { label: 'Energy', value: `${Math.round(currentTrack.energy * 100)}%` },
              { label: 'Valence', value: `${Math.round(currentTrack.valence * 100)}%` },
              { label: 'Vocals', value: currentTrack.isVocal ? 'Vocal' : 'Instrumental' },
              { label: 'Key', value: currentTrack.synth?.keyName ?? 'Local file' },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2"
              >
                <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                  {stat.label}
                </div>
                <div className="mt-0.5 text-xs font-semibold text-zinc-100">{stat.value}</div>
              </div>
            ))}
          </div>

          <div>
            <div className="mb-1.5 text-[10px] font-medium uppercase tracking-wider text-zinc-400">
              Tags
            </div>
            <div className="flex flex-wrap gap-1.5">
              {currentTrack.tags.map((tg) => (
                <button
                  key={tg}
                  type="button"
                  onClick={() => onSelectChip(tg)}
                  className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[10px] font-medium text-zinc-200 transition hover:bg-white/[0.12]"
                >
                  #{tg}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 text-[10px] font-medium uppercase tracking-wider text-zinc-400">
              Live Ambient Palette (getImageData → OKLCH)
            </div>
            <div className="space-y-1.5">
              {palette.swatches.map((sw) => (
                <div
                  key={sw.role}
                  className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.03] px-2.5 py-1.5"
                >
                  <span
                    className="h-6 w-6 shrink-0 rounded-lg border border-white/15"
                    style={{ backgroundColor: sw.cssOklch }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-semibold capitalize text-zinc-200">
                      {sw.role}
                    </div>
                    <div className="font-mono-tech truncate text-[9px] text-zinc-400">
                      {sw.cssOklch}
                    </div>
                  </div>
                  <span className="font-mono-tech text-[10px] text-zinc-500">
                    {sw.role === 'highlight' || sw.role === 'glow' ? 'OKLCH token' : sw.hex}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
