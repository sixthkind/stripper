import type { PenroseDesign } from '../core/types';
import { gridField } from '../core/grid';
import { buildLines, cyclicRank, minWeb, type LineDef, type LinesPlan } from './lines';

export const PENROSE_SETS = ['A', 'B', 'C', 'D', 'E'];
export const PHI = (1 + Math.sqrt(5)) / 2;

/**
 * Offsets of one set's lines from the centre: Ammann bars, spaced by the Fibonacci sequence
 * of long (φ × short) and short gaps. Gap n is long when floor((n + 1)/φ + phase) steps up,
 * which happens for 1/φ of all n, so long gaps are φ times as common as short ones.
 * Line 0 sits `offset` short gaps off the centre, so no line crosses the centre and the five
 * sets never all meet there.
 */
export function ammannOffsets(S: number, phase: number, offset: number, R: number): number[] {
  const gap = (n: number) => (Math.floor((n + 1) / PHI + phase) - Math.floor(n / PHI + phase) === 1 ? PHI * S : S);
  const out: number[] = [offset * S];
  for (let x = offset * S, n = 0; x < R + 2 * S; n++) out.push((x += gap(n)));
  for (let x = offset * S, n = -1; x > -R - 2 * S; n--) out.unshift((x -= gap(n)));
  return out;
}

/**
 * Penrose (Ammann bars): five sets whose normals are 72° apart, so the ribs run at 36° steps
 * and cross at 72° or 36°. Every set is the first one turned by a multiple of 72° about the
 * centre (5-fold rotational symmetry). The sequence never repeats, so every rib has its own
 * slot layout.
 */
export function penroseLines(g: PenroseDesign): LineDef[] {
  const S = Math.max(10, g.spacing);
  const cx = g.width / 2;
  const cy = g.height / 2;
  const R = Math.hypot(g.width, g.height) / 2;
  const offsets = ammannOffsets(S, g.phase, g.offset, R);
  const out: LineDef[] = [];
  for (let set = 0; set < 5; set++) {
    const a = ((g.rotation + set * 72) * Math.PI) / 180;
    const n: [number, number] = [Math.cos(a), Math.sin(a)];
    const dir: [number, number] = [-n[1], n[0]];
    for (const off of offsets) out.push({ set, rank: cyclicRank(set, g.frontSet, 5), p: [cx + off * n[0], cy + off * n[1]], dir });
  }
  return out;
}

export function buildPenrosePlan(g: PenroseDesign): LinesPlan {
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
    lines: penroseLines(g),
    setNames: PENROSE_SETS,
  });
}

/**
 * Search the phase and offset for the layout with the most wood between slots (a quasi-periodic
 * pattern always has some crossings that drift close together; this finds where they are least
 * close). Deterministic: a coarse grid, then a finer one around the best.
 */
export function widestPenrose(g: PenroseDesign): { phase: number; offset: number; web: number } {
  const flat = { ...g, relief: 0, samples: 16 };
  let best = { phase: g.phase, offset: g.offset, web: minWeb(buildPenrosePlan(flat)) };
  const tryAt = (phase: number, offset: number) => {
    const p = ((phase % 1) + 1) % 1;
    const o = ((offset % 1) + 1) % 1;
    const web = minWeb(buildPenrosePlan({ ...flat, phase: p, offset: o }));
    if (web > best.web + 1e-9) best = { phase: Math.round(p * 1000) / 1000, offset: Math.round(o * 1000) / 1000, web };
  };
  for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) tryAt(i / 12, j / 12);
  const c = { ...best };
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) tryAt(c.phase + i / 72, c.offset + j / 72);
  return best;
}
