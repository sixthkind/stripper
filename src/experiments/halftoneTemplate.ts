import type { HalftoneDesign, Units } from '../core/types';
import type { HalftonePlan } from './halftone';
import type { Prim, TemplateDrawing } from '../export/template';
import { boardDrawing, circlePts, crosshair } from './pieceTemplate';

/**
 * The drilling template: the panel 1:1 with a crosshair and lettered circle at every hole,
 * then the bit (or depth-stop) list with counts and the drilling notes.
 */
export function buildHalftoneTemplate(g: HalftoneDesign, plan: HalftonePlan, units: Units, opts: { fills: boolean }): TemplateDrawing {
  const unit = units === 'in' ? 25.4 : 1;
  const f = (mm: number) => (mm / unit).toFixed(units === 'in' ? 2 : 0) + ' ' + units;
  const fp = (mm: number) => (mm / unit).toFixed(units === 'in' ? 3 : 1) + ' ' + units;
  const list = plan.levels
    .map((v, i) => (plan.counts[i] ? `${plan.letters[i]} ${g.mode === 'size' ? `${fp(v)} bit` : `${fp(v)} deep`} x ${plan.counts[i]}` : null))
    .filter(Boolean)
    .join(', ');
  const lines = [
    `Halftone panel ${f(plan.width)} x ${f(plan.height)} x ${f(plan.thickness)} | ${plan.holes.length} holes, ${g.layout} grid ${fp(plan.pitch)} apart | ${g.mode === 'size' ? 'hole size' : `${fp(g.depthBit)} holes, depth`} follows the pattern`,
    `1. Cut the panel to size and sand the face. Print this sheet 1:1 and tape it on, lined up with the edges.`,
    `2. Centre-punch every crosshair through the paper, then take the paper off.`,
    g.mode === 'size'
      ? `3. Drill each letter with its bit, all holes of one bit before changing (Forstner bits in a drill press; clamp a backer board under the panel so the exits don't tear out): ${list}.`
      : `3. Drill every hole with the ${fp(g.depthBit)} bit, one depth-stop setting at a time, deepest last (Forstner bit in a drill press): ${list}.`,
    g.mode === 'size'
      ? `4. Sand off the fuzz and finish. Mount it on spacers over a dark backplate (Mounts tab) so the holes read dark.`
      : `4. Sand and finish. Light from one side makes the hole floors shade the pattern.`,
  ];
  return boardDrawing(plan.width, plan.height, (Y) => {
    const out: Prim[] = [];
    for (const h of plan.holes) {
      const pts = circlePts(h.x, Y(h.y), h.d / 2, 20);
      if (opts.fills) out.push({ k: 'poly', cls: 'strip', closed: true, pts, strip: h.key });
      out.push({ k: 'poly', cls: 'reg', closed: true, pts });
      out.push(...crosshair(h.x, Y(h.y), Math.min(4, h.d / 3)));
      const size = Math.round(Math.max(2.5, Math.min(6, h.d * 0.25)) * 100) / 100;
      out.push({ k: 'text', cls: 'label', x: h.x + h.d * 0.28, y: Y(h.y) - h.d * 0.12, size, text: h.letter, anchor: 'middle' });
    }
    return out;
  }, lines);
}
