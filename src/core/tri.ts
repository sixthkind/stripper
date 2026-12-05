import type { TriDesign, TriSet } from './types';
import { BLANK_ALLOWANCE, gridField, packBlanks, type BlankPlacement } from './grid';

/**
 * Tri-grid (triaxial egg-crate) geometry.
 *
 * Ribs lie on the lines of a triangular lattice with side `pitch`. Lattice point
 * P(i, j) = O + i·u + j·v, where u is set A's direction and v is u turned 60°. Set A runs
 * along u (lines j = const), set B along v (i = const) and set C along u − v (i + j = const),
 * so every lattice point has one rib of each set through it.
 *
 * Joints: the depth at a joint is split into bands. The back set is solid 0..band1, the
 * middle set band1..band2 and the front set band2..front, and each rib is notched where the
 * others are solid:
 *   back set   front notch band1..front
 *   middle set back notch 0..band1 and front notch band2..front
 *   front set  back notch 0..band2
 * The ribs cross at 60°, so a straight-cut slot must be √3 × thickness wide (plus clearance)
 * to let a crossing rib through.
 *
 * Every rib starts `overhang` before its first slot and has slots every `pitch` after that,
 * so slot centres are at overhang + k·pitch on every rib of every set.
 *
 * Rib-local coordinates: s along the rib from its start, z up from the straight back edge.
 */

export const TRI_SETS: TriSet[] = ['a', 'b', 'c'];
export type TriLayer = 'back' | 'middle' | 'front';
/** Slot width per mm of thickness for a rib crossing at 60°. */
export const SLOT_FACTOR = Math.sqrt(3);

export interface TriSlot {
  /** Centre along the rib. */
  at: number;
  /** Slot walls along the rib. */
  a: number;
  b: number;
  /** Relief depth at the joint. */
  depth: number;
  /** Top of the notch cut up from the back, or null. */
  back: number | null;
  /** Bottom of the notch cut down from the front, or null. */
  front: number | null;
  /** Ids of the ribs crossing here (empty when nothing crosses: a cosmetic notch). */
  crossing: string[];
  /** Joint position on the piece. */
  x: number;
  y: number;
}

export interface TriRib {
  set: TriSet;
  layer: TriLayer;
  index: number;
  /** Global index across all sets (hover highlighting). */
  key: number;
  /** "A1", "B4", … */
  id: string;
  /** Rib start on the piece, and its unit direction. */
  start: [number, number];
  dir: [number, number];
  length: number;
  slots: TriSlot[];
  /** Front edge samples (s, z), s ascending. */
  profile: [number, number][];
  /** Closed counter-clockwise outline in (s, z), slots included. */
  outline: [number, number][];
  minDepth: number;
  maxDepth: number;
}

export interface TriPlan {
  width: number;
  height: number;
  thickness: number;
  slotWidth: number;
  pitch: number;
  overhang: number;
  band1: number;
  band2: number;
  layers: Record<TriSet, TriLayer>;
  ribs: TriRib[];
  bySet: Record<TriSet, TriRib[]>;
  /** Joints where at least two ribs cross. */
  joints: number;
  depthAt: (x: number, y: number) => number;
  bounds: { min: [number, number, number]; max: [number, number, number] };
}

/** Front set is given; the next set in A→B→C→A order is the back set, the other the middle. */
export function triLayers(front: TriSet): Record<TriSet, TriLayer> {
  const i = TRI_SETS.indexOf(front);
  const out = {} as Record<TriSet, TriLayer>;
  out[front] = 'front';
  out[TRI_SETS[(i + 1) % 3]] = 'back';
  out[TRI_SETS[(i + 2) % 3]] = 'middle';
  return out;
}

/** Lattice axes: u along set A, v = u turned +60°. */
export function triAxes(orientation: TriDesign['orientation']): { u: [number, number]; v: [number, number] } {
  const h = Math.sqrt(3) / 2;
  return orientation === 'vertical'
    ? { u: [0, 1], v: [-h, 0.5] }
    : { u: [1, 0], v: [0.5, h] };
}

/** Which line of a set passes through lattice point (i, j), and the point's order along it. */
function lineOf(set: TriSet, i: number, j: number): { line: number; t: number } {
  if (set === 'a') return { line: j, t: i };
  if (set === 'b') return { line: i, t: j };
  return { line: i + j, t: i };
}

/** Lattice point on a line at order t (inverse of lineOf). */
function pointOn(set: TriSet, line: number, t: number): [number, number] {
  if (set === 'a') return [t, line];
  if (set === 'b') return [line, t];
  return [t, line - t];
}

