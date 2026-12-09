import { BLANK_ALLOWANCE, packBlanks, type BlankPlacement } from '../core/grid';
import { notchedOutline } from './lattice';

/**
 * General straight-rib engine for the line experiments (octagon, skew, Penrose, free lines,
 * kagome slider). A mode only supplies a list of lines; everything else is common.
 *
 * Buildability rules (see IDEAS.md):
 * - Every joint is a half-lap between exactly two ribs, with every slot bottom at one
 *   `slotHeight` above the back. Of the two ribs, the one further forward in the stacking
 *   order is slotted from the back (0..slotHeight), the other from the front. The ribs then
 *   drop in from the front in stacking order, for any order, as long as it is a total order.
 * - A straight slot for a rib crossing at angle θ is thickness × cot(θ/2) wide (plus
 *   clearance): it has to hold the parallelogram where the other rib passes through.
 * - Joints lie at least `overhang` inside every edge, and each rib runs `overhang` past its
 *   end joints. Where a rib's end would still run into a rib it has no joint with, the end
 *   is cut back to clear it.
 *
 * Rib-local coordinates: s along the rib from its start, z up from the straight back edge.
 */

export interface LineDef {
  /** Rib set (family): picks the wood, the blank height group and the id letter. */
  set: number;
  /** Stacking order: higher is further forward. Ties are broken by set, then rib number. */
  rank: number;
  /** A point on the line, and its unit direction (rib s runs along it). */
  p: [number, number];
  dir: [number, number];
  /** Optional limits on where joints may be, as distances along `dir` from `p`. */
  lo?: number;
  hi?: number;
}

export interface LinesInput {
  width: number;
  height: number;
  thickness: number;
  overhang: number;
  slotHeight: number;
  clearance: number;
  samples: number;
  depthAt: (x: number, y: number) => number;
  lines: LineDef[];
  /** Id prefix per set ("A", "B", … or "L"). */
  setNames: string[];
  /** Number ribs within a set across the set (parallel families) or in input order. */
  numbering?: 'offset' | 'input';
}

export interface LineSlot {
  /** Centre along the rib, and the slot walls. */
  at: number;
  a: number;
  b: number;
  width: number;
  /** Acute crossing angle, degrees. */
  angle: number;
  /** Relief depth at the joint. */
  depth: number;
  /** Top of the notch cut up from the back, or null. */
  back: number | null;
  /** Bottom of the notch cut down from the front, or null. */
  front: number | null;
  /** Id of the rib crossing here (kept as a list to share the lattice label code). */
  crossing: string[];
  x: number;
  y: number;
}

export interface LineRib {
  set: number;
  /** Number within the set, from 0 (with 'input' numbering, the line's place in the input). */
  index: number;
  /** Global index (hover highlighting). */
  key: number;
  id: string;
  /** Position in the assembly order, from 1. */
  step: number;
  start: [number, number];
  dir: [number, number];
  length: number;
  slots: LineSlot[];
  profile: [number, number][];
  outline: [number, number][];
  minDepth: number;
  maxDepth: number;
  /** Ends cut back to clear a rib they have no joint with (ids of those ribs). */
  trimmedBy: string[];
}

export interface LinesPlan {
  width: number;
  height: number;
  thickness: number;
  overhang: number;
  slotHeight: number;
  clearance: number;
  setNames: string[];
  ribs: LineRib[];
  bySet: LineRib[][];
  /** Ribs in assembly order (back first). */
  order: LineRib[];
  joints: number;
  /** Lines dropped because fewer than two joints fit on them. */
  dropped: number;
  /** Ribs that overlap without a joint and could not be cut back (e.g. near-parallel ribs). */
  clashes: { a: string; b: string }[];
  depthAt: (x: number, y: number) => number;
  bounds: { min: [number, number, number]; max: [number, number, number] };
}

/** Stacking rank of `set` when `front` is the front set and the next set (cyclically) the back set. */
export function cyclicRank(set: number, front: number, sets: number): number {
  return (((set - front - 1) % sets) + sets) % sets;
}

