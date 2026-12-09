import type { ContourDesign, Units } from '../core/types';
import type { ContourNest, ContourPiece, ContourPlan } from './contour';
import { pointInPoly } from './contour';
import type { Prim, TemplateDrawing } from '../export/template';
import { sheetTemplate } from '../export/gridTemplate';

const r2 = (v: number) => Math.round(v * 100) / 100;

/** A small circle (start-hole mark), as a closed polygon. */
function circle(cx: number, cy: number, r: number): [number, number][] {
  return Array.from({ length: 16 }, (_, i) => [r2(cx + r * Math.cos((i * Math.PI) / 8)), r2(cy + r * Math.sin((i * Math.PI) / 8))] as [number, number]);
}

/** A point well inside a loop, for a start hole: the loop point nearest its centre, pulled halfway in. */
function insidePoint(loop: [number, number][]): [number, number] {
  const cx = loop.reduce((s, p) => s + p[0], 0) / loop.length;
  const cy = loop.reduce((s, p) => s + p[1], 0) / loop.length;
  if (pointInPoly([cx, cy], loop)) return [cx, cy];
  const near = loop.reduce((b, p) => (Math.hypot(p[0] - cx, p[1] - cy) < Math.hypot(b[0] - cx, b[1] - cy) ? p : b));
  return [(near[0] + cx) / 2, (near[1] + cy) / 2];
}

/**
 * The contour cutting layout: each piece in its nested box with its outline and cut-outs (red),
 * a start-hole mark in each cut-out, and the outline of the next layer printed on it (the
 * paper stays on the piece, so the next layer glues on inside that line).
 */
export function buildContourTemplate(g: ContourDesign, plan: ContourPlan, nest: ContourNest, units: Units, opts: { fills: boolean }): TemplateDrawing {
  const unit = units === 'in' ? 25.4 : 1;
  const f = (mm: number) => (mm / unit).toFixed(units === 'in' ? 2 : 0) + ' ' + units;
  const labels = (p: ContourPiece, X: (s: number) => number, Y: (z: number) => number): Prim[] => {
    const at = ([x, y]: [number, number]): [number, number] => [X(x - p.box.x0), Y(y - p.box.y0)];
    const out: Prim[] = [];
    for (const h of p.holes) {
      out.push({ k: 'poly', cls: 'cut', closed: true, pts: h.map(at) });
      const [sx, sy] = at(insidePoint(h));
      out.push({ k: 'poly', cls: 'mark', closed: true, pts: circle(sx, sy, 4) });
    }
    for (const n of p.next) out.push({ k: 'poly', cls: 'mark', closed: true, pts: n.map(at) });
    // Label on bare wood (not under the next layer or in a cut-out), as near the middle as possible.
    // Under the next layer = inside an odd number of its printed outlines (outers and their cut-outs).
    const covered = (q: [number, number]) => p.next.filter((n) => pointInPoly(q, n)).length % 2 === 1;
    const solid = (q: [number, number]) => pointInPoly(q, p.outer) && !p.holes.some((h) => pointInPoly(q, h)) && !covered(q);
    const mid: [number, number] = [(p.box.x0 + p.box.x1) / 2, (p.box.y0 + p.box.y1) / 2];
    const cands: [number, number][] = [];
    for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) cands.push([p.box.x0 + ((p.box.x1 - p.box.x0) * i) / 12, p.box.y0 + ((p.box.y1 - p.box.y0) * j) / 12]);
    cands.sort((a, b) => Math.hypot(a[0] - mid[0], a[1] - mid[1]) - Math.hypot(b[0] - mid[0], b[1] - mid[1]));
    const spot = cands.find(solid) ?? insidePoint(p.outer);
    const size = r2(Math.max(5, Math.min(16, (p.box.y1 - p.box.y0) * 0.12)));
    const [lx, ly] = at(spot);
    out.push({ k: 'text', cls: 'label', x: lx, y: ly + size * 0.35, size, text: p.id, anchor: 'middle' });
    return out;
  };

  const counts = plan.byLayer.map((l, k) => `L${k}: ${l.length}`).join(', ');
  const lines = [
    `Contour layers ${f(plan.width)} x ${f(plan.height)}, ${plan.layers} layers on a backboard, ${f(plan.bounds.max[2])} deep | ${plan.pieces.length} pieces (${counts}) | ${f(plan.thickness)} ply | ${nest.sheets} sheet${nest.sheets === 1 ? '' : 's'} ${f(g.sheet.width)} x ${f(g.sheet.height)}`,
    `1. Print this sheet 1:1 and spray-mount it on the ply. Cut along the red lines (jigsaw, scroll saw or CNC). Drill a start hole at each small circle for the inner cut-outs. Small pieces can come out of the waste inside rings.`,
    `2. Keep the paper on. The dashed lines on each piece are where the next layer sits: L1 pieces on the L0 backboard, L2 on L1, and so on.`,
    `3. Sand the edges before glue-up (the steps are the look, so keep them crisp). Ease the top edges if you like.`,
    `4. Glue each layer inside its dashed lines, starting from the backboard, and weight it flat while it sets. Peel the paper where it shows, then finish.`,
  ];
  return sheetTemplate({ sheet: g.sheet, sheets: nest.sheets, placements: nest.placements, fills: opts.fills, labels, lines });
}
