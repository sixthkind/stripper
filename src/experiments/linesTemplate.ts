import type { LineRibDesign, Units } from '../core/types';
import { stackGroups, type LineRib, type LinesNest, type LinesPlan } from './lines';
import type { Prim, TemplateDrawing } from '../export/template';
import { sheetTemplate } from '../export/gridTemplate';

const r2 = (v: number) => Math.round(v * 100) / 100;
const r1 = (v: number) => Math.round(v * 10) / 10;
/** Most notes lines given to per-rib slot tables. */
const MAX_TABLE_LINES = 30;

export interface LinesTemplateOptions {
  fills: boolean;
  plate?: { w: number; h: number; t: number; surface: string };
  /** e.g. "Octagon": first word of the header line. */
  title: string;
  /** What the sets are, e.g. "A across, B up, C and D at 45 deg" (ASCII only). */
  sets: string;
}

/** Label spot: the middle of the widest stretch between slots. */
function labelSpot(rib: LineRib): number {
  const edges = [0, ...rib.slots.flatMap((s) => [s.a, s.b]), rib.length];
  let best = rib.length / 2;
  let gap = -1;
  for (let k = 0; k + 1 < edges.length; k += 2) {
    if (edges[k + 1] - edges[k] > gap) {
      gap = edges[k + 1] - edges[k];
      best = (edges[k] + edges[k + 1]) / 2;
    }
  }
  return best;
}

function labels(baseDepth: number) {
  return (rib: LineRib, X: (s: number) => number, Y: (z: number) => number): Prim[] => {
    const out: Prim[] = [];
    const size = r2(Math.max(4, Math.min(14, baseDepth * 0.35)));
    out.push({ k: 'text', cls: 'label', x: X(labelSpot(rib)), y: Y(baseDepth * 0.5 - size * 0.35), size, text: rib.id, anchor: 'middle' });
    for (const sl of rib.slots) {
      const small = r2(Math.max(2.5, Math.min(4.5, sl.width * 0.22)));
      const lo = sl.back ?? 0;
      const hi = sl.front ?? sl.depth;
      if (hi - lo < small * 1.2) continue;
      out.push({ k: 'text', cls: 'note', x: X(sl.at), y: Y((lo + hi) / 2 - small * 0.35), size: small, text: sl.crossing[0], anchor: 'middle' });
    }
    return out;
  };
}

/** "3 x 780 mm, 4 x 900 mm" */
function lengthList(ribs: LineRib[], f: (mm: number) => string): string {
  const counts = new Map<number, number>();
  for (const r of ribs) counts.set(r1(r.length), (counts.get(r1(r.length)) ?? 0) + 1);
  return [...counts.entries()]
    .sort((p, q) => q[0] - p[0])
    .map(([L, n]) => `${n} x ${f(L)}`)
    .join(', ');
}

/** "A3 A4 B1" */
function idList(ribs: LineRib[]): string {
  return ribs.map((r) => r.id).join(' ');
}

/** The assembly order, by set when every set goes in as one block, else rib by rib. */
export function assemblySteps(plan: LinesPlan): string {
  const blocks: number[] = [];
  for (const r of plan.order) if (blocks[blocks.length - 1] !== r.set) blocks.push(r.set);
  if (new Set(blocks).size === blocks.length) {
    const name = (set: number) => plan.setNames[set];
    return `Stand the ${name(blocks[0])} ribs on their backs, slots up, then drop in ${blocks
      .slice(1)
      .map((s) => `the ${name(s)} ribs`)
      .join(', then ')}`;
  }
  return `Stand ${plan.order[0].id} on its back, then drop the ribs in from the front in this order: ${idList(plan.order.slice(1))}`;
}

/**
 * The cutting layout for the line experiments: blanks nested on sheets with each rib's 1:1
 * outline, the crossing rib named at every slot, and notes covering blank sizes, slot widths
 * per crossing angle, which ribs stack for gang-cutting, slot tables for the rest and the
 * assembly order.
 */
