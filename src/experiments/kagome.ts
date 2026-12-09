import type { KagomeDesign } from '../core/types';
import { gridField } from '../core/grid';
import { buildLines, cyclicRank, type LineDef, type LinesPlan } from './lines';

export const KAGOME_SETS = ['A', 'B', 'C'];

/**
 * Kagome slider: three sets of ribs 60° apart, each a family of parallel lines h = √3 × pitch
 * apart, with normals n_A, n_B, n_C at 120° steps (so n_A + n_B + n_C = 0). Every set is
 * shifted by shift/3 of its spacing:
 *
 *   n_k · (x − centre) = (m + shift/3) · h
 *
 * Summing over three lines that meet at one point gives m_A + m_B + m_C = −shift, which has
 * no integer solution unless shift is 0. So at shift 0 all three sets meet at every joint
 * (tri-grid); otherwise two ribs cross at a time. Along every rib the crossings then
 * alternate 2·pitch·shift and 2·pitch·(1 − shift) apart: small triangles of side
 * 2·pitch·shift and large ones of side 2·pitch·(1 − shift), with hexagons between. At 0.5
 * both are `pitch` and the hexagons are regular (the Hex experiment). The equal shifts keep
 * the 3-fold symmetry, with a small triangle centred on the piece.
 */
export function kagomeLines(g: KagomeDesign): LineDef[] {
  const a = Math.max(1, g.pitch);
  const h = Math.sqrt(3) * a;
  const cx = g.width / 2;
  const cy = g.height / 2;
  const d0: [number, number] = g.orientation === 'vertical' ? [0, 1] : [1, 0];
  const K = Math.ceil(Math.hypot(g.width, g.height) / 2 / h) + 2;
  const delta = Math.max(0, Math.min(1, g.shift)) / 3;
  const out: LineDef[] = [];
  for (let set = 0; set < 3; set++) {
    const t = (set * 2 * Math.PI) / 3;
    const dir: [number, number] = [d0[0] * Math.cos(t) - d0[1] * Math.sin(t), d0[0] * Math.sin(t) + d0[1] * Math.cos(t)];
    const n: [number, number] = [-dir[1], dir[0]];
    for (let m = -K; m <= K; m++) {
      const off = (m + delta) * h;
      out.push({ set, rank: cyclicRank(set, g.frontSet, 3), p: [cx + off * n[0], cy + off * n[1]], dir });
    }
  }
  return out;
}

export function buildKagomePlan(g: KagomeDesign): LinesPlan {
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
    lines: kagomeLines(g),
    setNames: KAGOME_SETS,
  });
}
