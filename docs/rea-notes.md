# YouTube Music UI Architecture Lab — Field Notes

Passive structural inspection of `https://music.youtube.com` using the `rea` MCP server against a signed-out desktop Chrome 160 session (`CDP 127.0.0.1:9222`).

> **Scope & Sanitization Guardrails**
> - Focused strictly on UI architecture, custom element hierarchy, state machines, direct event listeners, CSS/layout mechanics, and sanitized value-free JSON shapes.
> - **Excluded:** cookies, auth tokens, raw request/response headers, storage values, DRM, audio stream URLs/decryption, session tracking IDs (`cpn`, `plid`, `ei`, `qclc`, `fexp`), personal account data, and raw proprietary JS source dumps.
> - **No `.har` file was supplied**, and inspection was strictly passive (no automated clicks, navigation, or JS evaluation).

---

## 1. Evidence & Artifacts Inventory

### Saved Artifacts (`C:\Users\Abhishek\Documents\ytm-rea-lab\artifacts\`)
- `01-initial-player-view.png` — Visible desktop viewport screenshot (signed-out, playing track, `UP NEXT` tab active, bottom persistent player bar, pure dark canvas).
- `architecture-evidence.json` — Sanitized structured summary of counts, listeners, Redux actions, state machines, API paths, and gaps.

### REA Evidence IDs (in-session ledger)
| Operation | Evidence ID | Notes |
| --- | --- | --- |
| `list_browser_targets` | `ev_1118ebc22805fce33a1f8edf22f7b89f66deea6ed1a8a4e3009fee21d7c188d6` | `Chrome/160.0.8195.44`, 1 HTTP(S) page target (`/watch?v=<id>&list=<id>`) |
| `capture_web_screenshot` | `ev_ace2ff5041549dc8d5de6339cffc65c5e84df464978a85c676452f5e2a815b16` | Exported to `artifacts\01-initial-player-view.png` (1,751,595 bytes) |
| `inspect_web_page` (parent) | `ev_f474d49f7d81776cb8c47334efc25cf304b8e3bca958dc984f73076aca517bfe` | 22,172 DOM nodes, 2,768 AX nodes, 26 same-origin scripts, 12 same-origin resources |
| `inspect_analysis_view` (summary) | `ev_6b08eab031b5c4829070d24223f31a54a7df75461cb9bafc887a38b90ecddd6e` | Summary view (`policy_filtered` + `attach_limited`) |
| `inspect_analysis_view` (resources) | `ev_a737c5396bc0f4d641c443497812ec7d75f3d1ba4db04ef23f193dc173703d78` | App/player JS/CSS inventory |
| `inspect_analysis_view` (network) | `ev_42cd9cc9a8a27eb06151d6a51166046e10ebe38e95be430f4e3a9366d157b2c6` | 1 attach-window `POST /api/stats/qoe` (204) |
| `observe_web_session` | `ev_4677019419bc9ef5b72da62263f218e1faa58e18030513ffaddebc81ae332b00` | 5,000 ms passive window; no navigation/failure events (`timeline: []`) |
| `inspect_web_event_listeners` (`ytmusic-player-bar`) | `ev_7208140c6b5315e81bef871141bba9684817ac35517d906b41de9acd09398b7d` | 5 direct listeners + inline script association |
| `inspect_web_event_listeners` (`ytmusic-player-page`) | `ev_fdbb92ce78479b1ac1abeb60066912730ec32051f41393b81bdd442229121f67` | 3 direct listeners (`transitionend`, `animationend`, `yt-get-context-provider`) |
| `inspect_web_event_listeners` (`ytmusic-player-queue`) | `ev_c145c0de4ebfd0b2851d51fcecc164efaf43be1ee71edecfdc4e1fba50c2827d` | 2 direct listeners (`yt-rendererstamper-finished`, `ytmusic-reorderable-list-drop`) |
| `inspect_web_event_listeners` (`ytmusic-player-queue-item`) | `ev_9d5069d5b617b1783e22c80013bac388d2a6ea6364f719c98c0652637e119052` | 7 direct listeners (focus/blur capture, contextmenu, pointer start) |
| `inspect_web_event_listeners` (`tp-yt-paper-tab`) | `ev_05e861621a9bb7dcc67c0fe8c6ba47e30bfdcd90e486af64ed0dc37106a4ddef` | 13 direct listeners (focus/blur, mouse/touch/tap, keydown/keyup) |

