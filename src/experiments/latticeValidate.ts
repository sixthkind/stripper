import type { LatticeDesign } from '../core/types';
import type { Issue } from '../core/validate';
import type { LatticeNest, LatticePlan } from './lattice';
import { MIN_CELL_GAP, MIN_END_MATERIAL, MIN_SLOT_MATERIAL, tightestRadius } from '../core/gridValidate';

const MAX_ISSUES = 40;
export const fmt = (v: number) => v.toFixed(0);

export type PushIssue = (i: Issue) => void;

/**
 * Checks common to the 60° rib modes: spacing, rib ends, saw radius and sheet fit. The
 * mode's own joint checks run in `joints`, after the spacing checks and before the saw radius.
 */
export function validateLattice(
  g: LatticeDesign,
  plan: LatticePlan,
  nest: LatticeNest,
  joints: (push: PushIssue) => void,
): Issue[] {
  const issues: Issue[] = [];
  const push: PushIssue = (i) => {
    if (issues.length < MAX_ISSUES) issues.push(i);
  };
  const t = plan.thickness;
  const w = plan.slotWidth;

  if (g.width <= 0 || g.height <= 0 || g.thickness <= 0 || g.pitch <= 0) {
    push({ severity: 'error', message: 'Size, thickness and joint spacing must be positive.' });
    return issues;
  }
  if (plan.ribs.length === 0) {
    push({ severity: 'error', message: 'No joints fit inside the piece. Make it bigger, or reduce the joint spacing or overhang.' });
    return issues;
  }

  // Material between neighbouring slots along a rib.
  const web = plan.pitch - w;
  if (web <= 0) {
    push({ severity: 'error', message: `Slots (${w.toFixed(1)} mm wide) overlap at a ${fmt(plan.pitch)} mm joint spacing. Increase the spacing.` });
  } else if (web < MIN_SLOT_MATERIAL) {
    push({ severity: 'warning', message: `Only ${web.toFixed(1)} mm of rib is left between slots. Increase the joint spacing.` });
  }

  // Open triangular cells: twice the inscribed radius, less the ribs' half thickness.
  const opening = 2 * ((plan.pitch * Math.sqrt(3)) / 6 - t / 2);
  if (opening < MIN_CELL_GAP) {
    push({
      severity: 'warning',
      message: `The triangular cells open only ${fmt(Math.max(0, opening))} mm across, which is hard to assemble and sand. Increase the joint spacing.`,
    });
  }

  // Rib ends: enough material past the end slots, but short of the next lattice point so
  // ribs never reach a joint they are not slotted for.
  const end = plan.overhang - w / 2;
  if (end < MIN_END_MATERIAL) {
    push({
      severity: end <= 0 ? 'error' : 'warning',
      message: `Ribs run only ${end.toFixed(1)} mm past their end slots, which can snap off. Set the overhang to at least ${fmt(w / 2 + MIN_END_MATERIAL)} mm.`,
    });
  }
  const maxOverhang = plan.pitch - w;
  if (plan.overhang > maxOverhang) {
    push({
      severity: 'error',
      message: `An overhang of ${fmt(plan.overhang)} mm runs into the next joint. Keep it under ${fmt(maxOverhang)} mm (joint spacing minus slot width).`,
    });
  }

  joints(push);

  if (g.minRadius > 0) {
    for (const rib of plan.ribs) {
      const { r, s } = tightestRadius(rib.profile);
      if (r < g.minRadius) {
        push({
          severity: 'warning',
          strip: rib.key,
          message: `${rib.id}: curve radius ${r.toFixed(1)} mm at ${fmt(s)} mm along is tighter than your saw's ${g.minRadius} mm.`,
        });
      }
    }
  }

  for (const rib of nest.overflow) {
    push({
      severity: 'error',
      strip: rib.key,
      message: `${rib.id} needs a ${fmt(rib.length)} × ${fmt(nest.blankHeight[rib.set])} mm blank, which does not fit on a ${fmt(g.sheet.width)} × ${fmt(g.sheet.height)} mm sheet.`,
    });
  }
  if (nest.sheets > 1) {
    push({ severity: 'info', message: `The blanks need ${nest.sheets} sheets of ${fmt(g.sheet.width)} × ${fmt(g.sheet.height)} mm.` });
  }
  return issues;
}
