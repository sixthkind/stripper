import type { GridDesign } from './types';
import type { Issue } from './validate';
import type { GridNest, GridPlan, GridRib } from './grid';

/** Least material to leave beside a half-lap slot, mm. */
export const MIN_SLOT_MATERIAL = 8;
/** Narrowest open cell that is still practical to assemble and finish, mm. */
export const MIN_CELL_GAP = 15;
/** Least material between an end slot and the end of its rib, mm. */
export const MIN_END_MATERIAL = 10;

const MAX_ISSUES = 40;
const fmt = (v: number) => v.toFixed(0);

/** Tightest radius along a sampled profile (Menger curvature of consecutive points). */
export function tightestRadius(pts: [number, number][]): { r: number; s: number } {
  let best = { r: Infinity, s: 0 };
  for (let k = 1; k < pts.length - 1; k++) {
    const [ax, ay] = pts[k - 1];
    const [bx, by] = pts[k];
    const [cx, cy] = pts[k + 1];
    const cross = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(cross) < 1e-12) continue;
    const r = (Math.hypot(bx - ax, by - ay) * Math.hypot(cx - bx, cy - by) * Math.hypot(cx - ax, cy - ay)) / (2 * Math.abs(cross));
    if (r < best.r) best = { r, s: bx };
  }
  return best;
}

/** Practical checks for an egg-crate grid: joints, spacing, saw radius and sheet fit. */
export function validateGrid(g: GridDesign, plan: GridPlan, nest: GridNest): Issue[] {
  const issues: Issue[] = [];
  const push = (i: Issue) => {
    if (issues.length < MAX_ISSUES) issues.push(i);
  };
  const t = plan.thickness;

  if (g.width <= 0 || g.height <= 0 || g.thickness <= 0 || g.rows < 1 || g.cols < 1) {
    push({ severity: 'error', message: 'Size, thickness and rib counts must be positive.' });
    return issues;
  }

  if (plan.rows.length === 0 || plan.cols.length === 0) {
    push({ severity: 'error', message: 'No ribs are left: use more ribs per set, or a bigger piece.' });
    return issues;
  }

  // Cell openings between neighbouring ribs.
  const sx = plan.spacing.x;
  const sy = plan.spacing.y;
  const gap = Math.min(sx, sy) - t;
  if (gap <= 0) {
    push({ severity: 'error', message: `Ribs overlap: spacing ${fmt(Math.min(sx, sy))} mm is less than the ${t} mm thickness. Use fewer ribs.` });
  } else if (gap < MIN_CELL_GAP) {
    push({
      severity: 'warning',
      message: `Cells are only ${fmt(gap)} mm wide between ribs, which is hard to assemble and sand. Use fewer ribs or a bigger piece.`,
    });
  }

  // End slots too close to the rib ends snap off.
  let end: { left: number; rib: GridRib } | null = null;
  for (const rib of [...plan.rows, ...plan.cols]) {
    for (const sl of rib.slots) {
      const left = Math.min(sl.a, rib.length - sl.b);
      if (!end || left < end.left) end = { left, rib };
    }
  }
  if (end && end.left < MIN_END_MATERIAL) {
    push({
      severity: 'warning',
      strip: end.rib.key,
      message: `${end.rib.id}: an end slot leaves only ${end.left.toFixed(1)} mm to the end of the rib, which can snap off. Use fewer ribs or a thinner sheet.`,
    });
  }
  if (plan.diagonal) {
    const dropped = g.rows - plan.rows.length + (g.cols - plan.cols.length);
    if (dropped > 0) {
      push({
        severity: 'info',
        message: `Turned 45°: ${dropped} corner rib${dropped === 1 ? '' : 's'} left out, because each would be held by fewer than two joints. Ribs per set: ${plan.rows.length} rising, ${plan.cols.length} falling.`,
      });
    }
  }

  // Half-lap material: the front-slotted set keeps 0..slotHeight under each slot; the
  // back-slotted set keeps slotHeight..depth over each slot.
  const zs = plan.slotHeight;
  const names = plan.diagonal ? { rows: 'rising', cols: 'falling' } : { rows: 'horizontal', cols: 'vertical' };
  const backSet = names[g.frontSet];
  const frontSet = names[g.frontSet === 'rows' ? 'cols' : 'rows'];
  if (zs <= 0) {
    push({ severity: 'error', message: 'Slot height must be above 0: the front slots would cut the ribs in two.' });
  } else if (zs < MIN_SLOT_MATERIAL) {
    push({
      severity: 'warning',
      message: `Only ${zs.toFixed(1)} mm of each ${frontSet} rib is left under its slots. Raise the slot height to at least ${MIN_SLOT_MATERIAL} mm.`,
    });
  }
  let worst: { left: number; rib: GridRib; crossing: string } | null = null;
  const backRibs = g.frontSet === 'rows' ? plan.rows : plan.cols;
  for (const rib of backRibs) {
    for (const sl of rib.slots) {
      const left = sl.depth - zs;
      if (!worst || left < worst.left) worst = { left, rib, crossing: sl.crossing };
    }
  }
  if (worst && worst.left <= 0) {
    push({
      severity: 'error',
      strip: worst.rib.key,
      message: `Slot height ${fmt(zs)} mm is above the front of ${worst.rib.id} where it crosses ${worst.crossing}. Lower the slot height or raise the base depth.`,
    });
  } else if (worst && worst.left < MIN_SLOT_MATERIAL) {
    push({
      severity: 'warning',
      strip: worst.rib.key,
      message: `${worst.rib.id} keeps only ${worst.left.toFixed(1)} mm above its slot at ${worst.crossing} (${backSet} ribs are slotted from the back). Keep the slot height at most ${fmt(g.baseDepth - MIN_SLOT_MATERIAL)} mm, or raise the base depth.`,
    });
  }

  // Saw radius on the front profiles.
  if (g.minRadius > 0) {
    for (const rib of [...plan.rows, ...plan.cols]) {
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

  // Sheet fit.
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
