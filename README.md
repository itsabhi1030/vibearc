# VibeArc

An original, 100% client-side ambient music player and AI-assisted queue studio built with **React 19 + TypeScript + Vite 8 + Tailwind CSS v4** — zero backend, zero database, zero copyright risk.

VibeArc was designed directly from passive UI/architecture inspection of desktop YouTube Music ([`docs/rea-notes.md`](./docs/rea-notes.md) and [`docs/architecture-evidence.json`](./docs/architecture-evidence.json)), preserving strong queue/shell patterns while reimagining desktop gaps uncovered during the audit.

## Live Demo & Repository

- **Live Demo (GitHub Pages):** [https://itsabhi1030.github.io/vibearc/](https://itsabhi1030.github.io/vibearc/)
- **GitHub Repository:** [https://github.com/itsabhi1030/vibearc](https://github.com/itsabhi1030/vibearc)

## Screenshots

| Desktop Stage & Live OKLCH Ambient Halo | AI Vibe-Arc Composer & Energy Sparkline |
| --- | --- |
| ![VibeArc Desktop Stage](./screenshots/01-hero-desktop.png) | ![AI Vibe-Arc Composer](./screenshots/02-arc-composer.png) |

| Active Track Sync & Live Waveform | Time-Synced Lyrics & Annotations |
| --- | --- |
| ![Active Track Sync](./screenshots/03-up-next-synced.png) | ![Synced Lyrics](./screenshots/04-lyrics-synced.png) |

| Studio Feed (20 Original Tracks) | Settings & Shortcuts Modal |
| --- | --- |
| ![Studio Feed](./screenshots/05-home-feed.png) | ![Settings Modal](./screenshots/06-settings-modal.png) |

| Under the Hood (REA Lab Drawer) | Laptop (1280×720) |
| --- | --- |
| ![REA Lab Drawer](./screenshots/07-rea-lab.png) | ![Laptop 1280x720](./screenshots/08-laptop-1280x720.png) |

| Mobile Stage (390×844) | Mobile Queue (390×844) |
| --- | --- |
| ![Mobile Stage](./screenshots/09-mobile-stage.png) | ![Mobile Queue](./screenshots/10-mobile-queue.png) |

## Key Features

1. **3-Zone Queue & Steering State Machine (`src/state/queueReducer.ts`)**
   - Separate `items` (primary queue), **12 inline steering chips** (`All`, `Popular`, `Discover`, `Deep Cuts`, `Chill`, `Focus`, `Energize`, `Late Night`, `Instrumental`, `Vocal`, `Indie`, `Synth`) with horizontal `scrollLeft` preservation and rotation on repeat clicks, and `automixItems` (auto-play pool).
   - Logged actions (80-entry ring buffer): `SHIFT_AUTOPLAY_ITEMS`, deduplicated `QUEUE_PLAY_NEXT` (`INSERT_AFTER_CURRENT_VIDEO`), deduplicated `QUEUE_PLAY_LAST` (`INSERT_AT_END`), `SHUFFLE` (pins active track at index `0` + Fisher-Yates shuffles the rest without mutation), drag-and-drop + keyboard `MOVE_ITEM`, and `REPLACE_AUTOMIX_ITEMS` / `UPDATE_ITEMS`.
   - `"Now playing"` badge is derived strictly from `selectedItemIndex` — never baked onto item metadata.
2. **AI Vibe-Arc Composer (`src/utils/vibeArc.ts`)**
   - Natural-language prompt bar with concise non-clipping preset pills (`Coding Ramp`, `Night Drive → Calm`, `Sunny Indie`, `Deep Focus Peak`, `Ambient Rest`) and horizontal scroll chevrons.
   - Zero-key deterministic NLP parser + 3-stage trajectory scorer supporting `rise`, `fall`, `arch`, `valley`, and `steady` curves, vocal constraints, genre diversity, and `"why here"` badges — never interrupts the playing track.
   - Optional browser-only **Gemini REST API key** toggle inside Settings (10s `AbortController` timeout, strict JSON + track-ID validation, zero API-key logging, graceful fallback to local scorer).
3. **Client-Side Ambient Artwork Engine (`src/utils/artwork.ts`)**
   - Offscreen Canvas `getImageData()` RGB clustering converted to clamped, contrast-safe **OKLCH** CSS custom properties (`--va-primary`, `--va-accent`, `--va-glow`, `--va-surface-tint`, `--va-border-glow`) driving live crossfaded halos on desktop, laptop, and mobile.
4. **Synced Lyrics & Click-to-Seek (`src/components/QueuePanel.tsx`, `src/utils/lrcParser.ts`)**
   - Time-synced cues with active glow, `prefers-reduced-motion` `scrollIntoView`, manual-scroll **"Re-sync lyrics"** pill, `[data-time]` click + `Enter`/`Space` seeking (stopped from bubbling into global play/pause), inline vibe annotations, and hardened `.lrc` import (BOM, CRLF, offsets, multi-timestamps, 3-digit ms).
5. **Dual-Mode Web Audio Engine + Local File Drop (`src/utils/audioEngine.ts`)**
   - 20 original catalog tracks (`src/data/catalog.ts`) with distinct keys, chord progressions, BPMs, energy/valence scores, procedural vinyl-sleeve Canvas artwork, and polyphonic Web Audio synthesis (pads, bass, arps, percussion, procedural convolution reverb, compressor, live DPR-scaled FFT spectrum).
   - Drop or pick local `.mp3`/`.wav`/`.ogg`/`.m4a`/`.flac`/`.webm` audio and `.lrc` files (paired by base filename when dropped together; corrupt/empty/unsupported files show clean feedback; object URLs revoked on `pagehide`).
6. **Separate Hash URLs, Persistent Playback, Shortcuts & Saved Preferences**
   - Opening or reloading the root URL always lands cleanly on **Home** (`#/`, `PLAYER_BAR_ONLY`).
   - Bookmarkable URLs for every view and tab (compatible with GitHub Pages and Back/Forward history while audio plays uninterrupted):
     - `#/` — Home feed & quick arcs
     - `#/explore` (optional `?chip=synth`) — Mood & energy catalog filter
     - `#/library` — Liked tracks & imported local audio
     - `#/search` (optional `?q=...`) — Live catalog search
     - `#/artist/<slug>` — Original synth artist profile & track list (in-app, no fake external links)
     - `#/now-playing`, `#/now-playing/lyrics`, `#/now-playing/arc`, `#/now-playing/details` — Expanded stage & side panel tabs
     - `#/now-playing/fullscreen` — Distraction-free fullscreen stage
     - `?panel=rea-lab` / `?panel=settings` — Linkable overlay drawer and settings modal
   - Arc Composer appears on **Home** and **Now Playing** to keep Explore, Library, and Search uncluttered.
   - Shortcuts: `Space` (play/pause), `/` (focus search), `r` (repeat), `m` (mute/restore previous audible volume), `l`/`Shift+Right` (+10s), `h`/`Shift+Left` (-10s), `Shift+l` (+1s), `Shift+h` (-1s), `Esc` (close modal/drawer or exit fullscreen), and Prev restarts at `0:00` if `currentTime > 5s`.
   - Defensive `localStorage` persistence for `volume`, `playback_rate`, `autoplay`, `repeat`, `sidebar_collapsed`, and deduplicated liked track IDs.

## Local Development, Testing & Build

```bash
npm install
npm run dev      # Start Vite dev server
npm test         # Run Node built-in unit & regression tests (tests/vibearc.test.ts)
npm run lint     # Run oxlint (0 errors, 0 warnings)
npm run build    # Type-check with tsc -b and build dist/
npm run preview  # Serve dist/ locally
```

Deployed automatically to GitHub Pages on every push to `main` via `.github/workflows/deploy.yml` (`base: './'` in `vite.config.ts`).

## Repository File Map (Exact Purpose of Every File)

```text
vibearc/
├── .github/workflows/
│   └── deploy.yml                  # GitHub Actions CI/CD workflow: npm ci, tsc/vite build, Pages deploy
├── .gitignore                      # Excludes node_modules, dist, env/secret files, logs, OS/editor noise
├── .oxlintrc.json                  # Oxlint configuration for React/TypeScript linting rules
├── README.md                       # Project overview, live/repo URLs, screenshots, commands, and exact file map
├── index.html                      # SPA HTML entry loading fonts, relative favicon, and src/main.tsx
├── package.json                    # Dependencies and scripts (dev, build, lint, test, preview)
├── package-lock.json               # Exact npm dependency lockfile used by npm ci in CI
├── tsconfig.json                   # Root TypeScript project references config
├── tsconfig.app.json               # Strict compiler config for src/ application code
├── tsconfig.node.json              # Compiler config for Vite config tooling
├── vite.config.ts                  # Vite 8 + React + Tailwind v4 plugin config with relative base './'
├── public/
│   └── favicon.svg                 # Relative-path vector app icon for VibeArc
├── docs/
│   ├── rea-notes.md                # Sanitized passive UI/architecture field notes from YT Music desktop
│   └── architecture-evidence.json  # Sanitized JSON summary of DOM counts, listeners, state, and gaps
├── screenshots/
│   ├── .gitkeep                    # Preserves screenshots directory in git
│   ├── 01-hero-desktop.png         # 1440×900 initial stage, OKLCH halo, active waveform, synced queue
│   ├── 02-arc-composer.png         # 1440×900 AI Vibe-Arc Composer sparkline & steered track badges
│   ├── 03-up-next-synced.png       # 1440×900 next-track crossfade proving Now Playing badge sync
│   ├── 04-lyrics-synced.png        # 1440×900 time-synced lyrics tab with active cue highlight
│   ├── 05-home-feed.png            # 1440×900 Home catalog grid view (20 original tracks)
│   ├── 06-settings-modal.png       # 1440×900 optional Gemini API key modal & keyboard shortcuts
│   ├── 07-rea-lab.png              # 1440×900 Under the Hood (REA Lab) slide-over drawer
│   ├── 08-laptop-1280x720.png      # 1280×720 responsive laptop viewport check
│   ├── 09-mobile-stage.png         # 390×844 mobile Stage pane with compact search & visualizer
│   └── 10-mobile-queue.png         # 390×844 mobile Queue & Lyrics pane check
├── tests/
│   └── vibearc.test.ts             # Unit and regression tests for queue state, arcs, lyrics, storage, colors, and URL routing
└── src/
    ├── main.tsx                    # React entry point mounting the app inside StrictMode
    ├── index.css                   # Base theme styles, OKLCH color variables, glass surfaces, sliders, and animations
    ├── App.tsx                     # Main app shell tying together audio playback, hash routing, shortcuts, and file imports
    ├── types/
    │   └── music.ts                # Shared TypeScript types for tracks, queue items, arcs, color palettes, and settings
    ├── data/
    │   └── catalog.ts              # 20 original synth tracks, cover themes, synced lyric cues, and 12 mood steering chips
    ├── state/
    │   └── queueReducer.ts         # Three-zone queue reducer with deduped inserts, pinned shuffle, and 80-entry action log
    ├── utils/
    │   ├── artists.ts              # Builds URL slugs and in-app artist profiles from catalog track metadata
    │   ├── artwork.ts              # Generates procedural album covers and extracts contrast-safe OKLCH color palettes
    │   ├── audioEngine.ts          # Plays both synthesized catalog tracks and dropped-in local audio files via Web Audio
    │   ├── lrcParser.ts            # Parses imported .lrc lyric files safely and formats playback timestamps
    │   ├── persistence.ts          # Loads and saves user preferences in localStorage with validation and safe defaults
    │   ├── router.ts               # Parses and formats hash URLs so every view, tab, and panel has its own route
    │   └── vibeArc.ts              # Turns mood prompts into energy curves locally, with optional Gemini API enhancement
    └── components/
        ├── AmbientBackdrop.tsx     # Blurred cover wash and animated OKLCH color glow behind the interface
        ├── ArcComposerBar.tsx      # Open arc prompt bar with one-click presets, clear button, and sparkline
        ├── ArcSparkline.tsx        # Compact SVG chart comparing target and actual track energies along an arc
        ├── ArtistProfileView.tsx   # In-app profile view for each original Web Audio synth artist and their tracks
        ├── BrowseViews.tsx         # Home, Explore, Library, and Search pages with play, queue, and like controls
        ├── PlayerBar.tsx           # Persistent bottom playback bar with scrubbing, transport, speed, volume, and repeat
        ├── PlayerStage.tsx         # Expanded Now Playing view with cover art, live FFT spectrum bars, and quick actions
        ├── QueuePanel.tsx          # Side panel with Up Next (drag and keyboard reorder), Lyrics, Arc, and Details tabs
        ├── ReaLabDrawer.tsx        # Slide-over drawer comparing YouTube Music findings, live action logs, and palette swatches
        ├── SettingsModal.tsx       # Modal for optional browser-only Gemini API key setup and keyboard shortcut reference
        ├── Sidebar.tsx             # Collapsible desktop sidebar navigation links with live library count
        └── TopBar.tsx              # Header bar with search input, route state badge, AI status, REA Lab, and settings triggers
```

## REA Findings Summary (Sanitized)

| Subsystem | Observed on Desktop YT Music (`docs/rea-notes.md`) | Reimagined in VibeArc |
| --- | --- | --- |
| Ambient Backdrop | Flat dark desktop canvas; blurred backdrop gated behind `isMwebModernizationEnabled`; 0 `getImageData` / gradient canvas calls in `ytmusicweb`. | Always-on desktop OKLCH ambient halo extracted client-side via `getImageData()`. |
| Queue & Chips | 3-zone queue (20 primary + 13 `subHeaderChipCloud` chips + 50 `is-automix` items) using `SHIFT_AUTOPLAY_ITEMS`, `MOVE_ITEM`, pinned `SHUFFLE`, `INSERT_AFTER_CURRENT_VIDEO`. | Mirrors 3-zone architecture with deduplicated inserts, drag + keyboard reorder, and AI Vibe-Arc curve steering. |
| Synced Lyrics | 0 `timedLyricsData` / `cueRange` / `startTimeMilliseconds` hits in desktop `ytmusicweb` bundle; relies on `musicDescriptionShelfRenderer` + generic `[data-time]` seek. | Full time-synced lyrics + hardened `.lrc` import, active glow, annotations, and `prefers-reduced-motion` scroll. |

*Strictly excluded from all research and repository files: cookies, auth tokens, DRM, media stream decryption/URLs, session IDs, and personal account data.*
