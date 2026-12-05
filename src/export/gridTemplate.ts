import type { GridDesign, Units } from '../core/types';
import type { BlankPlacement, GridNest, GridPlan, GridRib } from '../core/grid';
import type { Prim, TemplateDrawing } from './template';

const r2 = (v: number) => Math.round(v * 100) / 100;
/** Vertical space between sheets on the drawing (room for the sheet title). */
const SHEET_GAP = 40;

export interface GridTemplateOptions {
  /** Filled rib regions (screen only). */
  fills: boolean;
  /** Backplate to note on the template, if any. */
  plate?: { w: number; h: number; t: number; surface: string };
}

/** Distances (rounded to 0.5 mm) of a rib's slot centres from its start. */
function slotCentres(rib: GridRib): string {
  return rib.slots.map((s) => String(Math.round(s.at * 2) / 2)).join(', ');
}

/** Label position: a full-height spot between the middle crossings. */
function labelSpot(rib: GridRib): number {
  const at = rib.slots.map((s) => s.at);
  if (at.length < 2) return at.length ? (at[0] < rib.length / 2 ? (at[0] + rib.length) / 2 : at[0] / 2) : rib.length / 2;
  const m = Math.floor(at.length / 2);
  return (at[m - 1] + at[m]) / 2;
}

/** Anything with an outline that can be drawn in its blank. */
export interface BlankRib {
  key: number;
  /** Closed outline in rib coordinates (s along, z up from the back edge). */
  outline: [number, number][];
}

export interface SheetTemplateInput<R extends BlankRib> {
  sheet: { width: number; height: number };
  sheets: number;
  placements: BlankPlacement<R>[];
  fills: boolean;
  /** Labels for one placed rib, given its rib → drawing coordinate maps. */
  labels: (rib: R, X: (s: number) => number, Y: (z: number) => number) => Prim[];
  /** Build notes printed below the last sheet. */
  lines: string[];
}

/**
 * Sheets stacked down the page, each blank as a blue dashed rectangle with its rib's outline
 * (red) inside, back edge on the blank's lower rip line; notes and a scale bar below.
 */
export function sheetTemplate<R extends BlankRib>(o: SheetTemplateInput<R>): TemplateDrawing {
  const prims: Prim[] = [];
  const SW = o.sheet.width;
  const SH = o.sheet.height;
  const sheets = Math.max(1, o.sheets);
  const sheetTop = (i: number) => i * (SH + SHEET_GAP);

  for (let i = 0; i < sheets; i++) {
    const y0 = sheetTop(i);
    prims.push({
      k: 'poly',
      cls: 'sheet',
      closed: true,
      pts: [
        [0, y0],
        [r2(SW), y0],
        [r2(SW), r2(y0 + SH)],
        [0, r2(y0 + SH)],
      ],
    });
    prims.push({ k: 'text', cls: 'note', x: 0, y: y0 - 4, size: 8, text: `Sheet ${i + 1} of ${sheets}`, anchor: 'start' });
  }

  for (const p of o.placements) {
    const { rib } = p;
    const top = sheetTop(p.sheet) + p.y;
    const back = top + p.h;
    const X = (s: number) => r2(p.x + s);
    const Y = (z: number) => r2(back - z);
    prims.push({
      k: 'poly',
      cls: 'reg',
      closed: true,
      pts: [
        [r2(p.x), r2(top)],
        [r2(p.x + p.w), r2(top)],
        [r2(p.x + p.w), r2(back)],
        [r2(p.x), r2(back)],
      ],
    });
    const pts = rib.outline.map(([s, z]) => [X(s), Y(z)] as [number, number]);
    if (o.fills) prims.push({ k: 'poly', cls: 'strip', closed: true, pts, strip: rib.key });
    prims.push({ k: 'poly', cls: 'cut', closed: true, pts });
    prims.push(...o.labels(rib, X, Y));
  }

  const base = sheetTop(sheets - 1) + SH + 12;
  o.lines.forEach((text, i) => prims.push({ k: 'text', cls: 'note', x: 0, y: base + i * 7, size: i === 0 ? 5 : 4.2, text, anchor: 'start' }));
  const sb = base + o.lines.length * 7 + 4;
  prims.push({ k: 'poly', cls: 'mark', pts: [[0, sb], [100, sb]] });
  for (let i = 0; i <= 10; i++) {
    const h = i % 5 === 0 ? 3 : 1.5;
    prims.push({ k: 'poly', cls: 'mark', pts: [[i * 10, sb], [i * 10, sb + h]] });
  }
  prims.push({ k: 'text', cls: 'note', x: 102, y: sb + 2, size: 4, text: '100 mm', anchor: 'start' });
  const bottom = sb + 8;

  const totalH = sheetTop(sheets - 1) + SH;
  const sections = Array.from({ length: sheets }, (_, i) => ({
    y: sheetTop(i) - SHEET_GAP / 2,
    h: i === sheets - 1 ? bottom - (sheetTop(i) - SHEET_GAP / 2) : SH + SHEET_GAP,
  }));
  return {
    prims,
    width: SW,
    height: totalH,
    view: { x: -12, y: -SHEET_GAP / 2 - 6, w: Math.max(SW, 600) + 24, h: bottom + SHEET_GAP / 2 + 12 },
    sections,
  };
}

