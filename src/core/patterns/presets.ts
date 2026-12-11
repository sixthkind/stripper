import type { PresetName, PresetParams } from '../types';
import { warpedPerlin } from './perlin';

const TAU = Math.PI * 2;

/**
 * Where a cut sits across the finished piece. Patterns are fields over the physical
 * piece, so strips spaced apart by gaps sample the field at their real positions and the
 * pattern is never stretched.
 */
export interface PatternPoint {
  /** Position in strip-thicknesses from the pattern origin (equals the cut index with no gaps). */
  s: number;
  /** Position across the pattern width, 0..1 (may fall outside with gaps in sheet mode). */
  u: number;
  /** Position across the whole piece, 0..1 from the first cut to the last, for the side taper. Defaults to `u`. */
  edge?: number;
}

export interface PresetContext {
  /** Pattern width in strip-thicknesses (= strip count with no gaps). */
  n: number;
  /** pattern width / strip length – keeps ripples circular and noise isotropic. */
  aspect: number;
}

export const PRESET_LABELS: Record<PresetName, string> = {
  wave: 'Travelling wave',
  standing: 'Standing wave',
  ripple: 'Ripple',
  perlin: 'Perlin noise',
  flow: 'Flowing waves',
  noise: 'Value noise',
  chirp: 'Accelerating twist',
  diamond: 'Diamond lattice',
  dunes: 'Sand dunes',
  ridges: 'Mountain ridges',
  terraces: 'Contour terraces',
  pebbles: 'Pebbles',
  spiral: 'Spiral',
  interference: 'Interference',
  raindrops: 'Raindrops',
  chevron: 'Chevron',
};

/** Newer presets, listed separately under "Experiments" in the preset picker. */
export const EXPERIMENTAL_PRESETS: readonly PresetName[] = ['dunes', 'ridges', 'terraces', 'pebbles', 'spiral', 'interference', 'raindrops', 'chevron'];

/** `count` means something different per preset, so picking one resets it to a sensible value. */
export const PRESET_COUNT: Partial<Record<PresetName, number>> = {
  terraces: 5,
  raindrops: 5,
  chevron: 3,
};

export const DEFAULT_PRESET_PARAMS: PresetParams = {
  frequency: 2,
  phaseStep: 0.02,
  across: 1,
  falloff: 1.5,
  cx: 0.5,
  cy: 0.5,
  seed: 1,
  octaves: 3,
  roughness: 0.45,
  warp: 1.2,
  count: 5,
  taper: false,
  taperStrength: 1,
  taperStart: 0.5,
};

/** Triangle wave in [-1, 1] with period 1. */
function tri(x: number): number {
  const f = x - Math.floor(x);
  return 1 - 4 * Math.abs(f - 0.5);
}

// ---------------------------------------------------------------------------
// Seeded value noise (fbm), deterministic across runs.
function hash(ix: number, iy: number, seed: number): number {
  let h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const a = hash(ix, iy, seed);
  const b = hash(ix + 1, iy, seed);
  const c = hash(ix, iy + 1, seed);
  const d = hash(ix + 1, iy + 1, seed);
  return (a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy) * 2 - 1;
}

export function fbm(x: number, y: number, seed: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise(x * freq, y * freq, seed + o * 17);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

/** Triangle wave like `tri` but with rounded tips. */
function softTri(x: number): number {
  return Math.asin(-0.7 * Math.cos(TAU * x)) / Math.asin(0.7);
}

/** Distance with the cone tip at 0 rounded, so a ring centre is a dome, not a point. */
function roundDist(dx: number, dy: number): number {
  return Math.sqrt(dx * dx + dy * dy + 0.0016) - 0.04;
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}

/** |x| with the kink rounded off, so creases stay sawable. */
function softAbs(x: number, e: number): number {
  return Math.sqrt(x * x + e * e) - e;
}

/** Soft staircase: flat treads joined by rounded risers. `k` sets riser steepness. */
function softStep(x: number, k: number): number {
  const f = Math.floor(x);
  const t = x - f;
  const a = Math.pow(t, k);
  return f + a / (a + Math.pow(1 - t, k));
}

/** Skewed sine in [-1, 1]: one gentle slope and one steep one, smooth for a < 1. */
function skewWave(x: number, a: number): number {
  const th = TAU * x;
  return Math.atan2(a * Math.sin(th), 1 - a * Math.cos(th)) / Math.asin(a);
}

/**
 * Pebble field: rounded domes around seeded jittered points, valleys between them rounded
 * by a smooth minimum so no cut gets a sharp V.
 */
function pebbles(x: number, y: number, seed: number, jitter: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const k = 0.08;
  let sum = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx;
      const cy = iy + dy;
      const px = cx + 0.5 + jitter * (hash(cx, cy, seed) - 0.5);
      const py = cy + 0.5 + jitter * (hash(cx, cy, seed + 101) - 0.5);
      sum += Math.exp(-Math.hypot(x - px, y - py) / k);
    }
  }
  const dist = Math.max(0, -k * Math.log(sum));
  const t = clamp((dist - 0.1) / 0.55, 0, 1);
  return 1 - 2 * t * t * (3 - 2 * t);
}