export function buildLinesTemplate(g: LineRibDesign, plan: LinesPlan, nest: LinesNest, units: Units, opts: LinesTemplateOptions): TemplateDrawing {
  const unit = units === 'in' ? 25.4 : 1;
  const f = (mm: number) => (mm / unit).toFixed(units === 'in' ? 2 : 0) + ' ' + units;
  const fp = (mm: number) => (mm / unit).toFixed(units === 'in' ? 3 : 1) + ' ' + units;
  const zs = plan.slotHeight;
  const used = plan.bySet.map((ribs, set) => ({ ribs, set })).filter((x) => x.ribs.length);
  const counts = used.map((x) => `${x.ribs.length} ${plan.setNames[x.set]}`).join(' + ');

  // Slot widths by crossing angle.
  const widths = new Map<number, number>();
  for (const r of plan.ribs) for (const s of r.slots) widths.set(Math.round(s.angle), s.width);
  const widthList = [...widths.entries()]
    .sort((p, q) => q[0] - p[0])
    .map(([a, w]) => `${a} deg: ${fp(w)}`)
    .join(', ');

  const groups = stackGroups(plan);
  const stacks = groups.filter((gr) => gr.members.length > 1);
  const singles = groups.filter((gr) => gr.members.length === 1).map((gr) => gr.master);

  const lines: string[] = [
    `${opts.title} ${f(plan.width)} x ${f(plan.height)}, ${f(plan.bounds.max[2])} deep | ${counts} ribs (${opts.sets}) | ${f(plan.thickness)} ply | ${nest.sheets} sheet${nest.sheets === 1 ? '' : 's'} ${f(g.sheet.width)} x ${f(g.sheet.height)} | kerf ${f(g.kerf)}`,
    `1. Rip each set to one blank height, then crosscut to length along the blue dashed lines: ` +
      used.map((x) => `${plan.setNames[x.set]} ${f(nest.blankHeight[x.set])} high: ${lengthList(x.ribs, f)}`).join('; ') +
      '. Number each blank.',
    `2. Two ribs meet at every joint. The one that goes in later is slotted up from the back edge, ${fp(zs)} deep; the other down from the top edge to ${fp(zs)} above the back. ` +
      `Slot width depends on the crossing angle (thickness x cot(angle/2) + clearance): ${widthList}.`,
  ];
  if (stacks.length) {
    lines.push(`3. Gang-cut these stacks: clamp the blanks with each left end at the given distance along the first (longest) one, mark the slots from the template and cut through the stack.`);
    for (const st of stacks) {
      lines.push(`   ${st.members.map((m) => (m.shift > 0.05 ? `${m.rib.id} @ ${fp(m.shift)}` : m.rib.id)).join(', ')}`);
    }
  }
  if (singles.length) {
    lines.push(
      `${stacks.length ? '   Cut' : '3. Cut'} the slots of ${singles.length === plan.ribs.length ? 'every rib' : 'the other ribs'} one rib at a time, from the 1:1 outlines (or by laser or CNC). Slot centres from the left end (b = up from the back edge, f = down from the top edge):`,
    );
    const shown = singles.slice(0, MAX_TABLE_LINES);
    for (const r of shown) lines.push(`   ${r.id}: ${r.slots.map((s) => `${r1(s.at / unit)}${s.back !== null ? 'b' : 'f'}`).join(' ')}`);
    if (singles.length > shown.length) lines.push(`   ... and ${singles.length - shown.length} more: see the outlines.`);
  }
  lines.push(
    `4. Cut each front profile (red) with a jigsaw or bandsaw. The straight edge of each blank is the back. Sand and finish before assembly.`,
    `5. ${assemblySteps(plan)}, matching the labels (each slot names the rib that crosses it).`,
    `   Slots at angled joints are wider than the ply, so those joints have small gaps: glue every joint.` +
      (opts.plate ? ` Backplate: ${f(opts.plate.w)} x ${f(opts.plate.h)} x ${f(opts.plate.t)} (${opts.plate.surface}).` : ''),
  );

  return sheetTemplate({ sheet: g.sheet, sheets: nest.sheets, placements: nest.placements, fills: opts.fills, labels: labels(g.baseDepth), lines });
}
