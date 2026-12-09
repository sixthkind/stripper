import type { SkewDesign } from '../core/types';
import { gridField } from '../core/grid';
import { buildLines, cyclicRank, type LineDef, type LinesPlan } from './lines';

export const SKEW_SETS = ['A', 'B'];

/**
 * Offsets of a set's lines from the piece centre, square to the lines. Spacing `S` is scaled
 * by (1 + ramp·u) for 'ramp' or (1 + ramp·(1 − 2|u|)) for 'bulge', where u runs −1..1
 * across the piece (`R` is half the piece's width across the lines). A cell is centred on the
 * piece, so no rib runs through the middle of a centred pattern.
 */
export function rampedOffsets(S: number, ramp: number, shape: SkewDesign['rampShape'], R: number, minGap: number): number[] {
  const k = Math.max(-0.9, Math.min(0.9, ramp));
  const gapAt = (x: number) => {
    const u = Math.max(-1, Math.min(1, x / Math.max(1, R)));
    return Math.max(minGap, S * (shape === 'bulge' ? 1 + k * (1 - 2 * Math.abs(u)) : 1 + k * u));
  };
  const out: number[] = [];
  for (const sign of [1, -1]) {
    let x = (sign * gapAt(0)) / 2;
    out.push(x);
    for (let n = 0; n < 1000 && Math.abs(x) < R + S; n++) {
      // Step by the spacing at the middle of the gap.
      const g = gapAt(x + (sign * gapAt(x)) / 2);
      x += sign * g;
      out.push(x);
    }
  }
  return out.sort((p, q) => p - q);
}

/**
 * Skew grid: set A along the piece (or up it), set B at `angle` to A. Both sets are parallel
 * families, so every crossing is at the same angle and every rib of a set has the same gaps
 * between its slots, even with ramped spacing: the slots of B along an A rib are B's
 * spacings divided by sin(angle).
 */
export function skewLines(g: SkewDesign): LineDef[] {
  const cx = g.width / 2;
  const cy = g.height / 2;
  return skewSets(g).flatMap(({ set, dir: d, offsets }) => {
    const n: [number, number] = [-d[1], d[0]];
    return offsets.map((off) => ({ set, rank: cyclicRank(set, g.frontSet, 2), p: [cx + off * n[0], cy + off * n[1]] as [number, number], dir: d }));
  });
}

/** Each set's direction and its lines' offsets from the centre (along the left normal). */
export function skewSets(g: SkewDesign): { set: number; dir: [number, number]; offsets: number[] }[] {
  const th = (Math.max(10, Math.min(90, g.angle)) * Math.PI) / 180;
  const a: [number, number] = g.orientation === 'vertical' ? [0, 1] : [1, 0];
  const b: [number, number] = [Math.cos(th) * a[0] - Math.sin(th) * a[1], Math.sin(th) * a[0] + Math.cos(th) * a[1]];
  const minGap = 2 * Math.max(0.1, g.thickness);
  return ([
    [0, a, g.spacingA, g.rampA],
    [1, b, g.spacingB, g.rampB],
  ] as const).map(([set, d, S, ramp]) => {
    const R = (Math.abs(d[1]) * g.width + Math.abs(d[0]) * g.height) / 2;
    return { set, dir: [d[0], d[1]] as [number, number], offsets: rampedOffsets(Math.max(10, S), ramp, g.rampShape, R, minGap) };
  });
}

export function buildSkewPlan(g: SkewDesign): LinesPlan {
  const f = gridField(g);
  return buildLines({
    width: g.width,
    height: g.height,
    thickness: g.thickness,
    overhang: g.overhang,
    slotHeight: g.slotHeight,
    clearance: g.clearance,
    samples: g.samples,
    depthAt: (x, y) => g.baseDepth + g.relief * f(x, y),
    lines: skewLines(g),
    setNames: SKEW_SETS,
  });
}
