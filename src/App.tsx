import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Compass, Home, Library, Search } from 'lucide-react';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { ArcComposerBar } from './components/ArcComposerBar';
import { ArtistProfileView } from './components/ArtistProfileView';
import { BrowseViews } from './components/BrowseViews';
import { PlayerBar } from './components/PlayerBar';
import { PlayerStage } from './components/PlayerStage';
import { QueuePanel } from './components/QueuePanel';
import { ReaLabDrawer } from './components/ReaLabDrawer';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { CATALOG } from './data/catalog';
import {
  createInitialQueueState,
  queueReducer,
} from './state/queueReducer';
import type {
  AppView,
  ExtractedPalette,
  GeminiSettings,
  PersistedPrefs,
  PlayerUiState,
  RepeatMode,
  SidePanelTab,
  SteeringChipId,
  Track,
} from './types/music';
import {
  getArtistProfileBySlug,
  getArtistSlug,
} from './utils/artists';
import {
  buildFallbackPalette,
  extractPaletteFromDataUrl,
  getTrackArtworkUrl,
} from './utils/artwork';
import { audioEngine } from './utils/audioEngine';
import { parseLrc } from './utils/lrcParser';
import { loadPrefs, savePrefs } from './utils/persistence';
import {
  type AppRoute,
  formatRouteHash,
  getRouteDocumentTitle,
  parseRouteHash,
} from './utils/router';
import { buildVibeArcWithOptionalAI } from './utils/vibeArc';

const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 2];

/**
 * Root VibeArc SPA shell keeping playback persistent across Home, Explore, Library,
 * Search, expanded Stage, Fullscreen, Settings, and the REA Lab drawer.
 */
