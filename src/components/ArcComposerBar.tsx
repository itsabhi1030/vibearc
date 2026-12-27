import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Loader2,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ArcPlan } from '../types/music';
import { ARC_PRESETS } from '../utils/vibeArc';
import { ArcSparkline } from './ArcSparkline';

interface ArcComposerBarProps {
  activePlan: ArcPlan | null;
  isComposing: boolean;
  notice: string | null;
  onCompose: (prompt: string) => void;
  onSelectTrack: (trackId: string) => void;
}

/**
 * Natural-language Vibe-Arc prompt bar with concise non-clipping preset pills,
 * overflow scroll controls, and an optional inline energy-curve sparkline.
 */
export function ArcComposerBar({
  activePlan,
  isComposing,
  notice,
  onCompose,
  onSelectTrack,
}: ArcComposerBarProps) {
  const [prompt, setPrompt] = useState('');
  const [showSparkline, setShowSparkline] = useState(true);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const stripRef = useRef<HTMLDivElement | null>(null);

  const updateScrollAffordance = () => {
    const el = stripRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };

  useEffect(() => {
    updateScrollAffordance();
    window.addEventListener('resize', updateScrollAffordance);
    return () => window.removeEventListener('resize', updateScrollAffordance);
  }, []);

  const scrollStrip = (dir: -1 | 1) => {
    stripRef.current?.scrollBy({ left: dir * 180, behavior: 'smooth' });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || isComposing) return;
    onCompose(prompt.trim());
  };

  return (
    <section
      className="va-glass-tint mx-3 mt-2.5 shrink-0 rounded-2xl p-2.5 md:mx-6 md:mt-3 md:p-3"
      aria-label="AI Vibe-Arc Composer"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <div className="relative flex flex-1 items-center gap-2">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-black"
            style={{
              background: 'linear-gradient(135deg, var(--va-accent), var(--va-primary))',
            }}
          >
            <Wand2 className="h-4 w-4" />
          </div>
          <div className="relative flex flex-1 items-center">
            <input
              type="text"
              value={prompt}
              maxLength={400}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder='Describe your own arc (e.g., "chill focus build, no vocals first")...'
              aria-label="Vibe-Arc prompt"
              className="h-9 w-full rounded-xl border border-white/[0.08] bg-black/35 pl-3 pr-9 text-xs text-white placeholder:text-zinc-500 transition focus:border-white/25 focus:outline-none sm:h-10 sm:pl-3.5 sm:text-sm"
            />
            {prompt && (
              <button
                type="button"
                onClick={() => setPrompt('')}
                aria-label="Clear arc prompt"
                className="absolute right-2 flex h-6 w-6 items-center justify-center rounded-full text-zinc-400 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={isComposing || !prompt.trim()}
            className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-black transition hover:brightness-110 disabled:opacity-50 sm:h-10 sm:px-4"
            style={{
              background: 'linear-gradient(135deg, var(--va-accent), var(--va-primary))',
              boxShadow: '0 8px 24px -10px var(--va-glow)',
            }}
          >
            {isComposing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>Steer Arc</span>
          </button>
        </div>

        {activePlan && (
          <div className="flex items-center gap-2 border-t border-white/[0.07] pt-2 lg:w-[270px] lg:border-l lg:border-t-0 lg:pl-3 lg:pt-0">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span
                  className="font-mono-tech rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-black"
                  style={{ background: 'var(--va-accent)' }}
                >
                  {activePlan.engine === 'gemini' ? 'Gemini' : 'Local'} · {activePlan.shape}
                </span>
                <span className="truncate text-[11px] text-zinc-300">
                  {activePlan.points.length} upcoming
                </span>
              </div>
              {showSparkline && (
                <div className="mt-1">
                  <ArcSparkline
                    plan={activePlan}
                    height={36}
                    compact
                    onSelectTrack={onSelectTrack}
                  />
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowSparkline((s) => !s)}
              aria-label={showSparkline ? 'Hide arc sparkline' : 'Show arc sparkline'}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white"
            >
              {showSparkline ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        )}
      </form>

      {/* Preset pills with crisp short labels, scroll buttons, and edge-fade mask */}
      <div className="mt-2 flex items-center gap-1.5">
        <span className="shrink-0 text-[10px] font-medium uppercase tracking-wider text-zinc-500">
          Presets:
        </span>

        {canScrollLeft && (
          <button
            type="button"
            onClick={() => scrollStrip(-1)}
            aria-label="Scroll presets left"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-zinc-300 hover:bg-white/[0.14] hover:text-white"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
        )}

        <div
          ref={stripRef}
          onScroll={updateScrollAffordance}
          className="va-scroll-x-hide flex flex-1 flex-nowrap items-center gap-1.5 overflow-x-auto py-0.5 md:flex-wrap"
          style={
            canScrollRight || canScrollLeft
              ? {
                  maskImage: `linear-gradient(to right, ${canScrollLeft ? 'transparent 0%, black 24px' : 'black 0%'}, ${canScrollRight ? 'black calc(100% - 24px), transparent 100%' : 'black 100%'})`,
                  WebkitMaskImage: `linear-gradient(to right, ${canScrollLeft ? 'transparent 0%, black 24px' : 'black 0%'}, ${canScrollRight ? 'black calc(100% - 24px), transparent 100%' : 'black 100%'})`,
                }
              : undefined
          }
        >
          {ARC_PRESETS.map((preset) => {
            const active = activePlan?.prompt === preset.prompt;
            return (
              <button
                key={preset.shortLabel}
                type="button"
                title={preset.prompt}
                aria-pressed={active}
                onClick={() => onCompose(preset.prompt)}
                className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                  active
                    ? 'border-white/25 bg-white/[0.14] text-white'
                    : 'border-white/[0.08] bg-white/[0.04] text-zinc-300 hover:border-white/20 hover:bg-white/[0.09] hover:text-white'
                }`}
              >
                {preset.shortLabel}
              </button>
            );
          })}
        </div>

        {canScrollRight && (
          <button
            type="button"
            onClick={() => scrollStrip(1)}
            aria-label="Scroll presets right"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-zinc-300 hover:bg-white/[0.14] hover:text-white"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {notice && (
        <div
          role="status"
          className="mt-2 rounded-lg border border-amber-400/25 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200"
        >
          {notice}
        </div>
      )}
    </section>
  );
}
