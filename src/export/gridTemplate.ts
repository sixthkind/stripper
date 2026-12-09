import type { GridDesign, Units } from '../core/types';
import type { BlankPlacement, GridNest, GridPlan, GridRib } from '../core/grid';
import type { Prim, TemplateDrawing } from './template';
import { ribPaintAt, ribSchedule } from '../core/gridPaint';
import { sideColours } from '../core/paint';

const SURFACES = { front: 'cut edges', sides: 'rib faces', all: 'all surfaces' } as const;

const r2 = (v: number) => Math.round(v * 100) / 100;
/** Vertical space between sheets on the drawing (room for the sheet title). */
const SHEET_GAP = 40;

export interface GridTemplateOptions {
  /** Filled rib regions (screen only). */
  fills: boolean;
  /** Backplate to note on the template, if any. */
  plate?: { w: number; h: number; t: number; surface: string };
}

/** Distances (rounded to 0.5 mm) of slot centres from the start of a whole rib. */
function slotCentres(at: number[]): string {
  return at.map((s) => String(Math.round(s * 2) / 2)).join(', ');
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
  /** Title above each sheet (default "Sheet i of n"). */
  title?: (i: number, n: number) => string;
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
    prims.push({ k: 'text', cls: 'note', x: 0, y: y0 - 4, size: 8, text: o.title ? o.title(i, sheets) : `Sheet ${i + 1} of ${sheets}`, anchor: 'start' });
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
  const sx = plan.spacing.x;
  const sy = plan.spacing.y;
  const diag = plan.diagonal;
  // Whole rib lines (pieces of a rib split by a shelf count once).
  const counts = { rows: plan.ys.length, cols: plan.xs.length };

  const labels = (rib: GridRib, X: (s: number) => number, Y: (z: number) => number): Prim[] => {
    const out: Prim[] = [];
    // Turned grid: slot offsets are measured from this tick, the piece's centre line.
    if (diag) out.push({ k: 'poly', cls: 'mark', pts: [[X(rib.centre), Y(0)], [X(rib.centre), Y(Math.min(8, g.baseDepth * 0.4))]] });
    // Rib id in a full-height spot.
    const spacing = rib.set === 'rows' ? sx : sy;
    const size = r2(Math.max(4, Math.min(14, (spacing - plan.slotWidth) * 0.3, g.baseDepth * 0.35)));
    out.push({ k: 'text', cls: 'label', x: X(labelSpot(rib)), y: Y(g.baseDepth * 0.5 - size * 0.35), size, text: rib.id, anchor: 'middle' });
    // Paint swatch under the id: the colour at the rib's middle, or both broad faces.
    if (g.paint.mode !== 'natural') {
      const sw = r2(Math.min(size * 0.8, 7));
      const y = Y(g.baseDepth * 0.5 - size * 0.35) + 1.5;
      const sides = g.paint.target === 'sides' ? sideColours(g.paint) : null;
      if (sides) {
        const cx = X(labelSpot(rib));
        const gap = sw * 0.2;
        out.push({ k: 'swatch', x: r2(cx - sw - gap / 2), y, size: sw, fill: sides[0] });
        out.push({ k: 'swatch', x: r2(cx + gap / 2), y, size: sw, fill: sides[1] });
      } else {
        const mid = [rib.origin[0] + rib.dir[0] * rib.length * 0.5, rib.origin[1] + rib.dir[1] * rib.length * 0.5];
        const hex = ribPaintAt(g.paint, rib.set, rib.index, counts, mid[1] / Math.max(1, plan.height));
        if (hex) out.push({ k: 'swatch', x: r2(X(labelSpot(rib)) - sw / 2), y, size: sw, fill: hex });
      }
    }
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
  const setName = (set: 'rows' | 'cols') => (diag ? (set === 'rows' ? 'A (rising)' : 'B (falling)') : set === 'rows' ? 'H (horizontal)' : 'V (vertical)');
  const name = (ribs: GridRib[]) => setName(ribs[0]?.set ?? 'rows');
  const otherBlank = otherRibs[0] ? nest.blankHeight[otherRibs[0].set] : 0;
  const zs = plan.slotHeight;
  const letter = (set: 'rows' | 'cols') => (diag ? (set === 'rows' ? 'A' : 'B') : set === 'rows' ? 'H' : 'V');
  const lengthsOf = (ribs: GridRib[]) => {
    const by = new Map<number, number>();
    for (const r of ribs) by.set(Math.round(r.length), (by.get(Math.round(r.length)) ?? 0) + 1);
    return [...by].sort((p, q) => q[0] - p[0]).map(([len, n]) => `${n} × ${f(len)}`).join(', ');
  };
  const slotLine = (set: 'rows' | 'cols', ribs: GridRib[]) => {
    if (!ribs.length) return `   Slot centres along ${letter(set)} ribs: -`;
    if (!diag) return `   Slot centres along ${letter(set)} ribs, from the ${set === 'rows' ? 'left' : 'bottom'} end: ${slotCentres(set === 'rows' ? plan.xs : plan.ys)} mm.`;
    // Offsets from the centre mark, taken from the rib that crosses the most others.
    const widest = ribs.reduce((a, b) => (b.slots.length > a.slots.length ? b : a));
    const off = widest.slots.map((sl) => String(Math.round((sl.at - widest.centre) * 2) / 2)).join(', ');
    return `   Slot centres along ${letter(set)} ribs, from the centre tick (- = toward the start): ${off} mm. Cut only the slots drawn on each blank.`;
  };
  const split = [...new Set([...plan.rows, ...plan.cols].filter((r) => r.id !== r.line).map((r) => r.line))];
  const shelfLines = plan.openings.map((o) => {
    const floor = plan.rows.find((r) => r.index === o.r0 && r.offset <= o.x0 && r.offset + r.length >= o.x1);
    return `   Shelf ${o.shelf + 1}: ${f(o.x1 - o.x0)} wide × ${f(o.y1 - o.y0)} high inside, ${o.flat ? f(o.depth) + ' deep' : 'relief front'}; floor ${floor?.id ?? 'H' + (o.r0 + 1)}, walls V${o.c0 + 1} and V${o.c1 + 1}.`;
  });
  const lines: string[] = [
    `Grid${diag ? ' turned 45 deg' : ''} ${f(plan.width)} × ${f(plan.height)}, ${f(plan.bounds.max[2])} deep | ${counts.rows} ${letter('rows')} + ${counts.cols} ${letter('cols')} ribs | ${f(plan.thickness)} ply | ${nest.sheets} sheet${nest.sheets === 1 ? '' : 's'} ${f(SW)} × ${f(SH)} | kerf ${f(g.kerf)}`,
    diag
      ? `1. Rip and crosscut blanks along the blue dashed lines (all square-cut): ${name(plan.rows)} ${lengthsOf(plan.rows)} × ${f(nest.blankHeight.rows)} high; ${name(plan.cols)} ${lengthsOf(plan.cols)} × ${f(nest.blankHeight.cols)} high. Number each blank.`
      : `1. Rip and crosscut blanks along the blue dashed lines: ${counts.rows} × H ${f(plan.width)} × ${f(nest.blankHeight.rows)} and ${counts.cols} × V ${f(plan.height)} × ${f(nest.blankHeight.cols)}. Number each blank.` +
        (split.length ? ` Split ribs (${split.join(', ')}) stay one full-length blank for now.` : ''),
    diag
      ? `2. Slots are ${fp(plan.slotWidth)} wide (check against your ply). Stack each set with the centre ticks and back edges flush (ends will stagger), and gang-cut its slots:`
      : `2. Slots are ${fp(plan.slotWidth)} wide (check against your ply). Clamp each set into a stack, ends and back edges flush, and gang-cut its slots:`,
    `   ${name(frontRibs)} ribs: from the straight back edge, ${fp(zs)} deep. ${name(otherRibs)} ribs: from the top edge, ${fp(otherBlank - zs)} deep (bottoms ${fp(zs)} above the back).`,
    slotLine('rows', plan.rows),
    slotLine('cols', plan.cols),
    ...(split.length
      ? [
          `   Shelves: once the slots are cut, saw the waste out of each split blank (the gap between its outlined pieces) down the outer wall of the slot at each end.`,
          `   Each piece then ends in a half-lap tongue that drops into the shelf wall. Square the cut; it shows inside the shelf.`,
        ]
      : []),
    `3. Cut each front profile (red) with a jigsaw or bandsaw. The straight edge of each blank is the back. Sand and finish before assembly.`,
    `4. Stand the ${name(otherRibs)} ribs on their backs (on the wall board), slots up. Slide the ${name(frontRibs)} ribs in from the front, matching the slot labels.` +
      (diag ? ' The rib ends make a stepped edge along the piece outline.' : '') +
      (split.length ? ' Glue the tongues of the split pieces into their walls.' : '') +
      (opts.plate ? ` Backplate: ${f(opts.plate.w)} × ${f(opts.plate.h)} × ${f(opts.plate.t)} (${opts.plate.surface}).` : ''),
  ];
  if (shelfLines.length) lines.push(...shelfLines);
  if (g.paint.mode !== 'natural') {
    const how = `${g.paint.stain ? 'stain' : 'paint'}, ${g.paint.finish}, on ${SURFACES[g.paint.target]}`;
    const sides = g.paint.target !== 'front' ? sideColours(g.paint) : null;
    const schedule = g.paint.target === 'sides' && sides ? null : ribSchedule(g.paint, plan);
    if (schedule) {
      lines.push(`5. Paint (${how}) after cutting, before assembly. The swatch on each blank shows its colour:`);
      const MAX = 14;
      for (const e of schedule.slice(0, MAX)) lines.push(`   ${e.color.toUpperCase()}: ribs ${e.ribs.join(', ')}`);
      if (schedule.length > MAX) lines.push(`   ...and ${schedule.length - MAX} more colours (see the swatch on each blank).`);
    } else if (g.paint.target === 'sides' && sides) {
      lines.push(`5. Paint (${how}) after cutting, before assembly. The two broad faces get different colours:`);
      lines.push(`   ${sides[0].toUpperCase()}: face A of every rib`);
      lines.push(`   ${sides[1].toUpperCase()}: face B of every rib`);
    } else {
      const where = g.paint.direction === 'along' ? 'up the piece, bottom to top' : 'diagonally across the piece';
      lines.push(`5. Paint (${how}) after cutting, before assembly. Colour changes ${where}; the swatch on each blank is its colour at the middle. Stops: ${g.paint.colors.map((c) => c.toUpperCase()).join(', ')}.`);
    }
    if (sides && g.paint.target === 'all') {
      lines.push(`   Side faces: ${sides[0].toUpperCase()} on face A of every rib, ${sides[1].toUpperCase()} on face B.`);
    }
    lines.push(`   Keep the slot walls thin or masked: each coat adds film to the joint, so raise the slot clearance if the ribs bind.`);
  }
  return sheetTemplate({ sheet: g.sheet, sheets: nest.sheets, placements: nest.placements, fills: opts.fills, labels, lines });
}
