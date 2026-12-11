import type { Assembly } from '../core/assembly';
import { bandHeight, buildMountingParts, type MountingPart } from '../core/mounting';
import type { Design } from '../core/types';
import { sheetTemplate } from './gridTemplate';
import type { Prim, TemplateDrawing } from './template';

const r2 = (v: number) => Math.round(v * 100) / 100;

/**
 * Cutting sheets for the mounting: spacer bars (thin rips), rail blanks with their slots and
 * the profiled supports with a numbered groove per strip. Notes are ASCII for the PDF font.
 */
export function buildPartsTemplate(d: Design, asm: Assembly, opts: { fills: boolean }): TemplateDrawing {
  const mp = buildMountingParts(d, asm);
  const unit = d.units === 'in' ? 25.4 : 1;
  const f = (mm: number) => (mm / unit).toFixed(d.units === 'in' ? 2 : 0) + ' ' + d.units;
  const fp = (mm: number) => (mm / unit).toFixed(d.units === 'in' ? 3 : 1) + ' ' + d.units;
  const layers = Math.max(1, Math.round(d.mounting.layers));
  const t = d.sheet.thickness;
  const r = d.mounting.rails;
  const sup = d.mounting.supports;

  const counts = [
    mp.bars ? `${mp.bars} spacer bar${mp.bars === 1 ? '' : 's'}` : '',
    mp.rails ? `${mp.rails} rail piece${mp.rails === 1 ? '' : 's'}` : '',
    mp.supports ? `${mp.supports} profiled supports` : '',
  ].filter(Boolean);
  const lines: string[] = [`Mounting parts: ${counts.join(', ') || 'none'} | kerf ${fp(d.kerf)}`];
  let step = 1;
  if (mp.barWidth) {
    const lengths = mp.barLengths.map((b) => `${b.count} x ${f(b.length)}`).join(', ');
    lines.push(
      `${step++}. Bars: rip strips ${fp(mp.barWidth)} wide from the sheet (one fence setting), then crosscut: ${lengths}. ${layers > 1 ? `Stack ${layers} per spot (${f(bandHeight(d))} tall), glued face to face.` : ''}`,
    );
  }
  const flat = r.style === 'flat';
  if (mp.railSize && flat) {
    lines.push(
      mp.railStock
        ? `${step++}. Flat rails: cut ${mp.rails} pieces ${f(mp.railSize[0])} x ${f(mp.railSize[1])} from ${fp(mp.railStock)} thick stock (a board or plank; not drawn on this sheet, no slots).`
        : `${step++}. Flat rails: cut ${mp.rails} blanks ${f(mp.railSize[0])} x ${f(mp.railSize[1])} (no slots).${layers > 1 ? ` Glue ${layers} blanks face to face per rail.` : ''}`,
    );
  } else if (mp.railSize) {
    lines.push(
      `${step++}. Rails: cut ${mp.rails} blanks ${f(mp.railSize[0])} x ${f(mp.railSize[1])}. Cut each slot ${fp(t + r.clearance)} wide, ${f(r.slotDepth)} deep. Glue ${layers} blanks per rail with the slots lined up.`,
    );
  }
  if (mp.supports) {
    lines.push(
      `${step++}. Supports: cut both profiles from ${mp.supportNest ? mp.supportNest.stock.name : 'the sheet'} on the red line (bandsaw or jigsaw). The straight edge goes to the wall. Each groove is ${fp(t + sup.clearance)} wide; its floor height follows the strip back, so cut every floor to the line. Numbers = strip, left to right seen from the front.`,
    );
    lines.push(
      `${step++}. Mark a line across every strip back ${f(sup.inset)} from each end. Fix the supports to the wall board (or screw through them to the wall), then set each strip in its groove on the lines and glue.`,
    );
  }
  if (mp.barWidth) {
    lines.push(`${step++}. Glue-up: lay strip, bar, strip, bar... in number order with the backs down, then clamp across. Wipe squeeze-out from the gaps.`);
  }
  if (mp.railSize && flat) {
    lines.push(
      `${step++}. Rails: lay the strips face down in number order, spaced and square. Mark the rail lines (R) from the strip template across the backs, ${f(r.inset)} from each end to the rail centre; the backs are flat there. Glue and clamp a rail on each pair of lines. The rail backs are flush with the deepest point of the strips, so the piece sits flat when the rails are fixed to the wall or board.`,
    );
  } else if (mp.railSize) {
    lines.push(`${step++}. Rails: with glue in the slots, drop the strip ends in (${f(r.slotDepth)} of strip inside), check square and clamp.`);
  }
  if (!mp.parts.length) lines.push('No spacer bars, rails or supports are switched on.');

  const labels = (part: MountingPart, X: (s: number) => number, Y: (z: number) => number): Prim[] => {
    const out: Prim[] = [];
    if (part.grooves) {
      // Name at the left end, strip number in each groove.
      out.push({ k: 'text', cls: 'label', x: X(2), y: r2(Y(4)), size: 5, text: `${part.label} (straight edge to wall)`, anchor: 'start' });
      for (const g of part.grooves) {
        const size = Math.min(4, Math.max(1.6, (g.r - g.l) * 0.45));
        out.push({ k: 'text', cls: 'label', x: X((g.l + g.r) / 2), y: r2(Y(g.floor) - 1), size, text: String(g.strip + 1), anchor: 'middle' });
      }
      return out;
    }
    out.push({
      k: 'text',
      cls: 'label',
      x: X(Math.min(part.length / 2, 40)),
      y: Y(part.width / 2) + 1.5,
      size: Math.min(6, Math.max(2.5, part.width * 0.5)),
      text: part.label,
      anchor: 'middle',
    });
    return out;
  };

  const own = mp.supportNest;
  const mainHas = mp.placements.length > 0 || !own;
  const main = mainHas
    ? sheetTemplate<MountingPart>({
        sheet: { width: d.sheet.width, height: d.sheet.length },
        sheets: mp.sheets,
        placements: mp.placements,
        fills: opts.fills,
        labels,
        lines: own ? [] : lines,
        title: (i, n) => `Strip sheet ${i + 1} of ${n}`,
      })
    : null;
  if (!own) return main!;
  const plank = own.stock.kind === 'plank';
  const supports = sheetTemplate<MountingPart>({
    sheet: own.stock.sheet,
    sheets: own.sheets,
    placements: own.placements,
    fills: opts.fills,
    labels,
    lines,
    title: (i, n) => `Supports: ${plank ? 'plank' : 'sheet'} ${i + 1} of ${n} (${own.stock.name})`,
  });
  return main ? stackDrawings(main, supports) : supports;
}

/** One drawing below another (each keeps its own sections for tiled printing). */
function stackDrawings(a: TemplateDrawing, b: TemplateDrawing): TemplateDrawing {
  const aBottom = a.view.y + a.view.h;
  const dy = r2(aBottom - b.view.y + 20);
  const shift = (p: Prim): Prim =>
    p.k === 'poly' ? { ...p, pts: p.pts.map(([x, y]) => [x, r2(y + dy)] as [number, number]) } : { ...p, y: r2(p.y + dy) };
  const x = Math.min(a.view.x, b.view.x);
  const right = Math.max(a.view.x + a.view.w, b.view.x + b.view.w);
  return {
    prims: [...a.prims, ...b.prims.map(shift)],
    width: Math.max(a.width, b.width),
    height: b.height + dy,
    view: { x, y: a.view.y, w: right - x, h: b.view.y + b.view.h + dy - a.view.y },
    sections: [
      ...(a.sections ?? [{ y: a.view.y, h: a.view.h }]),
      ...(b.sections ?? [{ y: b.view.y, h: b.view.h }]).map((sec) => ({ y: sec.y + dy, h: sec.h })),
    ],
  };
}