/** Width of a straight slot for a rib crossing at `angle` radians (any angle, folded to acute). */
export function slotWidthAt(thickness: number, angle: number, clearance: number): number {
  let a = Math.abs(angle) % Math.PI;
  if (a > Math.PI / 2) a = Math.PI - a;
  return thickness / Math.tan(Math.max(1e-6, a) / 2) + Math.max(0, clearance);
}

const cross = (a: [number, number], b: [number, number]) => a[0] * b[1] - a[1] * b[0];
/** Lines closer to parallel than this (sin of the angle) are treated as parallel. */
const PARALLEL = Math.sin((0.5 * Math.PI) / 180);
/** Air left between a cut-back rib end and the rib it clears, mm. */
const END_GAP = 1;

/** Range of s where p + s·d lies inside the rectangle, or null. */
function clip(p: [number, number], d: [number, number], x0: number, x1: number, y0: number, y1: number, lo: number, hi: number): [number, number] | null {
  let a = lo;
  let b = hi;
  const eps = 1e-6;
  const axes: [number, number, number, number][] = [
    [p[0], d[0], x0, x1],
    [p[1], d[1], y0, y1],
  ];
  for (const [pi, di, mn, mx] of axes) {
    if (Math.abs(di) < 1e-12) {
      if (pi < mn - eps || pi > mx + eps) return null;
    } else {
      const t1 = (mn - eps - pi) / di;
      const t2 = (mx + eps - pi) / di;
      a = Math.max(a, Math.min(t1, t2));
      b = Math.min(b, Math.max(t1, t2));
    }
  }
  return a <= b ? [a, b] : null;
}

interface Cross {
  i: number;
  j: number;
  s: number;
  r: number;
  angle: number;
}

