import type { PinsDesign, Units } from '../core/types';
import type { PinsPlan } from './pins';
import type { Prim, TemplateDrawing } from '../export/template';
import { boardDrawing } from './pieceTemplate';

/**
 * The pin-art template: the 1:1 placement sheet (each square lettered with its pin's length),
 * then the cut list per letter, the ripping and laminating plan, and the glue-up notes.
 */
export function buildPinsTemplate(g: PinsDesign, plan: PinsPlan, units: Units, opts: { fills: boolean }): TemplateDrawing {
  const unit = units === 'in' ? 25.4 : 1;
  const f = (mm: number) => (mm / unit).toFixed(units === 'in' ? 2 : 0) + ' ' + units;
  const fp = (mm: number) => (mm / unit).toFixed(units === 'in' ? 3 : 1) + ' ' + units;
  const w = plan.pinWidth;
  const plies = Math.max(1, Math.round(g.plies));
  const cut = plan.lengths
    .map((L, i) => (plan.counts[i] ? `${plan.letters[i]} ${fp(L)} x ${plan.counts[i]}` : null))
    .filter(Boolean)
    .join(', ');
  const lines = [
    `Pin-art ${f(plan.width)} x ${f(plan.height)}, ${f(plan.bounds.max[2])} deep | ${plan.pins.length} pins ${f(w)} square, ${plan.lengths.length} lengths | ${f(plan.thickness)} ply | ${Number.isFinite(plan.sheets) ? plan.sheets : '?'} sheet${plan.sheets === 1 ? '' : 's'} ${f(g.sheet.width)} x ${f(g.sheet.height)} + backboard`,
    `1. Rip ${plan.strips} strips ${fp(w)} wide (${plan.stripsPerSheet} per sheet)${plies > 1 ? ` and glue them ${plies} at a time face to face into ${plan.sticks} square sticks; plane or sand them flush when dry` : ''}.`,
    `2. Crosscut the pins against a stop block, one setting per letter, longest first, and keep each batch in a labelled box: ${cut}.`,
    `3. Cut the backboard ${f(plan.width)} x ${f(plan.height)}. Spray-mount this placement sheet on it (print 1:1).`,
    `4. Glue each pin end-on in its square, matching the letter, a row at a time; a straight batten along the row keeps them square. Gaps between pins: ${fp(Math.max(0, g.gap))}.`,
  ];
  return boardDrawing(plan.width, plan.height, (Y) => {
    const out: Prim[] = [];
    const size = Math.round(Math.max(2.5, Math.min(10, w * 0.45)) * 100) / 100;
    for (const p of plan.pins) {
      const pts: [number, number][] = [
        [p.x - w / 2, Y(p.y - w / 2)],
        [p.x + w / 2, Y(p.y - w / 2)],
        [p.x + w / 2, Y(p.y + w / 2)],
        [p.x - w / 2, Y(p.y + w / 2)],
      ];
      if (opts.fills) out.push({ k: 'poly', cls: 'strip', closed: true, pts, strip: p.key });
      out.push({ k: 'poly', cls: 'mark', closed: true, pts });
      out.push({ k: 'text', cls: 'label', x: p.x, y: Y(p.y) + size * 0.35, size, text: p.letter, anchor: 'middle' });
    }
    return out;
  }, lines);
}