export function buildTriPlan(g: TriDesign): TriPlan {
  const W = Math.max(1, g.width);
  const H = Math.max(1, g.height);
  const t = Math.max(0.1, g.thickness);
  const a = Math.max(1, g.pitch);
  const e = Math.max(0, g.overhang);
  const f = gridField(g);
  const depthAt = (x: number, y: number) => g.baseDepth + g.relief * f(x, y);
  const slotWidth = SLOT_FACTOR * t + Math.max(0, g.clearance);
  const layers = triLayers(g.frontSet);
  const { u, v } = triAxes(g.orientation);
  const dirs: Record<TriSet, [number, number]> = { a: u, b: v, c: [u[0] - v[0], u[1] - v[1]] };
  // Centre the piece on a triangle's centroid, so no rib runs through the middle of a
  // centred pattern (ripples and domes peak there).
  const O: [number, number] = [W / 2 - (a * (u[0] + v[0])) / 3, H / 2 - (a * (u[1] + v[1])) / 3];
  const at = (i: number, j: number): [number, number] => [O[0] + a * (i * u[0] + j * v[0]), O[1] + a * (i * u[1] + j * v[1])];

  // Candidate joints: lattice points at least `overhang` from every edge, so no rib end
  // (which reaches `overhang` past its end joint) leaves the piece.
  const K = Math.ceil((W + H) / a) + 2;
  const eps = 1e-6;
  let active = new Set<string>();
  for (let i = -K; i <= K; i++) {
    for (let j = -K; j <= K; j++) {
      const [x, y] = at(i, j);
      if (x >= e - eps && x <= W - e + eps && y >= e - eps && y <= H - e + eps) active.add(`${i},${j}`);
    }
  }

  // Keep lines with at least two joints, and joints with at least two kept lines; repeat
  // until stable (dropping a joint can leave a line with a single joint).
  const lineKey = (set: TriSet, line: number) => `${set}${line}`;
  let kept = new Map<string, { set: TriSet; line: number; t0: number; t1: number }>();
  for (;;) {
    const spans = new Map<string, { set: TriSet; line: number; ts: number[] }>();
    for (const key of active) {
      const [i, j] = key.split(',').map(Number);
      for (const set of TRI_SETS) {
        const { line, t: tt } = lineOf(set, i, j);
        const k = lineKey(set, line);
        const sp = spans.get(k) ?? { set, line, ts: [] };
        sp.ts.push(tt);
        spans.set(k, sp);
      }
    }
    kept = new Map();
    for (const [k, sp] of spans) {
      if (sp.ts.length >= 2) kept.set(k, { set: sp.set, line: sp.line, t0: Math.min(...sp.ts), t1: Math.max(...sp.ts) });
    }
    const next = new Set<string>();
    for (const key of active) {
      const [i, j] = key.split(',').map(Number);
      const n = TRI_SETS.filter((set) => kept.has(lineKey(set, lineOf(set, i, j).line))).length;
      if (n >= 2) next.add(key);
    }
    if (next.size === active.size) break;
    active = next;
  }

  // Number the ribs per set in line order and find, for every lattice point, which ribs
  // actually reach it (the point is within the rib's slotted span).
  const bySetLines: Record<TriSet, { line: number; t0: number; t1: number }[]> = { a: [], b: [], c: [] };
  for (const k of kept.values()) bySetLines[k.set].push(k);
  for (const set of TRI_SETS) bySetLines[set].sort((p, q) => p.line - q.line);
  const idOf = new Map<string, string>();
  for (const set of TRI_SETS) bySetLines[set].forEach((l, n) => idOf.set(lineKey(set, l.line), `${set.toUpperCase()}${n + 1}`));
  const reaches = (set: TriSet, i: number, j: number): string | null => {
    const { line, t: tt } = lineOf(set, i, j);
    const l = kept.get(lineKey(set, line));
    return l && tt >= l.t0 && tt <= l.t1 ? idOf.get(lineKey(set, line))! : null;
  };

  const b1 = g.band1;
  const b2 = g.band2;
  const sampleStep = Math.max(W, H) / Math.max(16, g.samples);
  const ribs: TriRib[] = [];
  const bySet: Record<TriSet, TriRib[]> = { a: [], b: [], c: [] };
  let joints = 0;
  const seen = new Set<string>();
  for (const set of TRI_SETS) {
    const d = dirs[set];
    const layer = layers[set];
    bySetLines[set].forEach((l, index) => {
      const [i0, j0] = pointOn(set, l.line, l.t0);
      const p0 = at(i0, j0);
      const start: [number, number] = [p0[0] - e * d[0], p0[1] - e * d[1]];
      const length = 2 * e + (l.t1 - l.t0) * a;
      const pos = (s: number): [number, number] => [start[0] + s * d[0], start[1] + s * d[1]];
      const top = (s: number) => depthAt(...pos(s));
      const slots: TriSlot[] = [];
      for (let tt = l.t0; tt <= l.t1; tt++) {
        const [i, j] = pointOn(set, l.line, tt);
        const s = e + (tt - l.t0) * a;
        const [x, y] = at(i, j);
        const crossing = TRI_SETS.filter((o) => o !== set)
          .map((o) => reaches(o, i, j))
          .filter((id): id is string => id !== null);
        const key = `${i},${j}`;
        if (crossing.length && !seen.has(key)) {
          seen.add(key);
          joints++;
        }
        const depth = top(s);
        slots.push({
          at: s,
          a: s - slotWidth / 2,
          b: s + slotWidth / 2,
          depth,
          back: layer === 'middle' ? b1 : layer === 'front' ? b2 : null,
          front: layer === 'back' ? b1 : layer === 'middle' ? b2 : null,
          crossing,
          x,
          y,
        });
      }
      const N = Math.max(16, Math.ceil(length / sampleStep) + 1);
      const profile: [number, number][] = [];
      for (let k = 0; k < N; k++) {
        const s = (k * length) / (N - 1);
        profile.push([s, top(s)]);
      }
      let minDepth = Infinity;
      let maxDepth = -Infinity;
      for (const [, z] of profile) {
        minDepth = Math.min(minDepth, z);
        maxDepth = Math.max(maxDepth, z);
      }
      const rib: TriRib = {
        set,
        layer,
        index,
        key: ribs.length,
        id: idOf.get(lineKey(set, l.line))!,
        start,
        dir: d,
        length,
        slots,
        profile,
        outline: notchedOutline(length, profile, slots, top),
        minDepth,
        maxDepth,
      };
      ribs.push(rib);
      bySet[set].push(rib);
    });
  }

  const zMax = Math.max(0, ...ribs.map((r) => r.maxDepth));
  return {
    width: W,
    height: H,
    thickness: t,
    slotWidth,
    pitch: a,
    overhang: e,
    band1: b1,
    band2: b2,
    layers,
    ribs,
    bySet,
    joints,
    depthAt,
    bounds: { min: [0, 0, 0], max: [W, H, zMax] },
  };
}

