import type { TriDesign } from '../core/types';
import type { Issue } from '../core/validate';
import type { TriNest, TriPlan, TriRib } from './tri';
import { layerLetters } from './lattice';
import { MIN_SLOT_MATERIAL } from '../core/gridValidate';
import { fmt, validateLattice } from './latticeValidate';

/** Practical checks for a tri-grid: joint bands, spacing, rib ends, saw radius and sheet fit. */
export function validateTri(g: TriDesign, plan: TriPlan, nest: TriNest): Issue[] {
  return validateLattice(g, plan, nest, (push) => {
    // Joint bands: back set 0..band1, middle band1..band2, front band2..front.
    const { band1: b1, band2: b2 } = plan;
    const name = layerLetters(plan.layers);
    if (b1 <= 0 || b2 <= b1) {
      push({ severity: 'error', message: 'Joint bands must rise from the back: 0 < back band top < middle band top.' });
    } else {
      if (b1 < MIN_SLOT_MATERIAL) {
        push({ severity: 'warning', message: `The back set (${name.back}) keeps only ${b1.toFixed(1)} mm under its slots. Raise the back band to at least ${MIN_SLOT_MATERIAL} mm.` });
      }
      if (b2 - b1 < MIN_SLOT_MATERIAL) {
        push({
          severity: 'warning',
          message: `The middle set (${name.middle}) keeps only ${(b2 - b1).toFixed(1)} mm between its slots. Make the middle band at least ${MIN_SLOT_MATERIAL} mm.`,
        });
      }
    }
    let worst: { left: number; rib: TriRib } | null = null;
    for (const rib of plan.ribs) {
      for (const sl of rib.slots) {
        const left = sl.depth - b2;
        if (!worst || left < worst.left) worst = { left, rib };
      }
    }
    if (worst && worst.left <= 0) {
      push({
        severity: 'error',
        strip: worst.rib.key,
        message: `The middle band top (${fmt(b2)} mm) is above the front of ${worst.rib.id} at a joint. Lower the bands or raise the base depth.`,
      });
    } else if (worst && worst.left < MIN_SLOT_MATERIAL) {
      push({
        severity: 'warning',
        strip: worst.rib.key,
        message: `The front set keeps only ${worst.left.toFixed(1)} mm above its slots at the shallowest joint (near ${worst.rib.id}). Keep the middle band top at most ${fmt(g.baseDepth - MIN_SLOT_MATERIAL)} mm.`,
      });
    }
  });
}
