import type { ContourDesign } from '../core/types';
import type { Issue } from '../core/validate';
import type { ContourNest, ContourPlan } from './contour';

const fmt = (v: number) => v.toFixed(0);
const MAX_ISSUES = 40;

/** Checks for contour layers: narrow parts, tiny pieces, saw radius and sheet fit. */
export function validateContour(g: ContourDesign, plan: ContourPlan, nest: ContourNest): Issue[] {
  const issues: Issue[] = [];
  const push = (i: Issue) => {
    if (issues.length < MAX_ISSUES) issues.push(i);
  };
  if (g.width <= 0 || g.height <= 0 || g.thickness <= 0) {
    push({ severity: 'error', message: 'Size and thickness must be positive.' });
    return issues;
  }
  if (plan.layers === 0) {
    push({ severity: 'info', message: `The relief is under half a ply (${(g.thickness / 2).toFixed(1)} mm), so there is only the backboard. Raise the relief.` });
  }
  for (const n of plan.narrow.slice(0, 8)) {
    push({
      severity: 'warning',
      message: `Layer ${n.layer} has a part narrower than ${fmt(g.minFeature)} mm near (${fmt(n.x)}, ${fmt(n.y)}) mm, about ${fmt(n.area)} mm² of fragile neck or sliver. Smooth the pattern, change the relief, or cut it carefully.`,
    });
  }
  if (plan.tightest && g.minRadius > 0 && plan.tightest.r < g.minRadius) {
    push({
      severity: 'warning',
      strip: plan.tightest.piece.key,
      message: `${plan.tightest.piece.id} has a ${plan.tightest.r.toFixed(1)} mm radius near (${fmt(plan.tightest.x)}, ${fmt(plan.tightest.y)}) mm, tighter than your saw's ${g.minRadius} mm. Drill small round cut-outs with a Forstner bit, or smooth the pattern.`,
    });
  }
  if (plan.dropped.length) {
    push({
      severity: 'info',
      message: `${plan.dropped.length} piece${plan.dropped.length === 1 ? ' is' : 's are'} smaller than ${fmt(g.minFeature)} × ${fmt(g.minFeature)} mm and left out (layer${plan.dropped.length === 1 ? '' : 's'} ${[...new Set(plan.dropped.map((d) => d.layer))].join(', ')}).`,
    });
  }
  if (plan.filled) {
    push({ severity: 'info', message: `${plan.filled} cut-out${plan.filled === 1 ? ' is' : 's are'} too small to cut and left solid.` });
  }
  for (const p of nest.overflow) {
    push({ severity: 'error', strip: p.key, message: `${p.id} is ${fmt(p.box.x1 - p.box.x0)} × ${fmt(p.box.y1 - p.box.y0)} mm, which does not fit on a ${fmt(g.sheet.width)} × ${fmt(g.sheet.height)} mm sheet.` });
  }
  if (nest.sheets > 1) {
    push({
      severity: 'info',
      message: `The pieces need ${nest.sheets} sheets of ${fmt(g.sheet.width)} × ${fmt(g.sheet.height)} mm as laid out. Smaller pieces can come out of the waste inside the rings.`,
    });
  }
  return issues;
}