/**
 * Closed counter-clockwise outline of a rib in (s, z): straight back along z = 0 with notches
 * cut up from it, then the front profile right to left with notches cut down from it.
 */
export function notchedOutline(
  L: number,
  profile: [number, number][],
  notches: { a: number; b: number; back: number | null; front: number | null }[],
  top: (s: number) => number,
): [number, number][] {
  const sorted = [...notches].sort((p, q) => p.a - q.a);
  const pts: [number, number][] = [[0, 0]];
  for (const n of sorted) if (n.back !== null) pts.push([n.a, 0], [n.a, n.back], [n.b, n.back], [n.b, 0]);
  pts.push([L, 0]);
  const fronts = sorted.filter((n) => n.front !== null).reverse();
  const inside = (s: number) => fronts.some((n) => s > n.a && s < n.b);
  let ni = 0;
  for (let k = profile.length - 1; k >= 0; k--) {
    const [s] = profile[k];
    while (ni < fronts.length && fronts[ni].b > s) {
      const n = fronts[ni++];
      pts.push([n.b, top(n.b)], [n.b, n.front!], [n.a, n.front!], [n.a, top(n.a)]);
    }
    if (!inside(s)) pts.push(profile[k]);
  }
  const out: [number, number][] = [];
  for (const p of pts) {
    const q = out[out.length - 1];
    if (!q || Math.abs(q[0] - p[0]) > 1e-9 || Math.abs(q[1] - p[1]) > 1e-9) out.push(p);
  }
  const first = out[0];
  const last = out[out.length - 1];
  if (out.length > 1 && Math.abs(first[0] - last[0]) < 1e-9 && Math.abs(first[1] - last[1]) < 1e-9) out.pop();
  return out;
}

export interface TriNest {
  /** Every blank in a set is ripped to the same height, so a set's slots can be gang-cut. */
  blankHeight: Record<TriSet, number>;
  placements: BlankPlacement<TriRib>[];
  sheets: number;
  overflow: TriRib[];
}

export function nestTri(plan: TriPlan, g: TriDesign): TriNest {
  const blankHeight = {} as Record<TriSet, number>;
  for (const set of TRI_SETS) blankHeight[set] = Math.ceil(Math.max(0, ...plan.bySet[set].map((r) => r.maxDepth)) + BLANK_ALLOWANCE);
  const packed = packBlanks(
    TRI_SETS.map((set) => ({ h: blankHeight[set], ribs: plan.bySet[set] })),
    g.sheet,
    g.kerf,
  );
  return { blankHeight, ...packed };
}