export function buildLines(o: LinesInput): LinesPlan {
  const W = Math.max(1, o.width);
  const H = Math.max(1, o.height);
  const t = Math.max(0.1, o.thickness);
  const e = Math.max(0, o.overhang);
  const zs = o.slotHeight;
  const lines = o.lines.map((l) => {
    const n = Math.hypot(l.dir[0], l.dir[1]) || 1;
    return { ...l, dir: [l.dir[0] / n, l.dir[1] / n] as [number, number] };
  });
  const N = lines.length;

  // Joint zone of each line: inside the piece inset by the overhang, and inside its own limits.
  // A small tolerance keeps joints that sit exactly on a segment's end (e.g. a star's points).
  const zone = lines.map((l) => clip(l.p, l.dir, e, W - e, e, H - e, (l.lo ?? -Infinity) - 1e-6, (l.hi ?? Infinity) + 1e-6));

  // Every crossing between two lines, wherever it is.
  const crosses: Cross[] = [];
  for (let i = 0; i < N; i++) {
    for (let j = i + 1; j < N; j++) {
      const det = cross(lines[i].dir, lines[j].dir);
      if (Math.abs(det) < PARALLEL) continue;
      const dp: [number, number] = [lines[j].p[0] - lines[i].p[0], lines[j].p[1] - lines[i].p[1]];
      const dot = lines[i].dir[0] * lines[j].dir[0] + lines[i].dir[1] * lines[j].dir[1];
      crosses.push({ i, j, s: cross(dp, lines[j].dir) / det, r: cross(dp, lines[i].dir) / det, angle: Math.atan2(Math.abs(det), Math.abs(dot)) });
    }
  }
  const inZone = (k: number, s: number) => zone[k] !== null && s >= zone[k]![0] && s <= zone[k]![1];
  const zoned = crosses.filter((c) => inZone(c.i, c.s) && inZone(c.j, c.r));

  // Keep lines with at least two joints; dropping one can leave another with one, so repeat.
  const alive = lines.map((_, k) => zone[k] !== null);
  let joints: Cross[] = [];
  for (;;) {
    joints = zoned.filter((c) => alive[c.i] && alive[c.j]);
    const count = new Array(N).fill(0);
    for (const c of joints) {
      count[c.i]++;
      count[c.j]++;
    }
    let changed = false;
    for (let k = 0; k < N; k++) {
      if (alive[k] && count[k] < 2) {
        alive[k] = false;
        changed = true;
      }
    }
    if (!changed) break;
  }

  // Extents: overhang past the end joints.
  const ext: [number, number][] = lines.map(() => [0, 0]);
  const span: [number, number][] = lines.map(() => [0, 0]);
  const jointKey = new Set<string>();
  for (let k = 0; k < N; k++) {
    if (!alive[k]) continue;
    const ss = joints.flatMap((c) => (c.i === k ? [c.s] : c.j === k ? [c.r] : []));
    span[k] = [Math.min(...ss), Math.max(...ss)];
    ext[k] = [span[k][0] - e, span[k][1] + e];
  }
  for (const c of joints) jointKey.add(`${c.i},${c.j}`);

  // Rib ends that run into a rib they have no joint with are cut back to clear it.
  const trimmedBy: number[][] = lines.map(() => []);
  const clashPairs: [number, number][] = [];
  const within = (k: number, s: number, h: number) => s + h > ext[k][0] && s - h < ext[k][1];
  for (let pass = 0; pass < 8; pass++) {
    let changed = false;
    for (const c of crosses) {
      if (!alive[c.i] || !alive[c.j] || jointKey.has(`${c.i},${c.j}`)) continue;
      const h = slotWidthAt(t, c.angle, 0) / 2 + END_GAP;
      if (!within(c.i, c.s, h) || !within(c.j, c.r, h)) continue;
      // Cut back whichever rib meets the other in its overhang, keeping the most end material.
      const options: { k: number; other: number; end: 0 | 1; to: number; left: number }[] = [];
      for (const [k, other, s] of [
        [c.i, c.j, c.s],
        [c.j, c.i, c.r],
      ] as const) {
        if (s > span[k][1]) options.push({ k, other, end: 1, to: s - h, left: s - h - span[k][1] });
        else if (s < span[k][0]) options.push({ k, other, end: 0, to: s + h, left: span[k][0] - (s + h) });
      }
      if (!options.length) continue;
      const best = options.reduce((p, q) => (q.left > p.left ? q : p));
      ext[best.k][best.end] = best.to;
      if (!trimmedBy[best.k].includes(best.other)) trimmedBy[best.k].push(best.other);
      changed = true;
    }
    if (!changed) break;
  }
  // Near-parallel ribs closer than a thickness can't be fixed by trimming.
  for (let i = 0; i < N; i++) {
    if (!alive[i]) continue;
    for (let j = i + 1; j < N; j++) {
      if (!alive[j]) continue;
      const det = cross(lines[i].dir, lines[j].dir);
      if (Math.abs(det) >= PARALLEL) continue;
      const dp: [number, number] = [lines[j].p[0] - lines[i].p[0], lines[j].p[1] - lines[i].p[1]];
      if (Math.abs(cross(lines[i].dir, dp)) >= t + END_GAP) continue;
      // Overlap along the shared direction?
      const d = lines[i].dir;
      const sign = d[0] * lines[j].dir[0] + d[1] * lines[j].dir[1] >= 0 ? 1 : -1;
      const off = dp[0] * d[0] + dp[1] * d[1];
      const a0 = off + sign * ext[j][0];
      const a1 = off + sign * ext[j][1];
      if (Math.max(a0, a1) > ext[i][0] && Math.min(a0, a1) < ext[i][1]) clashPairs.push([i, j]);
    }
  }

  // Number the ribs per set.
  const sets = Math.max(o.setNames.length, ...lines.map((l) => l.set + 1));
  const perSet: number[][] = Array.from({ length: sets }, () => []);
  for (let k = 0; k < N; k++) if (alive[k]) perSet[lines[k].set].push(k);
  const offset = (k: number) => cross(lines[k].dir, lines[k].p);
  if (o.numbering !== 'input') {
    for (const ks of perSet) ks.sort((p, q) => offset(p) - offset(q) || ext[p][0] - ext[q][0]);
  }
  const indexOf = new Array(N).fill(-1);
  const idOf: string[] = new Array(N).fill('');
  // 'input' numbers by position among all of the set's lines, so ids match the list even
  // when some lines are dropped.
  const inputIndex = (k: number) => lines.slice(0, k).filter((l) => l.set === lines[k].set).length;
  perSet.forEach((ks, set) =>
    ks.forEach((k, n) => {
      indexOf[k] = o.numbering === 'input' ? inputIndex(k) : n;
      idOf[k] = `${o.setNames[set] ?? String.fromCharCode(65 + set)}${indexOf[k] + 1}`;
    }),
  );
  // Stacking order: rank, then set, then rib number.
  const forward = (p: number, q: number) =>
    lines[p].rank - lines[q].rank || lines[p].set - lines[q].set || indexOf[p] - indexOf[q];

  const sampleStep = Math.max(W, H) / Math.max(16, o.samples);
  const ribs: LineRib[] = [];
  const bySet: LineRib[][] = Array.from({ length: sets }, () => []);
  for (let set = 0; set < sets; set++) {
    for (const k of perSet[set]) {
      const l = lines[k];
      const d = l.dir;
      const [s0, s1] = ext[k];
      const start: [number, number] = [l.p[0] + s0 * d[0], l.p[1] + s0 * d[1]];
      const length = Math.max(0, s1 - s0);
      const top = (s: number) => o.depthAt(start[0] + s * d[0], start[1] + s * d[1]);
      const slots: LineSlot[] = [];
      for (const c of joints) {
        if (c.i !== k && c.j !== k) continue;
        const other = c.i === k ? c.j : c.i;
        const at = (c.i === k ? c.s : c.r) - s0;
        const width = slotWidthAt(t, c.angle, o.clearance);
        const fwd = forward(k, other) > 0;
        slots.push({
          at,
          a: at - width / 2,
          b: at + width / 2,
          width,
          angle: (c.angle * 180) / Math.PI,
          depth: top(at),
          back: fwd ? zs : null,
          front: fwd ? null : zs,
          crossing: [idOf[other]],
          x: start[0] + at * d[0],
          y: start[1] + at * d[1],
        });
      }
      slots.sort((p, q) => p.at - q.at);
      const M = Math.max(16, Math.ceil(length / sampleStep) + 1);
      const profile: [number, number][] = [];
      for (let m = 0; m < M; m++) {
        const s = (m * length) / (M - 1);
        profile.push([s, top(s)]);
      }
      let minDepth = Infinity;
      let maxDepth = -Infinity;
      for (const [, z] of profile) {
        minDepth = Math.min(minDepth, z);
        maxDepth = Math.max(maxDepth, z);
      }
      const rib: LineRib = {
        set,
        index: indexOf[k],
        key: ribs.length,
        id: idOf[k],
        step: 0,
        start,
        dir: d,
        length,
        slots,
        profile,
        // A slot that runs off the end (flagged by the checks) just opens out the end.
        outline: notchedOutline(length, profile, slots.map((sl) => ({ ...sl, a: Math.max(0, sl.a), b: Math.min(length, sl.b) })), top),
        minDepth,
        maxDepth,
        trimmedBy: trimmedBy[k].map((x) => idOf[x]),
      };
      ribs.push(rib);
      bySet[set].push(rib);
    }
  }
  const lineOf = new Map<LineRib, number>();
  for (let set = 0; set < sets; set++) perSet[set].forEach((k, n) => lineOf.set(bySet[set][n], k));
  const order = [...ribs].sort((p, q) => forward(lineOf.get(p)!, lineOf.get(q)!));
  order.forEach((r, n) => (r.step = n + 1));

  const zMax = Math.max(0, ...ribs.map((r) => r.maxDepth));
  return {
    width: W,
    height: H,
    thickness: t,
    overhang: e,
    slotHeight: zs,
    clearance: Math.max(0, o.clearance),
    setNames: o.setNames,
    ribs,
    bySet,
    order,
    joints: joints.length,
    dropped: lines.filter((l, k) => !alive[k] && clip(l.p, l.dir, 0, W, 0, H, l.lo ?? -Infinity, l.hi ?? Infinity) !== null).length,
    clashes: clashPairs.map(([i, j]) => ({ a: idOf[i], b: idOf[j] })),
    depthAt: o.depthAt,
    bounds: { min: [0, 0, 0], max: [W, H, zMax] },
  };
}