export function App() {
  const initialPrefs = useMemo(() => loadPrefs(), []);
  const [prefs, setPrefs] = useState<PersistedPrefs>(initialPrefs);
  const [localTracks, setLocalTracks] = useState<Track[]>([]);
  const [localLrcOverrides, setLocalLrcOverrides] = useState<Record<string, Track['lyrics']>>({});

  const allTracks = useMemo(() => {
    const merged = [...localTracks, ...CATALOG];
    return merged.map((t) =>
      localLrcOverrides[t.id] ? { ...t, lyrics: localLrcOverrides[t.id] } : t,
    );
  }, [localTracks, localLrcOverrides]);

  const catalogMap = useMemo(
    () => Object.fromEntries(allTracks.map((t) => [t.id, t])),
    [allTracks],
  );

  // Filter stale/unknown track IDs out of persisted likes so Sidebar badge matches Library
  const validLikedIds = useMemo(
    () => prefs.liked_track_ids.filter((id) => Boolean(catalogMap[id])),
    [prefs.liked_track_ids, catalogMap],
  );

  const initialRoute = useMemo(() => {
    if (typeof window === 'undefined') return parseRouteHash('#/').route;
    return parseRouteHash(window.location.hash).route;
  }, []);

  const [queue, dispatch] = useReducer(queueReducer, undefined, () => {
    const base = createInitialQueueState(CATALOG, initialPrefs.autoplay, initialPrefs.repeat);
    if (initialRoute.view === 'explore' && initialRoute.chip) {
      return queueReducer(base, {
        type: 'SET_SELECTED_CHIP_INDEX',
        chip: initialRoute.chip,
        catalog: CATALOG,
        mode: 'automix',
      });
    }
    return base;
  });

  const [activeView, setActiveView] = useState<AppView>(initialRoute.view);
  const [artistSlug, setArtistSlug] = useState<string | null>(initialRoute.artistSlug);
  const [playerUiState, setPlayerUiState] = useState<PlayerUiState>(initialRoute.playerUiState);
  const [sideTab, setSideTab] = useState<SidePanelTab>(initialRoute.sideTab);
  const [mobilePane, setMobilePane] = useState<'stage' | 'panel'>(
    initialRoute.sideTab !== 'up-next' ? 'panel' : 'stage',
  );
  const [searchQuery, setSearchQuery] = useState(initialRoute.query);
  const [isPlaying, setIsPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(CATALOG[0].duration);
  const [palette, setPalette] = useState<ExtractedPalette>(() =>
    buildFallbackPalette(CATALOG[0].id),
  );
  const [isComposingArc, setIsComposingArc] = useState(false);
  const [arcNotice, setArcNotice] = useState<string | null>(null);
  const [reaDrawerOpen, setReaDrawerOpen] = useState(initialRoute.panel === 'rea-lab');
  const [settingsOpen, setSettingsOpen] = useState(initialRoute.panel === 'settings');
  const [toast, setToast] = useState<string | null>(null);
  const [isDragOverWindow, setIsDragOverWindow] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lrcInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const loadedTrackIdRef = useRef<string | null>(null);
  const pendingAutoPlayRef = useRef(false);
  const isPlayingRef = useRef(isPlaying);
  const lastNonZeroVolumeRef = useRef(initialPrefs.volume > 0 ? initialPrefs.volume : 0.72);
  const localObjectUrlsRef = useRef<string[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const routeRef = useRef<AppRoute>(initialRoute);
  const applyingHashRef = useRef(false);

  const safeSelectedIndex =
    queue.items.length > 0
      ? Math.max(0, Math.min(queue.items.length - 1, queue.selectedItemIndex))
      : 0;
  const currentQueueItem = queue.items[safeSelectedIndex];
  const currentTrack =
    catalogMap[currentQueueItem?.trackId ?? ''] ?? allTracks[0];
  const activeArtworkUrl = useMemo(
    () => getTrackArtworkUrl(currentTrack, 512),
    [currentTrack],
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    savePrefs(prefs);
  }, [prefs]);

  useEffect(() => {
    document.documentElement.setAttribute('data-player-ui-state', playerUiState);
  }, [playerUiState]);

  // Client-side ambient color extraction (getImageData -> OKLCH CSS vars)
  useEffect(() => {
    let cancelled = false;
    void extractPaletteFromDataUrl(currentTrack.id, activeArtworkUrl).then((extracted) => {
      if (cancelled) return;
      setPalette(extracted);
      const root = document.documentElement.style;
      root.setProperty('--va-primary', extracted.primaryCss);
      root.setProperty('--va-accent', extracted.accentCss);
      root.setProperty('--va-glow', extracted.glowCss);
      root.setProperty('--va-surface-tint', extracted.surfaceTintCss);
      root.setProperty('--va-border-glow', extracted.borderGlowCss);
    });
    return () => {
      cancelled = true;
    };
  }, [currentTrack.id, activeArtworkUrl]);

  useEffect(() => {
    audioEngine.setVolume(prefs.volume);
    if (prefs.volume > 0) {
      lastNonZeroVolumeRef.current = prefs.volume;
    }
  }, [prefs.volume]);

  useEffect(() => {
    audioEngine.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    audioEngine.setPlaybackRate(prefs.playback_rate);
  }, [prefs.playback_rate]);

  const currentRoute: AppRoute = useMemo(
    () => ({
      view: activeView,
      playerUiState,
      sideTab,
      query: searchQuery,
      chip: queue.activeChip === 'all' ? null : queue.activeChip,
      artistSlug: playerUiState === 'PLAYER_BAR_ONLY' ? artistSlug : null,
      panel: settingsOpen ? 'settings' : reaDrawerOpen ? 'rea-lab' : 'none',
    }),
    [
      activeView,
      playerUiState,
      sideTab,
      searchQuery,
      queue.activeChip,
      artistSlug,
      settingsOpen,
      reaDrawerOpen,
    ],
  );

  const activeArtistProfile = useMemo(
    () => (artistSlug ? getArtistProfileBySlug(artistSlug, allTracks) : null),
    [artistSlug, allTracks],
  );

  useEffect(() => {
    routeRef.current = currentRoute;
  }, [currentRoute]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  // Keep browser hash URL in sync with navigation (skip push on typing/normalization)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    document.title = getRouteDocumentTitle(
      currentRoute,
      currentRoute.artistSlug ? activeArtistProfile?.name : currentTrack?.title,
    );
    if (applyingHashRef.current) {
      applyingHashRef.current = false;
      return;
    }
    const nextHash = formatRouteHash(currentRoute);
    if (window.location.hash !== nextHash) {
      // Initial empty/unknown hash normalization and live search typing replace instead of pushing history
      const isInitialNormalize = !window.location.hash || parseRouteHash(window.location.hash).normalized;
      const prevParsed = parseRouteHash(window.location.hash).route;
      const isTypingInSearch =
        currentRoute.view === 'search' &&
        prevParsed.view === 'search' &&
        currentRoute.playerUiState === prevParsed.playerUiState &&
        currentRoute.panel === prevParsed.panel;
      if (isInitialNormalize || isTypingInSearch) {
        window.history.replaceState(null, '', nextHash);
      } else {
        window.history.pushState(null, '', nextHash);
      }
    }
  }, [currentRoute, currentTrack?.title, activeArtistProfile?.name]);

  // Handle browser Back / Forward navigation without interrupting Web Audio playback
  const allTracksRef = useRef(allTracks);
  useEffect(() => {
    allTracksRef.current = allTracks;
  }, [allTracks]);

  useEffect(() => {
    const onHashChange = () => {
      const { route, normalized } = parseRouteHash(window.location.hash);
      applyingHashRef.current = !normalized;
      setActiveView(route.view);
      setArtistSlug(route.artistSlug);
      setPlayerUiState(route.playerUiState);
      setSideTab(route.sideTab);
      if (route.playerUiState !== 'PLAYER_BAR_ONLY' && route.sideTab !== 'up-next') {
        setMobilePane('panel');
      }
      setSearchQuery(route.query);
      setSettingsOpen(route.panel === 'settings');
      setReaDrawerOpen(route.panel === 'rea-lab');
      if (route.view === 'explore' && route.chip) {
        dispatch({
          type: 'SET_SELECTED_CHIP_INDEX',
          chip: route.chip,
          catalog: allTracksRef.current,
          mode: 'automix',
        });
      }
      if (normalized) {
        window.history.replaceState(null, '', formatRouteHash(route));
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Single unified track-loading effect prevents double loads & stale paused transitions
  useEffect(() => {
    if (!currentTrack) return;
    const isFirstMount = loadedTrackIdRef.current === null;
    if (loadedTrackIdRef.current === currentTrack.id) return;
    loadedTrackIdRef.current = currentTrack.id;
    const shouldPlay = !isFirstMount && (pendingAutoPlayRef.current || isPlayingRef.current);
    pendingAutoPlayRef.current = false;
    audioEngine.loadTrack(currentTrack, shouldPlay);
    setCurrentTime(0);
    setDuration(currentTrack.duration);
  }, [currentTrack]);

  const queueRef = useRef(queue);
  const catalogMapRef = useRef(catalogMap);
  useEffect(() => {
    queueRef.current = queue;
    catalogMapRef.current = catalogMap;
  }, [queue, catalogMap]);

  const handleNext = useCallback(() => {
    const q = queueRef.current;
    const cMap = catalogMapRef.current;

    if (q.selectedItemIndex + 1 < q.items.length) {
      pendingAutoPlayRef.current = true;
      dispatch({ type: 'SET_INDEX', index: q.selectedItemIndex + 1, catalogMap: cMap });
      setIsPlaying(true);
      return;
    }

    if (q.autoplay && q.automixItems.length > 0) {
      const nextIndex = q.items.length;
      pendingAutoPlayRef.current = true;
      dispatch({ type: 'SHIFT_AUTOPLAY_ITEMS', count: 1, catalogMap: cMap });
      dispatch({ type: 'SET_INDEX', index: nextIndex, catalogMap: cMap });
      setIsPlaying(true);
      showToast('Auto-play promoted next steered track');
      return;
    }

    if (q.repeatMode === 'ALL' && q.items.length > 0) {
      pendingAutoPlayRef.current = true;
      dispatch({ type: 'SET_INDEX', index: 0, catalogMap: cMap });
      setIsPlaying(true);
      return;
    }

    setIsPlaying(false);
    audioEngine.pause();
  }, [showToast]);

  // Wire audio engine lifecycle callbacks
  useEffect(() => {
    audioEngine.setOnEnded(() => {
      if (queueRef.current.repeatMode === 'ONE') {
        audioEngine.seekTo(0);
        void audioEngine.play();
        setCurrentTime(0);
        setIsPlaying(true);
        return;
      }
      handleNext();
    });
    audioEngine.setOnDurationChange((d) => {
      if (Number.isFinite(d) && d > 0) {
        setDuration(d);
      }
    });
    audioEngine.setOnError((msg) => {
      setIsPlaying(false);
      showToast(msg);
    });
  }, [handleNext, showToast]);

  // Revoke object URLs on page unload so local audio blobs never leak
  useEffect(() => {
    const handleUnload = () => {
      for (const u of localObjectUrlsRef.current) {
        URL.revokeObjectURL(u);
      }
      localObjectUrlsRef.current = [];
    };
    window.addEventListener('pagehide', handleUnload);
    return () => {
      window.removeEventListener('pagehide', handleUnload);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      audioEngine.dispose();
    };
  }, []);

  // Poll playback clock smoothly while playing
  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      const t = audioEngine.getCurrentTime();
      const d = audioEngine.getDuration();
      setCurrentTime(t);
      if (d > 0) {
        setDuration((prev) => (Math.abs(d - prev) > 0.25 ? d : prev));
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [isPlaying]);

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      audioEngine.pause();
      setIsPlaying(false);
    } else {
      setIsPlaying(true);
      void audioEngine.play().catch(() => {
        setIsPlaying(false);
        showToast('Playback was blocked by browser autoplay policy.');
      });
    }
  }, [isPlaying, showToast]);

  const handleSeekTo = useCallback(
    (seconds: number) => {
      if (!Number.isFinite(seconds)) return;
      const clamped = Math.max(0, Math.min(duration > 0 ? duration : seconds, seconds));
      audioEngine.seekTo(clamped);
      setCurrentTime(clamped);
    },
    [duration],
  );

  const handlePrev = useCallback(() => {
    // Exact restart rule: seekTo(0) if currentTime > 5s
    if (audioEngine.getCurrentTime() > 5) {
      handleSeekTo(0);
      showToast('Restarted track (played > 5s)');
      return;
    }
    if (safeSelectedIndex > 0) {
      pendingAutoPlayRef.current = true;
      dispatch({
        type: 'SET_INDEX',
        index: safeSelectedIndex - 1,
        catalogMap,
      });
      setIsPlaying(true);
    } else {
      handleSeekTo(0);
    }
  }, [safeSelectedIndex, catalogMap, handleSeekTo, showToast]);

  const handleToggleMute = useCallback(() => {
    if (muted || prefs.volume === 0) {
      setMuted(false);
      if (prefs.volume === 0) {
        const restored = lastNonZeroVolumeRef.current > 0 ? lastNonZeroVolumeRef.current : 0.72;
        setPrefs((p) => ({ ...p, volume: restored }));
      }
    } else {
      setMuted(true);
    }
  }, [muted, prefs.volume]);

  const handleCycleRepeat = useCallback(() => {
    const order: RepeatMode[] = ['NONE', 'ALL', 'ONE'];
    const next = order[(order.indexOf(queue.repeatMode) + 1) % order.length];
    dispatch({ type: 'SET_REPEAT', mode: next });
    setPrefs((p) => ({ ...p, repeat: next }));
    showToast(`Repeat: ${next}`);
  }, [queue.repeatMode, showToast]);

  const handleCyclePlaybackRate = useCallback(() => {
    const idx = PLAYBACK_RATES.indexOf(prefs.playback_rate);
    const next = PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length];
    setPrefs((p) => ({ ...p, playback_rate: next }));
    showToast(`Playback speed: ${next}x`);
  }, [prefs.playback_rate, showToast]);

  const handleToggleAutoplay = useCallback(() => {
    const next = !queue.autoplay;
    dispatch({ type: 'SET_AUTOPLAY_ENABLED', enabled: next });
    setPrefs((p) => ({ ...p, autoplay: next }));
    showToast(`Auto-play ${next ? 'on' : 'off'}`);
  }, [queue.autoplay, showToast]);

  const handleToggleLike = useCallback((trackId: string) => {
    setPrefs((prev) => {
      const exists = prev.liked_track_ids.includes(trackId);
      const liked_track_ids = exists
        ? prev.liked_track_ids.filter((x) => x !== trackId)
        : [...new Set([...prev.liked_track_ids, trackId])];
      return { ...prev, liked_track_ids };
    });
  }, []);

  const handleSelectChip = useCallback(
    (chip: SteeringChipId) => {
      dispatch({
        type: 'SET_SELECTED_CHIP_INDEX',
        chip,
        catalog: allTracks,
        mode: 'automix',
      });
      showToast(`Steered automix tail → ${chip.replace('-', ' ')}`);
    },
    [allTracks, showToast],
  );

  const handleComposeArc = useCallback(
    async (prompt: string) => {
      setIsComposingArc(true);
      setArcNotice(null);
      const { plan, notice } = await buildVibeArcWithOptionalAI(
        prompt,
        allTracks,
        currentTrack.id,
        prefs.gemini,
        8,
      );
      setIsComposingArc(false);
      if (notice) setArcNotice(notice);
      dispatch({ type: 'APPLY_VIBE_ARC', plan });
      setSideTab('arc');
      setMobilePane('panel');
      setPlayerUiState((prev) => (prev === 'PLAYER_BAR_ONLY' ? 'PLAYER_PAGE_OPEN' : prev));
      showToast(`Vibe-Arc applied (${plan.shape} curve · ${plan.points.length} upcoming tracks)`);
    },
    [allTracks, currentTrack.id, prefs.gemini, showToast],
  );

  const handleSelectArtist = useCallback((artistName: string) => {
    setArtistSlug(getArtistSlug(artistName));
    setActiveView('home');
    setPlayerUiState('PLAYER_BAR_ONLY');
  }, []);

  const handleSelectView = useCallback((view: AppView) => {
    setArtistSlug(null);
    setActiveView(view);
    setPlayerUiState('PLAYER_BAR_ONLY');
  }, []);

  const handlePlayTrack = useCallback(
    (track: Track) => {
      if (track.id === currentTrack.id) {
        handleTogglePlay();
      } else {
        pendingAutoPlayRef.current = true;
        dispatch({
          type: 'PLAY_TRACK_NOW',
          trackId: track.id,
          trackTitle: track.title,
        });
        setIsPlaying(true);
      }
      setPlayerUiState((prev) => (prev === 'PLAYER_BAR_ONLY' ? 'PLAYER_PAGE_OPEN' : prev));
    },
    [currentTrack.id, handleTogglePlay],
  );

  const handlePlayIndex = useCallback(
    (idx: number) => {
      const item = queue.items[idx];
      if (!item) return;
      if (idx === safeSelectedIndex) {
        handleTogglePlay();
        return;
      }
      pendingAutoPlayRef.current = true;
      dispatch({ type: 'SET_INDEX', index: idx, catalogMap });
      setIsPlaying(true);
    },
    [queue.items, safeSelectedIndex, catalogMap, handleTogglePlay],
  );

  const handlePlayNext = useCallback(
    (track: Track) => {
      dispatch({ type: 'QUEUE_PLAY_NEXT', trackId: track.id, trackTitle: track.title });
      showToast(
        track.id === currentTrack.id
          ? `"${track.title}" is already playing`
          : `Queued "${track.title}" next`,
      );
    },
    [currentTrack.id, showToast],
  );

  const handleAddToQueue = useCallback(
    (track: Track) => {
      dispatch({ type: 'QUEUE_PLAY_LAST', trackId: track.id, trackTitle: track.title });
      showToast(
        track.id === currentTrack.id
          ? `"${track.title}" is already playing`
          : `Added "${track.title}" to queue`,
      );
    },
    [currentTrack.id, showToast],
  );

  // Import local audio (.mp3/.wav/.ogg/.m4a/.flac/.webm) and/or synced .lrc files
  const processImportedFiles = useCallback(
    async (files: FileList | File[]) => {
      const arr = [...files];
      const audioFiles = arr.filter(
        (f) =>
          /\.(mp3|wav|ogg|m4a|flac|aac|webm)$/i.test(f.name) ||
          f.type.startsWith('audio/'),
      );
      const lrcFiles = arr.filter((f) => /\.lrc$/i.test(f.name));

      if (audioFiles.length === 0 && lrcFiles.length === 0) {
        showToast('Unsupported file type. Drop .mp3, .wav, .ogg, .m4a, or .lrc files.');
        return;
      }

      // Attach single/multiple .lrc directly to current track when no audio files dropped
      if (lrcFiles.length > 0 && audioFiles.length === 0) {
        const lrc = lrcFiles[0];
        if (lrc.size === 0) {
          showToast('Dropped .lrc file is empty.');
          return;
        }
        const cues = parseLrc(await lrc.text());
        if (cues.length > 0) {
          setLocalLrcOverrides((prev) => ({ ...prev, [currentTrack.id]: cues }));
          setSideTab('lyrics');
          setMobilePane('panel');
          showToast(`Loaded ${cues.length} synced cues for "${currentTrack.title}"`);
        } else {
          showToast('No valid [mm:ss] timestamps found in .lrc file.');
        }
        return;
      }

      // Build map of base filenames -> parsed .lrc cues for smart pairing
      const lrcByBase = new Map<string, Track['lyrics']>();
      let fallbackLrc: Track['lyrics'] = [];
      for (const lf of lrcFiles) {
        if (lf.size === 0) continue;
        const parsed = parseLrc(await lf.text());
        if (parsed.length > 0) {
          const base = lf.name.replace(/\.lrc$/i, '').toLowerCase();
          lrcByBase.set(base, parsed);
          if (fallbackLrc.length === 0) fallbackLrc = parsed;
        }
      }

      let importedCount = 0;
      for (let i = 0; i < audioFiles.length; i++) {
        const f = audioFiles[i];
        if (f.size === 0) {
          showToast(`Skipped empty audio file "${f.name}".`);
          continue;
        }
        const url = URL.createObjectURL(f);
        localObjectUrlsRef.current.push(url);
        const baseLower = f.name.replace(/\.[^.]+$/, '').toLowerCase();
        const cleanTitle = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Local Track';
        const id = `local_${Date.now()}_${i}_${importedCount}`;

        const matchedLrc =
          lrcByBase.get(baseLower) ??
          (audioFiles.length === 1 ? fallbackLrc : []);

        const cues =
          matchedLrc.length > 0
            ? matchedLrc
            : [
                {
                  time: 0,
                  text: `[ Local track: ${cleanTitle} ]`,
                  annotation: 'Drop a matching .lrc file onto the player or Lyrics tab',
                  section: 'Local',
                },
              ];

        const newTrack: Track = {
          id,
          title: cleanTitle,
          artist: 'Local Audio File',
          album: 'Imported Session',
          year: new Date().getFullYear(),
          genre: 'Local File',
          duration: 180,
          bpm: 100,
          energy: 0.55,
          valence: 0.6,
          popularity: 0.7,
          discovery: 0.9,
          isVocal: true,
          tags: ['discover', 'vocal'],
          description: `Imported locally (${f.name}). Audio never leaves your browser.`,
          artworkTheme: {
            baseColor: '#0c121e',
            primaryColor: '#0e7490',
            secondaryColor: '#6366f1',
            accentColor: '#34d399',
            motif: 'waves',
            seed: Math.floor(Math.random() * 99999),
          },
          lyrics: cues,
          isLocal: true,
          localAudioUrl: url,
        };

        const shouldPlayNow = importedCount === 0;
        if (shouldPlayNow) pendingAutoPlayRef.current = true;
        setLocalTracks((prev) => [newTrack, ...prev]);
        dispatch({
          type: 'ADD_LOCAL_TRACK',
          trackId: id,
          trackTitle: cleanTitle,
          playNow: shouldPlayNow,
        });
        if (shouldPlayNow) {
          setIsPlaying(true);
          setPlayerUiState('PLAYER_PAGE_OPEN');
        }
        importedCount += 1;
        showToast(`Imported "${cleanTitle}"${matchedLrc.length > 0 ? ' + synced .lrc' : ''}`);
      }
    },
    [currentTrack.id, currentTrack.title, showToast],
  );

  // Global keyboard shortcuts (never fire inside inputs/textareas/selects/contentEditable)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (settingsOpen) {
          setSettingsOpen(false);
          return;
        }
        if (reaDrawerOpen) {
          setReaDrawerOpen(false);
          return;
        }
        if (playerUiState === 'FULLSCREEN') {
          setPlayerUiState('PLAYER_PAGE_OPEN');
          return;
        }
      }

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }

      // Let focused buttons handle Space/Enter natively (e.g. [data-time] lyric seek buttons!)
      if (e.code === 'Space' && tag === 'button') {
        return;
      }

      if (e.key === '/' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        searchInputRef.current?.focus();
        setActiveView('search');
        setPlayerUiState('PLAYER_BAR_ONLY');
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
        return;
      }

      const key = e.key.toLowerCase();
      if (key === 'r' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleCycleRepeat();
      } else if (key === 'm' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleToggleMute();
      } else if (key === 'l' && e.shiftKey) {
        e.preventDefault();
        handleSeekTo(audioEngine.getCurrentTime() + 1);
      } else if (key === 'h' && e.shiftKey) {
        e.preventDefault();
        handleSeekTo(audioEngine.getCurrentTime() - 1);
      } else if (key === 'l' || (e.key === 'ArrowRight' && e.shiftKey)) {
        e.preventDefault();
        handleSeekTo(audioEngine.getCurrentTime() + 10);
      } else if (key === 'h' || (e.key === 'ArrowLeft' && e.shiftKey)) {
        e.preventDefault();
        handleSeekTo(audioEngine.getCurrentTime() - 10);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleTogglePlay,
    handleCycleRepeat,
    handleToggleMute,
    handleSeekTo,
    playerUiState,
    settingsOpen,
    reaDrawerOpen,
  ]);

  const handleUpdateGemini = useCallback((next: GeminiSettings) => {
    setPrefs((p) => ({ ...p, gemini: next }));
  }, []);

  const isPlayerExpanded =
    playerUiState === 'PLAYER_PAGE_OPEN' || playerUiState === 'FULLSCREEN';
  const isFullscreen = playerUiState === 'FULLSCREEN';

  return (
    <div
      className="relative flex h-full w-full flex-col overflow-hidden bg-[#06070c]"
      data-player-ui-state={playerUiState}
      onDragOver={(e) => {
        if ([...e.dataTransfer.types].includes('Files')) {
          e.preventDefault();
          setIsDragOverWindow(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragOverWindow(false);
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files?.length > 0) {
          e.preventDefault();
          setIsDragOverWindow(false);
          void processImportedFiles(e.dataTransfer.files);
        }
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac,.lrc"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void processImportedFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={lrcInputRef}
        type="file"
        accept=".lrc,text/plain"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void processImportedFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <AmbientBackdrop
        artworkUrl={activeArtworkUrl}
        palette={palette}
        isFullscreen={isFullscreen}
      />

      <div className="relative z-10 flex min-h-0 flex-1 overflow-hidden">
        {!isFullscreen && (
          <Sidebar
            activeView={activeView}
            collapsed={prefs.sidebar_collapsed}
            playerUiState={playerUiState}
            likedCount={validLikedIds.length}
            localCount={localTracks.length}
            reaDrawerOpen={reaDrawerOpen}
            onSelectView={handleSelectView}
            onToggleCollapsed={() =>
              setPrefs((p) => ({ ...p, sidebar_collapsed: !p.sidebar_collapsed }))
            }
            onOpenPlayerPage={() => {
              setArtistSlug(null);
              setPlayerUiState('PLAYER_PAGE_OPEN');
            }}
            onToggleReaDrawer={() => {
              setSettingsOpen(false);
              setReaDrawerOpen((o) => !o);
            }}
            onTriggerLocalImport={() => fileInputRef.current?.click()}
          />
        )}

        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {!isFullscreen && (
            <TopBar
              ref={searchInputRef}
              searchQuery={searchQuery}
              playerUiState={playerUiState}
              gemini={prefs.gemini}
              reaDrawerOpen={reaDrawerOpen}
              onSearchChange={(q) => {
                setSearchQuery(q);
                if (q.trim()) {
                  handleSelectView('search');
                }
              }}
              onFocusSearch={() => handleSelectView('search')}
              onOpenSettings={() => {
                setReaDrawerOpen(false);
                setSettingsOpen(true);
              }}
              onToggleReaDrawer={() => {
                setSettingsOpen(false);
                setReaDrawerOpen((o) => !o);
              }}
              onTriggerLocalImport={() => fileInputRef.current?.click()}
              onSelectView={handleSelectView}
            />
          )}

          {!isFullscreen && ((activeView === 'home' && !activeArtistProfile) || isPlayerExpanded) && (
            <ArcComposerBar
              activePlan={queue.lastArcPlan}
              isComposing={isComposingArc}
              notice={arcNotice}
              onCompose={(p) => void handleComposeArc(p)}
              onSelectTrack={(trackId) => {
                const t = catalogMap[trackId];
                if (t) handlePlayTrack(t);
              }}
            />
          )}

          <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
            {isPlayerExpanded ? (
              <>
                {/* Mobile Stage <-> Queue/Lyrics switcher (< lg) */}
                <div className="mx-3 mt-2 flex shrink-0 rounded-xl border border-white/10 bg-white/[0.04] p-0.5 lg:hidden">
                  <button
                    type="button"
                    onClick={() => setMobilePane('stage')}
                    className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${
                      mobilePane === 'stage' ? 'bg-white/[0.14] text-white' : 'text-zinc-400'
                    }`}
                  >
                    Stage
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobilePane('panel')}
                    className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${
                      mobilePane === 'panel' ? 'bg-white/[0.14] text-white' : 'text-zinc-400'
                    }`}
                  >
                    Queue &amp; Lyrics
                  </button>
                </div>

                <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 p-3 lg:grid-cols-[minmax(0,1fr)_390px] xl:grid-cols-[minmax(0,1fr)_420px] md:px-6 md:py-3.5">
                  <div className={`${mobilePane === 'stage' ? 'block' : 'hidden'} min-h-0 lg:block`}>
                    <PlayerStage
                      track={currentTrack}
                      artworkUrl={activeArtworkUrl}
                      palette={palette}
                      isPlaying={isPlaying}
                      isLiked={validLikedIds.includes(currentTrack.id)}
                      playerUiState={playerUiState}
                      currentTime={currentTime}
                      duration={duration}
                      onTogglePlay={handleTogglePlay}
                      onToggleLike={() => handleToggleLike(currentTrack.id)}
                      onToggleFullscreen={() =>
                        setPlayerUiState((prev) =>
                          prev === 'FULLSCREEN' ? 'PLAYER_PAGE_OPEN' : 'FULLSCREEN',
                        )
                      }
                      onOpenLyrics={() => {
                        setSideTab('lyrics');
                        setMobilePane('panel');
                      }}
                      onSelectArtist={handleSelectArtist}
                      onTriggerLrcAttach={() => lrcInputRef.current?.click()}
                    />
                  </div>

                  <div className={`${mobilePane === 'panel' ? 'block' : 'hidden'} min-h-0 lg:block`}>
                    <QueuePanel
                      queue={{ ...queue, selectedItemIndex: safeSelectedIndex }}
                      catalogMap={catalogMap}
                      currentTrack={currentTrack}
                      palette={palette}
                      activeTab={sideTab}
                      currentTime={currentTime}
                      isPlaying={isPlaying}
                      onSelectTab={setSideTab}
                      onPlayIndex={handlePlayIndex}
                      onPlayTrackNow={handlePlayTrack}
                      onPlayNext={handlePlayNext}
                      onMoveItem={(fromIndex, toIndex) =>
                        dispatch({ type: 'MOVE_ITEM', fromIndex, toIndex, catalogMap })
                      }
                      onRemoveItem={(index) =>
                        dispatch({ type: 'REMOVE_ITEM', index, catalogMap })
                      }
                      onRemoveAutomixItem={(uid) =>
                        dispatch({ type: 'REMOVE_AUTOMIX_ITEM', uid, catalogMap })
                      }
                      onShiftAutoplay={() =>
                        dispatch({ type: 'SHIFT_AUTOPLAY_ITEMS', count: 1, catalogMap })
                      }
                      onToggleAutoplay={handleToggleAutoplay}
                      onShuffle={() => dispatch({ type: 'SHUFFLE' })}
                      onSelectChip={handleSelectChip}
                      onSeekTo={handleSeekTo}
                      onSelectArtist={handleSelectArtist}
                      onTriggerLrcAttach={() => lrcInputRef.current?.click()}
                    />
                  </div>
                </div>
              </>
            ) : activeArtistProfile ? (
              <div className="h-full w-full overflow-hidden">
                <ArtistProfileView
                  profile={activeArtistProfile}
                  currentTrackId={currentTrack.id}
                  isPlaying={isPlaying}
                  likedIds={validLikedIds}
                  onBackHome={() => handleSelectView('home')}
                  onPlayTrack={handlePlayTrack}
                  onPlayNext={handlePlayNext}
                  onAddToQueue={handleAddToQueue}
                  onToggleLike={handleToggleLike}
                  onSelectTag={(chip) => {
                    handleSelectChip(chip);
                    handleSelectView('explore');
                  }}
                />
              </div>
            ) : (
              <div className="h-full w-full overflow-hidden">
                <BrowseViews
                  view={activeView}
                  catalog={allTracks}
                  currentTrackId={currentTrack.id}
                  isPlaying={isPlaying}
                  likedIds={validLikedIds}
                  searchQuery={searchQuery}
                  activeChip={queue.activeChip}
                  onPlayTrack={handlePlayTrack}
                  onPlayNext={handlePlayNext}
                  onAddToQueue={handleAddToQueue}
                  onToggleLike={handleToggleLike}
                  onSelectArtist={handleSelectArtist}
                  onSelectChip={handleSelectChip}
                  onTriggerLocalImport={() => fileInputRef.current?.click()}
                  onLaunchArcPreset={(prompt) => void handleComposeArc(prompt)}
                />
              </div>
            )}
          </main>

          {!isFullscreen && (
            <nav
              className="va-glass flex shrink-0 items-center justify-around border-t border-white/[0.07] py-1.5 md:hidden"
              aria-label="Mobile navigation"
            >
              {(
                [
                  { id: 'home', label: 'Home', icon: Home, href: '#/' },
                  { id: 'explore', label: 'Explore', icon: Compass, href: '#/explore' },
                  { id: 'library', label: 'Library', icon: Library, href: '#/library' },
                  { id: 'search', label: 'Search', icon: Search, href: '#/search' },
                ] as const
              ).map(({ id, label, icon: Icon, href }) => {
                const active = playerUiState === 'PLAYER_BAR_ONLY' && activeView === id;
                return (
                  <a
                    key={id}
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    onClick={(e) => {
                      e.preventDefault();
                      handleSelectView(id);
                    }}
                    className={`flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[10px] ${
                      active ? 'text-white' : 'text-zinc-400'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{label}</span>
                  </a>
                );
              })}
            </nav>
          )}
        </div>
      </div>

      <PlayerBar
        track={currentTrack}
        artworkUrl={activeArtworkUrl}
        isPlaying={isPlaying}
        isLiked={validLikedIds.includes(currentTrack.id)}
        currentTime={currentTime}
        duration={duration}
        volume={prefs.volume}
        muted={muted}
        playbackRate={prefs.playback_rate}
        repeatMode={queue.repeatMode}
        isShuffled={queue.isShuffled}
        playerUiState={playerUiState}
        onTogglePlay={handleTogglePlay}
        onPrev={handlePrev}
        onNext={handleNext}
        onSeekTo={handleSeekTo}
        onVolumeChange={(v) => {
          setMuted(false);
          setPrefs((p) => ({ ...p, volume: v }));
        }}
        onToggleMute={handleToggleMute}
        onCyclePlaybackRate={handleCyclePlaybackRate}
        onCycleRepeat={handleCycleRepeat}
        onShuffle={() => {
          dispatch({ type: 'SHUFFLE' });
          showToast('Shuffled upcoming (current track pinned at #1)');
        }}
        onToggleLike={() => handleToggleLike(currentTrack.id)}
        onSelectArtist={handleSelectArtist}
        onTogglePlayerPage={() => {
          setArtistSlug(null);
          setPlayerUiState((prev) =>
            prev === 'PLAYER_BAR_ONLY' ? 'PLAYER_PAGE_OPEN' : 'PLAYER_BAR_ONLY',
          );
        }}
        onToggleFullscreen={() =>
          setPlayerUiState((prev) =>
            prev === 'FULLSCREEN' ? 'PLAYER_PAGE_OPEN' : 'FULLSCREEN',
          )
        }
      />

      {toast && (
        <div
          className="pointer-events-none fixed left-1/2 z-40 max-w-[90vw] -translate-x-1/2 truncate rounded-full border border-white/15 bg-black/85 px-4 py-2 text-xs font-medium text-white shadow-2xl backdrop-blur-md"
          style={{ bottom: 'calc(var(--va-player-bar-height) + 14px)' }}
          role="status"
          aria-live="polite"
        >
          {toast}
        </div>
      )}

      {isDragOverWindow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
          onClick={() => setIsDragOverWindow(false)}
        >
          <div className="rounded-3xl border-2 border-dashed border-cyan-300/70 bg-black/60 px-12 py-10 text-center">
            <div className="font-display text-xl font-bold text-white">
              Drop Audio or .lrc Lyrics
            </div>
            <p className="mt-1 text-xs text-zinc-300">
              Supports .mp3, .wav, .ogg, .m4a, and synced .lrc files (100% local in browser)
            </p>
          </div>
        </div>
      )}

      <ReaLabDrawer
        open={reaDrawerOpen}
        actionLog={queue.actionLog}
        palette={palette}
        playerUiState={playerUiState}
        primaryCount={queue.items.length}
        automixCount={queue.automixItems.length}
        activeChip={queue.activeChip}
        onClose={() => setReaDrawerOpen(false)}
        onClearLog={() => dispatch({ type: 'CLEAR_LOG' })}
      />

      <SettingsModal
        open={settingsOpen}
        gemini={prefs.gemini}
        onUpdateGemini={handleUpdateGemini}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}

export default App;
