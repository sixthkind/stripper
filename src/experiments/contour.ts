import type { ContourDesign } from '../core/types';
import { gridField, packBlanks, type BlankPlacement } from '../core/grid';
import { isoContours } from '../core/patterns/logo';
import { tightestRadius } from '../core/gridValidate';

/**
 * Contour layers (topographic stack).
 *
 * Workshop process: layer 0 is a full backboard. Layer k (k ≥ 1) is every part of the piece
 * where the relief is at least (k − ½) × thickness, so the stack rounds the relief to whole
 * plies. Print the template 1:1, spray-mount it on the ply, cut each piece along its red line
 * (jigsaw, scroll saw or CNC; drill a start hole for inner cut-outs), and keep the paper on:
 * each piece shows the outline of the layer that goes on it, so the stack glues up in order
 * without measuring. The layers nest (a higher level is always inside a lower one), so every
 * piece has wood under it.
 */

type Pt = [number, number];

export interface ContourPiece {
  layer: number;
  /** Number within its layer, from 1. */
  index: number;
  key: number;
  /** "L2-3": layer 2, piece 3. */
  id: string;
  /** Closed outline (first point not repeated) and cut-outs, piece mm. */
  outer: Pt[];
  holes: Pt[][];
  area: number;
  box: { x0: number; y0: number; x1: number; y1: number };
  /** Outlines (and cut-outs) of the next layer's pieces that sit on this one (printed to place them). */
  next: Pt[][];
  /** For nesting: the bounding box width, and the outline in box coordinates (s = x − x0, z = y − y0). */
  length: number;
  outline: Pt[];
}

export interface ContourPlan {
  width: number;
  height: number;
  thickness: number;
  /** Layers above the backboard. */
  layers: number;
  pieces: ContourPiece[];
  byLayer: ContourPiece[][];
  /** Pieces too small to cut (left out) and holes too small to cut (filled). */
  dropped: { layer: number; area: number }[];
  filled: number;
  /** Narrow necks and slivers per layer: area (mm²) and where. */
  narrow: { layer: number; area: number; x: number; y: number }[];
  /** Tightest curve on any cut, and on which piece. */
  tightest: { r: number; piece: ContourPiece; x: number; y: number } | null;
  /** Relief height (above the backboard) at a point, mm, before rounding to layers. */
  heightAt: (x: number, y: number) => number;
  bounds: { min: [number, number, number]; max: [number, number, number] };
}

const area2 = (p: Pt[]) => {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const [x0, y0] = p[i];
    const [x1, y1] = p[(i + 1) % p.length];
    a += x0 * y1 - x1 * y0;
  }
  return a / 2;
};

export function pointInPoly([x, y]: Pt, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Inside the piece's outline and outside its cut-outs. */
export function isWood(p: Pick<ContourPiece, 'outer' | 'holes'>, q: Pt): boolean {
  return pointInPoly(q, p.outer) && !p.holes.some((h) => pointInPoly(q, h));
}

/** A point in the piece's wood, as near the middle of its box as the grid search finds. */
export function woodPoint(p: Pick<ContourPiece, 'outer' | 'holes' | 'box'>): Pt {
  const { x0, y0, x1, y1 } = p.box;
  const mid: Pt = [(x0 + x1) / 2, (y0 + y1) / 2];
  let best: Pt | null = null;
  for (let i = 1; i < 24; i++) {
    for (let j = 1; j < 24; j++) {
      const q: Pt = [x0 + ((x1 - x0) * i) / 24, y0 + ((y1 - y0) * j) / 24];
      if (isWood(p, q) && (!best || Math.hypot(q[0] - mid[0], q[1] - mid[1]) < Math.hypot(best[0] - mid[0], best[1] - mid[1]))) best = q;
    }
  }
  return best ?? p.outer[0];
}

/** Approximate Euclidean distance (mm) from each node to the nearest node where `inside` is false (chamfer 3-4). */
function distanceToOutside(inside: Uint8Array, nx: number, ny: number, cell: number): Float32Array {
  const d = new Float32Array(nx * ny);
  const BIG = 1e9;
  for (let k = 0; k < d.length; k++) d[k] = inside[k] ? BIG : 0;
  const a = 1;
  const b = Math.SQRT2;
  const relax = (k: number, n: number, w: number) => {
    if (d[n] + w < d[k]) d[k] = d[n] + w;
  };
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      if (!d[k]) continue;
      if (i > 0) relax(k, k - 1, a);
      if (j > 0) {
        relax(k, k - nx, a);
        if (i > 0) relax(k, k - nx - 1, b);
        if (i < nx - 1) relax(k, k - nx + 1, b);
      }
    }
  }
  for (let j = ny - 1; j >= 0; j--) {
    for (let i = nx - 1; i >= 0; i--) {
      const k = j * nx + i;
      if (!d[k]) continue;
      if (i < nx - 1) relax(k, k + 1, a);
      if (j < ny - 1) {
        relax(k, k + nx, a);
        if (i < nx - 1) relax(k, k + nx + 1, b);
        if (i > 0) relax(k, k + nx - 1, b);
      }
    }
  }
  for (let k = 0; k < d.length; k++) d[k] *= cell;
  return d;
}

