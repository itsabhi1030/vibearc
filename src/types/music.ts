export type SteeringChipId =
  | 'all'
  | 'popular'
  | 'discover'
  | 'deep-cuts'
  | 'chill'
  | 'focus'
  | 'energize'
  | 'late-night'
  | 'instrumental'
  | 'vocal'
  | 'indie'
  | 'synth';

export interface SteeringChip {
  id: SteeringChipId;
  label: string;
  description: string;
}

export type PlayerUiState =
  | 'INACTIVE'
  | 'PLAYER_BAR_ONLY'
  | 'PLAYER_PAGE_OPEN'
  | 'FULLSCREEN';

export type RepeatMode = 'NONE' | 'ALL' | 'ONE';
export type AppView = 'home' | 'explore' | 'library' | 'search';
export type SidePanelTab = 'up-next' | 'lyrics' | 'arc' | 'details';

export interface LyricCue {
  time: number; // seconds
  text: string;
  annotation: string;
  section?: string;
}

export interface SynthRecipe {
  keyName: string;
  rootMidi: number;
  scaleIntervals: number[];
  chordProgressions: number[][]; // scale degree triads/7ths
  bpm: number;
  style:
    | 'ambient'
    | 'synthwave'
    | 'lofi'
    | 'house'
    | 'indie'
    | 'jazz'
    | 'classical'
    | 'dnb'
    | 'techno'
    | 'downtempo';
  filterCutoff: number;
  arpDensity: number; // 0..1
  padWarmth: number; // 0..1
  drumLevel: number; // 0..1
  bassLevel: number; // 0..1
  reverbMix: number; // 0..1
  swing: number; // 0..0.15
}

export type ArtworkMotif =
  | 'rings'
  | 'waves'
  | 'monolith'
  | 'prism'
  | 'grid'
  | 'orbits'
  | 'horizon'
  | 'bloom';

export interface ArtworkTheme {
  baseColor: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  motif: ArtworkMotif;
  seed: number;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  year: number;
  genre: string;
  duration: number; // seconds
  bpm: number;
  energy: number; // 0..1
  valence: number; // 0..1
  popularity: number; // 0..1 (higher = popular, lower = deep cut)
  discovery: number; // 0..1 (higher = fresh discovery)
  isVocal: boolean;
  tags: SteeringChipId[];
  description: string;
  artworkTheme: ArtworkTheme;
  synth?: SynthRecipe;
  lyrics: LyricCue[];
  isLocal?: boolean;
  localAudioUrl?: string;
  artworkUrl?: string;
}

export interface QueueItem {
  uid: string;
  trackId: string;
  source: 'primary' | 'automix' | 'local';
  whyHere?: string;
  targetEnergy?: number;
  stageLabel?: string;
}

export type QueueActionType =
  | 'PLAY_TRACK_NOW'
  | 'QUEUE_PLAY_NEXT'
  | 'QUEUE_PLAY_LAST'
  | 'SHIFT_AUTOPLAY_ITEMS'
  | 'MOVE_ITEM'
  | 'REMOVE_ITEM'
  | 'REMOVE_AUTOMIX_ITEM'
  | 'SHUFFLE'
  | 'SET_INDEX'
  | 'REPLACE_AUTOMIX_ITEMS'
  | 'UPDATE_ITEMS'
  | 'SET_SELECTED_CHIP_INDEX'
  | 'APPLY_VIBE_ARC'
  | 'SET_AUTOPLAY_ENABLED'
  | 'SET_REPEAT'
  | 'ADD_LOCAL_TRACK'
  | 'CLEAR_LOG';

export interface QueueActionLogEntry {
  id: string;
  timestamp: string;
  action: QueueActionType;
  insertPosition?: 'INSERT_AFTER_CURRENT_VIDEO' | 'INSERT_AT_END';
  summary: string;
  countDelta?: string;
}

export interface ArcStage {
  label: string;
  startSlot: number;
  endSlot: number;
  targetEnergy: number;
  targetValence: number;
  vocalPreference: 'instrumental' | 'vocal' | 'any';
  preferredTags: SteeringChipId[];
  targetBpmMin: number;
  targetBpmMax: number;
}

export interface ArcPoint {
  slot: number;
  trackId: string;
  title: string;
  artist: string;
  targetEnergy: number;
  actualEnergy: number;
  stageLabel: string;
  reason: string;
}

export interface ArcPlan {
  prompt: string;
  createdAt: string;
  engine: 'local' | 'gemini';
  shape: 'rise' | 'fall' | 'arch' | 'valley' | 'steady';
  summary: string;
  stages: ArcStage[];
  points: ArcPoint[];
}

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface OklchColor {
  l: number; // 0..1
  c: number; // 0..0.4
  h: number; // 0..360
}

export interface ExtractedSwatch {
  role: 'dominant' | 'vibrant' | 'secondary' | 'highlight' | 'glow';
  hex: string;
  rgb: RgbColor;
  oklch: OklchColor;
  cssOklch: string;
}

export interface ExtractedPalette {
  swatches: ExtractedSwatch[];
  primaryCss: string;
  accentCss: string;
  glowCss: string;
  surfaceTintCss: string;
  borderGlowCss: string;
  extractedAt: string;
  trackId: string;
}

export interface GeminiSettings {
  enabled: boolean;
  apiKey: string;
  model: string;
}

export interface PersistedPrefs {
  volume: number; // 0..1
  playback_rate: number; // 0.5..2
  autoplay: boolean;
  repeat: RepeatMode;
  sidebar_collapsed: boolean;
  liked_track_ids: string[];
  gemini: GeminiSettings;
}
