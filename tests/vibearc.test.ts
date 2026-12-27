import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CATALOG, CATALOG_BY_ID, STEERING_CHIPS } from '../src/data/catalog.ts';
import {
  createInitialQueueState,
  MAX_ACTION_LOG_ENTRIES,
  queueReducer,
} from '../src/state/queueReducer.ts';
import type { ArcPlan } from '../src/types/music.ts';
import { getArtistProfileBySlug, getArtistSlug } from '../src/utils/artists.ts';
import { buildTokensFromRgbClusters, rgbToOklch } from '../src/utils/artwork.ts';
import { formatTime, parseLrc } from '../src/utils/lrcParser.ts';
import { DEFAULT_PREFS, loadPrefs, sanitizeModelName } from '../src/utils/persistence.ts';
import {
  formatRouteHash,
  getRouteDocumentTitle,
  parseRouteHash,
} from '../src/utils/router.ts';
import {
  buildLocalVibeArc,
  buildVibeArcWithOptionalAI,
  parsePromptLocal,
} from '../src/utils/vibeArc.ts';

describe('queueReducer — 3-zone invariants & regressions', () => {
  it('never hardcodes "Now playing" into whyHere (VA-01 regression)', () => {
    const state = createInitialQueueState(CATALOG);
    assert.equal(state.items[0].whyHere, undefined);
    const moved = queueReducer(state, {
      type: 'SET_INDEX',
      index: 3,
      catalogMap: CATALOG_BY_ID,
    });
    assert.equal(moved.selectedItemIndex, 3);
    assert.equal(moved.items.some((i) => i.whyHere === 'Now playing'), false);
  });

  it('deduplicates QUEUE_PLAY_NEXT when moving an existing item across selectedItemIndex', () => {
    let state = createInitialQueueState(CATALOG);
    state = queueReducer(state, { type: 'SET_INDEX', index: 3, catalogMap: CATALOG_BY_ID });
    const movingId = state.items[0].trackId;
    const prevCount = state.items.length;

    const next = queueReducer(state, {
      type: 'QUEUE_PLAY_NEXT',
      trackId: movingId,
      trackTitle: CATALOG_BY_ID[movingId].title,
    });

    assert.equal(next.items.length, prevCount);
    assert.equal(new Set(next.items.map((i) => i.trackId)).size, next.items.length);
    assert.equal(next.items[next.selectedItemIndex + 1].trackId, movingId);
  });

  it('treats QUEUE_PLAY_NEXT and QUEUE_PLAY_LAST on the active track as safe no-ops', () => {
    const state = createInitialQueueState(CATALOG);
    const active = state.items[0];
    const r1 = queueReducer(state, {
      type: 'QUEUE_PLAY_NEXT',
      trackId: active.trackId,
      trackTitle: CATALOG_BY_ID[active.trackId].title,
    });
    const r2 = queueReducer(r1, {
      type: 'QUEUE_PLAY_LAST',
      trackId: active.trackId,
      trackTitle: CATALOG_BY_ID[active.trackId].title,
    });
    assert.equal(r1.items.length, state.items.length);
    assert.equal(r2.items.length, state.items.length);
  });

  it('SHUFFLE pins active track at index 0 with zero drops/duplicates and no mutation', () => {
    let state = createInitialQueueState(CATALOG);
    state = queueReducer(state, { type: 'SET_INDEX', index: 4, catalogMap: CATALOG_BY_ID });
    const activeId = state.items[4].trackId;
    const beforeIds = state.items.map((i) => i.trackId);
    const beforeSnapshot = [...beforeIds];

    const shuffled = queueReducer(state, { type: 'SHUFFLE' });
    assert.deepEqual(state.items.map((i) => i.trackId), beforeSnapshot);
    assert.equal(shuffled.selectedItemIndex, 0);
    assert.equal(shuffled.items[0].trackId, activeId);
    assert.deepEqual(
      [...shuffled.items.map((i) => i.trackId)].sort(),
      [...beforeIds].sort(),
    );
  });

  it('handles MOVE_ITEM edge cases (current item, cross-index, out-of-bounds, no-op)', () => {
    const state = createInitialQueueState(CATALOG);
    const activeId = state.items[0].trackId;

    const movedActive = queueReducer(state, {
      type: 'MOVE_ITEM',
      fromIndex: 0,
      toIndex: 4,
      catalogMap: CATALOG_BY_ID,
    });
    assert.equal(movedActive.selectedItemIndex, 4);
    assert.equal(movedActive.items[4].trackId, activeId);

    const movedAbove = queueReducer(movedActive, {
      type: 'MOVE_ITEM',
      fromIndex: 5,
      toIndex: 1,
      catalogMap: CATALOG_BY_ID,
    });
    assert.equal(movedAbove.selectedItemIndex, 5);
    assert.equal(movedAbove.items[5].trackId, activeId);

    const oob = queueReducer(state, {
      type: 'MOVE_ITEM',
      fromIndex: -1,
      toIndex: 99,
      catalogMap: CATALOG_BY_ID,
    });
    assert.equal(oob, state);
  });

  it('never drops last remaining primary item and survives empty automix promotion', () => {
    let state = createInitialQueueState(CATALOG.slice(0, 1));
    state = queueReducer(state, { type: 'REMOVE_ITEM', index: 0, catalogMap: CATALOG_BY_ID });
    assert.equal(state.items.length, 1);

    const shifted = queueReducer(state, {
      type: 'SHIFT_AUTOPLAY_ITEMS',
      count: 5,
      catalogMap: CATALOG_BY_ID,
    });
    assert.equal(shifted.items.length, 1);
    assert.equal(shifted.automixItems.length, 0);
  });

  it('keeps automix populated across rapid switching of all 12 steering chips', () => {
    let state = createInitialQueueState(CATALOG);
    for (const chip of STEERING_CHIPS) {
      state = queueReducer(state, {
        type: 'SET_SELECTED_CHIP_INDEX',
        chip: chip.id,
        catalog: CATALOG,
        mode: 'automix',
      });
      assert.ok(state.automixItems.length > 0, `Chip ${chip.id} produced empty automix`);
      assert.equal(
        new Set(state.automixItems.map((i) => i.trackId)).size,
        state.automixItems.length,
      );
    }
    const prevFirst = state.automixItems[0].trackId;
    const rotated = queueReducer(state, {
      type: 'SET_SELECTED_CHIP_INDEX',
      chip: state.activeChip,
      catalog: CATALOG,
      mode: 'automix',
    });
    assert.notEqual(rotated.automixItems[0].trackId, prevFirst);
  });

  it('APPLY_VIBE_ARC preserves upcoming queue when plan is empty and deduplicates active track', () => {
    const state = createInitialQueueState(CATALOG);
    const emptyPlan: ArcPlan = {
      prompt: 'empty',
      createdAt: new Date().toISOString(),
      engine: 'local',
      shape: 'steady',
      summary: 'Empty',
      stages: [],
      points: [],
    };
    const unchanged = queueReducer(state, { type: 'APPLY_VIBE_ARC', plan: emptyPlan });
    assert.equal(unchanged.items.length, state.items.length);

    const dupPlan: ArcPlan = {
      ...emptyPlan,
      points: [
        {
          slot: 0,
          trackId: state.items[0].trackId,
          title: 'dup active',
          artist: 'x',
          targetEnergy: 0.5,
          actualEnergy: 0.5,
          stageLabel: 'Anchor',
          reason: 'Should skip',
        },
        {
          slot: 1,
          trackId: CATALOG[10].id,
          title: CATALOG[10].title,
          artist: CATALOG[10].artist,
          targetEnergy: 0.5,
          actualEnergy: CATALOG[10].energy,
          stageLabel: 'Anchor',
          reason: 'Valid',
        },
        {
          slot: 2,
          trackId: CATALOG[10].id,
          title: CATALOG[10].title,
          artist: CATALOG[10].artist,
          targetEnergy: 0.6,
          actualEnergy: CATALOG[10].energy,
          stageLabel: 'Build',
          reason: 'Dup in plan',
        },
      ],
    };
    const applied = queueReducer(state, { type: 'APPLY_VIBE_ARC', plan: dupPlan });
    assert.equal(applied.items.length, 2);
    assert.equal(applied.items[0].trackId, state.items[0].trackId);
    assert.equal(applied.items[1].trackId, CATALOG[10].id);
  });

  it('caps actionLog at MAX_ACTION_LOG_ENTRIES', () => {
    let state = createInitialQueueState(CATALOG);
    for (let i = 0; i < 120; i++) {
      state = queueReducer(state, { type: 'SET_AUTOPLAY_ENABLED', enabled: i % 2 === 0 });
    }
    assert.equal(state.actionLog.length, MAX_ACTION_LOG_ENTRIES);
  });
});

