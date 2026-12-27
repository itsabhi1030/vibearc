import type { ExtractedPalette } from '../types/music';

interface AmbientBackdropProps {
  artworkUrl: string;
  palette: ExtractedPalette;
  isFullscreen: boolean;
}

/**
 * Real client-side ambient halo driven by Canvas getImageData() -> OKLCH tokens.
 * Directly addresses the desktop YouTube Music gap where .background-image /
 * .background-gradient are gated behind isMwebModernizationEnabled.
 */
export function AmbientBackdrop({ artworkUrl, palette, isFullscreen }: AmbientBackdropProps) {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#05060a]"
      aria-hidden="true"
    >
      {/* Soft blurred artwork wash */}
      {artworkUrl && (
        <div
          key={artworkUrl}
          className="absolute -inset-[12%] scale-110 blur-[92px] saturate-[1.45] va-ambient-transition"
          style={{
            backgroundImage: `url(${artworkUrl})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            opacity: isFullscreen ? 0.48 : 0.3,
          }}
        />
      )}

      {/* OKLCH Primary Halo */}
      <div
        className="va-orb-animate va-ambient-transition absolute -left-[12%] -top-[18%] h-[68vh] w-[62vw] rounded-full blur-[120px]"
        style={{
          background: `radial-gradient(circle, ${palette.primaryCss} 0%, transparent 72%)`,
          opacity: isFullscreen ? 0.42 : 0.3,
        }}
      />

      {/* OKLCH Accent Halo */}
      <div
        className="va-orb-animate va-ambient-transition absolute -bottom-[22%] -right-[10%] h-[62vh] w-[56vw] rounded-full blur-[130px]"
        style={{
          background: `radial-gradient(circle, ${palette.accentCss} 0%, transparent 74%)`,
          opacity: isFullscreen ? 0.28 : 0.2,
          animationDelay: '-8s',
        }}
      />

      {/* Subtle studio scrim for guaranteed text contrast */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 38% 35%, rgba(6,7,12,0.28) 0%, rgba(5,6,10,0.82) 72%, rgba(4,5,8,0.95) 100%)',
        }}
      />

      {/* Subtle dot texture */}
      <div
        className="absolute inset-0 opacity-[0.035]"
        style={{
          backgroundImage: 'radial-gradient(rgba(255,255,255,0.85) 1px, transparent 1px)',
          backgroundSize: '26px 26px',
        }}
      />
    </div>
  );
}
