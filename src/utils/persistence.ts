import type { PersistedPrefs, RepeatMode } from '../types/music';

const STORAGE_KEY = 'vibearc_prefs_v1';
const SAFE_MODEL_RE = /^[a-zA-Z0-9._-]+$/;

/** Default preferences persisted in browser localStorage. */
export const DEFAULT_PREFS: PersistedPrefs = {
  volume: 0.72,
  playback_rate: 1,
  autoplay: true,
  repeat: 'NONE',
  sidebar_collapsed: false,
  liked_track_ids: ['neon-drift', 'glass-rain', 'midnight-bus'],
  gemini: {
    enabled: false,
    apiKey: '',
    model: 'gemini-2.5-flash',
  },
};

export function sanitizeModelName(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_PREFS.gemini.model;
  const trimmed = raw.trim();
  return trimmed && SAFE_MODEL_RE.test(trimmed) ? trimmed : DEFAULT_PREFS.gemini.model;
}

/**
 * Reads and validates persisted preferences defensively so corrupted JSON,
 * wrong types, incognito SecurityError, or non-browser environments never crash boot.
 */
export function loadPrefs(): PersistedPrefs {
  if (typeof window === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return DEFAULT_PREFS;
    }
    const obj = parsed as Partial<PersistedPrefs>;
    const validRepeat: RepeatMode =
      obj.repeat === 'ALL' || obj.repeat === 'ONE' ? obj.repeat : 'NONE';
    const liked = Array.isArray(obj.liked_track_ids)
      ? [
          ...new Set(
            obj.liked_track_ids.filter(
              (x): x is string => typeof x === 'string' && x.length > 0,
            ),
          ),
        ].slice(0, 500)
      : DEFAULT_PREFS.liked_track_ids;
    const rawGemini =
      obj.gemini && typeof obj.gemini === 'object' && !Array.isArray(obj.gemini)
        ? obj.gemini
        : undefined;

    return {
      volume:
        typeof obj.volume === 'number' && Number.isFinite(obj.volume)
          ? Math.min(1, Math.max(0, obj.volume))
          : DEFAULT_PREFS.volume,
      playback_rate:
        typeof obj.playback_rate === 'number' &&
        Number.isFinite(obj.playback_rate) &&
        obj.playback_rate >= 0.5 &&
        obj.playback_rate <= 2
          ? obj.playback_rate
          : DEFAULT_PREFS.playback_rate,
      autoplay:
        typeof obj.autoplay === 'boolean' ? obj.autoplay : DEFAULT_PREFS.autoplay,
      repeat: validRepeat,
      sidebar_collapsed:
        typeof obj.sidebar_collapsed === 'boolean'
          ? obj.sidebar_collapsed
          : DEFAULT_PREFS.sidebar_collapsed,
      liked_track_ids: liked,
      gemini: {
        enabled: Boolean(rawGemini?.enabled),
        apiKey: typeof rawGemini?.apiKey === 'string' ? rawGemini.apiKey : '',
        model: sanitizeModelName(rawGemini?.model),
      },
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePrefs(prefs: PersistedPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / privacy mode errors gracefully.
  }
}