### Frontend Shell Stack (Observed)
- **Framework:** Polymer v2 Web Components + ShadyDOM (`webcomponents-sd.js`, `custom-elements-es5-adapter.js`), `web-animations-next-lite.min.js`, `lottie-light.js`, `scheduler.js`.
- **Main Bundles (same-origin):** `ytmusicweb` (~5.19 MB JS, ~1.49 MB CSS), `player_es6/.../base.js` (~2.83 MB), `remote.js` (~121 KB), `offline.js` (~108 KB), `www-player.css` (~579 KB).
- **Client ID:** `WEB_REMIX` (`cplayer=UNIPLAYER`).
- **Storage footprint (values not inspected):** ~13.03 MB (`13,026,546` bytes).
- **Completeness Limits:** Prior network/console activity before attach is unavailable; 5 scripts and 37 resources on disallowed origins were excluded by policy (`allowed_origins: ["https://music.youtube.com"]`), along with 169 unattributed-origin scripts.

---

## 2. Area 1 — "Up Next" Queue & Dynamic Mood/Radio Tuning Chips

### Observed Live DOM & Visual Structure
Inside `ytmusic-tab-renderer` (when `isQueue` is active):
1. **`ytmusic-queue-header-renderer`** — Shows *"Playing from / Your queue"* and a `Save` chip (`is-save-queue-to-playlist-enabled`).
2. **Auto-play Toggle Row** — `<tp-yt-paper-toggle-button id="automix">` (*"Auto-play — Add similar content to the end of the queue"*), active (blue) in the screenshot.
3. **`<ytmusic-player-queue id="..." is-select-autoplay-item-enabled>`** splits the queue into **three distinct zones**:
   - **Primary queue (`queue.items`):** **20** `<ytmusic-player-queue-item>` nodes (no `is-automix` attribute; **1** carries `selected` and displays an equalizer/speaker icon).
   - **Inline steering chip cloud (`<ytmusic-chip-cloud-renderer id="steering-chips">`):** **Surprise finding** — although hidden *below the fold* in `01-initial-player-view.png`, **13 radio/mood/language tuning chips ARE present even in signed-out mode!** Their labels from the accessibility tree are:
     `All` *(selected)*, `Popular`, `Discover`, `Deep cuts`, `Romance`, `Party`, `Chill`, `Hindi`, `Indian other languages`, `Tamil`, `Indian indie`, `Desi hip-hop`, `Indian film music`.
   - **Auto-play / Automix tail (`queue.automixItems`):** **50** `<ytmusic-player-queue-item is-automix>` nodes directly below the steering chip cloud (**70 total** queue items).
   - *(Separately, the underlying `<ytmusic-browse-response>` home feed has its own `<ytmusic-chip-cloud-renderer>` with 11 mood/activity chips.)*

### Observed State Architecture & Ordering Semantics (Redux-style Store)
The `ytmusicweb` bundle maintains two separate arrays plus coordination flags in `queue` state:
- **Core slices:** `items`, `automixItems`, `selectedItemIndex`, `nextQueueItemId`, `autoplay`, `hasShownAutoplay`, `hasUserChangedDefaultAutoplayMode`, `steeringChips`, `isFetchingChipSteer`, `isGenerating`, `isInfinite`, `isRaarEnabled`, `isRaarSkip`, `repeatMode`, `shuffleEndpoints`, `playbackContentMode`, `queueContextParams`, `responsiveSignals.videoInteraction`, `impressedVideoIds`, `header`.
- **Two-zone ordering & `SHIFT_AUTOPLAY_ITEMS`:** Primary user/context tracks stay in `items`; auto-recommended continuation tracks stay in `automixItems`. When playback advances past the primary list, `SHIFT_AUTOPLAY_ITEMS` removes from `automixItems` and appends to `items` (`i_a(a, payload, a.length, false, 0)`).
- **Insert vs. Play Next:**
  - `QUEUE_PLAY_NEXT` uses `queueInsertPosition: "INSERT_AFTER_CURRENT_VIDEO"`.
  - `QUEUE_PLAY_LAST` corresponds to `"INSERT_AT_END"`.
  - `UPDATE_ITEMS` keeps everything up through `currentIndex + 1` intact (`c.slice(0, currentIndex + 1)`) and replaces only the *future* tail!
