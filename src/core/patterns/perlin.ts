/**
 * Seeded 2D Perlin (gradient) noise with fractal octaves and domain warping.
 * Gradient noise is smooth and band-limited, so it reads as flowing waves rather than
 * the blocky look of value noise.
 */

const GRADS: [number, number][] = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2;
  return [Math.cos(a), Math.sin(a)];
});

const permCache = new Map<number, Uint8Array>();

/** 512-entry permutation table for a seed (Mulberry32 shuffle). */
function perm(seed: number): Uint8Array {
  const key = Math.round(seed) | 0;
  let p = permCache.get(key);
  if (p) return p;
  let s = (key * 2654435761) >>> 0 || 1;
  const rnd = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const base = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [base[i], base[j]] = [base[j], base[i]];
  }
  p = new Uint8Array(512);
  for (let i = 0; i < 512; i++) p[i] = base[i & 255];
  permCache.set(key, p);
  return p;
}

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Single-octave Perlin noise, roughly in [-1, 1]. */
export function perlin2(x: number, y: number, seed: number): number {
  const p = perm(seed);
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const X = xi & 255;
  const Y = yi & 255;
  const dot = (h: number, dx: number, dy: number) => {
    const g = GRADS[h & 15];
    return g[0] * dx + g[1] * dy;
  };
  const aa = dot(p[p[X] + Y], xf, yf);
  const ba = dot(p[p[X + 1] + Y], xf - 1, yf);
  const ab = dot(p[p[X] + Y + 1], xf, yf - 1);
  const bb = dot(p[p[X + 1] + Y + 1], xf - 1, yf - 1);
  const u = fade(xf);
  const v = fade(yf);
  const top = aa + (ba - aa) * u;
  const bot = ab + (bb - ab) * u;
  // Max magnitude of 2D gradient noise with unit gradients is √½; rescale to ±1.
  return (top + (bot - top) * v) * Math.SQRT2;
}

/** Fractal (fBm) Perlin noise normalised to roughly [-1, 1]. */
export function perlinFbm(x: number, y: number, seed: number, octaves: number, roughness: number): number {
  const oct = Math.max(1, Math.min(8, Math.round(octaves)));
  const pers = Math.min(0.95, Math.max(0.05, roughness));
  let sum = 0;
  let amp = 1;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < oct; o++) {
    // Offset each octave so lattice points don't line up.
    sum += amp * perlin2(x * freq + o * 19.19, y * freq + o * 7.77, seed + o * 101);
    norm += amp;
    amp *= pers;
    freq *= 2;
  }
  return sum / norm;
}

/**
 * Domain-warped fBm: the sample point is pushed around by two other noise fields first,
 * which turns blobs into swirls and ribbons ("flowing" look).
 */
export function warpedPerlin(
  x: number,
  y: number,
  seed: number,
  octaves: number,
  roughness: number,
  warp: number,
): number {
  if (warp <= 0) return perlinFbm(x, y, seed, octaves, roughness);
  const qx = perlinFbm(x + 5.2, y + 1.3, seed + 11, 3, 0.5);
  const qy = perlinFbm(x + 1.7, y + 9.2, seed + 23, 3, 0.5);
  return perlinFbm(x + warp * qx, y + warp * qy, seed, octaves, roughness);
}
