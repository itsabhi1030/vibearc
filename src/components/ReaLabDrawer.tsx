import { FlaskConical, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type {
  ExtractedPalette,
  PlayerUiState,
  QueueActionLogEntry,
} from '../types/music';

interface ReaLabDrawerProps {
  open: boolean;
  actionLog: QueueActionLogEntry[];
  palette: ExtractedPalette;
  playerUiState: PlayerUiState;
  primaryCount: number;
  automixCount: number;
  activeChip: string;
  onClose: () => void;
  onClearLog: () => void;
}

const COMPARISON_ROWS = [
  {
    feature: 'Ambient Artwork Backdrop',
    ytmObserved:
      'Flat dark canvas on desktop Chrome 160. Template .background-image / .background-gradient are gated behind isMwebModernizationEnabled (hidden in videoMode). Zero getImageData / createLinearGradient / createRadialGradient hits in ytmusicweb.',
    vibeArc:
      'Real offscreen Canvas getImageData() pixel clustering -> sRGB -> OKLCH conversion driving live crossfaded CSS radial halos across desktop & fullscreen.',
  },
  {
    feature: 'Queue & Steering Chips',
    ytmObserved:
      '3-zone queue inside <ytmusic-player-queue>: 20 primary items, 13 inline steering chips (subHeaderChipCloud, scrolled below the fold even when signed out), and 50 is-automix items. Actions: SHIFT_AUTOPLAY_ITEMS, MOVE_ITEM, SHUFFLE (pins current at index 0), INSERT_AFTER_CURRENT_VIDEO.',
    vibeArc:
      'Mirrors exact 3-zone queue + 12 inline chips with scrollLeft preservation, drag-and-drop + keyboard MOVE_ITEM, pinned Fisher-Yates SHUFFLE, deduplicated insertion, and AI Vibe-Arc curve composer.',
  },
  {
    feature: 'Synced Lyrics & Seeking',
    ytmObserved:
      'Desktop ytmusicweb bundle has 0 hits for timedLyricsData, timedLyricsModel, cueRange, startTimeMilliseconds, or syncType. Uses musicDescriptionShelfRenderer + generic [data-time] click/Enter/Space seekTo() and scrollIntoView.',
    vibeArc:
      'First-class time-synced lyrics + local .lrc parser, active glow, prefers-reduced-motion scrollIntoView + manual-scroll Re-sync pill, [data-time] click/Enter/Space seek, and inline vibe annotations.',
  },
  {
    feature: 'Persistent Shell & State Machine',
    ytmObserved:
      'Sibling browse/search slots swap while <ytmusic-player-page> & <ytmusic-player-bar> remain mounted. playerUiState reflects INACTIVE, PLAYER_BAR_ONLY, MINIPLAYER, PLAYER_PAGE_OPEN, FULLSCREEN.',
    vibeArc:
      'Persistent React SPA shell with hash URL routing (#/, #/explore, #/library, #/search, #/now-playing/*) so reload, Back/Forward, and bookmarks work on GitHub Pages while Web Audio playback never interrupts.',
  },
  {
    feature: 'Shortcuts & Persistence',
    ytmObserved:
      'Persists volume, playback_rate, autoplay, repeat, guide_collapsed. Shortcuts: r, m, l/Shift+Right (+10s), h/Shift+Left (-10s), Shift+l (+1s), Shift+h (-1s), Prev restarts if > 5s.',
    vibeArc:
      'Full shortcut parity plus Space play/pause, exact 5s Prev restart rule, and localStorage persistence for all 5 UI preferences.',
  },
];

export function ReaLabDrawer({
  open,
  actionLog,
  palette,
  playerUiState,
  primaryCount,
  automixCount,
  activeChip,
  onClose,
  onClearLog,
}: ReaLabDrawerProps) {
  const [tab, setTab] = useState<'compare' | 'log' | 'palette'>('compare');
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    prevFocusRef.current = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();
    return () => {
      prevFocusRef.current?.focus?.();
      prevFocusRef.current = null;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Under the Hood REA Lab"
    >
      <div className="flex-1" onClick={onClose} aria-hidden="true" />
      <div className="va-glass flex h-full w-full max-w-2xl flex-col border-l border-white/15 bg-[#090a11]/95 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl text-black"
              style={{ background: 'linear-gradient(135deg, var(--va-accent), var(--va-primary))' }}
            >
              <FlaskConical className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-white">
                Under the Hood — REA Lab
              </h2>
              <p className="text-[11px] text-zinc-400">
                Sanitized findings from notes.md · Live queue telemetry · OKLCH color extraction
              </p>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close REA Lab drawer"
            className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Live status strip */}
        <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.08] bg-white/[0.02] px-5 py-2 text-[10px] font-mono-tech text-zinc-300">
          <span className="rounded bg-white/[0.08] px-2 py-0.5">state: {playerUiState}</span>
          <span className="rounded bg-white/[0.08] px-2 py-0.5">primary: {primaryCount}</span>
          <span className="rounded bg-white/[0.08] px-2 py-0.5">automix: {automixCount}</span>
          <span className="rounded bg-white/[0.08] px-2 py-0.5">chip: {activeChip}</span>
          <span className="rounded bg-white/[0.08] px-2 py-0.5">events: {actionLog.length}</span>
        </div>

        {/* Tabs */}
        <div
          className="flex border-b border-white/[0.08] px-5"
          role="tablist"
          aria-label="REA Lab tabs"
        >
          {[
            { id: 'compare', label: 'YT Music vs VibeArc' },
            { id: 'log', label: `Action Log (${actionLog.length})` },
            { id: 'palette', label: 'RGB / OKLCH Swatches' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id as 'compare' | 'log' | 'palette')}
              className={`relative mr-5 py-3 text-xs font-semibold transition ${
                tab === t.id ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {t.label}
              {tab === t.id && (
                <span
                  className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full"
                  style={{ background: 'var(--va-accent)' }}
                />
              )}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="va-scroll flex-1 overflow-y-auto px-5 py-4">
          {tab === 'compare' && (
            <div className="space-y-3">
              <p className="text-xs text-zinc-400">
                Observations come strictly from passive UI/architecture inspection of desktop
                YouTube Music (<code className="font-mono-tech text-zinc-200">notes.md</code> +{' '}
                <code className="font-mono-tech text-zinc-200">architecture-evidence.json</code>,
                excluding cookies, auth tokens, DRM, stream URLs, and personal data).
              </p>
              <div className="overflow-hidden rounded-xl border border-white/10">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 bg-white/[0.05] text-[10px] uppercase tracking-wider text-zinc-400">
                      <th className="p-3 font-semibold">Subsystem</th>
                      <th className="p-3 font-semibold">YT Music Desktop (REA)</th>
                      <th className="p-3 font-semibold" style={{ color: 'var(--va-accent)' }}>
                        VibeArc Reimagined
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {COMPARISON_ROWS.map((row) => (
                      <tr key={row.feature} className="align-top">
                        <td className="p-3 font-semibold text-zinc-100">{row.feature}</td>
                        <td className="p-3 text-zinc-400">{row.ytmObserved}</td>
                        <td className="p-3 text-zinc-200">{row.vibeArc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'log' && (
            <div className="space-y-2">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs text-zinc-400">
                  Real-time dispatched reducer actions (newest first, capped at 80)
                </span>
                <button
                  type="button"
                  onClick={onClearLog}
                  className="flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] text-zinc-300 hover:bg-white/[0.1]"
                >
                  <Trash2 className="h-3 w-3" />
                  Clear
                </button>
              </div>
              {actionLog.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-zinc-500">
                  No actions recorded yet. Trigger Play Next, Shuffle, drag-reorder, a chip, or a
                  Vibe-Arc prompt!
                </div>
              ) : (
                actionLog.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-tech text-[10px] text-zinc-500">
                        {entry.timestamp}
                      </span>
                      <span
                        className="font-mono-tech rounded px-1.5 py-0.5 text-[10px] font-semibold text-black"
                        style={{ background: 'var(--va-accent)' }}
                      >
                        {entry.action}
                      </span>
                      {entry.insertPosition && (
                        <span className="font-mono-tech rounded bg-indigo-500/20 px-1.5 py-0.5 text-[9px] text-indigo-200">
                          {entry.insertPosition}
                        </span>
                      )}
                      {entry.countDelta && (
                        <span className="font-mono-tech text-[10px] text-zinc-400">
                          {entry.countDelta}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-xs text-zinc-200">{entry.summary}</div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'palette' && (
            <div className="space-y-3">
              <p className="text-xs text-zinc-400">
                Extracted directly from the active album art canvas via{' '}
                <code className="font-mono-tech text-zinc-200">ctx.getImageData()</code> and
                converted from sRGB to perceptual OKLCH CSS custom properties.
              </p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {palette.swatches.map((sw) => (
                  <div
                    key={sw.role}
                    className="overflow-hidden rounded-xl border border-white/10 bg-white/[0.03]"
                  >
                    <div className="h-16 w-full" style={{ backgroundColor: sw.cssOklch }} />
                    <div className="space-y-1 p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold capitalize text-white">{sw.role}</span>
                        <span className="font-mono-tech text-[11px] text-zinc-300">
                          {sw.role === 'highlight' || sw.role === 'glow' ? 'OKLCH token' : sw.hex}
                        </span>
                      </div>
                      <div className="font-mono-tech text-[10px] text-zinc-400">
                        rgb({sw.rgb.r}, {sw.rgb.g}, {sw.rgb.b})
                      </div>
                      <div className="font-mono-tech text-[10px]" style={{ color: 'var(--va-accent)' }}>
                        {sw.cssOklch}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-black/40 p-3 font-mono-tech text-[10px] text-zinc-300">
                <div>--va-primary: {palette.primaryCss};</div>
                <div>--va-accent: {palette.accentCss};</div>
                <div>--va-glow: {palette.glowCss};</div>
                <div>--va-surface-tint: {palette.surfaceTintCss};</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