- **Shuffle (`SHUFFLE`):** Preserves the currently playing item at index `0` (removes `items[currentIndex]`, Fisher-Yates shuffles the rest, then `unshift(current)`).
- **Drag-and-Drop Reordering:** Direct listener on `ytmusic-player-queue` handles `ytmusic-reorderable-list-drop` (with `{dragEl}`). The drag delegate computes `fromIndex` / `toIndex` (adjusting `toIndex - 1` when dragging downward and ignoring no-op moves `toIndex === fromIndex || toIndex === fromIndex + 1`) before dispatching `MOVE_ITEM`.
- **Song / Video Dual Counterparts:** `playlistPanelVideoWrapperRenderer` wraps a `primaryRenderer` (and counterpart renderer) so `<ytmusic-av-toggle>` (`Song` / `Video`) can switch playback format without losing queue position.

### Observed Chip Filtering & Steering Flow
1. On initial `/youtubei/v1/next` response, the app checks `tabRenderer.content.musicQueueRenderer.subHeaderChipCloud.chipCloudRenderer` and dispatches `ADD_STEERING_CHIPS`, stamping each chip's `navigationEndpoint.fetchContentsCommand.index` to its array index.
2. When a user selects a chip:
   - Dispatches `SET_SELECTED_CHIP_INDEX` (updates `chipCloudChipRenderer.isSelected` immutably).
   - Dispatches `SET_IS_FETCHING_CHIP_STEER` (`true`).
   - Sends a continuation/update request using `queueContextParams` and `queueUpdateSection`.
3. Depending on the returned `syncMode` / `queueUpdateSection`:
   - `QUEUE_UPDATE_SYNC_MODE_OVERWRITE_LOCAL` → overwrites local queue.
   - `QUEUE_UPDATE_SECTION_AUTOPLAY` → dispatches `REPLACE_AUTOMIX_ITEMS` (re-tunes upcoming auto-play tracks without disturbing the playing item or primary queue).
   - `QUEUE_UPDATE_SECTION_QUEUE` → clears future items after `currentIndex` and inserts the newly tuned list via `UPDATE_ITEMS`.
- **Chip scroll preservation:** `ytmusic-chip-cloud-renderer` listens for `yt-rendererstamper-finished` to restore `scrollLeft` across re-renders (gated by `music_web_enable_chip_cloud_scroll_preservation`).
- **Responsive radio feedback:** When `music_enable_responsive_radio_client` is enabled, queue skips/impressions append `videoInteraction` signals via `ADD_RESPONSIVE_SIGNALS` and attach `queueContextParams` to subsequent fetches.

### Sanitized Request / Response Shapes (from Bundle, Not Live HAR)
**Endpoints referenced in `ytmusicweb`:** `/youtubei/v1/next`, `/youtubei/v1/music/get_queue`, `/youtubei/v1/browse`, `/youtubei/v1/guide`, `/youtubei/v1/streaming_panel`.

```json
// Add-to-queue / Play-next command shape
{
  "queueAddEndpoint": {
    "queueTarget": {
      "videoId": "<string>",
      "onEmptyQueue": { "watchEndpoint": { "videoId": "<string>" } }
    },
    "queueInsertPosition": "INSERT_AFTER_CURRENT_VIDEO | INSERT_AT_END",
    "commands": [{ "addToToastAction": { "item": { "notificationTextRenderer": { "successResponseText": "<object>" } } } }]
  }
}

// /youtubei/v1/music/get_queue request parameter shape
{
  "playlistId": "<string?>",
  "videoIds": ["<string>"],
  "params": "<string?>",
  "queueContextParams": "<string?>",
  "queueInsertPosition": "<string?>"
}

// Steering chip path inside /youtubei/v1/next response
"contents.singleColumnMusicWatchNextResultsRenderer.tabbedRenderer.watchNextTabbedResultsRenderer.tabs[0].tabRenderer.content.musicQueueRenderer.subHeaderChipCloud.chipCloudRenderer.chips[].chipCloudChipRenderer"
```

*Unknown / Not Observed:* Live serialized JSON payloads returned by `/youtubei/v1/next` and `/youtubei/v1/music/get_queue` (no `.har` captured).

---

## 3. Area 2 — Ambient Artwork Styling & Persistent Playback Across Navigation