/** Smallest wood left between neighbouring slots on any rib (negative when slots overlap). */
export function minWeb(plan: Pick<LinesPlan, 'ribs'>): number {
  let web = Infinity;
  for (const r of plan.ribs) for (let k = 1; k < r.slots.length; k++) web = Math.min(web, r.slots[k].a - r.slots[k - 1].b);
  return web;
}

export interface LinesNest {
  /** Every blank in a set is ripped to the same height, so stacked blanks line up. */
  blankHeight: number[];
  placements: BlankPlacement<LineRib>[];
  sheets: number;
  overflow: LineRib[];
}

export function nestLines(plan: Pick<LinesPlan, 'bySet'>, g: { sheet: { width: number; height: number }; kerf: number }): LinesNest {
  const blankHeight = plan.bySet.map((ribs) => Math.ceil(Math.max(0, ...ribs.map((r) => r.maxDepth)) + BLANK_ALLOWANCE));
  const packed = packBlanks(
    plan.bySet.map((ribs, set) => ({ h: blankHeight[set], ribs })).filter((gr) => gr.ribs.length),
    g.sheet,
    g.kerf,
  );
  return { blankHeight, ...packed };
}

export interface StackGroup {
  set: number;
  /** The longest rib; every member's slots are a run of the master's. */
  master: LineRib;
  /** Members (master first) and where each one's left end sits along the master, mm. */
  members: { rib: LineRib; shift: number }[];
}

