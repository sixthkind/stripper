import type { LineRibDesign } from '../core/types';
import type { Issue } from '../core/validate';
import type { LineRib, LinesNest, LinesPlan } from './lines';
import { MIN_END_MATERIAL, MIN_SLOT_MATERIAL, tightestRadius } from '../core/gridValidate';

const MAX_ISSUES = 40;
const fmt = (v: number) => v.toFixed(0);
/** Crossings shallower than this make slots wider than 3.7 × the thickness. */
export const SHALLOW_ANGLE = 30;

export type PushIssue = (i: Issue) => void;

/**
 * Checks for the line experiments: slot height, material between slots, rib ends, crossing
 * angles, ribs that collide, saw radius and sheet fit. `extra` adds the mode's own checks.
 */
export function validateLines(g: LineRibDesign, plan: LinesPlan, nest: LinesNest, extra?: (push: PushIssue) => void): Issue[] {
  const issues: Issue[] = [];
  const push: PushIssue = (i) => {
    if (issues.length < MAX_ISSUES) issues.push(i);
  };
  if (g.width <= 0 || g.height <= 0 || g.thickness <= 0) {
    push({ severity: 'error', message: 'Size and thickness must be positive.' });
    return issues;
  }
  if (plan.ribs.length === 0) {
    push({ severity: 'error', message: 'No joints fit inside the piece. Make it bigger, or reduce the spacing or overhang.' });
    return issues;
  }

  extra?.(push);

  // One slot height for every joint.
  const zs = plan.slotHeight;
  if (zs <= 0) {
    push({ severity: 'error', message: 'Slot height must be above 0: the front slots would cut the ribs in two.' });
  } else if (zs < MIN_SLOT_MATERIAL) {
    push({ severity: 'warning', message: `Only ${zs.toFixed(1)} mm of each rib is left under its front slots. Raise the slot height to at least ${MIN_SLOT_MATERIAL} mm.` });
  }
  let above: { left: number; rib: LineRib } | null = null;
  for (const rib of plan.ribs) {
    for (const sl of rib.slots) {
      if (sl.back === null) continue;
      const left = sl.depth - zs;
      if (!above || left < above.left) above = { left, rib };
    }
  }
  if (above && above.left <= 0) {
    push({ severity: 'error', strip: above.rib.key, message: `Slot height ${fmt(zs)} mm is above the front of ${above.rib.id} at a joint. Lower the slot height or raise the base depth.` });
  } else if (above && above.left < MIN_SLOT_MATERIAL) {
    push({
      severity: 'warning',
      strip: above.rib.key,
      message: `${above.rib.id} keeps only ${above.left.toFixed(1)} mm above a back slot at its shallowest joint. Lower the slot height or raise the base depth.`,
    });
  }

  // Wood left between neighbouring slots along each rib.
  let overlaps = 0;
  let worst: { web: number; rib: LineRib; ids: string } | null = null;
  for (const rib of plan.ribs) {
    for (let k = 1; k < rib.slots.length; k++) {
      const p = rib.slots[k - 1];
      const q = rib.slots[k];
      const web = q.a - p.b;
      if (web <= 0) overlaps++;
      if (!worst || web < worst.web) worst = { web, rib, ids: `${p.crossing[0]} and ${q.crossing[0]}` };
    }
  }
  if (worst && worst.web <= 0) {
    push({
      severity: 'error',
      strip: worst.rib.key,
      message: `Slots overlap in ${overlaps} place${overlaps === 1 ? '' : 's'}: on ${worst.rib.id} the slots for ${worst.ids} run into each other (three ribs nearly meet at one point). Increase the spacing or move the lines.`,
    });
  } else if (worst && worst.web < MIN_SLOT_MATERIAL) {
    push({
      severity: 'warning',
      strip: worst.rib.key,
      message: `Only ${worst.web.toFixed(1)} mm of ${worst.rib.id} is left between the slots for ${worst.ids}. Increase the spacing or move the lines.`,
    });
  }

  // Rib ends past the end slots.
  let end: { left: number; rib: LineRib } | null = null;
  for (const rib of plan.ribs) {
    if (!rib.slots.length) continue;
    const left = Math.min(rib.slots[0].a, rib.length - rib.slots[rib.slots.length - 1].b);
    if (!end || left < end.left) end = { left, rib };
  }
  if (end && end.left < MIN_END_MATERIAL) {
    const cut = end.rib.trimmedBy.length ? ` (its end is cut back to clear ${end.rib.trimmedBy.join(', ')})` : '';
    push({
      severity: end.left <= 0 ? 'error' : 'warning',
      strip: end.rib.key,
      message: `${end.rib.id} runs only ${Math.max(0, end.left).toFixed(1)} mm past its end slot${cut}, which can snap off. Increase the overhang or move the lines.`,
    });
  }

  // Shallow crossings make wide, weak slots.
  let shallow: { angle: number; width: number; rib: LineRib; other: string } | null = null;
  for (const rib of plan.ribs) {
    for (const sl of rib.slots) if (!shallow || sl.angle < shallow.angle) shallow = { angle: sl.angle, width: sl.width, rib, other: sl.crossing[0] };
  }
  if (shallow && shallow.angle < SHALLOW_ANGLE) {
    push({
      severity: 'warning',
      strip: shallow.rib.key,
      message: `${shallow.rib.id} and ${shallow.other} cross at only ${shallow.angle.toFixed(0)}°, so their slots are ${shallow.width.toFixed(0)} mm wide and the joint is weak. Keep crossings above ${SHALLOW_ANGLE}°.`,
    });
  }

  for (const c of plan.clashes.slice(0, 5)) {
    push({ severity: 'error', message: `${c.a} and ${c.b} run side by side closer than the ply thickness. Move the lines apart.` });
  }
  const trimmed = plan.ribs.filter((r) => r.trimmedBy.length);
  if (trimmed.length) {
    push({
      severity: 'info',
      message: `${trimmed.length} rib end${trimmed.length === 1 ? ' is' : 's are'} cut short to clear a rib ${trimmed.length === 1 ? 'it does' : 'they do'} not cross at a joint: ${trimmed
        .slice(0, 8)
        .map((r) => r.id)
        .join(', ')}${trimmed.length > 8 ? ', ...' : ''}.`,
    });
  }
  if (plan.dropped) {
    push({ severity: 'info', message: `${plan.dropped} line${plan.dropped === 1 ? ' has' : 's have'} fewer than two joints inside the piece and ${plan.dropped === 1 ? 'is' : 'are'} left out.` });
  }

  if (g.minRadius > 0) {
    for (const rib of plan.ribs) {
      const { r, s } = tightestRadius(rib.profile);
      if (r < g.minRadius) {
        push({ severity: 'warning', strip: rib.key, message: `${rib.id}: curve radius ${r.toFixed(1)} mm at ${fmt(s)} mm along is tighter than your saw's ${g.minRadius} mm.` });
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
  if (nest.sheets > 1) push({ severity: 'info', message: `The blanks need ${nest.sheets} sheets of ${fmt(g.sheet.width)} × ${fmt(g.sheet.height)} mm.` });
  return issues;
}
