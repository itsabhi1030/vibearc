import type {
  AppView,
  PlayerUiState,
  SidePanelTab,
  SteeringChipId,
} from '../types/music';

export type OverlayPanel = 'none' | 'rea-lab' | 'settings';

export interface AppRoute {
  view: AppView;
  playerUiState: PlayerUiState;
  sideTab: SidePanelTab;
  query: string;
  chip: SteeringChipId | null;
  artistSlug: string | null;
  panel: OverlayPanel;
}

const VALID_CHIPS = new Set<SteeringChipId>([
  'all',
  'popular',
  'discover',
  'deep-cuts',
  'chill',
  'focus',
  'energize',
  'late-night',
  'instrumental',
  'vocal',
  'indie',
  'synth',
]);

const MAX_QUERY_LEN = 120;

export const DEFAULT_HOME_ROUTE: AppRoute = {
  view: 'home',
  playerUiState: 'PLAYER_BAR_ONLY',
  sideTab: 'up-next',
  query: '',
  chip: null,
  artistSlug: null,
  panel: 'none',
};

function sanitizeQuery(raw: string | null): string {
  if (!raw) return '';
  return Array.from(raw)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 0x20 && code !== 0x7f;
    })
    .join('')
    .slice(0, MAX_QUERY_LEN);
}

/**
 * Parses a URL hash (e.g. "#/now-playing/lyrics?panel=rea-lab") into app navigation state.
 * Empty, root, or unrecognized hashes always resolve cleanly to the Home feed.
 */
