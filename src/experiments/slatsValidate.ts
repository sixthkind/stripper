import type { SlatsDesign } from '../core/types';
import type { Issue } from '../core/validate';
import type { SlatsPlan } from './slats';

const fmt = (v: number) => v.toFixed(0);

/** Checks for angled slats: collisions, the wall, dowels in the slat ends, sheet fit. */
export function validateSlats(g: SlatsDesign, plan: SlatsPlan): Issue[] {
  const issues: Issue[] = [];
  if (g.width <= 0 || g.height <= 0 || g.thickness <= 0 || g.slatWidth <= 0 || g.pitch <= 0) return [{ severity: 'error', message: 'Size, thickness, slat width and spacing must be positive.' }];
  if (plan.slats.length < 2) return [{ severity: 'error', message: 'Fewer than two slats fit across the piece. Make it wider or the slats narrower.' }];
  for (const [a, b] of plan.collisions.slice(0, 6)) {
    issues.push({
      severity: 'error',
      strip: a.key,
      message: `${a.id} (${fmt(a.angle)}°) and ${b.id} (${fmt(b.angle)}°) touch. Space the slats wider (at least slat width + thickness), or lower the steepest angle.`,
    });
  }
  if (plan.hitsWall.length) {
    issues.push({
      severity: 'error',
      strip: plan.hitsWall[0].key,
      message: `${plan.hitsWall.length} slat${plan.hitsWall.length === 1 ? '' : 's'} (e.g. ${plan.hitsWall[0].id}) would hit the wall at ${fmt(plan.hitsWall[0].angle)}°. Make the rails deeper (at least the slat width plus a little).`,
    });
  }
  if (g.dowel > g.thickness - 4) {
    issues.push({ severity: 'warning', message: `A ${fmt(g.dowel)} mm dowel leaves under 2 mm each side in the end of ${g.thickness} mm ply and can split it. Use a ${fmt(Math.max(3, g.thickness - 6))} mm dowel or thicker ply.` });
  }
  const spread = Math.max(...plan.slats.map((s) => s.angle)) - Math.min(...plan.slats.map((s) => s.angle));
  if (spread < 10) issues.push({ severity: 'info', message: `The slat angles only vary by ${spread.toFixed(0)}°, so the picture will be faint. Raise the relief or use the shade mapping.` });
  const length = plan.slatLength + g.kerf;
  if (Math.max(plan.width, length) > Math.max(g.sheet.width, g.sheet.height)) {
    issues.push({ severity: 'error', message: `The rails (${fmt(plan.width)} mm) or slats (${fmt(plan.slatLength)} mm) are longer than the sheet.` });
  }
  return issues;
}
