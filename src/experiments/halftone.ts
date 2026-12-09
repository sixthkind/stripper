import type { HalftoneDesign } from '../core/types';
import { gridField } from '../core/grid';
import { letterOf } from './pins';

/**
 * Halftone drill panel.
 *
 * Workshop process: print the template 1:1 and tape it to the panel, centre-punch every
 * crosshair, then drill all holes of one letter before changing bit (drill press with
 * Forstner bits, or CNC). Size mode: holes go right through, and the hole size follows the
 * pattern; mount the panel over the backplate so the holes read dark. Depth mode: one bit,
 * blind holes whose depth (a few depth-stop settings) follows the pattern.
 *
 * Size mode maps the pattern to hole area (d ∝ √value), which reads as a halftone, and picks
 * the nearest bit you have. Bits wider than pitch − minWeb are never used, so every pair of
 * neighbouring holes keeps at least `minWeb` of wood between them.
 */

export interface Hole {
  key: number;
  x: number;
  y: number;
  d: number;
  /** Depth (depth mode), or the panel thickness (through). */
  depth: number;
  /** Bit (size mode) or depth setting (depth mode) index, and its letter. */
  level: number;
  letter: string;
}

export interface HalftonePlan {
  width: number;
  height: number;
  thickness: number;
  pitch: number;
  holes: Hole[];
  /** Size mode: the bits used (ascending); depth mode: the depth settings. One letter each. */
  levels: number[];
  letters: string[];
  counts: number[];
  /** Bits too wide for the pitch (left out). */
  tooWide: number[];
  /** Largest hole the pitch allows. */
  maxDiameter: number;
  bounds: { min: [number, number, number]; max: [number, number, number] };
}

/** Hole centres for the grid, centred on the panel, at least `inset` from every edge. */
export function holeCentres(W: number, H: number, pitch: number, layout: HalftoneDesign['layout'], inset: number): [number, number][] {
  const p = Math.max(1, pitch);
  const rowGap = layout === 'hex' ? (p * Math.sqrt(3)) / 2 : p;
  const uw = W - 2 * inset;
  const uh = H - 2 * inset;
  if (uw < 0 || uh < 0) return [];
  const rows = Math.floor(uh / rowGap) + 1;
  const y0 = inset + (uh - (rows - 1) * rowGap) / 2;
  const out: [number, number][] = [];
  const cols = Math.floor(uw / p) + 1;
  // Hex: odd rows shift half a pitch; centre the full rows and drop any shifted hole past the edge.
  const x0 = inset + (uw - (cols - 1) * p - (layout === 'hex' && cols * p - p / 2 <= uw ? p / 2 : 0)) / 2;
  for (let r = 0; r < rows; r++) {
    const shift = layout === 'hex' && r % 2 === 1 ? p / 2 : 0;
    for (let c = 0; c < cols; c++) {
      const x = x0 + c * p + shift;
      if (x > W - inset + 1e-9) continue;
      out.push([x, y0 + r * rowGap]);
    }
  }
  return out;
}

export function buildHalftonePlan(g: HalftoneDesign): HalftonePlan {
  const W = Math.max(1, g.width);
  const H = Math.max(1, g.height);
  const t = Math.max(0.5, g.thickness);
  const pitch = Math.max(1, g.pitch);
  const f = gridField({ ...g, thickness: t, relief: 0 });
  const maxDiameter = pitch - Math.max(0, g.minWeb);
  const holes: Hole[] = [];

  let levels: number[];
  let tooWide: number[] = [];
  if (g.mode === 'size') {
    const bits = [...new Set(g.bits.filter((b) => b > 0))].sort((a, b) => a - b);
    tooWide = bits.filter((b) => b > maxDiameter + 1e-9);
    levels = bits.filter((b) => b <= maxDiameter + 1e-9);
    const big = levels[levels.length - 1] ?? 0;
    const inset = Math.max(0, g.margin) + big / 2;
    for (const [x, y] of holeCentres(W, H, pitch, g.layout, inset)) {
      const v = Math.max(0, Math.min(1, f(x, y)));
      // Area ∝ value; nearest bit; nothing where the hole would be under half the smallest bit.
      const want = big * Math.sqrt(v);
      if (!levels.length || want < levels[0] / 2) continue;
      const level = levels.reduce((bi, b, i) => (Math.abs(b - want) < Math.abs(levels[bi] - want) ? i : bi), 0);
      holes.push({ key: holes.length, x, y, d: levels[level], depth: t, level, letter: '' });
    }
  } else {
    const n = Math.max(1, Math.round(g.depthSteps));
    levels = Array.from({ length: n }, (_, i) => (Math.max(0, g.maxDepth) * (i + 1)) / n);
    const d = Math.max(1, g.depthBit);
    for (const [x, y] of holeCentres(W, H, pitch, g.layout, Math.max(0, g.margin) + d / 2)) {
      const v = Math.max(0, Math.min(1, f(x, y)));
      const step = Math.round(v * n);
      if (step === 0) continue;
      holes.push({ key: holes.length, x, y, d, depth: levels[step - 1], level: step - 1, letter: '' });
    }
  }
  const letters = levels.map((_, i) => letterOf(i));
  const counts = levels.map(() => 0);
  for (const h of holes) {
    h.letter = letters[h.level];
    counts[h.level]++;
  }
  return { width: W, height: H, thickness: t, pitch, holes, levels, letters, counts, tooWide, maxDiameter, bounds: { min: [0, 0, 0], max: [W, H, t] } };
}
