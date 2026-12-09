import type { PinsDesign } from '../core/types';
import type { Issue } from '../core/validate';
import type { PinsPlan } from './pins';

const fmt = (v: number) => v.toFixed(0);
/** Pins longer than this many widths snap or wobble. */
export const MAX_SLENDER = 8;

/** Checks for pin-art: slender pins, tiny steps, pin count and sheets. */
export function validatePins(g: PinsDesign, plan: PinsPlan): Issue[] {
  const issues: Issue[] = [];
  if (g.width <= 0 || g.height <= 0 || g.thickness <= 0) return [{ severity: 'error', message: 'Size and thickness must be positive.' }];
  if (!plan.pins.length) return [{ severity: 'error', message: 'No pins fit on the board. Make it bigger or the pins thinner.' }];
  const longest = Math.max(...plan.lengths);
  if (longest > MAX_SLENDER * plan.pinWidth) {
    issues.push({
      severity: 'warning',
      message: `The longest pins are ${fmt(longest)} mm on a ${fmt(plan.pinWidth)} mm square, over ${MAX_SLENDER} × their width: they snap easily. Use more plies per pin, or less relief.`,
    });
  }
  if (g.baseDepth < plan.pinWidth / 2) {
    issues.push({ severity: 'info', message: `The shortest pins (${fmt(g.baseDepth)} mm) are barely longer than half their width, so they are fiddly to crosscut safely. Cut them from a longer offcut against a stop block.` });
  }
  const step = plan.lengths.length > 1 ? plan.lengths[1] - plan.lengths[0] : Infinity;
  if (step < 2) issues.push({ severity: 'info', message: `Neighbouring lengths are only ${step.toFixed(1)} mm apart, finer than you will see. Use fewer lengths.` });
  if (plan.pins.length > 1500) issues.push({ severity: 'info', message: `${plan.pins.length} pins to cut and glue: a long job. Bigger pins or a smaller board cut it down.` });
  if (!Number.isFinite(plan.sheets)) issues.push({ severity: 'error', message: `A ${fmt(plan.pinWidth)} mm strip does not fit across a ${fmt(g.sheet.height)} mm sheet.` });
  else if (plan.sheets > 1) issues.push({ severity: 'info', message: `The pins need ${plan.sheets} sheets of ${fmt(g.sheet.width)} × ${fmt(g.sheet.height)} mm, plus the ${fmt(g.width)} × ${fmt(g.height)} mm backboard.` });
  return issues;
}
