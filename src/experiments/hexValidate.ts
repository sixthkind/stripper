import type { HexDesign } from '../core/types';
import type { Issue } from '../core/validate';
import type { HexNest, HexPlan } from './hex';
import type { LatticeRib } from './lattice';
import { MIN_SLOT_MATERIAL } from '../core/gridValidate';
import { fmt, validateLattice } from './latticeValidate';

/** Practical checks for a hex grid: the half-lap height, spacing, rib ends, saw radius and sheet fit. */
export function validateHex(g: HexDesign, plan: HexPlan, nest: HexNest): Issue[] {
  return validateLattice(g, plan, nest, (push) => {
    const zs = plan.slotHeight;
    if (zs <= 0) {
      push({ severity: 'error', message: 'Slot height must be above 0: the front slots would cut the ribs in two.' });
    } else if (zs < MIN_SLOT_MATERIAL) {
      push({ severity: 'warning', message: `Only ${zs.toFixed(1)} mm of each rib is left under its front slots. Raise the slot height to at least ${MIN_SLOT_MATERIAL} mm.` });
    }
    // Back slots keep slotHeight..depth above them; find the thinnest.
    let worst: { left: number; rib: LatticeRib } | null = null;
    for (const rib of plan.ribs) {
      for (const sl of rib.slots) {
        if (sl.back === null) continue;
        const left = sl.depth - zs;
        if (!worst || left < worst.left) worst = { left, rib };
      }
    }
    if (worst && worst.left <= 0) {
      push({
        severity: 'error',
        strip: worst.rib.key,
        message: `Slot height ${fmt(zs)} mm is above the front of ${worst.rib.id} at a joint. Lower the slot height or raise the base depth.`,
      });
    } else if (worst && worst.left < MIN_SLOT_MATERIAL) {
      push({
        severity: 'warning',
        strip: worst.rib.key,
        message: `${worst.rib.id} keeps only ${worst.left.toFixed(1)} mm above its back slot at the shallowest joint. Keep the slot height at most ${fmt(g.baseDepth - MIN_SLOT_MATERIAL)} mm, or raise the base depth.`,
      });
    }
  });
}
