import {
  ArrowLeft,
  Cpu,
  Heart,
  ListPlus,
  Pause,
  Play,
  PlusCircle,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import type { ArtistProfile } from '../utils/artists';
import { getTrackArtworkUrl } from '../utils/artwork';
import { formatTime } from '../utils/lrcParser';
import type { SteeringChipId, Track } from '../types/music';

interface ArtistProfileViewProps {
  profile: ArtistProfile;
  currentTrackId: string;
  isPlaying: boolean;
  likedIds: string[];
  onBackHome: () => void;
  onPlayTrack: (track: Track) => void;
  onPlayNext: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onToggleLike: (trackId: string) => void;
  onSelectTag: (chip: SteeringChipId) => void;
}

/**
 * In-app artist profile page for VibeArc's original Web Audio synth personas
 * (and locally imported audio), avoiding fabricated external URLs.
 */
export function ArtistProfileView({
  profile,
  currentTrackId,
  isPlaying,
  likedIds,
  onBackHome,
  onPlayTrack,
  onPlayNext,
  onAddToQueue,
  onToggleLike,
  onSelectTag,
}: ArtistProfileViewProps) {
  const heroTrack = profile.tracks[0];
  const heroArt = getTrackArtworkUrl(heroTrack, 320);

  return (
    <div className="va-scroll h-full overflow-y-auto px-4 py-5 md:px-6">
      <a
        href="#/"
        onClick={(e) => {
          e.preventDefault();
          onBackHome();
        }}
        className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.1] hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Home
      </a>

      <section className="va-glass-tint mb-6 flex flex-col gap-5 rounded-3xl p-5 sm:flex-row sm:items-center md:p-6">
        <img
          src={heroArt}
          alt={profile.name}
          className="h-28 w-28 shrink-0 rounded-2xl border border-white/15 object-cover shadow-2xl sm:h-36 sm:w-36"
        />
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-200">
              {profile.isLocal ? <ShieldCheck className="h-3 w-3" /> : <Cpu className="h-3 w-3" />}
              {profile.isLocal ? 'Local Browser Audio' : 'Original Web Audio Synth Persona'}
            </span>
            {profile.genres.map((g) => (
              <span
                key={g}
                className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-0.5 text-[10px] font-medium text-zinc-300"
              >
                {g}
              </span>
            ))}
          </div>

          <h1 className="font-display text-2xl font-bold tracking-tight text-white md:text-3xl">
            {profile.name}
          </h1>
          <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-zinc-300 md:text-sm">
            {profile.bio}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-zinc-300">
            <span className="font-mono-tech rounded-lg bg-white/[0.06] px-2.5 py-1">
              {profile.avgBpm} BPM avg
            </span>
            <span className="rounded-lg bg-white/[0.06] px-2.5 py-1">
              {Math.round(profile.avgEnergy * 100)}% energy
            </span>
            <span className="rounded-lg bg-white/[0.06] px-2.5 py-1">
              {Math.round(profile.avgValence * 100)}% valence
            </span>
            {profile.keys.length > 0 && (
              <span className="font-mono-tech rounded-lg bg-white/[0.06] px-2.5 py-1">
                Key: {profile.keys.join(', ')}
              </span>
            )}
          </div>
        </div>
      </section>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-bold text-white">
          Catalog Tracks ({profile.tracks.length})
        </h2>
        <div className="flex flex-wrap gap-1.5">
          {profile.tags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => onSelectTag(tag as SteeringChipId)}
              className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-medium text-zinc-300 transition hover:bg-white/[0.12] hover:text-white"
            >
              #{tag}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        {profile.tracks.map((track) => {
          const active = track.id === currentTrackId;
          const liked = likedIds.includes(track.id);
          return (
            <div
              key={track.id}
              className={`flex flex-wrap items-center gap-3 rounded-2xl border p-3 transition ${
                active
                  ? 'border-white/25 bg-white/[0.1]'
                  : 'border-white/[0.07] bg-white/[0.03] hover:bg-white/[0.07]'
              }`}
            >
              <button
                type="button"
                onClick={() => onPlayTrack(track)}
                aria-label={active && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-black shadow transition hover:scale-105"
                style={{ background: 'linear-gradient(135deg, var(--va-accent), var(--va-primary))' }}
              >
                {active && isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="ml-0.5 h-4 w-4 fill-current" />
                )}
              </button>

              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold text-white">{track.title}</div>
                <div className="truncate text-xs text-zinc-400">
                  {track.album} · {track.year} · {track.description}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-zinc-400">
                  <span className="font-mono-tech">{track.bpm} BPM</span>
                  <span className="flex items-center gap-0.5">
                    <Zap className="h-2.5 w-2.5" style={{ color: 'var(--va-accent)' }} aria-hidden="true" />
                    {Math.round(track.energy * 100)}%
                  </span>
                  <span>{track.isVocal ? 'Vocal' : 'Instrumental'}</span>
                  <span className="font-mono-tech">{formatTime(track.duration)}</span>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onPlayNext(track)}
                  className="flex items-center gap-1 rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 transition hover:bg-white/[0.14]"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  Next
                </button>
                <button
                  type="button"
                  onClick={() => onAddToQueue(track)}
                  className="flex items-center gap-1 rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 transition hover:bg-white/[0.14]"
                >
                  <ListPlus className="h-3.5 w-3.5" />
                  Queue
                </button>
                <button
                  type="button"
                  onClick={() => onToggleLike(track.id)}
                  aria-label={liked ? `Unlike ${track.title}` : `Like ${track.title}`}
                  className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                    liked
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-white/[0.06] text-zinc-400 hover:bg-white/[0.14] hover:text-white'
                  }`}
                >
                  <Heart className={`h-3.5 w-3.5 ${liked ? 'fill-current' : ''}`} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
