import type { LyricCue } from '../types/music';

const TIME_TAG_RE = /\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g;
const META_TAG_RE = /^\[(ti|ar|al|by|offset|length|re|ve):.*\]$/i;
const MAX_LINE_LEN = 400;
const MAX_TIME_SEC = 60 * 60 * 12; // 12-hour sanity ceiling

/**
 * Parses standard .lrc lyrics into chronologically sorted LyricCue entries.
 * Handles UTF-8 BOM, CRLF endings, metadata tags, [offset:ms], multi-timestamp
 * chorus lines, 0/1/2/3-digit fractional seconds, and negative/out-of-order times.
 */
export function parseLrc(lrcText: string): LyricCue[] {
  if (!lrcText || typeof lrcText !== 'string') return [];

  const sanitized = lrcText.replace(/^\uFEFF/, '');
  const cues: LyricCue[] = [];
  let offsetMs = 0;

  const lines = sanitized.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const offsetMatch = line.match(/^\[offset:([+-]?\d+)\]$/i);
    if (offsetMatch) {
      const parsedOffset = Number(offsetMatch[1]);
      if (Number.isFinite(parsedOffset)) {
        offsetMs = Math.max(-600_000, Math.min(600_000, parsedOffset));
      }
      continue;
    }
    if (META_TAG_RE.test(line)) continue;

    const matches = [...line.matchAll(TIME_TAG_RE)];
    if (matches.length === 0) continue;

    const text = line.replace(TIME_TAG_RE, '').trim().slice(0, MAX_LINE_LEN);
    if (!text) continue;

    for (const m of matches) {
      const minutes = Number(m[1]);
      const seconds = Number(m[2]);
      if (!Number.isFinite(minutes) || !Number.isFinite(seconds) || seconds >= 60) {
        continue;
      }
      const fracRaw = m[3] ?? '0';
      const frac = Number(fracRaw) / Math.pow(10, fracRaw.length);
      const rawTime = minutes * 60 + seconds + frac + offsetMs / 1000;
      if (!Number.isFinite(rawTime)) continue;
      const time = Math.max(0, Math.min(MAX_TIME_SEC, Number(rawTime.toFixed(3))));
      cues.push({
        time,
        text,
        annotation: 'Imported from local .lrc file',
        section: 'LRC',
      });
    }
  }

  return cues.sort((a, b) => a.time - b.time);
}

/** Formats non-negative finite seconds as m:ss (or h:mm:ss when >= 1 hour). */
export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }
  return `${m}:${s.toString().padStart(2, '0')}`;
}
