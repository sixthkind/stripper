import type { CutPlan, PieceNest, PiecePlacement } from './types';

/** Samples of `arr` (at heights `ys`) between a and b, with interpolated end samples. */
function sliceSamples(ys: number[], arr: number[], a: number, b: number): number[] {
  const at = (y: number): number => {
    if (y <= ys[0]) return arr[0];
    for (let j = 1; j < ys.length; j++) {
      if (y <= ys[j]) return arr[j - 1] + ((arr[j] - arr[j - 1]) * (y - ys[j - 1])) / (ys[j] - ys[j - 1] || 1);
    }
    return arr[arr.length - 1];
  };
  const out = [at(a)];
  for (let j = 0; j < ys.length; j++) if (ys[j] > a && ys[j] < b) out.push(arr[j]);
  out.push(at(b));
  return out;
}

/** One kept piece of a strip: its sample heights and its two cut edges (sheet x). */
export function pieceCurves(plan: CutPlan, strip: number, span: [number, number]) {
  const s = plan.strips.find((q) => q.index === strip)!;
  const [a, b] = span;
  const ys = [a, ...plan.ys.filter((y) => y > a && y < b), b];
  return { ys, front: sliceSamples(plan.ys, s.front, a, b), back: sliceSamples(plan.ys, s.back, a, b) };
}

/** Closed outline of a placed piece in template space (y down, piece top at the top). */
export function piecePoly(plan: CutPlan, p: PiecePlacement): [number, number][] {
  const c = pieceCurves(plan, p.strip, p.span);
  const x0 = Math.min(...c.front);
  const top = p.span[1];
  const left = c.ys.map((y, j): [number, number] => [p.x + c.front[j] - x0, p.y + (top - y)]);
  const right = c.ys.map((y, j): [number, number] => [p.x + c.back[j] - x0, p.y + (top - y)]);
  return [...left, ...right.reverse()];
}

/**
 * Nest only the kept pieces of cut-short strips (shape / through-outline images). Strips that
 * miss the logo cost no wood, and the waste between pieces is left on the sheet for other
 * uses. Pieces keep their orientation (the plywood's grain runs along the strips) and go in
 * columns: widest first, each piece in the first column with room, kerf between all.
 * `sheetWidth` may be Infinity (finished-size mode: the sheet is whatever the pieces need).
 */
export function nestPieces(plan: CutPlan, kerf: number, sheetWidth: number): PieceNest {
  const L = plan.layout.sheetLength;
  const k = Math.max(0, kerf);
  const items: PiecePlacement[] = [];
  for (const s of plan.strips) {
    for (const span of s.spans ?? []) {
      const c = pieceCurves(plan, s.index, span);
      // Bounding width: from the leftmost front edge to the rightmost back edge.
      const w = Math.max(...c.back) - Math.min(...c.front);
      items.push({ strip: s.index, span, x: 0, y: 0, w, h: span[1] - span[0] });
    }
  }
  items.sort((p, q) => q.w - p.w || q.h - p.h);

  const cols: { x: number; w: number; y: number }[] = [];
  const placements: PiecePlacement[] = [];
  const overflow: PiecePlacement[] = [];
  for (const it of items) {
    let col = cols.find((c) => it.w <= c.w + 1e-9 && c.y + (c.y > 0 ? k : 0) + it.h <= L + 1e-9);
    if (!col) {
      const last = cols[cols.length - 1];
      const x = last ? last.x + last.w + k : 0;
      if (x + it.w > sheetWidth + 1e-9 || it.h > L + 1e-9) {
        overflow.push(it);
        continue;
      }
      col = { x, w: it.w, y: 0 };
      cols.push(col);
    }
    const y = col.y > 0 ? col.y + k : 0;
    placements.push({ ...it, x: col.x, y });
    col.y = y + it.h;
  }
  const width = cols.length ? cols[cols.length - 1].x + cols[cols.length - 1].w : 0;
  const length = Math.max(0, ...cols.map((c) => c.y));
  return { placements, overflow, width, length, area: placements.reduce((a, p) => a + p.w * p.h, 0) };
}
