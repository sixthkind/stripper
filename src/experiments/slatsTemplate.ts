import type { SlatsDesign, Units } from '../core/types';
import { slatFootprint, type SlatsPlan } from './slats';
import type { Prim, TemplateDrawing } from '../export/template';
import { boardDrawing, circlePts, crosshair } from './pieceTemplate';

/** "+7", "-3", "0": whole degrees with a sign, never "-0". */
const signed = (a: number) => {
  const r = Math.round(a) || 0;
  return r > 0 ? `+${r}` : String(r);
};

/**
 * The rail template, 1:1, looking down on the bottom rail (wall at the top, front at the
 * bottom): a drilled pivot at every slat and a line through it at that slat's angle. Drill
 * both rails from it, then spray-mount it on the bottom rail and turn each slat's foot onto
 * its line.
 */
export function buildSlatsTemplate(g: SlatsDesign, plan: SlatsPlan, units: Units, opts: { fills: boolean }): TemplateDrawing {
  const unit = units === 'in' ? 25.4 : 1;
  const f = (mm: number) => (mm / unit).toFixed(units === 'in' ? 2 : 0) + ' ' + units;
  const fp = (mm: number) => (mm / unit).toFixed(units === 'in' ? 3 : 1) + ' ' + units;
  const D = plan.railDepth;
  const w = plan.slatWidth;
  const n = plan.slats.length;
  const lines = [
    `Angled slats ${f(plan.width)} x ${f(plan.height)}, ${f(plan.bounds.max[2])} deep | ${n} slats ${f(w)} x ${f(plan.slatLength)} | ${f(plan.thickness)} ply | ${g.mapping === 'relief' ? 'slats follow the relief' : 'slats turn toward the light (from the left)'}`,
    `1. Rip ${n} slats ${fp(w)} wide and crosscut to ${fp(plan.slatLength)}. Cut two rails ${fp(plan.width)} x ${fp(D)}.`,
    `2. Drill a ${fp(g.dowel)} hole in the middle of each slat end, 15 mm deep (a dowelling jig keeps it centred). Glue in ${2 * n} dowels so ${fp(10)} sticks out.`,
    `3. Tape this template on each rail, flush with its front edge, and drill a ${fp(g.dowel + 0.5)} hole 12 mm deep at every crosshair (top rail: drill from its underside).`,
    `4. Spray-mount the template on the top face of the bottom rail. Drop the slats in, fit the top rail, and screw the rails to the wall or backplate (wall edge at the top of this drawing).`,
    `5. Turn each slat until its foot lies on its line, then fix it: a dot of glue on the dowel, or a brad up through the rail. Angles: ${plan.slats.map((s) => `${s.id} ${signed(s.angle)}`).join(', ')} deg (+ = right edge forward).`,
  ];
  // Drawing y = distance from the wall, so the front edge is at the bottom of the sheet.
  return boardDrawing(plan.width, D, (Y) => {
    const out: Prim[] = [];
    const at = (x: number, z: number): [number, number] => [x, Y(D - z)];
    for (const s of plan.slats) {
      const a = (s.angle * Math.PI) / 180;
      const ex = (Math.cos(a) * w) / 2;
      const ez = (Math.sin(a) * w) / 2;
      const p0 = at(s.x - ex, D / 2 - ez);
      const p1 = at(s.x + ex, D / 2 + ez);
      if (opts.fills) out.push({ k: 'poly', cls: 'strip', closed: true, pts: slatFootprint(s.x, D / 2, s.angle, w, plan.thickness).map(([x, z]) => at(x, z)), strip: s.key });
      out.push({ k: 'poly', cls: 'cut', pts: [p0, p1] });
      const [cx, cy] = at(s.x, D / 2);
      out.push({ k: 'poly', cls: 'reg', closed: true, pts: circlePts(cx, cy, g.dowel / 2, 16) });
      out.push(...crosshair(cx, cy, 4));
      const size = Math.round(Math.max(3, Math.min(6, plan.pitch * 0.09)) * 100) / 100;
      out.push({ k: 'text', cls: 'label', x: cx, y: Math.min(Y(0) - 2, cy + D * 0.38), size, text: `${s.id} ${signed(s.angle)}`, anchor: 'middle' });
    }
    out.push({ k: 'text', cls: 'note', x: 2, y: 5, size: 3.5, text: 'WALL', anchor: 'start' });
    out.push({ k: 'text', cls: 'note', x: 2, y: Y(0) - 2, size: 3.5, text: 'FRONT', anchor: 'start' });
    return out;
  }, lines);
}
