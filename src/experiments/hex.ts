import type { HexDesign } from '../core/types';
import { buildLattice, nestLattice, type LatticeNest, type LatticePlan, type LatticeRib, type TriLayer } from './lattice';

export type HexNest = LatticeNest;
export const nestHex = nestLattice;

/**
 * Hex (trihexagonal egg-crate) geometry.
 *
 * Take the lattice with side `pitch` (the hexagon's side). Lattice points (p, q) with p and q
 * both even are hexagon centres and carry no rib. Set A has a rib on every line where q is
 * odd, set B where p is odd and set C where p + q is odd. Every other lattice point is then
 * crossed by exactly two ribs, never three, and the three families leave regular hexagons
 * with small triangles between them (the kagome / trihexagonal tiling). Along any rib the
 * joints are `pitch` apart and alternate between the two other sets.
 *
 * Joints are half-laps with one slot height `slotHeight`. Of the two ribs at a joint, the
 * one in the more forward layer (back < middle < front) is slotted from the back
 * (0..slotHeight) and the other from the front (slotHeight..front). So the back set only has
 * front slots, the front set only back slots, and the middle set both, alternating. Assembly:
 * stand the back set on its backs, drop the middle set in from the front, then the front set.
 */
export interface HexPlan extends LatticePlan {
  slotHeight: number;
}

const RANK: Record<TriLayer, number> = { back: 0, middle: 1, front: 2 };

export function buildHexPlan(g: HexDesign): HexPlan {
  const zs = g.slotHeight;
  const plan = buildLattice(g, {
    centre: 'point',
    hasLine: (_set, line) => Math.abs(line) % 2 === 1,
    notch: (set, here, layers) => {
      // The other set at this lattice point decides which half of the lap this rib cuts.
      const partner = here.find((s) => s !== set);
      const forward = partner !== undefined && RANK[layers[set]] > RANK[layers[partner]];
      return forward ? { back: zs, front: null } : { back: null, front: zs };
    },
  });
  return { ...plan, slotHeight: zs };
}

/**
 * Middle-set ribs come in two types, depending on whether their first joint is shared with the
 * back set or the front set: their slots then alternate back/front/back… or front/back/front…
 * Type 1 starts with a back slot. Some layouts have only one type.
 */
export function middleTypes(plan: HexPlan): { middle: LatticeRib[]; type1: LatticeRib[]; type2: LatticeRib[] } {
  const middle = plan.ribs.filter((r) => r.layer === 'middle');
  const startsBack = (r: LatticeRib) => r.slots[0]?.back !== null;
  return { middle, type1: middle.filter(startsBack), type2: middle.filter((r) => !startsBack(r)) };
}
