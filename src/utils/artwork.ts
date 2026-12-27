import type {
  ExtractedPalette,
  ExtractedSwatch,
  OklchColor,
  RgbColor,
  Track,
} from '../types/music';

const MAX_CACHE_ENTRIES = 80;
const artworkCache = new Map<string, string>();
const paletteCache = new Map<string, ExtractedPalette>();

function setBoundedCache<V>(cache: Map<string, V>, key: string, value: V): void {
  if (cache.size >= MAX_CACHE_ENTRIES && !cache.has(key)) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, value);
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function rgbToHex({ r, g, b }: RgbColor): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(Number.isFinite(v) ? v : 0)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

function srgbToLinear(c: number): number {
  const v = Math.max(0, Math.min(255, c)) / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

/**
 * Relative WCAG luminance (0..1) for contrast verification in tests and palette clamping.
 */
export function getRelativeLuminance(rgb: RgbColor): number {
  return (
    0.2126 * srgbToLinear(rgb.r) +
    0.7152 * srgbToLinear(rgb.g) +
    0.0722 * srgbToLinear(rgb.b)
  );
}

/**
 * Converts 8-bit sRGB into perceptual OKLCH space (Björn Ottosson OKLab transform).
 */
export function rgbToOklch(rgb: RgbColor): OklchColor {
  const r = srgbToLinear(rgb.r);
  const g = srgbToLinear(rgb.g);
  const b = srgbToLinear(rgb.b);

  const l_ = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s_ = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const a = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const bLab = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;

  const C = Math.sqrt(a * a + bLab * bLab);
  let H = (Math.atan2(bLab, a) * 180) / Math.PI;
  if (H < 0) H += 360;

  return {
    l: Number(Math.max(0, Math.min(1, Number.isFinite(L) ? L : 0)).toFixed(3)),
    c: Number(Math.max(0, Math.min(0.4, Number.isFinite(C) ? C : 0)).toFixed(3)),
    h: Number((Number.isFinite(H) ? H : 0).toFixed(1)),
  };
}

function formatOklch(o: OklchColor, alpha?: number): string {
  if (alpha !== undefined) {
    return `oklch(${o.l.toFixed(3)} ${o.c.toFixed(3)} ${o.h.toFixed(1)} / ${alpha.toFixed(2)})`;
  }
  return `oklch(${o.l.toFixed(3)} ${o.c.toFixed(3)} ${o.h.toFixed(1)})`;
}

/**
 * Computes accessible clamped dark-mode OKLCH tokens from dominant/vibrant/secondary RGBs.
 * Exported directly so unit tests can verify extreme palettes (black, white, neon yellow).
 */
export function buildTokensFromRgbClusters(
  trackId: string,
  dominant: RgbColor,
  vibrant: RgbColor,
  secondary: RgbColor,
): ExtractedPalette {
  const domOklch = rgbToOklch(dominant);
  const vibOklch = rgbToOklch(vibrant);
  const secOklch = rgbToOklch(secondary);

  const primaryToken: OklchColor = {
    l: Math.max(0.44, Math.min(0.66, vibOklch.l)),
    c: Math.max(0.08, Math.min(0.22, vibOklch.c * 1.15)),
    h: vibOklch.h,
  };
  // Guarantees crisp readability under dark #05060a chip/button ink on every cover!
  const accentToken: OklchColor = {
    l: Math.max(0.74, Math.min(0.84, Math.max(vibOklch.l, secOklch.l) + 0.12)),
    c: Math.max(0.09, Math.min(0.2, secOklch.c * 1.1)),
    h: secOklch.c > 0.03 ? secOklch.h : vibOklch.h,
  };
  const glowToken: OklchColor = {
    l: Math.max(0.28, Math.min(0.42, domOklch.l + 0.08)),
    c: Math.max(0.06, Math.min(0.18, Math.max(domOklch.c, vibOklch.c))),
    h: domOklch.c > 0.04 ? domOklch.h : vibOklch.h,
  };

  const makeSwatch = (
    role: ExtractedSwatch['role'],
    rgb: RgbColor,
    overrideOklch?: OklchColor,
  ): ExtractedSwatch => {
    const oklch = overrideOklch ?? rgbToOklch(rgb);
    return {
      role,
      hex: rgbToHex(rgb),
      rgb,
      oklch,
      cssOklch: formatOklch(oklch),
    };
  };

  return {
    swatches: [
      makeSwatch('dominant', dominant),
      makeSwatch('vibrant', vibrant),
      makeSwatch('secondary', secondary),
      makeSwatch('highlight', vibrant, accentToken),
      makeSwatch('glow', vibrant, glowToken),
    ],
    primaryCss: formatOklch(primaryToken),
    accentCss: formatOklch(accentToken),
    glowCss: formatOklch(glowToken, 0.58),
    surfaceTintCss: formatOklch(
      { l: 0.18, c: Math.min(0.05, glowToken.c * 0.45), h: glowToken.h },
      0.72,
    ),
    borderGlowCss: formatOklch(primaryToken, 0.34),
    extractedAt: new Date().toISOString(),
    trackId,
  };
}

/**
 * Generates deterministic procedural vinyl-sleeve artwork as a cached PNG data URL.
 */
export function getTrackArtworkUrl(track: Track, size = 512): string {
  if (track.artworkUrl) return track.artworkUrl;
  if (typeof document === 'undefined') return '';
  const cacheKey = `${track.id}_${size}`;
  const existing = artworkCache.get(cacheKey);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const { baseColor, primaryColor, secondaryColor, accentColor, motif, seed } =
    track.artworkTheme;
  const rng = seededRandom(seed);

  const bg = ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, baseColor);
  bg.addColorStop(0.52, primaryColor);
  bg.addColorStop(1, baseColor);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 4; i++) {
    const cx = rng() * size;
    const cy = rng() * size;
    const radius = size * (0.34 + rng() * 0.38);
    const orb = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    const col = i % 3 === 0 ? secondaryColor : i % 3 === 1 ? accentColor : primaryColor;
    orb.addColorStop(0, col);
    orb.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.55 + rng() * 0.25;
    ctx.fillStyle = orb;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const cx = size / 2;
  const cy = size / 2;
  ctx.save();

  switch (motif) {
    case 'rings': {
      for (let i = 0; i < 7; i++) {
        const r = size * (0.1 + i * 0.055);
        ctx.strokeStyle = i % 2 === 0 ? accentColor : 'rgba(255,255,255,0.45)';
        ctx.globalAlpha = 0.22 + (7 - i) * 0.08;
        ctx.lineWidth = Math.max(1.5, size * (0.008 - i * 0.0007));
        ctx.beginPath();
        ctx.arc(
          cx + (rng() - 0.5) * size * 0.06,
          cy + (rng() - 0.5) * size * 0.06,
          r,
          rng() * Math.PI * 0.4,
          Math.PI * 2 - rng() * Math.PI * 0.3,
        );
        ctx.stroke();
      }
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.075, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'waves': {
      for (let layer = 0; layer < 8; layer++) {
        const yBase = size * (0.28 + layer * 0.085);
        const amp = size * (0.03 + rng() * 0.045);
        const freq = 1.6 + layer * 0.35;
        const phase = rng() * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, size);
        for (let x = 0; x <= size; x += 6) {
          const y =
            yBase +
            Math.sin((x / size) * Math.PI * freq + phase) * amp +
            Math.cos((x / size) * Math.PI * freq * 0.5) * (amp * 0.4);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(size, size);
        ctx.closePath();
        ctx.fillStyle =
          layer % 3 === 0 ? accentColor : layer % 3 === 1 ? secondaryColor : baseColor;
        ctx.globalAlpha = 0.16 + layer * 0.07;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 1.2;
        ctx.globalAlpha = 0.35;
        ctx.stroke();
      }
      break;
    }
    case 'monolith': {
      const grad = ctx.createLinearGradient(cx, size * 0.15, cx, size * 0.85);
      grad.addColorStop(0, accentColor);
      grad.addColorStop(0.55, 'rgba(255,255,255,0.28)');
      grad.addColorStop(1, baseColor);
      ctx.fillStyle = grad;
      ctx.globalAlpha = 0.88;
      ctx.fillRect(cx - size * 0.16, size * 0.16, size * 0.32, size * 0.68);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - size * 0.16, size * 0.16, size * 0.32, size * 0.68);
      ctx.strokeStyle = secondaryColor;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(size * 0.12, cy);
      ctx.lineTo(size * 0.88, cy);
      ctx.stroke();
      break;
    }
    case 'prism': {
      ctx.translate(cx, cy);
      ctx.rotate((rng() - 0.5) * 0.35);
      for (let i = 0; i < 4; i++) {
        const s = size * (0.38 - i * 0.07);
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.9, s * 0.72);
        ctx.lineTo(-s * 0.9, s * 0.72);
        ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? accentColor : secondaryColor;
        ctx.globalAlpha = 0.16 + i * 0.1;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.globalAlpha = 0.6;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      break;
    }
    case 'grid': {
      ctx.strokeStyle = accentColor;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1.5;
      const horizonY = size * 0.54;
      for (let i = -8; i <= 8; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + i * size * 0.03, horizonY);
        ctx.lineTo(cx + i * size * 0.18, size);
        ctx.stroke();
      }
      for (let r = 0; r < 9; r++) {
        const t = Math.pow(r / 8, 1.85);
        const y = horizonY + t * (size - horizonY);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(size, y);
        ctx.stroke();
      }
      const sun = ctx.createLinearGradient(0, size * 0.18, 0, horizonY);
      sun.addColorStop(0, accentColor);
      sun.addColorStop(1, secondaryColor);
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = sun;
      ctx.beginPath();
      ctx.arc(cx, horizonY - size * 0.02, size * 0.22, Math.PI, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'orbits': {
      ctx.translate(cx, cy);
      for (let i = 0; i < 5; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 5 + rng() * 0.3);
        ctx.strokeStyle = i % 2 === 0 ? accentColor : 'rgba(255,255,255,0.5)';
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, size * (0.2 + i * 0.055), size * (0.08 + i * 0.025), 0, 0, Math.PI * 2);
        ctx.stroke();
        const dotAngle = rng() * Math.PI * 2;
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = i % 2 === 0 ? '#fff' : accentColor;
        ctx.beginPath();
        ctx.arc(
          Math.cos(dotAngle) * size * (0.2 + i * 0.055),
          Math.sin(dotAngle) * size * (0.08 + i * 0.025),
          size * 0.018,
          0,
          Math.PI * 2,
        );
        ctx.fill();
        ctx.restore();
      }
      break;
    }
    case 'horizon': {
      const sunGlow = ctx.createRadialGradient(
        cx,
        size * 0.52,
        size * 0.02,
        cx,
        size * 0.52,
        size * 0.42,
      );
      sunGlow.addColorStop(0, '#ffffff');
      sunGlow.addColorStop(0.28, accentColor);
      sunGlow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = sunGlow;
      ctx.beginPath();
      ctx.arc(cx, size * 0.52, size * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = baseColor;
      ctx.fillRect(0, size * 0.58, size, size * 0.42);
      for (let i = 0; i < 16; i++) {
        const y = size * (0.61 + i * 0.022);
        const w = size * (0.36 - i * 0.015) * (0.6 + rng() * 0.5);
        ctx.fillStyle = i % 2 === 0 ? accentColor : 'rgba(255,255,255,0.45)';
        ctx.globalAlpha = 0.35 - i * 0.016;
        ctx.fillRect(cx - w / 2, y, w, 2.5);
      }
      break;
    }
    case 'bloom': {
      ctx.translate(cx, cy);
      for (let i = 0; i < 12; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI * 2) / 12);
        const petal = ctx.createLinearGradient(0, 0, 0, -size * 0.36);
        petal.addColorStop(0, 'rgba(255,255,255,0.08)');
        petal.addColorStop(0.65, i % 2 === 0 ? accentColor : secondaryColor);
        petal.addColorStop(1, 'rgba(255,255,255,0.42)');
        ctx.fillStyle = petal;
        ctx.globalAlpha = 0.28;
        ctx.beginPath();
        ctx.ellipse(0, -size * 0.19, size * 0.065, size * 0.18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.045, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
  ctx.restore();

  const vignette = ctx.createRadialGradient(cx, cy, size * 0.22, cx, cy, size * 0.72);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.48)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, size, size);

  ctx.globalAlpha = 0.055;
  for (let i = 0; i < 1400; i++) {
    const gx = rng() * size;
    const gy = rng() * size;
    ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#000000';
    ctx.fillRect(gx, gy, 1.5, 1.5);
  }
  ctx.globalAlpha = 1;

  const dataUrl = canvas.toDataURL('image/png');
  setBoundedCache(artworkCache, cacheKey, dataUrl);
  return dataUrl;
}

