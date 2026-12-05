import type { TriDesign } from './types';
import type { Issue } from './validate';
import type { TriNest, TriPlan, TriRib } from './tri';
import { MIN_CELL_GAP, MIN_END_MATERIAL, MIN_SLOT_MATERIAL, tightestRadius } from './gridValidate';

const MAX_ISSUES = 40;
const fmt = (v: number) => v.toFixed(0);

/** Practical checks for a tri-grid: joint bands, spacing, rib ends, saw radius and sheet fit. */
export function validateTri(g: TriDesign, plan: TriPlan, nest: TriNest): Issue[] {
  const issues: Issue[] = [];
  const push = (i: Issue) => {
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

  // Open triangle cells: the inscribed circle, less the ribs' half thickness.
  const opening = 2 * ((plan.pitch * Math.sqrt(3)) / 6 - t / 2);
  if (opening < MIN_CELL_GAP) {
    push({
      severity: 'warning',
      message: `The triangular cells open only ${fmt(Math.max(0, opening))} mm across, which is hard to assemble and sand. Increase the joint spacing.`,
    });
  }

  // Rib ends: enough material past the end slots, but short of the next lattice point so
  // ribs never reach a joint they are not slotted for (and gang-cut slots miss short ribs).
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

  // Joint bands: back set 0..band1, middle band1..band2, front band2..front.
  const { band1: b1, band2: b2 } = plan;
  const name = (layer: 'back' | 'middle' | 'front') =>
    (['a', 'b', 'c'] as const).find((s) => plan.layers[s] === layer)!.toUpperCase();
  if (b1 <= 0 || b2 <= b1) {
    push({ severity: 'error', message: 'Joint bands must rise from the back: 0 < back band top < middle band top.' });
  } else {
    if (b1 < MIN_SLOT_MATERIAL) {
      push({ severity: 'warning', message: `The back set (${name('back')}) keeps only ${b1.toFixed(1)} mm under its slots. Raise the back band to at least ${MIN_SLOT_MATERIAL} mm.` });
    }
    if (b2 - b1 < MIN_SLOT_MATERIAL) {
      push({
        severity: 'warning',
        message: `The middle set (${name('middle')}) keeps only ${(b2 - b1).toFixed(1)} mm between its slots. Make the middle band at least ${MIN_SLOT_MATERIAL} mm.`,
      });
    }
  }
  let worst: { left: number; rib: TriRib; x: number; y: number } | null = null;
  for (const rib of plan.ribs) {
    for (const sl of rib.slots) {
      const left = sl.depth - b2;
      if (!worst || left < worst.left) worst = { left, rib, x: sl.x, y: sl.y };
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

  // Saw radius on the front profiles.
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
