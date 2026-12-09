import type { HalftoneDesign } from '../core/types';
import type { Issue } from '../core/validate';
import type { HalftonePlan } from './halftone';

const fmt = (v: number) => v.toFixed(0);
/** Wood to leave under a blind hole, mm. */
export const MIN_FLOOR = 3;
/** Holes past this are slow to drill and heavy to draw. */
export const MANY_HOLES = 2000;

/** Checks for a halftone panel: bits against the pitch, hole floors, edge margin and hole count. */
export function validateHalftone(g: HalftoneDesign, plan: HalftonePlan): Issue[] {
  const issues: Issue[] = [];
  if (g.width <= 0 || g.height <= 0 || g.thickness <= 0 || g.pitch <= 0) return [{ severity: 'error', message: 'Size, thickness and hole spacing must be positive.' }];
  if (g.mode === 'size') {
    if (!plan.levels.length) {
      issues.push({
        severity: 'error',
        message: `None of your bits fits a ${fmt(g.pitch)} mm spacing with ${fmt(g.minWeb)} mm of wood between holes (largest hole ${fmt(plan.maxDiameter)} mm). Increase the spacing or add a smaller bit.`,
      });
    } else if (plan.tooWide.length) {
      issues.push({ severity: 'info', message: `Bit${plan.tooWide.length === 1 ? '' : 's'} ${plan.tooWide.join(', ')} mm ${plan.tooWide.length === 1 ? 'is' : 'are'} too wide for the spacing and not used.` });
    }
    if (plan.levels.length === 1) issues.push({ severity: 'info', message: 'Only one bit fits, so every hole is the same size. Add smaller bits for shading.' });
  } else {
    if (g.depthBit > plan.maxDiameter + 1e-9) {
      issues.push({ severity: 'error', message: `A ${fmt(g.depthBit)} mm bit leaves less than ${fmt(g.minWeb)} mm between holes at a ${fmt(g.pitch)} mm spacing. Use a smaller bit or a wider spacing.` });
    }
    if (g.maxDepth > g.thickness - MIN_FLOOR) {
      issues.push({
        severity: 'error',
        message: `The deepest holes (${fmt(g.maxDepth)} mm) leave under ${MIN_FLOOR} mm of a ${g.thickness} mm panel: Forstner points break through. Keep them at most ${fmt(g.thickness - MIN_FLOOR)} mm.`,
      });
    }
  }
  if (!plan.holes.length && (g.mode === 'depth' || plan.levels.length)) issues.push({ severity: 'warning', message: 'The pattern gives no holes. Check the pattern, or use smaller bits.' });
  if (plan.holes.length > MANY_HOLES) {
    issues.push({ severity: 'warning', message: `${plan.holes.length} holes: slow to drill and to show. Widen the spacing.` });
  }
  return issues;
}