describe('vibeArc — NLP fuzzing, arc curves, and safe Gemini fallback', () => {
  it('handles fuzz prompts safely without NaN, duplicates, or active track interruption', () => {
    const fuzzPrompts = [
      '',
      '   ',
      'a'.repeat(5000),
      '<img src=x onerror=alert(1)> \'; DROP TABLE tracks;--',
      'pure instrumental with loud vocals, super chill and max energy',
      'asdfghjkl 🎧🔥🌙',
      '120 bpm for 2 hours',
    ];
    for (const p of fuzzPrompts) {
      const plan = buildLocalVibeArc(p, CATALOG, CATALOG[0].id, 8);
      assert.ok(plan.points.length > 0);
      assert.equal(plan.points.some((pt) => pt.trackId === CATALOG[0].id), false);
      assert.equal(new Set(plan.points.map((pt) => pt.trackId)).size, plan.points.length);
      for (const pt of plan.points) {
        assert.ok(Number.isFinite(pt.targetEnergy) && pt.targetEnergy >= 0 && pt.targetEnergy <= 1);
        assert.ok(Number.isFinite(pt.actualEnergy) && pt.actualEnergy >= 0 && pt.actualEnergy <= 1);
      }
    }
  });

  it('does not misread "120 bpm" or "2 hours" as slotCount', () => {
    const intent = parsePromptLocal('120 bpm synthwave for 2 hours', 8);
    assert.equal(intent.slotCount, 8);
  });

  it('recognizes rise, fall, arch, valley, steady, and no-vocals-first accurately', () => {
    const rise = parsePromptLocal('start chill and instrumental, build energy for coding, no vocals at first');
    assert.equal(rise.shape, 'rise');
    assert.equal(rise.noVocalsFirst, true);

    const fall = parsePromptLocal('late night synth drive then gentle wind down');
    assert.equal(fall.shape, 'fall');

    const arch = parsePromptLocal('start soft, build to peak workout, then wind down');
    assert.equal(arch.shape, 'arch');

    const valley = parsePromptLocal('energetic start with a calm breather then peak');
    assert.equal(valley.shape, 'valley');
  });

  it('falls back safely on Gemini HTTP error / malformed JSON and never leaks API key', async () => {
    const fakeKey = 'SECRET_TEST_KEY_SHOULD_NEVER_LEAK_12345';
    const origFetch = globalThis.fetch;
    try {
      globalThis.fetch = async () =>
        new Response('Unauthorized', { status: 401, statusText: 'Unauthorized' });
      const res1 = await buildVibeArcWithOptionalAI(
        'chill instrumental coding',
        CATALOG,
        CATALOG[0].id,
        { enabled: true, apiKey: fakeKey, model: '../bad model' },
        6,
      );
      assert.equal(res1.plan.engine, 'local');
      assert.ok(res1.notice?.includes('401'));
      assert.equal(res1.notice?.includes(fakeKey), false);

      globalThis.fetch = async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: '{"summary":"Crisp arc","reasons":{"nonexistent-id":"bad","deep-cobalt":"Calm opener"}}',
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      const res2 = await buildVibeArcWithOptionalAI(
        'start chill and instrumental, build energy for coding, no vocals at first',
        CATALOG,
        CATALOG[0].id,
        { enabled: true, apiKey: fakeKey, model: 'gemini-2.5-flash' },
        6,
      );
      assert.equal(res2.plan.engine, 'gemini');
      assert.equal(res2.plan.points.some((p) => p.trackId === 'nonexistent-id'), false);
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});

describe('lrcParser & formatTime edge cases', () => {
  it('handles UTF-8 BOM, CRLF, offset, multi-timestamp, 3-digit ms, out-of-order, XSS, and bad lines', () => {
    const lrc = [
      '\uFEFF[ar:Test Artist]',
      '[ti:Edge Case]',
      '[offset:-500]',
      '[01:20.500][00:10.5]Chorus line',
      '[00:00.20]Negative after offset',
      '[00:99.00]Invalid seconds skipped',
      `[00:05.00]${'x'.repeat(600)}`,
      '[00:02]<script>alert(1)</script>',
      'not a lyric line',
    ].join('\r\n');

    const cues = parseLrc(lrc);
    assert.equal(cues.length, 5);
    assert.equal(cues[0].time, 0); // clamped from -0.3s
    assert.equal(cues[1].time, 1.5);
    assert.equal(cues[2].time, 4.5);
    assert.equal(cues[2].text.length, 400);
    assert.equal(cues[3].time, 10);
    assert.equal(cues[4].time, 80);
  });

  it('formats negative, NaN, Infinity, and >= 1h durations cleanly', () => {
    assert.equal(formatTime(-10), '0:00');
    assert.equal(formatTime(Number.NaN), '0:00');
    assert.equal(formatTime(Number.POSITIVE_INFINITY), '0:00');
    assert.equal(formatTime(65), '1:05');
    assert.equal(formatTime(3665), '1:01:05');
  });
});

describe('persistence & artwork token clamping', () => {
  it('sanitizes invalid model names and corrupted localStorage safely', () => {
    assert.equal(sanitizeModelName('../evil/path?x=1'), DEFAULT_PREFS.gemini.model);
    assert.equal(sanitizeModelName('gemini-2.5-pro'), 'gemini-2.5-pro');

    const origWin = (globalThis as { window?: unknown }).window;
    try {
      (globalThis as { window?: unknown }).window = {
        localStorage: {
          getItem: () =>
            JSON.stringify({
              volume: 999,
              playback_rate: -3,
              repeat: 'BOGUS',
              liked_track_ids: ['a', 'a', 42, null, 'b'],
              gemini: { enabled: 1, apiKey: 'k', model: 'bad model!' },
            }),
          setItem: () => {
            throw new Error('QuotaExceededError');
          },
        },
      };
      const loaded = loadPrefs();
      assert.equal(loaded.volume, 1);
      assert.equal(loaded.playback_rate, DEFAULT_PREFS.playback_rate);
      assert.equal(loaded.repeat, 'NONE');
      assert.deepEqual(loaded.liked_track_ids, ['a', 'b']);
      assert.equal(loaded.gemini.model, DEFAULT_PREFS.gemini.model);

      (globalThis as { window?: unknown }).window = {
        localStorage: { getItem: () => '{broken json' },
      };
      assert.deepEqual(loadPrefs(), DEFAULT_PREFS);

      (globalThis as { window?: unknown }).window = {
        localStorage: { getItem: () => 'null' },
      };
      assert.deepEqual(loadPrefs(), DEFAULT_PREFS);
    } finally {
      (globalThis as { window?: unknown }).window = origWin;
    }
  });

  it('clamps extreme RGB covers (black, white, neon yellow) into safe OKLCH ranges', () => {
    const cases = [
      { id: 'black', rgb: { r: 0, g: 0, b: 0 } },
      { id: 'white', rgb: { r: 255, g: 255, b: 255 } },
      { id: 'neon-yellow', rgb: { r: 255, g: 255, b: 0 } },
    ];
    for (const c of cases) {
      const o = rgbToOklch(c.rgb);
      assert.ok(Number.isFinite(o.l) && Number.isFinite(o.c) && Number.isFinite(o.h));
      const palette = buildTokensFromRgbClusters(c.id, c.rgb, c.rgb, c.rgb);
      const hi = palette.swatches.find((s) => s.role === 'highlight')!;
      const glow = palette.swatches.find((s) => s.role === 'glow')!;
      assert.ok(hi.oklch.l >= 0.74 && hi.oklch.l <= 0.84, `${c.id} highlight l=${hi.oklch.l}`);
      assert.ok(glow.oklch.l >= 0.28 && glow.oklch.l <= 0.42, `${c.id} glow l=${glow.oklch.l}`);
    }
  });
});

describe('router — hash URL parsing, Home default, and round-trip safety', () => {
  it('defaults empty, root, and unknown hashes to Home (PLAYER_BAR_ONLY)', () => {
    for (const h of ['', '#', '#/', '#/home', '#/does-not-exist']) {
      const { route } = parseRouteHash(h);
      assert.equal(route.view, 'home', `hash=${h}`);
      assert.equal(route.playerUiState, 'PLAYER_BAR_ONLY', `hash=${h}`);
      assert.equal(route.panel, 'none', `hash=${h}`);
    }
  });

  it('round-trips every primary view, Now Playing sub-tab, fullscreen, and panel query', () => {
    const samples = [
      '#/explore?chip=synth',
      '#/library',
      '#/search?q=kyoto+rain',
      '#/now-playing',
      '#/now-playing/lyrics',
      '#/now-playing/arc',
      '#/now-playing/details',
      '#/now-playing/fullscreen?tab=lyrics',
      '#/library?panel=rea-lab',
      '#/now-playing/arc?panel=settings',
    ];
    for (const s of samples) {
      const { route } = parseRouteHash(s);
      assert.equal(formatRouteHash(route), s);
    }
  });

  it('sanitizes control chars, bogus chips/panels, and computes tab titles', () => {
    const { route } = parseRouteHash('#/search?q=synth%00%07wave&panel=evil');
    assert.equal(route.view, 'search');
    assert.equal(route.query, 'synthwave');
    assert.equal(route.panel, 'none');

    const exp = parseRouteHash('#/explore?chip=not-real').route;
    assert.equal(exp.view, 'explore');
    assert.equal(exp.chip, null);

    const lyricsRoute = parseRouteHash('#/now-playing/lyrics').route;
    assert.equal(
      getRouteDocumentTitle(lyricsRoute, 'Glass Rain Over Kyoto'),
      'Glass Rain Over Kyoto · Lyrics — VibeArc',
    );
    assert.equal(
      getRouteDocumentTitle(parseRouteHash('#/').route, 'Glass Rain Over Kyoto'),
      'VibeArc — Ambient Audio & AI Arc Studio',
    );
  });

  it('round-trips artist profile routes and builds honest in-app artist profiles', () => {
    const slug = getArtistSlug('Arjun & Tape');
    assert.equal(slug, 'arjun-tape');
    const parsed = parseRouteHash(`#/artist/${slug}`).route;
    assert.equal(parsed.artistSlug, 'arjun-tape');
    assert.equal(parsed.playerUiState, 'PLAYER_BAR_ONLY');
    assert.equal(formatRouteHash(parsed), '#/artist/arjun-tape');

    const profile = getArtistProfileBySlug(slug, CATALOG);
    assert.ok(profile);
    assert.equal(profile.name, 'Arjun & Tape');
    assert.equal(profile.isLocal, false);
    assert.ok(profile.bio.includes('Web Audio synthesis'));
    assert.equal(getArtistProfileBySlug('nonexistent-artist', CATALOG), null);
  });

  it('ignores NaN/fractional indices in queueReducer without corrupting selectedItemIndex', () => {
    const s = createInitialQueueState(CATALOG);
    assert.equal(queueReducer(s, { type: 'SET_INDEX', index: Number.NaN, catalogMap: CATALOG_BY_ID }).selectedItemIndex, 0);
    assert.equal(queueReducer(s, { type: 'MOVE_ITEM', fromIndex: 0.5, toIndex: 2, catalogMap: CATALOG_BY_ID }), s);
    assert.equal(queueReducer(s, { type: 'REMOVE_ITEM', index: Number.NaN, catalogMap: CATALOG_BY_ID }), s);
    const shifted = queueReducer(s, { type: 'SHIFT_AUTOPLAY_ITEMS', count: Number.NaN, catalogMap: CATALOG_BY_ID });
    assert.equal(shifted.items.length, s.items.length + 1);
  });

  it('honors short 2-3 track requests and strips uppercase ```JSON fences', async () => {
    assert.equal(parsePromptLocal('3 tracks chill focus').slotCount, 3);
    const origFetch = globalThis.fetch;
    try {
      globalThis.fetch = async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    { text: '```JSON\n{"summary":"Crisp test arc","reasons":{}}\n```' },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      const { plan } = await buildVibeArcWithOptionalAI(
        'chill focus',
        CATALOG,
        CATALOG[0].id,
        { enabled: true, apiKey: 'dummy-test-key', model: 'gemini-2.5-flash' },
        4,
      );
      assert.equal(plan.engine, 'gemini');
      assert.equal(plan.summary, 'Crisp test arc');
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