### Ambient Artwork Color Extraction & Gradients
- **Visual observation (`01-initial-player-view.png`):** On desktop Chrome, the watch page canvas behind the large square album artwork is **pure flat dark (`#030303`/`#000`)** with **no ambient artwork gradient or blur halo**.
- **Architectural reason (observed in `ytmusic-player-page` template):**
  ```html
  <template is="dom-if" if="[[isMwebModernizationEnabled]]">
    <div class="background-image" aria-hidden="true" hidden$="[[videoMode]]">
      <yt-img-shadow class="background-thumbnail" object-fit="COVER"
                     thumbnail="[[backgroundThumbnail]]"
                     width="[[getBackgroundThumbnailWidth()]]"></yt-img-shadow>
    </div>
    <div class="background-gradient" aria-hidden="true" hidden$="[[videoMode]]"></div>
    ...
  </template>
  ```
  The blurred artwork layer (`.background-image` + `.background-gradient`) is gated behind `isMwebModernizationEnabled` (mobile web modernization) and hidden in `videoMode`.
- **No client-side pixel extraction in `ytmusicweb`:** Regex scans of the entire 5.19 MB bundle found **0 hits** for `getImageData`, `createLinearGradient`, or `createRadialGradient`.
- **Server-supplied palette architecture (used on browse banners, cards, buttons):**
  - Responses provide `colorPalettes.{darkThemePalette, lightThemePalette}` (keys include `directionalLightStopPrimary`, `thirdGradientColor`, `textPrimary`, `additiveBackground`), `gradientColorConfig[].{darkThemeColor, lightThemeColor, startLocation}` (compiled into `linear-gradient(to bottom, ...)`), `vibrantColorPalette.iconInactiveColor`, `darkColorPalette.iconInactiveColor`, `basicColorData.backgroundColor`, and `sampledThumbnailColor.{red, green, blue}`.
  - Note: for our own reimagined player, **client-side canvas / median-cut / OKLCH extraction** from local cover art (with smooth CSS custom-property transitions and `prefers-reduced-motion` support) will actually look *richer* on desktop than YouTube Music's desktop web view!

### Persistent Playback Shell & Layout State Machine
**Observed DOM hierarchy under `<ytmusic-app-layout>`:**
- `<ytmusic-nav-bar>` (top search + logo + cast + sign-in)
- `<tp-yt-app-drawer>` + `<ytmusic-guide-renderer>` (persistent left sidebar: `Home`, `Explore`, `Library`, `Sign in` CTA)
- Browse / Search slot: `<ytmusic-browse-response>` and `<ytmusic-search-page hidden>` stay **sibling slots** inside `<ytmusic-app-layout>`.
- `<ytmusic-player-page>` (contains `<ytmusic-player>`, `<ytmusic-av-toggle>`, `<tp-yt-paper-tabs>`, `<ytmusic-tab-renderer>`) — stays mounted as a sibling of the browse/search slot!
- `<ytmusic-player-bar>` (persistent bottom bar: progress slider, prev/play-pause/next, time display, mini thumb + metadata, like/dislike/menu, volume + expanding menu, repeat, shuffle, open-miniplayer / collapse chevron).

**Observed `playerUiState` State Machine:**
- States: `INACTIVE`, `PLAYER_BAR_ONLY`, `MINIPLAYER`, `MINIPLAYER_IN_PLAYER_PAGE`, `PLAYER_PAGE_OPEN`, `FULLSCREEN`, `HIDDEN`.
- Nested `playerPageUiState`: e.g. `FULL_PLAYER_VIEW`.
- Toggling player page open/closed (`sCb` helper):
  - If open (`PLAYER_PAGE_OPEN` or `MINIPLAYER_IN_PLAYER_PAGE`) → collapse to `MINIPLAYER` (if `miniPlayerRequired` / video mode) or `PLAYER_BAR_ONLY`, setting `player-page-open` false.
  - Otherwise → open to `PLAYER_PAGE_OPEN` (and on mobile landscape + `FULL_PLAYER_VIEW`, auto-fullscreen).
- `ytmusic-player-page` attaches direct `transitionend` and `animationend` listeners to synchronize visibility/DOM state with CSS transitions; `playerUiState` reflects to HTML attributes (`player-ui-state`, `player-page-open`, `player-visible`) on `ytmusic-app-layout`, `ytmusic-player-page`, `ytmusic-player`, and `ytmusic-player-bar`.
- On SPA route changes (`yt-navigate`, `yt-navigate-start`), scroll positions are saved and only the browse/search slot updates while `<ytmusic-player>` and `<ytmusic-player-bar>` remain mounted for uninterrupted playback.
- **Toast offset coordination:** Toast notifications read `getComputedStyle(document.documentElement).getPropertyValue("--ytmusic-player-bar-height")` so toasts float cleanly above the player bar.