export function parseRouteHash(rawHash: string): { route: AppRoute; normalized: boolean } {
  const cleaned = rawHash.replace(/^#/, '').trim();
  if (!cleaned || cleaned === '/') {
    return { route: { ...DEFAULT_HOME_ROUTE }, normalized: cleaned !== '/' };
  }

  const qIdx = cleaned.indexOf('?');
  const pathPart = (qIdx >= 0 ? cleaned.slice(0, qIdx) : cleaned)
    .replace(/\/+$/, '')
    .toLowerCase();
  const params = new URLSearchParams(qIdx >= 0 ? cleaned.slice(qIdx + 1) : '');

  const rawPanel = params.get('panel');
  const panel: OverlayPanel =
    rawPanel === 'rea-lab' || rawPanel === 'settings' ? rawPanel : 'none';
  const rawChip = params.get('chip') as SteeringChipId | null;
  const chip = rawChip && VALID_CHIPS.has(rawChip) ? rawChip : null;
  const query = sanitizeQuery(params.get('q'));

  const path = pathPart.startsWith('/') ? pathPart : `/${pathPart}`;

  if (path === '/' || path === '/home') {
    return {
      route: { ...DEFAULT_HOME_ROUTE, panel },
      normalized: path === '/home',
    };
  }

  if (path === '/explore') {
    return {
      route: {
        view: 'explore',
        playerUiState: 'PLAYER_BAR_ONLY',
        sideTab: 'up-next',
        query: '',
        chip,
        artistSlug: null,
        panel,
      },
      normalized: false,
    };
  }

  if (path === '/library') {
    return {
      route: {
        view: 'library',
        playerUiState: 'PLAYER_BAR_ONLY',
        sideTab: 'up-next',
        query: '',
        chip: null,
        artistSlug: null,
        panel,
      },
      normalized: false,
    };
  }

  if (path === '/search') {
    return {
      route: {
        view: 'search',
        playerUiState: 'PLAYER_BAR_ONLY',
        sideTab: 'up-next',
        query,
        chip: null,
        artistSlug: null,
        panel,
      },
      normalized: false,
    };
  }

  if (path.startsWith('/artist/')) {
    const rawSlug = path.slice('/artist/'.length).replace(/[^a-z0-9-]/g, '');
    if (rawSlug) {
      return {
        route: {
          view: 'home',
          playerUiState: 'PLAYER_BAR_ONLY',
          sideTab: 'up-next',
          query: '',
          chip: null,
          artistSlug: rawSlug,
          panel,
        },
        normalized: false,
      };
    }
    return { route: { ...DEFAULT_HOME_ROUTE, panel }, normalized: true };
  }

  if (path === '/now-playing' || path === '/now-playing/queue') {
    return {
      route: {
        view: 'home',
        playerUiState: 'PLAYER_PAGE_OPEN',
        sideTab: 'up-next',
        query: '',
        chip: null,
        artistSlug: null,
        panel,
      },
      normalized: path === '/now-playing/queue',
    };
  }

  if (path === '/now-playing/lyrics') {
    return {
      route: {
        view: 'home',
        playerUiState: 'PLAYER_PAGE_OPEN',
        sideTab: 'lyrics',
        query: '',
        chip: null,
        artistSlug: null,
        panel,
      },
      normalized: false,
    };
  }

  if (path === '/now-playing/arc') {
    return {
      route: {
        view: 'home',
        playerUiState: 'PLAYER_PAGE_OPEN',
        sideTab: 'arc',
        query: '',
        chip: null,
        artistSlug: null,
        panel,
      },
      normalized: false,
    };
  }

  if (path === '/now-playing/details') {
    return {
      route: {
        view: 'home',
        playerUiState: 'PLAYER_PAGE_OPEN',
        sideTab: 'details',
        query: '',
        chip: null,
        artistSlug: null,
        panel,
      },
      normalized: false,
    };
  }

  if (path === '/now-playing/fullscreen') {
    const rawTab = params.get('tab');
    const sideTab: SidePanelTab =
      rawTab === 'lyrics' || rawTab === 'arc' || rawTab === 'details' || rawTab === 'up-next'
        ? rawTab
        : 'up-next';
    return {
      route: {
        view: 'home',
        playerUiState: 'FULLSCREEN',
        sideTab,
        query: '',
        chip: null,
        artistSlug: null,
        panel,
      },
      normalized: false,
    };
  }

  // Fallback any unknown hash back to Home
  return { route: { ...DEFAULT_HOME_ROUTE, panel }, normalized: true };
}

/** Formats app navigation state into a canonical GitHub-Pages-safe hash URL. */
export function formatRouteHash(route: AppRoute): string {
  const params = new URLSearchParams();
  let path = '/';

  if (route.playerUiState === 'FULLSCREEN') {
    path = '/now-playing/fullscreen';
    if (route.sideTab !== 'up-next') params.set('tab', route.sideTab);
  } else if (route.playerUiState === 'PLAYER_PAGE_OPEN') {
    if (route.sideTab === 'lyrics') path = '/now-playing/lyrics';
    else if (route.sideTab === 'arc') path = '/now-playing/arc';
    else if (route.sideTab === 'details') path = '/now-playing/details';
    else path = '/now-playing';
  } else if (route.artistSlug) {
    path = `/artist/${route.artistSlug}`;
  } else if (route.view === 'explore') {
    path = '/explore';
    if (route.chip && route.chip !== 'all') params.set('chip', route.chip);
  } else if (route.view === 'library') {
    path = '/library';
  } else if (route.view === 'search') {
    path = '/search';
    const trimmed = sanitizeQuery(route.query).trim();
    if (trimmed) params.set('q', trimmed);
  }

  if (route.panel === 'rea-lab' || route.panel === 'settings') {
    params.set('panel', route.panel);
  }

  const qs = params.toString();
  return qs ? `#${path}?${qs}` : `#${path}`;
}

/** Returns a descriptive browser tab title for the current route and active track. */
export function getRouteDocumentTitle(route: AppRoute, trackTitle?: string): string {
  if (route.playerUiState === 'FULLSCREEN' || route.playerUiState === 'PLAYER_PAGE_OPEN') {
    const suffix =
      route.sideTab === 'lyrics'
        ? 'Lyrics'
        : route.sideTab === 'arc'
          ? 'Arc'
          : route.sideTab === 'details'
            ? 'Details'
            : route.playerUiState === 'FULLSCREEN'
              ? 'Fullscreen'
              : 'Now Playing';
    return trackTitle ? `${trackTitle} · ${suffix} — VibeArc` : `${suffix} — VibeArc`;
  }
  if (route.artistSlug) {
    return trackTitle ? `${trackTitle} · Artist — VibeArc` : 'Artist — VibeArc';
  }
  if (route.view === 'explore') return 'Explore — VibeArc';
  if (route.view === 'library') return 'Library — VibeArc';
  if (route.view === 'search') {
    return route.query.trim()
      ? `Search "${route.query.trim()}" — VibeArc`
      : 'Search — VibeArc';
  }
  return 'VibeArc — Ambient Audio & AI Arc Studio';
}
