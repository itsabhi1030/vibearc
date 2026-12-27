import { useId } from 'react';
import type { ArcPlan } from '../types/music';

interface ArcSparklineProps {
  plan: ArcPlan;
  height?: number;
  compact?: boolean;
  onSelectTrack?: (trackId: string) => void;
}

function clampEnergy(v: number): number {
  if (!Number.isFinite(v)) return 0.5;
  return Math.max(0, Math.min(1, v));
}

/**
 * Interactive SVG sparkline plotting target arc energy (dashed) vs. actual
 * scheduled track energy (solid gradient line). Uses useId() so multiple
 * instances on screen never collide on SVG gradient IDs.
 */
export function ArcSparkline({
  plan,
  height = 56,
  compact = false,
  onSelectTrack,
}: ArcSparklineProps) {
  const gradientId = useId();
  const safePoints = plan.points.filter(
    (p) => Number.isFinite(p.targetEnergy) && Number.isFinite(p.actualEnergy),
  );

  if (safePoints.length === 0) {
    return (
      <div className="flex h-8 items-center justify-center text-[10px] text-zinc-500">
        No upcoming arc points
      </div>
    );
  }

  const width = compact ? 220 : 320;
  const padX = 12;
  const padY = 10;
  const innerW = width - padX * 2;
  const innerH = Math.max(12, height - padY * 2);
  const n = safePoints.length;

  const xFor = (i: number) => (n === 1 ? width / 2 : padX + (i / (n - 1)) * innerW);
  const yFor = (energy: number) => padY + (1 - clampEnergy(energy)) * innerH;

  const targetPoints = safePoints.map((p, i) => `${xFor(i)},${yFor(p.targetEnergy)}`).join(' ');
  const actualPoints = safePoints.map((p, i) => `${xFor(i)},${yFor(p.actualEnergy)}`).join(' ');
  const areaPath =
    n > 1
      ? `M ${xFor(0)},${height - padY} ` +
        safePoints.map((p, i) => `L ${xFor(i)},${yFor(p.actualEnergy)}`).join(' ') +
        ` L ${xFor(n - 1)},${height - padY} Z`
      : '';

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        style={{ height }}
        role="img"
        aria-label={`Energy arc sparkline: ${plan.summary}`}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--va-accent)" stopOpacity="0.34" />
            <stop offset="100%" stopColor="var(--va-primary)" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {[0.25, 0.5, 0.75].map((lvl) => (
          <line
            key={lvl}
            x1={padX}
            y1={yFor(lvl)}
            x2={width - padX}
            y2={yFor(lvl)}
            stroke="rgba(255,255,255,0.08)"
            strokeDasharray="2 4"
            strokeWidth="1"
          />
        ))}

        {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}

        {n > 1 && (
          <>
            <polyline
              points={targetPoints}
              fill="none"
              stroke="rgba(255,255,255,0.42)"
              strokeWidth="1.5"
              strokeDasharray="4 3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <polyline
              points={actualPoints}
              fill="none"
              stroke="var(--va-accent)"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}

        {safePoints.map((pt, i) => (
          <g
            key={`${pt.trackId}_${i}`}
            className={onSelectTrack ? 'cursor-pointer' : undefined}
            onClick={() => onSelectTrack?.(pt.trackId)}
          >
            <circle
              cx={xFor(i)}
              cy={yFor(pt.actualEnergy)}
              r={compact ? 3 : 4}
              fill="var(--va-accent)"
              stroke="#06070c"
              strokeWidth="1.5"
            />
            <title>
              #{i + 1} {pt.title} ({Math.round(pt.actualEnergy * 100)}% energy · target{' '}
              {Math.round(pt.targetEnergy * 100)}%) — {pt.reason}
            </title>
          </g>
        ))}
      </svg>
      {!compact && (
        <div className="mt-1 flex items-center justify-between text-[11px] text-zinc-400">
          <span className="flex items-center gap-1.5">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ background: 'var(--va-accent)' }}
            />
            Scheduled tracks
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-3 border-t border-dashed border-zinc-400" />
            Target arc
          </span>
          <span className="font-mono-tech uppercase tracking-wide text-zinc-300">{plan.shape}</span>
        </div>
      )}
    </div>
  );
}