**Key CSS Custom Properties Observed:**
`--ytmusic-nav-bar-height`, `--ytmusic-player-bar-height`, `--ytmusic-player-bar-fullscreen-progress-bar-inset`, `--ytmusic-player-page-inner-height`, `--ytmusic-player-queue-item-thumbnail-size`, `--ytmusic-background-overlay-background`, `--ytmusic-brand-background-solid`, `--ytmusic-sticky-element-shadow-color`, `--ytmusic-play-button-background-color`, `--ytmusic-play-button-active-background-color`, `--ytmusic-play-button-active-scale-factor`.

**Persisted UI Preferences Map (Observed):**
`volume` (`SET_VOLUME`), `playback_rate` (`SET_PLAYBACK_RATE`), `autoplay` (`SET_AUTOPLAY_ENABLED`), `has_user_changed_default_autoplay_mode`, `repeat` (`SET_REPEAT`), `guide_collapsed` (`SET_GUIDE_COLLAPSED_STATE`).

**Keyboard Shortcuts Registered by `ytmusic-player-bar`:**
`r` (repeat), `m` (mute), `l` / `shift+right` (+10s), `h` / `shift+left` (-10s), `shift+l` / `ctrl+shift+right` (+1s), `shift+h` / `ctrl+shift+left` (-1s), `+` (like), `_` (dislike).

---

## 4. Area 3 — Lyrics Tab, Synced Scrolling & Click-to-Seek

### Key Finding: Desktop Web Bundle Has No Timed/Synced Lyrics Model
Scanning all 5.19 MB of the loaded desktop `ytmusicweb` bundle yielded:
- **0 hits** for `timedLyricsData`, `timedLyricsModel`, `cueRange`, `startTimeMilliseconds`, `endTimeMilliseconds`, `syncType`, `activeLyric`, `karaoke`, `syllable`, or `ytmusic-timed-lyrics*` components.
- The **only** lyric-related identifiers in `ytmusicweb` are:
  `MUSIC_PAGE_TYPE_TRACK_LYRICS`, `MUSIC_WEB_ENABLE_CPN_IN_LYRIC_IMPRESSION`, `computeIsTrackLyricsPage`, `isTrackLyricsPage`, `logLyricEventCommand`, `lyricImpressionEvent`, and `serializedLyricInfo` (plus ID3 frame labels `SYLT`/`USLT` inside a media metadata table).
- **Rendered component:** When the `LYRICS` tab (`MUSIC_PAGE_TYPE_TRACK_LYRICS`) is selected, `<ytmusic-tab-renderer>` swaps in `<ytmusic-description-shelf-renderer>` (backed by `musicDescriptionShelfRenderer`, applied with `fullbleed` class). It logs `lyricImpressionEvent` with `serializedLyricInfo` on visibility.
- *(Inference: time-synced karaoke-style lyrics on YouTube Music are either implemented on native mobile clients / a newer experiment flag or would require a separate chunk not loaded in this desktop session — not directly observed here.)*

### Observed Timestamp & Scrubber Click-to-Seek Mechanics
Even without timed lyrics lines in `ytmusicweb`, the app already uses clean, reusable seek mechanics:
1. **Inline timestamp links (`ytmusic-description-shelf-renderer`):** `updateTimestampAriaLabels()` scans `yt-formatted-string a` elements matching `/^\d{1,2}:\d{2}(:\d{2})?$/` and converts each into an accessible duration `aria-label`.
2. **Generic `[data-time]` click/keyboard seek handler:** Reads `Number(currentTarget.getAttribute("data-time"))`, sets `tabindex="0"`, and binds both `click` and `Enter`/`Space` `keydown` to call `seekTo(seconds, true)` (preventing default scroll/bubble).
3. **Progress bar scrubbing (`<tp-yt-paper-slider>` on `ytmusic-player-bar`):** Handles both `change` (`onUserSeek` using `target.value`) and `immediate-value-change` (`onProgressBarImmediateValueChange` using `target.immediateValue`), gated on `getProgressState().allowSeeking` and `isFinite(value)` before calling `playerApi.seekTo(...)`.
4. **Previous-track restart threshold:** Pressing Previous when `getCurrentTime() > 5` calls `seekTo(0)` instead of jumping to the previous queue item!
5. **Scroll-into-view pattern:** Lists across the bundle use `scrollIntoView({ behavior: prefersReducedMotion ? "instant" : "smooth", block: "nearest", inline: "center" })` — a clean pattern we can adopt directly for **our own** synced LRC/WebVTT lyrics engine!

