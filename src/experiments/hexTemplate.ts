import type { HexDesign, Units } from '../core/types';
import { TRI_SETS, type LatticeRib } from './lattice';
import { middleTypes, type HexNest, type HexPlan } from './hex';
import type { TemplateDrawing } from '../export/template';
import { sheetTemplate } from '../export/gridTemplate';
import { latticeLabels, lengthList } from './triTemplate';

export interface HexTemplateOptions {
  fills: boolean;
  plate?: { w: number; h: number; t: number; surface: string };
}

/**
 * The hex cutting layout: blanks nested on sheets with each rib's outline, the crossing rib
 * named at every slot, and notes covering blank sizes, the one slot spacing shared by every
 * rib, which slots are cut from the back or the front on each set, and the assembly order.
 */
export function buildHexTemplate(g: HexDesign, plan: HexPlan, nest: HexNest, units: Units, opts: HexTemplateOptions): TemplateDrawing {
  const unit = units === 'in' ? 25.4 : 1;
  const f = (mm: number) => (mm / unit).toFixed(units === 'in' ? 2 : 0) + ' ' + units;
  const fp = (mm: number) => (mm / unit).toFixed(units === 'in' ? 3 : 1) + ' ' + units;
  const letter = (s: string) => s.toUpperCase();
  const setOf = (layer: 'back' | 'middle' | 'front') => TRI_SETS.find((s) => plan.layers[s] === layer)!;
  const back = setOf('back');
  const mid = setOf('middle');
  const front = setOf('front');
  const bh = nest.blankHeight;
  const zs = plan.slotHeight;
  const counts = TRI_SETS.map((s) => `${plan.bySet[s].length} ${letter(s)}`).join(' + ');
  const maxSlots = Math.max(0, ...plan.ribs.map((r) => r.slots.length));
  const centres: string[] = [];
  for (let k = 0; k < Math.min(maxSlots, 6); k++) centres.push(String(Math.round((plan.overhang + k * plan.pitch) * 2) / 2));
  const dirs =
    g.orientation === 'horizontal'
      ? 'A runs across, B rises to the right at 60 deg, C falls to the right at 60 deg'
      : 'A runs up, B and C lean 60 deg either side of it';
  const ids = (ribs: LatticeRib[]) => ribs.map((r) => r.id).join(' ');
  const { type1, type2 } = middleTypes(plan);

  const lines: string[] = [
    `Hex ${f(plan.width)} x ${f(plan.height)}, ${f(plan.bounds.max[2])} deep | ${counts} ribs (${dirs}) | ${f(plan.thickness)} ply | ${nest.sheets} sheet${nest.sheets === 1 ? '' : 's'} ${f(g.sheet.width)} x ${f(g.sheet.height)} | kerf ${f(g.kerf)}`,
    `1. Rip each set to one blank height, then crosscut to length along the blue dashed lines: ` +
      TRI_SETS.map((s) => `${letter(s)} ${f(bh[s])} high: ${lengthList(plan.bySet[s], f)}`).join('; ') +
      '. Number each blank.',
    `2. Every slot on every rib is ${fp(plan.slotWidth)} wide (sqrt 3 x thickness + clearance, because the ribs cross at 60 deg), with centres every ${fp(plan.pitch)}: ` +
      `${centres.join(', ')}${maxSlots > 6 ? ', ...' : ''} mm from the left end. One spacing jig cuts all three sets. Two ribs meet at each joint: the one further forward is slotted from the back, the other from the front, bottoms ${fp(zs)} above the back. Stack each set with the left ends flush and gang-cut:`,
    `   ${letter(back)} (back set): every slot down from the top edge, ${fp(bh[back] - zs)} deep.`,
    `   ${letter(front)} (front set): every slot up from the back edge, ${fp(zs)} deep.`,
    `   ${letter(mid)} (middle set): slots alternate, back edge ${fp(zs)} deep and top edge ${fp(bh[mid] - zs)} deep. Two types, so cut each type as its own stack:`,
    `     type 1 (first slot from the back edge): ${ids(type1) || '-'}`,
    `     type 2 (first slot from the top edge): ${ids(type2) || '-'}`,
    `3. Cut each front profile (red) with a jigsaw or bandsaw. The straight edge of each blank is the back. Sand and finish before assembly.`,
    `4. Stand the ${letter(back)} ribs on their backs, slots up. Drop the ${letter(mid)} ribs in from the front, then the ${letter(front)} ribs, matching the labels (each slot names the rib that crosses it).`,
    `   The slots are wider than the ply, so each joint has small triangular gaps: glue every joint. Once glued, the triangles make the lattice rigid.` +
      (opts.plate ? ` Backplate: ${f(opts.plate.w)} x ${f(opts.plate.h)} x ${f(opts.plate.t)} (${opts.plate.surface}).` : ''),
  ];

  return sheetTemplate({ sheet: g.sheet, sheets: nest.sheets, placements: nest.placements, fills: opts.fills, labels: latticeLabels(g.baseDepth, plan), lines });
}
