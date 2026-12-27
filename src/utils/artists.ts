import type { Track } from '../types/music';

/** Converts an artist display name into a clean, URL-safe slug (e.g. "Arjun & Tape" -> "arjun-tape"). */
export function getArtistSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'artist';
}

export interface ArtistProfile {
  slug: string;
  name: string;
  isLocal: boolean;
  tracks: Track[];
  genres: string[];
  avgBpm: number;
  avgEnergy: number;
  avgValence: number;
  keys: string[];
  tags: string[];
  bio: string;
}

/**
 * Builds an honest in-app profile from an artist's actual catalog tracks.
 * All built-in artists are original fictional studio personas generated for
 * copyright-free Web Audio API synthesis (no external links fabricated).
 */
export function getArtistProfileBySlug(
  slug: string,
  catalog: Track[],
): ArtistProfile | null {
  const safeSlug = getArtistSlug(slug);
  const tracks = catalog.filter((t) => getArtistSlug(t.artist) === safeSlug);
  if (tracks.length === 0) return null;

  const first = tracks[0];
  const isLocal = tracks.every((t) => Boolean(t.isLocal));
  const genres = [...new Set(tracks.map((t) => t.genre))];
  const keys = [...new Set(tracks.map((t) => t.synth?.keyName).filter((k): k is string => Boolean(k)))];
  const tags = [...new Set(tracks.flatMap((t) => t.tags))];
  const avgBpm = Math.round(tracks.reduce((sum, t) => sum + t.bpm, 0) / tracks.length);
  const avgEnergy = tracks.reduce((sum, t) => sum + t.energy, 0) / tracks.length;
  const avgValence = tracks.reduce((sum, t) => sum + t.valence, 0) / tracks.length;

  const bio = isLocal
    ? 'Audio files imported directly from your device. Playback and metadata stay 100% local in your browser and never upload anywhere.'
    : `Original VibeArc studio persona created for copyright-free ${genres.join(' / ')} Web Audio synthesis. Audio is generated live in your browser from chord, bass, arpeggio, and filter recipes—not streamed from YouTube Music or any third-party catalog.`;

  return {
    slug: safeSlug,
    name: first.artist,
    isLocal,
    tracks,
    genres,
    avgBpm,
    avgEnergy,
    avgValence,
    keys,
    tags,
    bio,
  };
}