function colorDist(a: RgbColor, b: RgbColor): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function saturation(rgb: RgbColor): number {
  const max = Math.max(rgb.r, rgb.g, rgb.b) / 255;
  const min = Math.min(rgb.r, rgb.g, rgb.b) / 255;
  if (max === min) return 0;
  const l = (max + min) / 2;
  return l > 0.5 ? (max - min) / (2 - max - min) : (max - min) / (max + min);
}

/**
 * Extracts dominant, vibrant, and secondary RGB swatches from image pixels via
 * offscreen Canvas getImageData() and maps them to accessible OKLCH CSS tokens.
 */
export function extractPaletteFromDataUrl(
  trackId: string,
  imageUrl: string,
): Promise<ExtractedPalette> {
  if (!imageUrl || typeof document === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(buildFallbackPalette(trackId));
  }
  const cached = paletteCache.get(trackId);
  if (cached) return Promise.resolve(cached);

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const sampleSize = 48;
        const canvas = document.createElement('canvas');
        canvas.width = sampleSize;
        canvas.height = sampleSize;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(buildFallbackPalette(trackId));
          return;
        }
        ctx.drawImage(img, 0, 0, sampleSize, sampleSize);
        const { data } = ctx.getImageData(0, 0, sampleSize, sampleSize);

        const buckets = new Map<string, { r: number; g: number; b: number; count: number }>();
        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3];
          if (a < 180) continue;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const key = `${Math.floor(r / 24)}-${Math.floor(g / 24)}-${Math.floor(b / 24)}`;
          const prev = buckets.get(key);
          if (prev) {
            prev.r += r;
            prev.g += g;
            prev.b += b;
            prev.count += 1;
          } else {
            buckets.set(key, { r, g, b, count: 1 });
          }
        }

        if (buckets.size === 0) {
          resolve(buildFallbackPalette(trackId));
          return;
        }

        const clusters = [...buckets.values()]
          .map((c) => {
            const rgb: RgbColor = {
              r: Math.round(c.r / c.count),
              g: Math.round(c.g / c.count),
              b: Math.round(c.b / c.count),
            };
            return {
              rgb,
              oklch: rgbToOklch(rgb),
              count: c.count,
              sat: saturation(rgb),
            };
          })
          .sort((a, b) => b.count - a.count);

        const dominant = clusters[0].rgb;
        const chromatic = clusters.filter(
          (c) => c.oklch.l > 0.24 && c.oklch.l < 0.94 && c.sat > 0.14,
        );
        const vibrantPool = chromatic.length > 0 ? chromatic : clusters;
        const byVibrancy = [...vibrantPool].sort(
          (a, b) =>
            Math.sqrt(b.count) * (0.4 + b.sat * 2.8) * (0.6 + b.oklch.c * 3) -
            Math.sqrt(a.count) * (0.4 + a.sat * 2.8) * (0.6 + a.oklch.c * 3),
        );
        const vibrant = byVibrancy[0]?.rgb ?? dominant;
        const secondary =
          byVibrancy.find((c) => colorDist(c.rgb, vibrant) > 65)?.rgb ??
          clusters.find((c) => colorDist(c.rgb, vibrant) > 55 && c.oklch.l > 0.22)?.rgb ??
          vibrant;

        const palette = buildTokensFromRgbClusters(trackId, dominant, vibrant, secondary);
        setBoundedCache(paletteCache, trackId, palette);
        resolve(palette);
      } catch {
        resolve(buildFallbackPalette(trackId));
      }
    };
    img.onerror = () => resolve(buildFallbackPalette(trackId));
    img.src = imageUrl;
  });
}

export function buildFallbackPalette(trackId: string): ExtractedPalette {
  return buildTokensFromRgbClusters(
    trackId,
    { r: 30, g: 41, b: 82 },
    { r: 99, g: 102, b: 241 },
    { r: 45, g: 212, b: 191 },
  );
}