/** Light smoothing of a closed loop, keeping points on the piece edge where they are. */
function smooth(loop: Pt[], onEdge: (p: Pt) => boolean, passes = 2): Pt[] {
  let p = loop;
  for (let n = 0; n < passes; n++) {
    p = p.map((q, i) => {
      if (onEdge(q)) return q;
      const a = p[(i - 1 + p.length) % p.length];
      const c = p[(i + 1) % p.length];
      return [(a[0] + 2 * q[0] + c[0]) / 4, (a[1] + 2 * q[1] + c[1]) / 4];
    });
  }
  return p;
}

/** Points every `ds` mm along a closed loop. */
function resample(loop: Pt[], ds: number): Pt[] {
  const out: Pt[] = [];
  let carry = 0;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i];
    const b = loop[(i + 1) % loop.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let s = carry;
    while (s < len) {
      out.push([a[0] + ((b[0] - a[0]) * s) / len, a[1] + ((b[1] - a[1]) * s) / len]);
      s += ds;
    }
    carry = s - len;
  }
  return out;
}

export function buildContourPlan(g: ContourDesign): ContourPlan {
  const W = Math.max(1, g.width);
  const H = Math.max(1, g.height);
  const t = Math.max(0.5, g.thickness);
  const f = gridField(g);
  const heightAt = (x: number, y: number) => Math.max(0, g.relief) * f(x, y);
  const layers = Math.max(0, Math.floor(Math.max(0, g.relief) / t + 0.5));
  const minFeature = Math.max(0, g.minFeature);
  const minArea = minFeature * minFeature;

  // Height on a grid with one ring of padding far below every level, so every contour closes
  // along the piece edge. Node (i, j) is at ((i − 1)·cell, (j − 1)·cell), clamped to the piece.
  const cell = Math.max(1.5, Math.min(t / 3, Math.max(W, H) / 320));
  const nx = Math.ceil(W / cell) + 3;
  const ny = Math.ceil(H / cell) + 3;
  const X = (i: number) => Math.min(W, Math.max(0, (i - 1) * cell));
  const Y = (j: number) => Math.min(H, Math.max(0, (j - 1) * cell));
  const hv = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const pad = i === 0 || j === 0 || i === nx - 1 || j === ny - 1;
      hv[j * nx + i] = pad ? -1e6 : heightAt(X(i), Y(j));
    }
  }
  const eps = 1e-6;
  const onEdge = (p: Pt) => p[0] <= eps || p[1] <= eps || p[0] >= W - eps || p[1] >= H - eps;
  const toPiece = (p: Pt): Pt => [Math.min(W, Math.max(0, p[0] - cell)), Math.min(H, Math.max(0, p[1] - cell))];

  const byLayer: ContourPiece[][] = [];
  const dropped: { layer: number; area: number }[] = [];
  const narrow: ContourPlan['narrow'] = [];
  let filled = 0;
  const rect: Pt[] = [
    [0, 0],
    [W, 0],
    [W, H],
    [0, H],
  ];
  const mkPiece = (layer: number, outer: Pt[], holes: Pt[][]): ContourPiece => {
    const xs = outer.map((p) => p[0]);
    const ys = outer.map((p) => p[1]);
    const box = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
    return {
      layer,
      index: 0,
      key: 0,
      id: '',
      outer,
      holes,
      area: Math.abs(area2(outer)) - holes.reduce((s, h) => s + Math.abs(area2(h)), 0),
      box,
      next: [],
      length: box.x1 - box.x0,
      outline: outer.map(([x, y]) => [x - box.x0, y - box.y0]),
    };
  };
  byLayer.push([mkPiece(0, rect, [])]);

  for (let k = 1; k <= layers; k++) {
    const level = (k - 0.5) * t;
    const loops = isoContours(hv, nx, ny, cell, level)
      .map((l) => {
        const pts = l.map(toPiece);
        const last = pts[pts.length - 1];
        if (pts.length > 1 && Math.hypot(last[0] - pts[0][0], last[1] - pts[0][1]) < 1e-9) pts.pop();
        return pts;
      })
      .filter((l) => l.length >= 3)
      .map((l) => smooth(l, onEdge));
    // Nesting depth decides outer (even) or hole (odd); test with a point off the piece edge.
    const probe = loops.map((l) => l.find((p) => !onEdge(p)) ?? l[0]);
    const areas = loops.map((l) => Math.abs(area2(l)));
    const depth = loops.map((_, a) => loops.filter((l, b) => b !== a && pointInPoly(probe[a], l)).length);
    const outers = loops.map((_, a) => a).filter((a) => depth[a] % 2 === 0);
    const holesOf = new Map<number, Pt[][]>(outers.map((a) => [a, []]));
    loops.forEach((l, a) => {
      if (depth[a] % 2 === 0) return;
      const parent = outers
        .filter((o) => depth[o] === depth[a] - 1 && pointInPoly(probe[a], loops[o]))
        .sort((p, q) => areas[p] - areas[q])[0];
      if (parent === undefined) return;
      if (areas[a] < minArea) filled++;
      else holesOf.get(parent)!.push(l);
    });
    const pieces: ContourPiece[] = [];
    for (const o of outers) {
      const piece = mkPiece(k, loops[o], holesOf.get(o)!);
      if (piece.area < minArea) dropped.push({ layer: k, area: piece.area });
      else pieces.push(piece);
    }
    byLayer.push(pieces);

    // Necks and slivers: parts of the layer that an opening by minFeature/2 removes.
    const inside = new Uint8Array(nx * ny);
    for (let q = 0; q < hv.length; q++) inside[q] = hv[q] >= level ? 1 : 0;
    const r = minFeature / 2;
    if (r > 0) {
      const d = distanceToOutside(inside, nx, ny, cell);
      const notCore = new Uint8Array(nx * ny);
      for (let q = 0; q < d.length; q++) notCore[q] = d[q] >= r ? 0 : 1;
      const toCore = distanceToOutside(notCore, nx, ny, cell);
      // Group the narrow nodes into spots (4-connected) and report spots bigger than the corner
      // nibbles an opening always makes and the feathered tips where a contour grazes the edge
      // (those are sanded flush).
      const narrowNode = new Uint8Array(nx * ny);
      for (let q = 0; q < hv.length; q++) narrowNode[q] = inside[q] && toCore[q] > r + cell * 0.75 ? 1 : 0;
      const seen = new Uint8Array(nx * ny);
      for (let q0 = 0; q0 < hv.length; q0++) {
        if (!narrowNode[q0] || seen[q0]) continue;
        const stack = [q0];
        seen[q0] = 1;
        let n = 0;
        let sx = 0;
        let sy = 0;
        while (stack.length) {
          const q = stack.pop()!;
          const i = q % nx;
          const j = (q - i) / nx;
          n++;
          sx += X(i);
          sy += Y(j);
          for (const nb of [i > 0 ? q - 1 : -1, i < nx - 1 ? q + 1 : -1, j > 0 ? q - nx : -1, j < ny - 1 ? q + nx : -1]) {
            if (nb >= 0 && narrowNode[nb] && !seen[nb]) {
              seen[nb] = 1;
              stack.push(nb);
            }
          }
        }
        if (n * cell * cell > Math.max(minArea * 1.5, 9 * cell * cell)) narrow.push({ layer: k, area: n * cell * cell, x: sx / n, y: sy / n });
      }
    }
  }

  // Number pieces top-left first; attach the next layer's outlines to the piece they sit on.
  const pieces: ContourPiece[] = [];
  byLayer.forEach((ps, layer) => {
    ps.sort((p, q) => q.box.y1 - p.box.y1 || p.box.x0 - q.box.x0);
    ps.forEach((p, n) => {
      p.index = n + 1;
      p.id = `L${layer}-${n + 1}`;
      p.key = pieces.length;
      pieces.push(p);
    });
  });
  for (let k = 1; k < byLayer.length; k++) {
    for (const up of byLayer[k]) {
      // A point in the piece's wood, off every edge: a piece along the board edge has no vertex
      // that is safely inside anything.
      const probe = woodPoint(up);
      const host = byLayer[k - 1].find((p) => isWood(p, probe));
      host?.next.push(up.outer, ...up.holes);
    }
  }

  // Tightest curve on any cut line (piece edge points excluded: those are straight board edges).
  let tightest: ContourPlan['tightest'] = null;
  const ds = Math.max(2 * cell, 4);
  for (const p of pieces) {
    if (p.layer === 0) continue;
    for (const loop of [p.outer, ...p.holes]) {
      const pts = resample(loop, ds);
      const runs: Pt[][] = [[]];
      for (const q of pts) {
        if (q[0] < ds || q[1] < ds || q[0] > W - ds || q[1] > H - ds) runs.push([]);
        else runs[runs.length - 1].push(q);
      }
      if (runs.length === 1) runs[0].push(runs[0][0], runs[0][1]);
      for (const run of runs) {
        if (run.length < 3) continue;
        // tightestRadius reports s as the x of the point; find the point again for the y.
        const { r, s } = tightestRadius(run);
        if (!tightest || r < tightest.r) {
          const at = run.find((q) => q[0] === s) ?? run[0];
          tightest = { r, piece: p, x: at[0], y: at[1] };
        }
      }
    }
  }

  return {
    width: W,
    height: H,
    thickness: t,
    layers: byLayer.length - 1,
    pieces,
    byLayer,
    dropped,
    filled,
    narrow,
    tightest,
    heightAt,
    bounds: { min: [0, 0, 0], max: [W, H, (byLayer.filter((l) => l.length).length) * t] },
  };
}

export interface ContourNest {
  placements: BlankPlacement<ContourPiece>[];
  sheets: number;
  overflow: ContourPiece[];
}

/** Height bands for nesting: pieces of similar height share shelves. */
const BAND = 50;

/** Each piece's bounding box, shelf-packed onto sheets, pieces of similar height on shared shelves. */
export function nestContour(plan: Pick<ContourPlan, 'pieces'>, g: Pick<ContourDesign, 'sheet' | 'kerf'>): ContourNest {
  const bands = new Map<number, ContourPiece[]>();
  for (const p of plan.pieces) {
    const h = Math.max(BAND, Math.ceil((p.box.y1 - p.box.y0) / BAND) * BAND);
    bands.set(h, [...(bands.get(h) ?? []), p]);
  }
  const groups = [...bands.entries()].sort((a, b) => b[0] - a[0]).map(([h, ribs]) => ({ h, ribs }));
  return packBlanks(groups, g.sheet, g.kerf);
}