// ---------------------------------------------------------------------------

/**
 * Displacement of the cut at `pt` and normalised position `v` (0..1 along the strip), in [-1, 1].
 */
export function presetDisplacement(
  name: PresetName,
  p: PresetParams,
  pt: PatternPoint,
  v: number,
  ctx: PresetContext,
): number {
  const { u, s: i } = pt;
  let d: number;
  switch (name) {
    case 'wave':
      d = Math.sin(TAU * (p.frequency * v + p.phaseStep * i));
      break;
    case 'standing':
      d = Math.sin(TAU * p.frequency * v) * Math.cos(TAU * (p.across * u + p.phaseStep * i));
      break;
    case 'ripple': {
      const r = Math.hypot((u - p.cx) * ctx.aspect, v - p.cy);
      d = Math.sin(TAU * (p.frequency * r - p.phaseStep * i)) * Math.exp(-p.falloff * r);
      break;
    }
    case 'perlin': {
      // Features per pattern width / per strip length; phase step drifts the field along
      // the strip from cut to cut, shearing it into diagonal flows.
      const x = u * Math.max(0.05, p.across) * 2;
      const y = v * Math.max(0.05, p.frequency) + p.phaseStep * i;
      d = Math.tanh(2.6 * warpedPerlin(x, y, p.seed, p.octaves, p.roughness, p.warp));
      break;
    }
    case 'flow': {
      // Sine waves whose phase is bent by Perlin noise: long, meandering ribbons.
      const x = u * Math.max(0.05, p.across);
      const y = v * Math.max(0.05, p.frequency) * 0.5;
      const bend = warpedPerlin(x, y, p.seed, p.octaves, p.roughness, p.warp * 0.5);
      d = Math.sin(TAU * (p.frequency * v + p.phaseStep * i + p.warp * 0.6 * bend));
      break;
    }
    case 'noise': {
      // Drift through noise space per cut so neighbours are related but not identical.
      const x = u * Math.max(0.25, p.across) * 2 + p.phaseStep * i;
      d = fbm(x, v * Math.max(0.25, p.frequency), Math.round(p.seed)) * 1.6;
      d = Math.max(-1, Math.min(1, d));
      break;
    }
    case 'chirp':
      d = Math.sin(TAU * (p.frequency * v + p.phaseStep * i * (0.25 + (1.5 * i) / Math.max(1, ctx.n))));
      break;
    case 'diamond':
      d = 0.5 * (tri(p.frequency * v + p.phaseStep * i) + tri(p.frequency * v - p.phaseStep * i));
      break;
    case 'dunes': {
      // Wind-blown ridges: gentle windward slope, steep slip face, crests bent by noise.
      const x = u * Math.max(0.05, p.across);
      const y = v * Math.max(0.05, p.frequency) * 0.5;
      const bend = warpedPerlin(x, y, p.seed, p.octaves, p.roughness, 0.6);
      const a = clamp(0.35 + 0.1 * p.warp, 0.2, 0.8);
      d = skewWave(p.frequency * v + p.phaseStep * i + p.warp * 0.4 * bend, a);
      break;
    }
    case 'ridges': {
      // Ridged noise: each octave folded with a rounded abs, giving sharp-looking crests
      // that are still round enough to saw.
      const x = u * Math.max(0.05, p.across) * 2;
      const y = v * Math.max(0.05, p.frequency) + p.phaseStep * i;
      // Capped at three octaves: finer ridges are too tight to saw.
      const oct = clamp(Math.round(p.octaves), 1, 3);
      let sum = 0, amp = 1, f = 1, norm = 0;
      for (let o = 0; o < oct; o++) {
        const n = warpedPerlin(x * f, y * f, p.seed + o * 31, 1, 0.5, (p.warp * 0.4) / f);
        sum += amp * (1 - softAbs(n * 1.6, 0.3));
        norm += amp;
        amp *= p.roughness;
        f *= 2;
      }
      // Squaring sharpens crests and widens the valleys; tanh keeps the valley floors round.
      const r = sum / norm;
      d = Math.tanh(3 * (r * r - 0.62));
      break;
    }
    case 'terraces': {
      // Topographic contour map: noise quantised into flat levels with rounded risers.
      // Broad, smooth base noise only: fine detail would turn every riser into a tight wiggle.
      const x = u * Math.max(0.05, p.across) * 1.2;
      const y = v * Math.max(0.05, p.frequency) * 0.6 + p.phaseStep * i;
      const oct = Math.min(2, Math.round(p.octaves));
      const h = (Math.tanh(2.4 * warpedPerlin(x, y, p.seed, oct, p.roughness, p.warp * 0.6)) + 1) / 2;
      const lv = clamp(Math.round(p.count), 2, 12);
      d = clamp((2 * softStep(h * lv, 2.2)) / lv - 1, -1, 1);
      break;
    }
    case 'pebbles': {
      // Isotropic cells: `frequency` pebbles along the strip, as many per unit across.
      const f = 2.5 * Math.max(0.2, p.frequency);
      d = pebbles(u * ctx.aspect * f + p.phaseStep * i, v * f, Math.round(p.seed), clamp(1.4 * p.roughness, 0, 0.95));
      break;
    }
    case 'spiral': {
      // Arms must be whole so the pattern closes on itself; the centre is eased flat.
      const dx = (u - p.cx) * ctx.aspect;
      const dy = v - p.cy;
      const r = Math.hypot(dx, dy);
      const arms = Math.max(1, Math.round(p.across));
      const core = 1 - Math.exp(-((r / 0.06) ** 2));
      d = Math.sin(arms * Math.atan2(dy, dx) + TAU * (p.frequency * r - p.phaseStep * i)) * core * Math.exp(-p.falloff * r);
      break;
    }
    case 'interference': {
      // Two ripple sources either side of the centre: moire-like beating bands.
      const ring = (sx: number) => {
        const r = roundDist((u - sx) * ctx.aspect, v - p.cy);
        return Math.sin(TAU * (1.5 * p.frequency * r - p.phaseStep * i)) * Math.exp(-p.falloff * r);
      };
      const half = (0.25 * p.across) / Math.max(0.1, ctx.aspect);
      d = Math.tanh(1.1 * (ring(p.cx - half) + ring(p.cx + half))) / Math.tanh(2.2);
      break;
    }
    case 'raindrops': {
      // Ripples from several seeded drops of different sizes.
      const seed = Math.round(p.seed);
      const drops = clamp(Math.round(p.count), 1, 12);
      let sum = 0;
      for (let k = 0; k < drops; k++) {
        const sx = 0.1 + 0.8 * hash(k, 1, seed);
        const sy = 0.1 + 0.8 * hash(k, 2, seed);
        const size = 0.5 + hash(k, 3, seed);
        const r = roundDist((u - sx) * ctx.aspect, v - sy);
        sum += size * Math.sin(TAU * (2 * p.frequency * r - hash(k, 4, seed) - p.phaseStep * i)) * Math.exp(-p.falloff * r);
      }
      d = Math.tanh(sum);
      break;
    }
    case 'chevron': {
      // Herringbone-style V's: the wave is pushed along the strip by a zigzag across the piece.
      // Rounded zigzag: grid ribs run across it, so its tips must not be sharp corners.
      const zig = (softTri(Math.max(1, Math.round(p.count)) * u + 0.5) + 1) / 2;
      d = Math.sin(TAU * (p.frequency * v + 0.5 * p.across * zig + p.phaseStep * i));
      break;
    }
    default:
      d = 0;
  }
  if (p.taper) {
    const k = Math.min(1, Math.max(0, p.taperStrength ?? 1));
    // Full strength inside the taper start, then a quarter sine down to the side (0.5 = the old sin(pi u)).
    const w = Math.min(0.5, Math.max(0.01, p.taperStart ?? 0.5));
    const across = pt.edge ?? u;
    const edge = Math.min(1, Math.max(0, Math.min(across, 1 - across) / w));
    d *= 1 - k * (1 - Math.sin((Math.PI / 2) * edge));
  }
  return d;
}
