import type { LatticeDesign, TriSet } from '../core/types';
import { BLANK_ALLOWANCE, gridField, packBlanks, type BlankPlacement } from '../core/grid';

/**
 * Shared geometry for the 60° rib modes (tri-grid and hex).
 *
 * Ribs lie on the lines of a triangular lattice with side `pitch`. Lattice point
 * P(p, q) = O + pitch·(p·u + q·v), where u is set A's direction and v is u turned 60°.
 * Set A runs along u (lines q = const), set B along v (p = const) and set C along u − v
 * (p + q = const). A mode decides which lines exist (`hasLine`) and how each joint is
 * notched; everything else (pruning ribs that are too short, slot positions, outlines,
 * nesting) is common.
 *
 * Every rib starts `overhang` before its first slot and has slots every `pitch` after
 * that, so slot centres are at overhang + k·pitch on every rib of every set.
 *
 * Rib-local coordinates: s along the rib from its start, z up from the straight back edge.
 */

export const TRI_SETS: TriSet[] = ['a', 'b', 'c'];
export type TriLayer = 'back' | 'middle' | 'front';
/**
 * Slot width per mm of thickness for a rib crossing at 60°. A straight slot has to hold the
 * oblique parallelogram where the other rib passes through this one's thickness:
 * t/sin60° + t/tan60° = √3·t.
 */
export const SLOT_FACTOR = Math.sqrt(3);

