import type { OctDesign } from '../core/types';
import { gridField } from '../core/grid';
import { buildLines, cyclicRank, type LineDef, type LinesPlan } from './lines';

export const OCT_SETS = ['A', 'B', 'C', 'D'];

/**
 * Octagon: four rib sets, A across, B up, C falling (\) and D rising (/).
 *
 * A true 4.8.8 tiling (octagons and squares) can't be made from straight through-ribs:
 * its edges don't line up across the piece. Two layouts get close and stay buildable:
 *
 * - rosette: a square grid of `spacing` and the same grid turned 45°, both with a cell
 *   centred on the piece. The eight lines nearest the centre are all spacing/2 from it, so
 *   they frame a regular octagon, with an 8-fold rosette around it. The two grids never
 *   line up again, so only two ribs ever cross at a point, but crossings drift close
 *   together further out (the checks say when slots get too close) and most ribs need their
 *   own slot layout.
 * - repeat: the square grid plus diagonals every 2 spacings, offset by 0.3 and 0.7 spacings
 *   (the offsets that leave the most wood between slots). It repeats every 2 spacings, so the
 *   ribs of each set share one slot layout and can be gang-cut.
 */
export function octLines(g: OctDesign): LineDef[] {
  const D = Math.max(10, g.spacing);
  const cx = g.width / 2;
  const cy = g.height / 2;
  const K = Math.ceil((Math.hypot(g.width, g.height) / D) * 0.75) + 2;
  const r = Math.SQRT1_2;
  const rank = (set: number) => cyclicRank(set, g.frontSet, 4);
  const out: LineDef[] = [];
  const add = (set: number, off: number) => {
    // Lines at a signed distance `off` from the centre, measured along the set's normal.
    const dir: [number, number] = [
      [1, 0],
      [0, 1],
      [r, -r],
      [r, r],
    ][set] as [number, number];
    const n: [number, number] = [-dir[1], dir[0]];
    out.push({ set, rank: rank(set), p: [cx + off * n[0], cy + off * n[1]], dir });
  };
  for (let k = -K; k < K; k++) {
    if (g.layout === 'rosette') {
      for (let set = 0; set < 4; set++) add(set, (k + 0.5) * D);
    } else {
      add(0, k * D);
      add(1, k * D);
      // Diagonals x + y = (0.3 + 2k)·D and x − y = (0.7 + 2k)·D about the centre; their normal
      // offsets are those values / √2.
      add(2, ((0.3 + 2 * k) * D) / Math.SQRT2);
      add(3, ((0.7 + 2 * k) * D) / -Math.SQRT2);
    }
  }
  return out;
}

export function buildOctPlan(g: OctDesign): LinesPlan {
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
    lines: octLines(g),
    setNames: OCT_SETS,
  });
}
