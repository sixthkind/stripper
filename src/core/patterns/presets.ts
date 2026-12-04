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
  taper: false,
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
    default:
      d = 0;
  }
  if (p.taper) d *= Math.sin(Math.PI * Math.min(1, Math.max(0, u)));
  return d;
}
