import type { TriDesign, TriSet, Units } from '../core/types';
import type { TriNest, TriPlan, TriRib } from './tri';
import { TRI_SETS, type LatticePlan } from './lattice';
import type { Prim, TemplateDrawing } from '../export/template';
import { sheetTemplate } from '../export/gridTemplate';

const r2 = (v: number) => Math.round(v * 100) / 100;

export interface TriTemplateOptions {
  fills: boolean;
  plate?: { w: number; h: number; t: number; surface: string };
}

/** Label spot: halfway between the two middle slots (full rib height there). */
export function labelSpot(rib: TriRib): number {
  const at = rib.slots.map((s) => s.at);
  if (at.length < 2) return rib.length / 2;
  const m = Math.floor(at.length / 2);
  return (at[m - 1] + at[m]) / 2;
}

/** Rib id in a full-height spot, and the id of the crossing rib(s) in the material at each slot. */
export function latticeLabels(baseDepth: number, plan: LatticePlan) {
  const web = plan.pitch - plan.slotWidth;
  return (rib: TriRib, X: (s: number) => number, Y: (z: number) => number): Prim[] => {
    const out: Prim[] = [];
    const size = r2(Math.max(4, Math.min(14, web * 0.3, baseDepth * 0.35)));
    out.push({ k: 'text', cls: 'label', x: X(labelSpot(rib)), y: Y(baseDepth * 0.5 - size * 0.35), size, text: rib.id, anchor: 'middle' });
    const small = r2(Math.max(2.5, Math.min(4.5, plan.slotWidth * 0.22)));
    for (const sl of rib.slots) {
      if (!sl.crossing.length) continue;
      // In the solid band left at the joint.
      const lo = sl.back ?? 0;
      const hi = sl.front ?? sl.depth;
      const z = (lo + hi) / 2 - small * 0.35;
      if (hi - lo < small * 1.2) continue;
      out.push({ k: 'text', cls: 'note', x: X(sl.at), y: Y(z), size: small, text: sl.crossing.join('/'), anchor: 'middle' });
    }
    return out;
  };
}

/** "3 × 780, 4 × 900" */
export function lengthList(ribs: TriRib[], f: (mm: number) => string): string {
  const counts = new Map<number, number>();
  for (const r of ribs) {
    const L = Math.round(r.length * 10) / 10;
    counts.set(L, (counts.get(L) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((p, q) => q[0] - p[0])
    .map(([L, n]) => `${n} x ${f(L)}`)
    .join(', ');
}

/**
 * The tri-grid cutting layout: blanks nested on sheets with each rib's outline, joint
 * labels at every slot, and notes covering blank sizes, the one slot spacing shared by every
 * rib, the slot depths per set and the assembly order.
 */
export function buildTriTemplate(g: TriDesign, plan: TriPlan, nest: TriNest, units: Units, opts: TriTemplateOptions): TemplateDrawing {
  const unit = units === 'in' ? 25.4 : 1;
  const f = (mm: number) => (mm / unit).toFixed(units === 'in' ? 2 : 0) + ' ' + units;
  const fp = (mm: number) => (mm / unit).toFixed(units === 'in' ? 3 : 1) + ' ' + units;

  const labels = latticeLabels(g.baseDepth, plan);

  const setOf = (layer: 'back' | 'middle' | 'front'): TriSet => TRI_SETS.find((s) => plan.layers[s] === layer)!;
  const back = setOf('back');
  const mid = setOf('middle');
  const front = setOf('front');
  const B = (s: TriSet) => s.toUpperCase();
  const bh = nest.blankHeight;
  const counts = TRI_SETS.map((s) => `${plan.bySet[s].length} ${B(s)}`).join(' + ');
  const centres: string[] = [];
  const maxSlots = Math.max(0, ...plan.ribs.map((r) => r.slots.length));
  for (let k = 0; k < Math.min(maxSlots, 6); k++) centres.push(String(Math.round((plan.overhang + k * plan.pitch) * 2) / 2));
  const dirs =
    g.orientation === 'horizontal'
      ? 'A runs across, B rises to the right at 60 deg, C falls to the right at 60 deg'
      : 'A runs up, B and C lean 60 deg either side of it';

  const lines: string[] = [
    `Tri-grid ${f(plan.width)} x ${f(plan.height)}, ${f(plan.bounds.max[2])} deep | ${counts} ribs (${dirs}) | ${f(plan.thickness)} ply | ${nest.sheets} sheet${nest.sheets === 1 ? '' : 's'} ${f(g.sheet.width)} x ${f(g.sheet.height)} | kerf ${f(g.kerf)}`,
    `1. Rip each set to one blank height, then crosscut to length along the blue dashed lines: ` +
      TRI_SETS.map((s) => `${B(s)} ${f(bh[s])} high: ${lengthList(plan.bySet[s], f)}`).join('; ') +
      '. Number each blank.',
    `2. Every slot on every rib is ${fp(plan.slotWidth)} wide (sqrt 3 x thickness + clearance, because the ribs cross at 60 deg), with centres every ${fp(plan.pitch)}: ` +
      `${centres.join(', ')}${maxSlots > 6 ? ', ...' : ''} mm from the end. One spacing jig cuts all three sets. Stack each set with one end flush and gang-cut:`,
    `   ${B(back)} (back set): down from the top edge, ${fp(bh[back] - plan.band1)} deep (bottoms ${fp(plan.band1)} above the back).`,
    `   ${B(mid)} (middle set): up from the back edge, ${fp(plan.band1)} deep, and down from the top edge, ${fp(bh[mid] - plan.band2)} deep (bottoms ${fp(plan.band2)} above the back).`,
    `   ${B(front)} (front set): up from the back edge, ${fp(plan.band2)} deep.`,
    `3. Cut each front profile (red) with a jigsaw or bandsaw. The straight edge of each blank is the back. Sand and finish before assembly.`,
    `4. Stand the ${B(back)} ribs on their backs, slots up. Drop the ${B(mid)} ribs in from the front, then the ${B(front)} ribs, matching the joint labels (each slot names the ribs that cross it).`,
    `   The slots are wider than the ply, so each joint has small triangular gaps: glue every joint. Once glued, the triangles make the lattice rigid.` +
      (opts.plate ? ` Backplate: ${f(opts.plate.w)} x ${f(opts.plate.h)} x ${f(opts.plate.t)} (${opts.plate.surface}).` : ''),
  ];

  return sheetTemplate({ sheet: g.sheet, sheets: nest.sheets, placements: nest.placements, fills: opts.fills, labels, lines });
}
