import type { CurveFn } from './curve';
import type { SolvedDesign } from './dimensions';
import { clamp } from './util';

export interface CutLayout {
  /** sheet size in mm */
  W: number;
  H: number;
  N: number;
  /** amplitude / step (mm) */
  A: number;
  /** wave depth (mm) */
  w: number;
  /** total unused sheet height (mm) */
  waste: number;
  /** unused band at each of the top and bottom edges (mm) */
  margin: number;
  /** y of cut line 0 when the generating curve is zero */
  y0: number;
  /** x sample positions (mm) */
  xs: number[];
  /** N+1 cut lines, each an array of y values matching xs */
  lines: number[][];
  /**
   * The common height band after assembly. Strip j on the sheet spans
   * [y0 + j*A + w*g, y0 + (j+1)*A + w*g]; translating it back by
   * (y0 + j*A) gives [w*g, A + w*g] for EVERY strip. The extra +w keeps
   * the band in [0, A + 2w] so the whole piece starts at height zero.
   */
  alignedBottom: number[];
  alignedTop: number[];
  minY: number;
  maxY: number;
}

/**
 * Build the N+1 sequential cut lines for the flat template, plus the shared
 * assembled height band.
 *
 *   C_j(x) = y0 + j*A + w*g(x)
 *
 * Because C_(j+1) - C_j is a constant A everywhere, the strips nest exactly
 * on the sheet. They are cut there, rotated 90 degrees, then each one is
 * translated down by its index so they all sit on the same wavy plane.
 */
export function buildCuts(
  solved: SolvedDesign,
  curve: CurveFn,
  samples: number,
): CutLayout {
  const W = Math.max(solved.sheetWidth, 1e-6);
  const H = solved.sheetHeight;
  const N = solved.N;
  const A = solved.amplitude;
  const w = solved.waveDepth;
  const margin = solved.waste / 2;
  const y0 = margin + w;

  const steps = clamp(Math.round(samples), 40, 600);
  const xs: number[] = [];
  const g: number[] = [];
  for (let k = 0; k <= steps; k++) {
    const t = k / steps;
    xs.push(t * W);
    g.push(curve(t));
  }

  const lines: number[][] = [];
  for (let j = 0; j <= N; j++) {
    lines.push(g.map((v) => y0 + j * A + w * v));
  }

  const alignedBottom = g.map((v) => w + w * v);
  const alignedTop = alignedBottom.map((v) => v + A);

  return {
    W,
    H,
    N,
    A,
    w,
    waste: solved.waste,
    margin,
    y0,
    xs,
    lines,
    alignedBottom,
    alignedTop,
    minY: margin,
    maxY: H - margin,
  };
}