---

## 5. Signed-Out Mode Differences & Capture Gaps

| Feature / Aspect | Status in This Capture | Notes |
| --- | --- | --- |
| Radio/mood steering chips (`UP NEXT`) | **Present** (13 chips) | Below the fold in the scrollable queue, between the 20 primary items and 50 automix items. |
| Auto-play toggle & automix tail | **Present** (ON, 50 items) | Works without sign-in. |
| `Save` queue to playlist button | Visible (`Save` tab) | Inferred: prompts sign-in when clicked in signed-out mode. |
| Library, custom playlists, personalized mixes | **Gated** | Sidebar and header display `Sign in` CTAs (*"Sign in to create and share playlists, get personalised recommendations and more."*). |
| Ambient blurred artwork backdrop on desktop | **Not active** | Present in template behind `isMwebModernizationEnabled`, hidden on desktop web. |
| `LYRICS` tab DOM / live track lyrics | **Not mounted during capture** | Capture happened with `UP NEXT` active; passive inspection did not click `LYRICS`. Only static `musicDescriptionShelfRenderer` support was found in the loaded `ytmusicweb` bundle. |
| `COMMENTS` & `RELATED` tab DOMs | **Not mounted during capture** | Tab buttons observed; content not clicked/captured. |
| Live `/youtubei/v1/next` & `music/get_queue` JSON bodies | **Not captured** | No `.har` file provided yet; request/response shapes above come from `ytmusicweb` bundle references. |
| `player_es6/.../base.js` internals | **Not analyzed** | Not part of the 5 captured element listener records (listeners all resolved into `ytmusicweb`). |

### Optional Follow-Up (if you want live Lyrics & HAR verification before designing)
1. Click the **`LYRICS`** tab in Chrome so we can capture a second screenshot (`02-lyrics-tab.png`) and inspect the live lyrics DOM (to confirm whether this track shows static text or synced lines on your account/build).
2. *(Optional)* Scroll down inside `UP NEXT` so the 13 steering chips are visible and capture `03-steering-chips.png`.
3. *(Optional)* Export a DevTools Network `.har` after clicking a steering chip and `LYRICS` into `artifacts\ytm-session.har` so `inspect_web_network_capture` can document exact value-free JSON shapes.

---

## 6. Design Takeaways for Our Original Reimagined Player

When we design our new original player (new brand/name, royalty-free / local audio, deployable frontend + AI twist), we can keep the **best UX patterns** and **level up every gap** we just uncovered:
1. **Two-zone smart queue (`Up Next` + `Auto-queue`)** with persistent currently-playing anchor, `Play Next` vs `Add to Queue`, drag-and-drop reorder, non-destructive shuffle (keep active track at index 0), and 5-second previous-track restart rule.
2. **Always-accessible inline tuning chips** (e.g. mood, energy, tempo, era, language, familiarity) that re-tune *only* the upcoming auto-queue tail — plus an **AI twist** (e.g., natural-language vibe prompt or dynamic arc planner: *"warm up slowly from chill lo-fi to upbeat synth"*).
3. **True desktop ambient artwork styling** — extract dominant + accent palette client-side from cover art (using offscreen canvas → OKLCH contrast-safe tokens) to drive animated CSS radial gradients, player bar glow, and scrim contrast across both mini-bar and expanded views, while keeping playback 100% persistent across SPA views.
4. **First-class synced lyrics engine** — support local `.lrc` / `.vtt` (plus optional Whisper/timestamp alignment AI twist for local audio!), click-to-seek on every line with `Enter`/`Space` keyboard support, smart auto-scroll that yields when the user scrolls manually (with a *"Re-sync"* pill), and `prefers-reduced-motion` compliance.
5. **Clean state persistence** (`volume`, `playbackRate`, `repeat`, `autoplay`, `sidebarCollapsed`) and full keyboard shortcut map.