/**
 * The grid cutting layout: every sheet with its blanks and rib outlines. Slots are labelled
 * with the rib they cross; the notes give blank sizes, slot dimensions and the build order.
 */
export function buildGridTemplate(g: GridDesign, plan: GridPlan, nest: GridNest, units: Units, opts: GridTemplateOptions): TemplateDrawing {
  const unit = units === 'in' ? 25.4 : 1;
  const f = (mm: number) => (mm / unit).toFixed(units === 'in' ? 2 : 0) + ' ' + units;
  const fp = (mm: number) => (mm / unit).toFixed(units === 'in' ? 3 : 1) + ' ' + units;
  const SW = g.sheet.width;
  const SH = g.sheet.height;
  const sx = plan.width / plan.xs.length;
  const sy = plan.height / plan.ys.length;

  const labels = (rib: GridRib, X: (s: number) => number, Y: (z: number) => number): Prim[] => {
    const out: Prim[] = [];
    // Rib id in a full-height spot.
    const spacing = rib.set === 'rows' ? sx : sy;
    const size = r2(Math.max(4, Math.min(14, (spacing - plan.slotWidth) * 0.3, g.baseDepth * 0.35)));
    out.push({ k: 'text', cls: 'label', x: X(labelSpot(rib)), y: Y(g.baseDepth * 0.5 - size * 0.35), size, text: rib.id, anchor: 'middle' });
    // Crossing ids beside each slot, inside the material.
    const small = r2(Math.max(2.5, Math.min(5, (spacing - plan.slotWidth) * 0.12)));
    for (const sl of rib.slots) {
      const z = rib.slotsFrom === 'back' ? sl.z1 + small * 1.3 : sl.z0 - small * 0.9;
      if (z < small * 0.5 || z > sl.depth - small * 0.3) continue;
      out.push({ k: 'text', cls: 'note', x: X(sl.at), y: Y(z), size: small, text: sl.crossing, anchor: 'middle' });
    }
    return out;
  };

  // Notes below the last sheet.
  const frontRibs = g.frontSet === 'rows' ? plan.rows : plan.cols;
  const otherRibs = g.frontSet === 'rows' ? plan.cols : plan.rows;
  const name = (ribs: GridRib[]) => (ribs[0]?.set === 'rows' ? 'H (horizontal)' : 'V (vertical)');
  const otherBlank = otherRibs[0] ? nest.blankHeight[otherRibs[0].set] : 0;
  const zs = plan.slotHeight;
  const lines: string[] = [
    `Grid ${f(plan.width)} × ${f(plan.height)}, ${f(plan.bounds.max[2])} deep | ${plan.rows.length} H + ${plan.cols.length} V ribs | ${f(plan.thickness)} ply | ${nest.sheets} sheet${nest.sheets === 1 ? '' : 's'} ${f(SW)} × ${f(SH)} | kerf ${f(g.kerf)}`,
    `1. Rip and crosscut blanks along the blue dashed lines: ${plan.rows.length} × H ${f(plan.width)} × ${f(nest.blankHeight.rows)} and ${plan.cols.length} × V ${f(plan.height)} × ${f(nest.blankHeight.cols)}. Number each blank.`,
    `2. Slots are ${fp(plan.slotWidth)} wide (check against your ply). Clamp each set into a stack, ends and back edges flush, and gang-cut its slots:`,
    `   ${name(frontRibs)} ribs: from the straight back edge, ${fp(zs)} deep. ${name(otherRibs)} ribs: from the top edge, ${fp(otherBlank - zs)} deep (bottoms ${fp(zs)} above the back).`,
    `   Slot centres along H ribs, from the left end: ${plan.rows[0] ? slotCentres(plan.rows[0]) : '-'} mm.`,
    `   Slot centres along V ribs, from the bottom end: ${plan.cols[0] ? slotCentres(plan.cols[0]) : '-'} mm.`,
    `3. Cut each front profile (red) with a jigsaw or bandsaw. The straight edge of each blank is the back. Sand and finish before assembly.`,
    `4. Stand the ${name(otherRibs)} ribs on their backs (on the wall board), slots up. Slide the ${name(frontRibs)} ribs in from the front, matching the slot labels.` +
      (opts.plate ? ` Backplate: ${f(opts.plate.w)} × ${f(opts.plate.h)} × ${f(opts.plate.t)} (${opts.plate.surface}).` : ''),
  ];
  return sheetTemplate({ sheet: g.sheet, sheets: nest.sheets, placements: nest.placements, fills: opts.fills, labels, lines });
}