export interface LatticeSlot {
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

export interface LatticeRib {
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
  slots: LatticeSlot[];
  /** Front edge samples (s, z), s ascending. */
  profile: [number, number][];
  /** Closed counter-clockwise outline in (s, z), slots included. */
  outline: [number, number][];
  minDepth: number;
  maxDepth: number;
}

export interface LatticePlan {
  width: number;
  height: number;
  thickness: number;
  slotWidth: number;
  pitch: number;
  overhang: number;
  layers: Record<TriSet, TriLayer>;
  ribs: LatticeRib[];
  bySet: Record<TriSet, LatticeRib[]>;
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

/** The set letter ("A", "B" or "C") in each layer. */
export function layerLetters(layers: Record<TriSet, TriLayer>): Record<TriLayer, string> {
  const pick = (l: TriLayer) => TRI_SETS.find((s) => layers[s] === l)!.toUpperCase();
  return { back: pick('back'), middle: pick('middle'), front: pick('front') };
}

/** Lattice axes: u along set A, v = u turned +60°. */
export function triAxes(orientation: LatticeDesign['orientation']): { u: [number, number]; v: [number, number] } {
  const h = Math.sqrt(3) / 2;
  return orientation === 'vertical' ? { u: [0, 1], v: [-h, 0.5] } : { u: [1, 0], v: [0.5, h] };
}

/** Which line of a set passes through lattice point (p, q), and the point's order along it. */
function lineOf(set: TriSet, p: number, q: number): { line: number; t: number } {
  if (set === 'a') return { line: q, t: p };
  if (set === 'b') return { line: p, t: q };
  return { line: p + q, t: p };
}

/** Lattice point on a line at order t (inverse of lineOf). */
function pointOn(set: TriSet, line: number, t: number): [number, number] {
  if (set === 'a') return [t, line];
  if (set === 'b') return [line, t];
  return [t, line - t];
}

export interface LatticeSpec {
  /** Where the lattice is centred on the piece: on a lattice point or on a triangle's centroid. */
  centre: 'point' | 'triangle';
  /** Whether set `set` has a rib on the line with this index. */
  hasLine: (set: TriSet, line: number) => boolean;
  /** Notch for a rib of `set` at a joint where the lattice has the sets `here` (own set included). */
  notch: (set: TriSet, here: TriSet[], layers: Record<TriSet, TriLayer>) => { back: number | null; front: number | null };
}

/** Build every rib: joints, slots, front profiles and outlines. */
export function buildLattice(g: LatticeDesign, spec: LatticeSpec): LatticePlan {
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
  // Centring on a triangle's centroid keeps every rib off the middle of a centred pattern.
  const O: [number, number] =
    spec.centre === 'triangle' ? [W / 2 - (a * (u[0] + v[0])) / 3, H / 2 - (a * (u[1] + v[1])) / 3] : [W / 2, H / 2];
  const at = (p: number, q: number): [number, number] => [O[0] + a * (p * u[0] + q * v[0]), O[1] + a * (p * u[1] + q * v[1])];
  const setsAt = (p: number, q: number) => TRI_SETS.filter((set) => spec.hasLine(set, lineOf(set, p, q).line));

  // Joints: lattice points with at least two ribs, at least `overhang` from every edge so no
  // rib end (which reaches `overhang` past its end joint) leaves the piece.
  const K = Math.ceil((W + H) / a) + 2;
  const eps = 1e-6;
  let active = new Set<string>();
  for (let p = -K; p <= K; p++) {
    for (let q = -K; q <= K; q++) {
      const [x, y] = at(p, q);
      if (x >= e - eps && x <= W - e + eps && y >= e - eps && y <= H - e + eps && setsAt(p, q).length >= 2) active.add(`${p},${q}`);
    }
  }

  // Keep lines with at least two joints, and joints with at least two kept lines; repeat
  // until stable (dropping a joint can leave a line with a single joint).
  const lineKey = (set: TriSet, line: number) => `${set}${line}`;
  let kept = new Map<string, { set: TriSet; line: number; t0: number; t1: number }>();
  for (;;) {
    const spans = new Map<string, { set: TriSet; line: number; ts: number[] }>();
    for (const key of active) {
      const [p, q] = key.split(',').map(Number);
      for (const set of setsAt(p, q)) {
        const { line, t: tt } = lineOf(set, p, q);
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
      const [p, q] = key.split(',').map(Number);
      const n = setsAt(p, q).filter((set) => kept.has(lineKey(set, lineOf(set, p, q).line))).length;
      if (n >= 2) next.add(key);
    }
    if (next.size === active.size) break;
    active = next;
  }

  // Number the ribs per set in line order; find which ribs reach a given lattice point.
  const bySetLines: Record<TriSet, { line: number; t0: number; t1: number }[]> = { a: [], b: [], c: [] };
  for (const k of kept.values()) bySetLines[k.set].push(k);
  for (const set of TRI_SETS) bySetLines[set].sort((p, q) => p.line - q.line);
  const idOf = new Map<string, string>();
  for (const set of TRI_SETS) bySetLines[set].forEach((l, n) => idOf.set(lineKey(set, l.line), `${set.toUpperCase()}${n + 1}`));
  const reaches = (set: TriSet, p: number, q: number): string | null => {
    const { line, t: tt } = lineOf(set, p, q);
    const l = kept.get(lineKey(set, line));
    return l && tt >= l.t0 && tt <= l.t1 ? idOf.get(lineKey(set, line))! : null;
  };

  const sampleStep = Math.max(W, H) / Math.max(16, g.samples);
  const ribs: LatticeRib[] = [];
  const bySet: Record<TriSet, LatticeRib[]> = { a: [], b: [], c: [] };
  let joints = 0;
  const seen = new Set<string>();
  for (const set of TRI_SETS) {
    const d = dirs[set];
    const layer = layers[set];
    bySetLines[set].forEach((l, index) => {
      const [p0, q0] = pointOn(set, l.line, l.t0);
      const start0 = at(p0, q0);
      const start: [number, number] = [start0[0] - e * d[0], start0[1] - e * d[1]];
      const length = 2 * e + (l.t1 - l.t0) * a;
      const top = (s: number) => depthAt(start[0] + s * d[0], start[1] + s * d[1]);
      const slots: LatticeSlot[] = [];
      for (let tt = l.t0; tt <= l.t1; tt++) {
        const [p, q] = pointOn(set, l.line, tt);
        const s = e + (tt - l.t0) * a;
        const [x, y] = at(p, q);
        const crossing = TRI_SETS.filter((o) => o !== set)
          .map((o) => reaches(o, p, q))
          .filter((id): id is string => id !== null);
        const key = `${p},${q}`;
        if (crossing.length && !seen.has(key)) {
          seen.add(key);
          joints++;
        }
        const { back, front } = spec.notch(set, setsAt(p, q), layers);
        slots.push({ at: s, a: s - slotWidth / 2, b: s + slotWidth / 2, depth: top(s), back, front, crossing, x, y });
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
      const rib: LatticeRib = {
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

export interface LatticeNest {
  /** Every blank in a set is ripped to the same height, so a set's slots can be gang-cut. */
  blankHeight: Record<TriSet, number>;
  placements: BlankPlacement<LatticeRib>[];
  sheets: number;
  overflow: LatticeRib[];
}

export function nestLattice(plan: Pick<LatticePlan, 'bySet'>, g: Pick<LatticeDesign, 'sheet' | 'kerf'>): LatticeNest {
  const blankHeight = {} as Record<TriSet, number>;
  for (const set of TRI_SETS) blankHeight[set] = Math.ceil(Math.max(0, ...plan.bySet[set].map((r) => r.maxDepth)) + BLANK_ALLOWANCE);
  const packed = packBlanks(
    TRI_SETS.map((set) => ({ h: blankHeight[set], ribs: plan.bySet[set] })),
    g.sheet,
    g.kerf,
  );
  return { blankHeight, ...packed };
}
