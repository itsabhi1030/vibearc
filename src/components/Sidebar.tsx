import {
  Compass,
  FlaskConical,
  Home,
  Library,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { AppView, PlayerUiState } from '../types/music';

interface SidebarProps {
  activeView: AppView;
  collapsed: boolean;
  playerUiState: PlayerUiState;
  likedCount: number;
  localCount: number;
  reaDrawerOpen: boolean;
  onSelectView: (view: AppView) => void;
  onToggleCollapsed: () => void;
  onOpenPlayerPage: () => void;
  onToggleReaDrawer: () => void;
  onTriggerLocalImport: () => void;
}

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'explore', label: 'Explore', icon: Compass },
  { id: 'library', label: 'Library', icon: Library },
  { id: 'search', label: 'Search', icon: Search },
];

export function Sidebar({
  activeView,
  collapsed,
  playerUiState,
  likedCount,
  localCount,
  reaDrawerOpen,
  onSelectView,
  onToggleCollapsed,
  onOpenPlayerPage,
  onToggleReaDrawer,
  onTriggerLocalImport,
}: SidebarProps) {
  const isPlayerOpen =
    playerUiState === 'PLAYER_PAGE_OPEN' || playerUiState === 'FULLSCREEN';

  return (
    <aside
      className={`va-glass z-20 hidden shrink-0 flex-col border-r border-white/[0.07] transition-[width] duration-300 md:flex ${
        collapsed ? 'w-[74px]' : 'w-[226px]'
      }`}
    >
      <div className="flex h-16 items-center justify-between px-3.5">
        {!collapsed && (
          <a
            href="#/"
            onClick={(e) => {
              e.preventDefault();
              onSelectView('home');
            }}
            className="flex items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40 rounded-lg px-1 py-0.5"
          >
            <div
              className="flex h-8 w-8 items-center justify-center rounded-xl text-black shadow-lg"
              style={{
                background: 'linear-gradient(135deg, var(--va-accent), var(--va-primary))',
                boxShadow: '0 6px 20px -6px var(--va-glow)',
              }}
            >
              <Sparkles className="h-4 w-4" strokeWidth={2.4} />
            </div>
            <div>
              <div className="font-display text-[15px] font-bold tracking-tight text-white">
                VibeArc
              </div>
              <div className="text-[10px] font-medium uppercase tracking-[0.14em] text-zinc-400">
                Studio Player
              </div>
            </div>
          </a>
        )}
        <button
          type="button"
          onClick={onToggleCollapsed}
          className="flex h-9 w-9 items-center justify-center rounded-xl text-zinc-400 transition hover:bg-white/[0.07] hover:text-white"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
      </div>

      <nav className="flex flex-1 flex-col gap-1 px-2.5 py-2" aria-label="Primary navigation">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = !isPlayerOpen && activeView === id;
          const href = id === 'home' ? '#/' : `#/${id}`;
          return (
            <a
              key={id}
              href={href}
              onClick={(e) => {
                e.preventDefault();
                onSelectView(id);
              }}
              aria-current={active ? 'page' : undefined}
              title={collapsed ? label : undefined}
              className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                active
                  ? 'bg-white/[0.11] text-white shadow-inner shadow-white/5'
                  : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100'
              } ${collapsed ? 'justify-center px-0' : ''}`}
            >
              <Icon
                className="h-[18px] w-[18px] shrink-0 transition"
                style={active ? { color: 'var(--va-accent)' } : undefined}
              />
              {!collapsed && <span className="truncate">{label}</span>}
              {!collapsed && id === 'library' && (
                <span className="ml-auto rounded-full bg-white/[0.08] px-2 py-0.5 text-[10px] font-medium text-zinc-300">
                  {likedCount + localCount}
                </span>
              )}
            </a>
          );
        })}

        <div className="my-3 h-px bg-white/[0.07]" />

        <a
          href="#/now-playing"
          onClick={(e) => {
            e.preventDefault();
            onOpenPlayerPage();
          }}
          aria-current={isPlayerOpen ? 'page' : undefined}
          title={collapsed ? 'Now Playing Stage' : undefined}
          className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
            isPlayerOpen
              ? 'text-white'
              : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100'
          } ${collapsed ? 'justify-center px-0' : ''}`}
          style={
            isPlayerOpen
              ? {
                  background: 'linear-gradient(90deg, var(--va-glow), rgba(255,255,255,0.06))',
                  boxShadow: 'inset 0 0 0 1px var(--va-border-glow)',
                }
              : undefined
          }
        >
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{
              background: isPlayerOpen ? 'var(--va-accent)' : 'rgba(255,255,255,0.45)',
              boxShadow: isPlayerOpen ? '0 0 10px var(--va-accent)' : undefined,
            }}
          />
          {!collapsed && <span className="truncate">Now Playing</span>}
        </a>

        <button
          type="button"
          onClick={onTriggerLocalImport}
          title={collapsed ? 'Import local audio / .lrc' : undefined}
          className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-zinc-400 transition hover:bg-white/[0.06] hover:text-zinc-100 ${
            collapsed ? 'justify-center px-0' : ''
          }`}
        >
          <Upload className="h-[18px] w-[18px] shrink-0" />
          {!collapsed && <span className="truncate">Drop Audio / LRC</span>}
        </button>

        <div className="mt-auto pt-3">
          <button
            type="button"
            onClick={onToggleReaDrawer}
            title={collapsed ? 'Under the Hood (REA Lab)' : undefined}
            className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition ${
              reaDrawerOpen
                ? 'border-white/25 bg-white/[0.12] text-white'
                : 'border-white/[0.08] bg-white/[0.03] text-zinc-300 hover:bg-white/[0.08]'
            } ${collapsed ? 'justify-center px-0' : ''}`}
          >
            <FlaskConical
              className="h-4 w-4 shrink-0"
              style={{ color: 'var(--va-accent)' }}
            />
            {!collapsed && (
              <div className="min-w-0">
                <div className="truncate font-semibold text-zinc-100">Under the Hood</div>
                <div className="truncate text-[10px] text-zinc-400">REA Lab &amp; Action Log</div>
              </div>
            )}
          </button>
        </div>
      </nav>
    </aside>
  );
}
