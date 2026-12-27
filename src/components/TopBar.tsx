import {
  FlaskConical,
  Search,
  Settings,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { forwardRef } from 'react';
import type { AppView, GeminiSettings, PlayerUiState } from '../types/music';

interface TopBarProps {
  searchQuery: string;
  playerUiState: PlayerUiState;
  gemini: GeminiSettings;
  reaDrawerOpen: boolean;
  onSearchChange: (q: string) => void;
  onFocusSearch: () => void;
  onOpenSettings: () => void;
  onToggleReaDrawer: () => void;
  onTriggerLocalImport: () => void;
  onSelectView: (view: AppView) => void;
}

/**
 * Persistent top application bar with catalog search (/ shortcut), mirrored
 * playerUiState pill, optional Gemini status, REA Lab toggle, and Settings trigger.
 */
export const TopBar = forwardRef<HTMLInputElement, TopBarProps>(function TopBar(
  {
    searchQuery,
    playerUiState,
    gemini,
    reaDrawerOpen,
    onSearchChange,
    onFocusSearch,
    onOpenSettings,
    onToggleReaDrawer,
    onTriggerLocalImport,
    onSelectView,
  },
  searchInputRef,
) {
  const aiActive = gemini.enabled && gemini.apiKey.trim().length > 0;

  return (
    <header className="va-glass z-20 flex h-16 shrink-0 items-center justify-between gap-2.5 border-b border-white/[0.07] px-3 md:gap-3 md:px-6">
      <a
        href="#/"
        onClick={(e) => {
          e.preventDefault();
          onSelectView('home');
        }}
        className="flex shrink-0 items-center gap-2 md:hidden"
        aria-label="VibeArc Home"
      >
        <div
          className="flex h-8 w-8 items-center justify-center rounded-xl text-black"
          style={{ background: 'linear-gradient(135deg, var(--va-accent), var(--va-primary))' }}
        >
          <Sparkles className="h-4 w-4" />
        </div>
        <span className="font-display hidden text-sm font-bold text-white sm:inline">VibeArc</span>
      </a>

      <div className="relative flex max-w-md flex-1 items-center">
        <Search className="pointer-events-none absolute left-3 h-4 w-4 text-zinc-400" />
        <input
          ref={searchInputRef}
          type="text"
          value={searchQuery}
          onFocus={onFocusSearch}
          onChange={(e) => onSearchChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              if (searchQuery) onSearchChange('');
              e.currentTarget.blur();
            }
          }}
          placeholder="Search tracks, moods, BPM..."
          aria-label="Search catalog"
          className="h-9 w-full rounded-full border border-white/[0.09] bg-black/35 pl-9 pr-9 text-xs text-zinc-100 placeholder:text-zinc-500 transition focus:border-white/25 focus:bg-black/50 focus:outline-none sm:h-10 sm:pl-10 sm:text-sm"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="Clear search"
            className="absolute right-2 flex h-6 w-6 items-center justify-center rounded-full text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <span
          className="font-mono-tech hidden rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-[10px] tracking-wide text-zinc-400 xl:inline-flex"
          title="Live mirrored playerUiState attribute"
        >
          {playerUiState}
        </span>

        <button
          type="button"
          onClick={onOpenSettings}
          className="hidden items-center gap-1.5 rounded-full border border-white/[0.09] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.09] sm:inline-flex"
          title="Configure optional Gemini API key & preferences"
        >
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ background: aiActive ? 'var(--va-accent)' : '#71717a' }}
          />
          {aiActive ? 'Gemini Enhanced' : 'Local NLP'}
        </button>

        <button
          type="button"
          onClick={onTriggerLocalImport}
          aria-label="Import local audio or .lrc"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.09] bg-white/[0.04] text-zinc-200 transition hover:bg-white/[0.1] md:hidden"
          title="Import local audio / .lrc"
        >
          <Upload className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onToggleReaDrawer}
          aria-label="Toggle REA Lab"
          className={`flex h-9 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition sm:px-3 ${
            reaDrawerOpen
              ? 'border-white/25 bg-white/[0.14] text-white'
              : 'border-white/[0.09] bg-white/[0.04] text-zinc-200 hover:bg-white/[0.1]'
          }`}
          title="Toggle Under the Hood (REA Lab)"
        >
          <FlaskConical className="h-3.5 w-3.5" style={{ color: 'var(--va-accent)' }} />
          <span className="hidden sm:inline">REA Lab</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open settings"
          title="Settings & Shortcuts"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.09] bg-white/[0.04] text-zinc-300 transition hover:bg-white/[0.1] hover:text-white"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
});
