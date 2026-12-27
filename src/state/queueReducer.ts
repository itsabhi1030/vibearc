import type {
  ArcPlan,
  QueueActionLogEntry,
  QueueActionType,
  QueueItem,
  RepeatMode,
  SteeringChipId,
  Track,
} from '../types/music';

/** Maximum entries kept in the live REA Lab action log ring buffer. */
export const MAX_ACTION_LOG_ENTRIES = 80;

export interface QueueState {
  items: QueueItem[]; // Zone 1: primary queue (user-curated + promoted tracks)
  automixItems: QueueItem[]; // Zone 3: auto-play recommendation tail
  selectedItemIndex: number; // Always points to the currently playing slot in `items`
  activeChip: SteeringChipId;
  chipClickCount: number; // Rotates repeated clicks on the same chip smoothly
  autoplay: boolean;
  repeatMode: RepeatMode;
  isShuffled: boolean;
  lastArcPlan: ArcPlan | null;
  actionLog: QueueActionLogEntry[];
  contextLabel: string;
}

let uidCounter = 1;
export function makeQueueUid(prefix = 'q'): string {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter}`;
}

function makeLog(
  action: QueueActionType,
  summary: string,
  extra?: Partial<Pick<QueueActionLogEntry, 'insertPosition' | 'countDelta'>>,
): QueueActionLogEntry {
  const timestamp = new Date().toTimeString().slice(0, 8);
  return {
    id: makeQueueUid('log'),
    timestamp,
    action,
    summary,
    ...extra,
  };
}

function appendLog(
  prev: QueueActionLogEntry[],
  entry: QueueActionLogEntry,
): QueueActionLogEntry[] {
  return [entry, ...prev].slice(0, MAX_ACTION_LOG_ENTRIES);
}

/**
 * Scores and ranks catalog tracks for the selected steering chip while excluding
 * tracks already anchored in Zone 1 (`excludeTrackIds`).
 */
export function buildSteeredAutomix(
  catalog: Track[],
  chip: SteeringChipId,
  excludeTrackIds: Set<string>,
  seedOffset = 0,
): QueueItem[] {
  if (catalog.length === 0) return [];

  const scoreTrack = (t: Track): number => {
    switch (chip) {
      case 'all':
        return t.popularity * 0.55 + t.discovery * 0.45;
      case 'popular':
        return t.popularity;
      case 'discover':
        return t.discovery;
      case 'deep-cuts':
        return (1 - t.popularity) * 0.7 + t.discovery * 0.3;
      case 'chill':
        return (1 - t.energy) * 0.65 + (t.tags.includes('chill') ? 0.35 : 0);
      case 'focus':
        return (
          (t.isVocal ? 0 : 0.35) +
          (t.tags.includes('focus') ? 0.45 : 0) +
          (1 - Math.abs(t.energy - 0.5)) * 0.2
        );
      case 'energize':
        return t.energy * 0.65 + (t.tags.includes('energize') ? 0.35 : 0);
      case 'late-night':
        return (
          (t.tags.includes('late-night') ? 0.55 : 0) +
          (1 - t.valence) * 0.25 +
          (1 - t.energy) * 0.2
        );
      case 'instrumental':
        return t.isVocal ? -1 : 0.7 + t.discovery * 0.3;
      case 'vocal':
        return t.isVocal ? 0.7 + t.popularity * 0.3 : -1;
      case 'indie':
        return (t.tags.includes('indie') ? 0.75 : 0) + t.discovery * 0.25;
      case 'synth':
        return (t.tags.includes('synth') ? 0.75 : 0) + t.energy * 0.25;
    }
  };

  let pool = catalog.filter((t) => {
    if (excludeTrackIds.has(t.id)) return false;
    if (chip === 'instrumental') return !t.isVocal;
    if (chip === 'vocal') return t.isVocal;
    if (chip === 'all') return true;
    return t.tags.includes(chip) || scoreTrack(t) >= 0.55;
  });

  // Never leave Zone 3 empty if catalog has other unqueued tracks
  if (pool.length < 4) {
    pool = catalog.filter((t) => !excludeTrackIds.has(t.id));
  }

  pool.sort((a, b) => scoreTrack(b) - scoreTrack(a));

  const offset = pool.length > 0 ? Math.abs(seedOffset) % pool.length : 0;
  const rotated = [...pool.slice(offset), ...pool.slice(0, offset)];

  return rotated.slice(0, 12).map((track, idx) => ({
    uid: makeQueueUid('am'),
    trackId: track.id,
    source: 'automix',
    whyHere:
      chip === 'all'
        ? idx < 3
          ? 'Balanced match'
          : 'Auto-queue pick'
        : `Chip: ${chip.replace('-', ' ')} · ${Math.round(track.energy * 100)}% energy`,
  }));
}

/**
 * Creates the initial 3-zone queue state.
 * Note: "Now playing" is deliberately NOT stored on QueueItem.whyHere — the UI
 * derives it exclusively from `idx === selectedItemIndex` so it can never desync.
 */
export function createInitialQueueState(
  catalog: Track[],
  initialAutoplay = true,
  initialRepeat: RepeatMode = 'NONE',
): QueueState {
  const primaryTracks = catalog.slice(0, 6);
  const primaryItems: QueueItem[] = primaryTracks.map((t) => ({
    uid: makeQueueUid('p'),
    trackId: t.id,
    source: 'primary',
  }));
  const exclude = new Set(primaryTracks.map((t) => t.id));
  const automixItems = buildSteeredAutomix(catalog, 'all', exclude);

  return {
    items: primaryItems,
    automixItems,
    selectedItemIndex: 0,
    activeChip: 'all',
    chipClickCount: 0,
    autoplay: initialAutoplay,
    repeatMode: initialRepeat,
    isShuffled: false,
    lastArcPlan: null,
    contextLabel: 'VibeArc Session',
    actionLog: [
      makeLog(
        'PLAY_TRACK_NOW',
        `Bootstrapped 3-zone queue (${primaryItems.length} primary + 12 chips + ${automixItems.length} automix)`,
      ),
    ],
  };
}

export type QueueAction =
  | { type: 'PLAY_TRACK_NOW'; trackId: string; trackTitle: string; contextLabel?: string }
  | { type: 'QUEUE_PLAY_NEXT'; trackId: string; trackTitle: string }
  | { type: 'QUEUE_PLAY_LAST'; trackId: string; trackTitle: string }
  | { type: 'SHIFT_AUTOPLAY_ITEMS'; count?: number; catalogMap: Record<string, Track> }
  | { type: 'MOVE_ITEM'; fromIndex: number; toIndex: number; catalogMap: Record<string, Track> }
  | { type: 'REMOVE_ITEM'; index: number; catalogMap: Record<string, Track> }
  | { type: 'REMOVE_AUTOMIX_ITEM'; uid: string; catalogMap: Record<string, Track> }
  | { type: 'SHUFFLE' }
  | { type: 'SET_INDEX'; index: number; catalogMap: Record<string, Track> }
  | {
      type: 'SET_SELECTED_CHIP_INDEX';
      chip: SteeringChipId;
      catalog: Track[];
      mode?: 'automix' | 'future';
    }
  | { type: 'APPLY_VIBE_ARC'; plan: ArcPlan; mode?: 'replace-future' | 'automix' }
  | { type: 'SET_AUTOPLAY_ENABLED'; enabled: boolean }
  | { type: 'SET_REPEAT'; mode: RepeatMode }
  | { type: 'ADD_LOCAL_TRACK'; trackId: string; trackTitle: string; playNow: boolean }
  | { type: 'CLEAR_LOG' };

function fisherYates<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Computes updated `selectedItemIndex` when moving an item from `fromIndex` to `toIndex`.
 */
function adjustIndexAfterMove(current: number, fromIndex: number, toIndex: number): number {
  if (fromIndex === current) return toIndex;
  if (fromIndex < current && toIndex >= current) return current - 1;
  if (fromIndex > current && toIndex <= current) return current + 1;
  return current;
}

export function queueReducer(state: QueueState, action: QueueAction): QueueState {
  switch (action.type) {
    case 'PLAY_TRACK_NOW': {
      const existingIdx = state.items.findIndex((i) => i.trackId === action.trackId);
      if (existingIdx !== -1) {
        return {
          ...state,
          selectedItemIndex: existingIdx,
          automixItems: state.automixItems.filter((i) => i.trackId !== action.trackId),
          contextLabel: action.contextLabel ?? state.contextLabel,
          actionLog: appendLog(
            state.actionLog,
            makeLog('SET_INDEX', `Jumped to "${action.trackTitle}" at primary[${existingIdx}]`),
          ),
        };
      }
      const nextItem: QueueItem = {
        uid: makeQueueUid('p'),
        trackId: action.trackId,
        source: 'primary',
      };
      const items = [...state.items];
      const insertAt = items.length === 0 ? 0 : Math.min(items.length, state.selectedItemIndex + 1);
      items.splice(insertAt, 0, nextItem);
      const automixItems = state.automixItems.filter((i) => i.trackId !== action.trackId);
      return {
        ...state,
        items,
        automixItems,
        selectedItemIndex: insertAt,
        contextLabel: action.contextLabel ?? state.contextLabel,
        actionLog: appendLog(
          state.actionLog,
          makeLog(
            'PLAY_TRACK_NOW',
            `Started "${action.trackTitle}" (inserted at index ${insertAt})`,
            { insertPosition: 'INSERT_AFTER_CURRENT_VIDEO' },
          ),
        ),
      };
    }

    case 'QUEUE_PLAY_NEXT': {
      // Mirrors INSERT_AFTER_CURRENT_VIDEO while keeping trackIds deduplicated across zones.
      const currentItem = state.items[state.selectedItemIndex];
      if (currentItem?.trackId === action.trackId) {
        return {
          ...state,
          actionLog: appendLog(
            state.actionLog,
            makeLog(
              'QUEUE_PLAY_NEXT',
              `"${action.trackTitle}" is already playing (no duplicate added)`,
              { insertPosition: 'INSERT_AFTER_CURRENT_VIDEO' },
            ),
          ),
        };
      }

      const automixItems = state.automixItems.filter((i) => i.trackId !== action.trackId);
      const existingIdx = state.items.findIndex((i) => i.trackId === action.trackId);

      if (existingIdx !== -1) {
        const items = [...state.items];
        const [existing] = items.splice(existingIdx, 1);
        const nextSelected =
          existingIdx < state.selectedItemIndex
            ? state.selectedItemIndex - 1
            : state.selectedItemIndex;
        const targetIdx = Math.min(items.length, nextSelected + 1);
        items.splice(targetIdx, 0, { ...existing, whyHere: 'Play next' });
        return {
          ...state,
          items,
          automixItems,
          selectedItemIndex: nextSelected,
          actionLog: appendLog(
            state.actionLog,
            makeLog(
              'QUEUE_PLAY_NEXT',
              `Moved "${action.trackTitle}" right after current track (slot ${targetIdx + 1})`,
              { insertPosition: 'INSERT_AFTER_CURRENT_VIDEO' },
            ),
          ),
        };
      }

      const insertIdx =
        state.items.length === 0 ? 0 : Math.min(state.items.length, state.selectedItemIndex + 1);
      const newItem: QueueItem = {
        uid: makeQueueUid('p'),
        trackId: action.trackId,
        source: 'primary',
        whyHere: 'Play next',
      };
      const items = [...state.items];
      items.splice(insertIdx, 0, newItem);
      return {
        ...state,
        items,
        automixItems,
        actionLog: appendLog(
          state.actionLog,
          makeLog('QUEUE_PLAY_NEXT', `Queued "${action.trackTitle}" right after current track`, {
            insertPosition: 'INSERT_AFTER_CURRENT_VIDEO',
            countDelta: '+1 primary',
          }),
        ),
      };
    }

    case 'QUEUE_PLAY_LAST': {
      // Mirrors INSERT_AT_END while keeping trackIds deduplicated across zones.
      const currentItem = state.items[state.selectedItemIndex];
      if (currentItem?.trackId === action.trackId) {
        return {
          ...state,
          actionLog: appendLog(
            state.actionLog,
            makeLog(
              'QUEUE_PLAY_LAST',
              `"${action.trackTitle}" is already playing (no duplicate added)`,
              { insertPosition: 'INSERT_AT_END' },
            ),
          ),
        };
      }

      const automixItems = state.automixItems.filter((i) => i.trackId !== action.trackId);
      const existingIdx = state.items.findIndex((i) => i.trackId === action.trackId);
      if (existingIdx !== -1) {
        const items = [...state.items];
        const [existing] = items.splice(existingIdx, 1);
        const nextSelected =
          existingIdx < state.selectedItemIndex
            ? state.selectedItemIndex - 1
            : state.selectedItemIndex;
        items.push({ ...existing, whyHere: 'Added to queue' });
        return {
          ...state,
          items,
          automixItems,
          selectedItemIndex: nextSelected,
          actionLog: appendLog(
            state.actionLog,
            makeLog('QUEUE_PLAY_LAST', `Moved "${action.trackTitle}" to end of primary queue`, {
              insertPosition: 'INSERT_AT_END',
            }),
          ),
        };
      }

      const newItem: QueueItem = {
        uid: makeQueueUid('p'),
        trackId: action.trackId,
        source: 'primary',
        whyHere: 'Added to queue',
      };
      return {
        ...state,
        items: [...state.items, newItem],
        automixItems,
        actionLog: appendLog(
          state.actionLog,
          makeLog('QUEUE_PLAY_LAST', `Appended "${action.trackTitle}" to end of primary queue`, {
            insertPosition: 'INSERT_AT_END',
            countDelta: '+1 primary',
          }),
        ),
      };
    }

    case 'SHIFT_AUTOPLAY_ITEMS': {
      const rawCount = action.count ?? 1;
      const count = Number.isFinite(rawCount) ? Math.max(1, Math.floor(rawCount)) : 1;
      if (state.automixItems.length === 0) return state;
      const existingIds = new Set(state.items.map((i) => i.trackId));
      const promoted = state.automixItems
        .slice(0, count)
        .filter((it) => !existingIds.has(it.trackId))
        .map((it) => ({
          ...it,
          source: 'primary' as const,
        }));
      const remaining = state.automixItems.slice(count);
      if (promoted.length === 0) {
        return {
          ...state,
          automixItems: remaining,
        };
      }
      const firstTitle = action.catalogMap[promoted[0].trackId]?.title ?? promoted[0].trackId;
      return {
        ...state,
        items: [...state.items, ...promoted],
        automixItems: remaining,
        actionLog: appendLog(
          state.actionLog,
          makeLog(
            'SHIFT_AUTOPLAY_ITEMS',
            `Promoted ${promoted.length} automix track(s) ("${firstTitle}") → primary queue`,
            { countDelta: `+${promoted.length} primary / -${count} automix` },
          ),
        ),
      };
    }

    case 'MOVE_ITEM': {
      const { fromIndex, toIndex } = action;
      if (
        !Number.isInteger(fromIndex) ||
        !Number.isInteger(toIndex) ||
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= state.items.length ||
        toIndex >= state.items.length
      ) {
        return state;
      }
      const items = [...state.items];
      const [moved] = items.splice(fromIndex, 1);
      items.splice(toIndex, 0, moved);

      const nextSelected = adjustIndexAfterMove(state.selectedItemIndex, fromIndex, toIndex);
      const title = action.catalogMap[moved.trackId]?.title ?? moved.trackId;
      return {
        ...state,
        items,
        selectedItemIndex: nextSelected,
        actionLog: appendLog(
          state.actionLog,
          makeLog('MOVE_ITEM', `Reordered "${title}": slot ${fromIndex + 1} → ${toIndex + 1}`),
        ),
      };
    }

    case 'REMOVE_ITEM': {
      if (
        state.items.length <= 1 ||
        !Number.isInteger(action.index) ||
        action.index < 0 ||
        action.index >= state.items.length
      ) {
        return state;
      }
      const removed = state.items[action.index];
      const items = state.items.filter((_, idx) => idx !== action.index);
      let nextSelected = state.selectedItemIndex;
      if (action.index < state.selectedItemIndex) {
        nextSelected -= 1;
      } else if (action.index === state.selectedItemIndex) {
        nextSelected = Math.min(nextSelected, items.length - 1);
      }
      const title = action.catalogMap[removed.trackId]?.title ?? removed.trackId;
      return {
        ...state,
        items,
        selectedItemIndex: Math.max(0, nextSelected),
        actionLog: appendLog(
          state.actionLog,
          makeLog('REMOVE_ITEM', `Removed "${title}" from primary queue`, {
            countDelta: '-1 primary',
          }),
        ),
      };
    }

    case 'REMOVE_AUTOMIX_ITEM': {
      const removed = state.automixItems.find((i) => i.uid === action.uid);
      if (!removed) return state;
      const title = action.catalogMap[removed.trackId]?.title ?? removed.trackId;
      return {
        ...state,
        automixItems: state.automixItems.filter((i) => i.uid !== action.uid),
        actionLog: appendLog(
          state.actionLog,
          makeLog('REMOVE_AUTOMIX_ITEM', `Dismissed "${title}" from automix tail`, {
            countDelta: '-1 automix',
          }),
        ),
      };
    }

    case 'SHUFFLE': {
      // Exact SHUFFLE invariant: pin current track at index 0, Fisher-Yates shuffle the rest.
      if (state.items.length <= 1) return state;
      const safeIdx = Math.max(0, Math.min(state.items.length - 1, state.selectedItemIndex));
      const current = state.items[safeIdx];
      const rest = state.items.filter((_, idx) => idx !== safeIdx);
      const shuffled = [current, ...fisherYates(rest)];
      return {
        ...state,
        items: shuffled,
        selectedItemIndex: 0,
        isShuffled: true,
        actionLog: appendLog(
          state.actionLog,
          makeLog(
            'SHUFFLE',
            `Pinned current track at index 0 & Fisher-Yates shuffled ${rest.length} upcoming items`,
          ),
        ),
      };
    }

    case 'SET_INDEX': {
      if (state.items.length === 0 || !Number.isFinite(action.index)) return state;
      const clamped = Math.max(0, Math.min(state.items.length - 1, Math.floor(action.index)));
      const track = action.catalogMap[state.items[clamped]?.trackId ?? ''];
      return {
        ...state,
        selectedItemIndex: clamped,
        actionLog: appendLog(
          state.actionLog,
          makeLog('SET_INDEX', `Active track → "${track?.title ?? clamped}" (slot ${clamped + 1})`),
        ),
      };
    }

    case 'SET_SELECTED_CHIP_INDEX': {
      const sameChip = state.activeChip === action.chip;
      const nextCount = sameChip ? state.chipClickCount + 1 : 0;
      const kept = state.items.slice(0, state.selectedItemIndex + 1);
      const excludeIds = new Set(
        (action.mode === 'future' ? kept : state.items).map((i) => i.trackId),
      );
      const newAutomix = buildSteeredAutomix(action.catalog, action.chip, excludeIds, nextCount);

      if (action.mode === 'future') {
        const nextPrimaryFuture = newAutomix.slice(0, 5).map((item) => ({
          ...item,
          uid: makeQueueUid('p'),
          source: 'primary' as const,
        }));
        const remainingAutomix = newAutomix.slice(5);
        return {
          ...state,
          activeChip: action.chip,
          chipClickCount: nextCount,
          items: [...kept, ...nextPrimaryFuture],
          automixItems: remainingAutomix,
          actionLog: appendLog(
            state.actionLog,
            makeLog(
              'UPDATE_ITEMS',
              `Chip "${action.chip}" steered future queue (${nextPrimaryFuture.length} primary + ${remainingAutomix.length} automix)`,
            ),
          ),
        };
      }

      return {
        ...state,
        activeChip: action.chip,
        chipClickCount: nextCount,
        automixItems: newAutomix,
        actionLog: appendLog(
          state.actionLog,
          makeLog(
            'REPLACE_AUTOMIX_ITEMS',
            `Chip "${action.chip}" replaced automix tail (${newAutomix.length} tracks; current & primary intact)`,
          ),
        ),
      };
    }

    case 'APPLY_VIBE_ARC': {
      const { plan } = action;
      const safeIdx = Math.max(0, Math.min(state.items.length - 1, state.selectedItemIndex));
      const kept = state.items.length > 0 ? state.items.slice(0, safeIdx + 1) : [];
      const keptIds = new Set(kept.map((i) => i.trackId));
      const seen = new Set(keptIds);

      const arcItems: QueueItem[] = [];
      for (const pt of plan.points) {
        if (!pt.trackId || seen.has(pt.trackId)) continue;
        seen.add(pt.trackId);
        arcItems.push({
          uid: makeQueueUid('arc'),
          trackId: pt.trackId,
          source: 'primary',
          whyHere: pt.reason,
          targetEnergy: pt.targetEnergy,
          stageLabel: pt.stageLabel,
        });
      }

      // Guard: never wipe upcoming queue if a plan yielded 0 eligible unique tracks
      if (arcItems.length === 0) {
        return {
          ...state,
          lastArcPlan: plan,
          actionLog: appendLog(
            state.actionLog,
            makeLog('APPLY_VIBE_ARC', 'Skipped queue rewrite: no eligible unique tracks in plan'),
          ),
        };
      }

      const remainingAutomix = state.automixItems.filter((i) => !seen.has(i.trackId));
      return {
        ...state,
        items: [...kept, ...arcItems],
        automixItems: remainingAutomix,
        selectedItemIndex: kept.length > 0 ? safeIdx : 0,
        lastArcPlan: plan,
        contextLabel: `Arc: ${plan.shape.toUpperCase()}`,
        actionLog: appendLog(
          state.actionLog,
          makeLog(
            'APPLY_VIBE_ARC',
            `Re-steered ${arcItems.length} upcoming tracks (${plan.engine.toUpperCase()}, ${plan.shape} curve) without interrupting current track`,
            { countDelta: `${arcItems.length} arc slots` },
          ),
        ),
      };
    }

    case 'SET_AUTOPLAY_ENABLED':
      return {
        ...state,
        autoplay: action.enabled,
        actionLog: appendLog(
          state.actionLog,
          makeLog('SET_AUTOPLAY_ENABLED', `Auto-play ${action.enabled ? 'enabled' : 'paused'}`),
        ),
      };

    case 'SET_REPEAT':
      return {
        ...state,
        repeatMode: action.mode,
        actionLog: appendLog(
          state.actionLog,
          makeLog('SET_REPEAT', `Repeat mode → ${action.mode}`),
        ),
      };

    case 'ADD_LOCAL_TRACK': {
      const existingIdx = state.items.findIndex((i) => i.trackId === action.trackId);
      if (existingIdx !== -1) {
        return action.playNow
          ? { ...state, selectedItemIndex: existingIdx }
          : state;
      }
      const newItem: QueueItem = {
        uid: makeQueueUid('loc'),
        trackId: action.trackId,
        source: 'local',
        whyHere: 'Local file',
      };
      if (action.playNow) {
        const items = [...state.items];
        const insertAt = items.length === 0 ? 0 : Math.min(items.length, state.selectedItemIndex + 1);
        items.splice(insertAt, 0, newItem);
        return {
          ...state,
          items,
          selectedItemIndex: insertAt,
          actionLog: appendLog(
            state.actionLog,
            makeLog('ADD_LOCAL_TRACK', `Imported & playing local file "${action.trackTitle}"`),
          ),
        };
      }
      return {
        ...state,
        items: [...state.items, newItem],
        actionLog: appendLog(
          state.actionLog,
          makeLog('ADD_LOCAL_TRACK', `Imported local file "${action.trackTitle}" to queue`, {
            insertPosition: 'INSERT_AT_END',
          }),
        ),
      };
    }

    case 'CLEAR_LOG':
      return {
        ...state,
        actionLog: [],
      };
  }
}
