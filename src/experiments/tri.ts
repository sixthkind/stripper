import type { TriDesign } from '../core/types';
import { buildLattice, nestLattice, type LatticeNest, type LatticePlan, type LatticeRib, type LatticeSlot } from './lattice';

export { TRI_SETS, SLOT_FACTOR, triLayers, triAxes, notchedOutline, type TriLayer } from './lattice';
export type TriRib = LatticeRib;
export type TriSlot = LatticeSlot;
export type TriNest = LatticeNest;

/**
 * Tri-grid (triaxial egg-crate): every lattice point has a rib of each of the three sets.
 *
 * The depth at a joint is split into bands. The back set is solid 0..band1, the middle set
 * band1..band2 and the front set band2..front, and each rib is notched where the others are
 * solid:
 *   back set   front notch band1..front
 *   middle set back notch 0..band1 and front notch band2..front
 *   front set  back notch 0..band2
 * so the ribs drop in from the front, one set after another.
 */
export interface TriPlan extends LatticePlan {
  band1: number;
  band2: number;
}

export function buildTriPlan(g: TriDesign): TriPlan {
  const b1 = g.band1;
  const b2 = g.band2;
  const plan = buildLattice(g, {
    centre: 'triangle',
    hasLine: () => true,
    notch: (set, _here, layers) => {
      const layer = layers[set];
      return {
        back: layer === 'middle' ? b1 : layer === 'front' ? b2 : null,
        front: layer === 'back' ? b1 : layer === 'middle' ? b2 : null,
      };
    },
  });
  return { ...plan, band1: b1, band2: b2 };
}

export const nestTri = nestLattice;