const TOL = 0.05;

/** Can `rib` be stacked on `master` at some shift so a gang-cut through the stack is right for both? */
function stackShift(master: LineRib, rib: LineRib): number | null {
  if (rib.length > master.length + TOL) return null;
  if (!rib.slots.length) return null;
  const same = (p: LineSlot, q: LineSlot) => Math.abs(p.width - q.width) < TOL && (p.back === null) === (q.back === null);
  for (const ms of master.slots) {
    const shift = ms.at - rib.slots[0].at;
    if (shift < -TOL || shift + rib.length > master.length + TOL) continue;
    // Every rib slot is on a master slot of the same kind…
    const ok = rib.slots.every((rs) => master.slots.some((m) => Math.abs(m.at - (rs.at + shift)) < TOL && same(m, rs)));
    if (!ok) continue;
    // …and every master slot that falls on the rib is one of the rib's (else it would cut an extra slot).
    const extra = master.slots.some((m) => {
      const s = m.at - shift;
      if (m.b - shift <= 0 || m.a - shift >= rib.length) return false;
      return !rib.slots.some((rs) => Math.abs(rs.at - s) < TOL);
    });
    if (!extra) return shift;
  }
  return null;
}

/**
 * Group each set's ribs into stacks that can be gang-cut: ribs whose slots are a run of a
 * longer rib's slots, same widths and same sides, with no extra slots. Ribs in a group are
 * stacked with their left ends at `shift` along the master and the slots cut through all.
 */
export function stackGroups(plan: Pick<LinesPlan, 'bySet'>): StackGroup[] {
  const groups: StackGroup[] = [];
  plan.bySet.forEach((ribs, set) => {
    const mine: StackGroup[] = [];
    for (const rib of [...ribs].sort((p, q) => q.length - p.length || p.index - q.index)) {
      let placed = false;
      for (const g of mine) {
        const shift = stackShift(g.master, rib);
        if (shift !== null) {
          g.members.push({ rib, shift });
          placed = true;
          break;
        }
      }
      if (!placed) mine.push({ set, master: rib, members: [{ rib, shift: 0 }] });
    }
    groups.push(...mine);
  });
  return groups;
}
