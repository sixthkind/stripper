import { modelHeight } from './patterns/model';
import type { GridDesign } from './types';
import { presetDisplacement } from './patterns/presets';
import { imageHeight } from './patterns/logo';
import { presetWaves } from './cuts';

/**
 * Egg-crate grid geometry.
 *
 * Grid space: x across the piece (0..width), y up (0..height), z out from the back (0 = wall).
 * Horizontal ribs ("rows", ids H1..) run along x at evenly spaced heights; vertical ribs
 * ("cols", ids V1..) run along y. Each rib stands on its straight back edge and its front edge
 * follows the relief surface h(x, y) = baseDepth + relief · f(x, y).
 *
 * Joints are half-laps. Every slot bottom sits at the same height (slotHeight) above the back:
 *  - the front set (unbroken across the front) has slots cut up from its back edge, 0..slotHeight
 *  - the other set has slots cut down from its front edge to slotHeight
 * so at each crossing the two ribs fill the full depth between them. Because slot heights and
 * positions are identical within a set, a whole set can be clamped together and gang-cut.
 *
 * Rib-local coordinates: s along the rib (0..length; left→right for rows, bottom→top for
 * cols) and z up from the back edge.
 */

export type RibSet = 'rows' | 'cols';

export interface GridSlot {
  /** Centre along the rib. */
  at: number;
  /** Slot walls along the rib (at ∓ width/2). */
  a: number;
  b: number;
  /** Slot extent in z. */
  z0: number;
  z1: number;
  /** Rib depth at this crossing (where both ribs' front edges meet). */
  depth: number;
  /** Id of the crossing rib. */
  crossing: string;
  /** The slot runs off the end of the rib: a piece cut back to a shelf wall ends in a half-lap tongue. */
  atEnd: boolean;
}

export interface GridRib {
  set: RibSet;
  index: number;
  /** Global index: rows first, then cols (used for hover highlighting). */
  key: number;
  /** "H1", "V3", …; pieces of a rib split by a shelf get a letter: "H4a", "H4b". */
  id: string;
  /** Id of the whole rib line this piece was cut from ("H4"). */
  line: string;
  /** Where the piece starts along its whole rib line (0 unless split by a shelf). */
  offset: number;
  /** Centre position across the set: y for rows, x for cols (turned 45°: offset from the piece centre). */
  pos: number;
  length: number;
  /** Where the rib starts (centre of its back edge) and its unit direction, in piece coordinates. */
  origin: [number, number];
  dir: [number, number];
  /** Rib-local s of the piece's centre line (turned 45° only: slot offsets are measured from here). */
  centre: number;
  slotsFrom: 'back' | 'front';
  slots: GridSlot[];
  /** Front-edge samples (s, z), s ascending over the full length. */
  profile: [number, number][];
  /** Closed outline in (s, z), counter-clockwise, slots included. */
  outline: [number, number][];
  minDepth: number;
  maxDepth: number;
}

export interface GridPlan {
  width: number;
  height: number;
  thickness: number;
  slotWidth: number;
  slotHeight: number;
  /** Column (vertical rib) centres along x and row (horizontal rib) centres along y. */
  xs: number[];
  ys: number[];
  /** Distance between neighbouring ribs: across the piece (between cols) and up it (between rows). */
  spacing: { x: number; y: number };
  /** True when the ribs run at ±45° (rows rise "/", cols fall "\\") inside the same rectangle. */
  diagonal: boolean;
  rows: GridRib[];
  cols: GridRib[];
  /** Shelf openings that apply (axis-aligned grids only). */
  openings: GridOpening[];
  /** Relief depth h(x, y), mm. */
  depthAt: (x: number, y: number) => number;
  bounds: { min: [number, number, number]; max: [number, number, number] };
}

/** A shelf from `GridDesign.shelves`, resolved against the rib positions. */
export interface GridOpening {
  /** Index into `GridDesign.shelves`. */
  shelf: number;
  /** Bounding ribs: vertical c0 < c1 and horizontal r0 < r1 (line indices). The floor is row r0. */
  c0: number;
  c1: number;
  r0: number;
  r1: number;
  /** Clear opening between the bounding ribs' inner faces, piece mm. */
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  flat: boolean;
  depth: number;
}

/** Shelves that sit inside the grid; ones that run past its outer ribs are left out (validation says so). */
export function resolveShelves(g: Pick<GridDesign, 'shelves' | 'diagonal'> & Partial<Pick<GridDesign, 'shelvesOn'>>, xs: number[], ys: number[], t: number): GridOpening[] {
  if (g.diagonal || g.shelvesOn === false) return [];
  return (g.shelves ?? []).flatMap((sh, shelf): GridOpening[] => {
    const c0 = Math.round(sh.col);
    const r0 = Math.round(sh.row);
    const c1 = c0 + Math.max(1, Math.round(sh.w));
    const r1 = r0 + Math.max(1, Math.round(sh.h));
    if (!(c0 >= 0 && r0 >= 0 && c1 <= xs.length - 1 && r1 <= ys.length - 1)) return [];
    return [{ shelf, c0, c1, r0, r1, x0: xs[c0] + t / 2, x1: xs[c1] - t / 2, y0: ys[r0] + t / 2, y1: ys[r1] - t / 2, flat: !!sh.flat, depth: Math.max(1, sh.depth) }];
  });
}

/**
 * Blend the relief to each flat shelf's depth: exactly level over the opening and its bounding
 * ribs, easing back to the pattern over `blend` mm. Changing the field (not single ribs) keeps the
 * two ribs at every joint the same depth.
 */
function flattenAround(base: (x: number, y: number) => number, openings: GridOpening[], t: number, blend: number) {
  const flats = openings.filter((o) => o.flat);
  if (!flats.length) return base;
  const B = Math.max(1, blend);
  return (x: number, y: number) => {
    const h = base(x, y);
    let w = 0;
    let target = h;
    for (const o of flats) {
      const dx = Math.max(o.x0 - t - x, 0, x - o.x1 - t);
      const dy = Math.max(o.y0 - t - y, 0, y - o.y1 - t);
      const u = Math.hypot(dx, dy) / B;
      if (u >= 1) continue;
      const k = 1 - u * u * (3 - 2 * u);
      if (k > w) (w = k), (target = o.depth);
    }
    return h + (target - h) * w;
  };
}

/** The relief pattern as a field over the piece, 0..1. */
export function gridField(g: Pick<GridDesign, 'width' | 'height' | 'thickness' | 'pattern'> & Partial<Pick<GridDesign, 'relief' | 'minRadius'>>): (x: number, y: number) => number {
  const W = Math.max(1, g.width);
  const H = Math.max(1, g.height);
  const t = Math.max(0.1, g.thickness);
  const p = g.pattern;
  if (p.kind === 'model') {
    // Ribs can't be cut to a silhouette, so a Shape model is read as a relief.
    return modelHeight({ ...p, model: { ...p.model, mode: 'relief' } }, W, H, { swing: g.relief ?? 80, minRadius: g.minRadius ?? 15 });
  }
  if (p.kind === 'heightmap') {
    // Shape and through-outline need strips cut to length, so ribs treat them as logo / groove.
    const pat = p.image.mode === 'shape' ? { ...p, image: { ...p.image, mode: 'logo' as const } } : p;
    const eff = pat.image.mode === 'outline' ? { ...pat, image: { ...pat.image, outline: { ...pat.image.outline, style: 'groove' as const } } } : pat;
    return imageHeight(eff, W, H, presetWaves(eff, W, H, t), { swing: g.relief ?? 80, minRadius: g.minRadius ?? 15 });
  }
  // Presets (key curves are strip-only and fall back to the chosen preset). Sampled at the
  // same physical scale as the strip builder: s counts plywood thicknesses across the piece.
  const ctx = { n: W / t, aspect: W / H };
  return (x, y) => clamp01((presetDisplacement(p.preset, p.params, { s: x / t, u: x / W }, y / H, ctx) + 1) / 2);
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Evenly spaced rib centres: n ribs across `span`, half a spacing in from each end. */
export function ribPositions(span: number, n: number): number[] {
  const k = Math.max(1, Math.round(n));
  return Array.from({ length: k }, (_, i) => ((i + 0.5) * span) / k);
}

/** One rib before its profile and outline are built. */
interface RibSpec {
  set: RibSet;
  id: string;
  /** Whole-line id and index (pieces of a split rib share them) and where the piece starts on it. */
  line: string;
  index: number;
  offset: number;
  pos: number;
  origin: [number, number];
  dir: [number, number];
  length: number;
  centre: number;
  crossings: { at: number; id: string }[];
}

const C45 = Math.SQRT1_2;

/** Ribs running along x (rows) and y (cols), evenly spaced. */
function straightSpecs(g: GridDesign, W: number, H: number): { rows: RibSpec[]; cols: RibSpec[]; xs: number[]; ys: number[] } {
  const xs = ribPositions(W, g.cols);
  const ys = ribPositions(H, g.rows);
  const rows = ys.map((y, i): RibSpec => ({
    set: 'rows',
    id: `H${i + 1}`,
    line: `H${i + 1}`,
    index: i,
    offset: 0,
    pos: y,
    origin: [0, y],
    dir: [1, 0],
    length: W,
    centre: W / 2,
    crossings: xs.map((at, j) => ({ at, id: `V${j + 1}` })),
  }));
  const cols = xs.map((x, j): RibSpec => ({
    set: 'cols',
    id: `V${j + 1}`,
    line: `V${j + 1}`,
    index: j,
    offset: 0,
    pos: x,
    origin: [x, 0],
    dir: [0, 1],
    length: H,
    centre: H / 2,
    crossings: ys.map((at, i) => ({ at, id: `H${i + 1}` })),
  }));
  return { rows, cols, xs, ys };
}

/**
 * The same two sets turned 45° inside the same W × H rectangle. Piece-centred axes: a runs
 * up-right, b up-left. Rows ("A", rising) are lines of constant b running along a; cols ("B",
 * falling) are lines of constant a running along b. Each rib is clipped to the rectangle (inset
 * so its square end corner just touches the edge), so lengths vary: longest through the centre,
 * shorter toward the corners. Every slot sits at the same offset along its set (measured from
 * the piece's centre line), so a set can still be gang-cut with its blanks aligned on a centre mark.
 */
function diagonalSpecs(g: GridDesign, W: number, H: number, t: number): { rows: RibSpec[]; cols: RibSpec[]; xs: number[]; ys: number[] } {
  const D = (W + H) * C45; // extent of the rectangle along either diagonal axis
  const e = t * C45 * 0.5; // a square-cut end's corner sticks out this far past its centre
  const hx = W / 2 - e;
  const hy = H / 2 - e;
  /** Range of the along-rib coordinate inside the inset rectangle, for a rib at cross coordinate q. */
  const span = (q: number): [number, number] => [Math.max(q - hx / C45, -q - hy / C45), Math.min(q + hx / C45, -q + hy / C45)];
  const centred = (n: number) => ribPositions(D, n).map((v) => v - D / 2);
  const bs = centred(g.rows); // cross positions of the rows set
  const as = centred(g.cols);

  interface Cand {
    q: number;
    lo: number;
    hi: number;
    cross: number[];
    alive: boolean;
  }
  const cand = (qs: number[]): Cand[] =>
    qs.map((q) => {
      const [lo, hi] = span(q);
      return { q, lo, hi, cross: [], alive: hi - lo > 1e-6 };
    });
  const rowsC = cand(bs);
  const colsC = cand(as);
  // Joints: a row (b) and a col (a) cross where each lies inside the other's span.
  const joint = (r: Cand, c: Cand) => c.q >= r.lo - 1e-9 && c.q <= r.hi + 1e-9 && r.q >= c.lo - 1e-9 && r.q <= c.hi + 1e-9;
  // A rib held by fewer than two joints would swing loose: drop it, then recheck the others.
  const held = (r: Cand, others: Cand[], rowSide: boolean) =>
    others.filter((o) => o.alive && (rowSide ? joint(r, o) : joint(o, r))).length;
  for (let changed = true; changed; ) {
    changed = false;
    for (const r of rowsC) if (r.alive && held(r, colsC, true) < 2) (r.alive = false), (changed = true);
    for (const c of colsC) if (c.alive && held(c, rowsC, false) < 2) (c.alive = false), (changed = true);
  }
  const liveRows = rowsC.filter((r) => r.alive);
  const liveCols = colsC.filter((c) => c.alive);
  const cx = W / 2;
  const cy = H / 2;
  // Position of (a, b) in the piece.
  const at = (a: number, b: number): [number, number] => [cx + C45 * (a - b), cy + C45 * (a + b)];
  const rows = liveRows.map((r, i): RibSpec => ({
    set: 'rows',
    id: `A${i + 1}`,
    line: `A${i + 1}`,
    index: i,
    offset: 0,
    pos: r.q,
    origin: at(r.lo, r.q),
    dir: [C45, C45],
    length: r.hi - r.lo,
    centre: -r.lo,
    crossings: liveCols.flatMap((c, j) => (joint(r, c) ? [{ at: c.q - r.lo, id: `B${j + 1}` }] : [])),
  }));
  const cols = liveCols.map((c, j): RibSpec => ({
    set: 'cols',
    id: `B${j + 1}`,
    line: `B${j + 1}`,
    index: j,
    offset: 0,
    pos: c.q,
    origin: at(c.q, c.lo),
    dir: [-C45, C45],
    length: c.hi - c.lo,
    centre: -c.lo,
    crossings: liveRows.flatMap((r, i) => (joint(r, c) ? [{ at: r.q - c.lo, id: `A${i + 1}` }] : [])),
  }));
  return { rows, cols, xs: liveCols.map((c) => c.q), ys: liveRows.map((r) => r.q) };
}

/**
 * Cut the ribs back around shelf openings. Ribs crossing an opening stop flush with the outer
 * face of its wall rib, so their last slot runs off the end and leaves a half-lap tongue; joints
 * inside an opening go. Slots stay where they were on the whole rib, so a split rib is still
 * gang-cut full length with its set and the waste sawn out afterwards.
 */
function cutOpenings(
  specs: { rows: RibSpec[]; cols: RibSpec[]; xs: number[]; ys: number[] },
  openings: GridOpening[],
  slotWidth: number,
): { rows: RibSpec[]; cols: RibSpec[] } {
  const { xs, ys } = specs;
  const half = slotWidth / 2;
  const eps = 1e-6;
  // Row i and col j cross inside an opening: no joint.
  const opened = (i: number, j: number) => openings.some((o) => o.r0 < i && i < o.r1 && o.c0 < j && j < o.c1);

  interface Piece {
    line: RibSpec;
    start: number;
    end: number;
    /** Line indices of the crossing set. */
    joints: number[];
    id: string;
  }
  const split = (line: RibSpec, k: number, rows: boolean): Piece[] => {
    const at = rows ? xs : ys;
    const gaps = openings
      .filter((o) => (rows ? o.r0 < k && k < o.r1 : o.c0 < k && k < o.c1))
      .map((o): [number, number] => (rows ? [xs[o.c0] + half, xs[o.c1] - half] : [ys[o.r0] + half, ys[o.r1] - half]))
      .sort((p, q) => p[0] - q[0]);
    const pieces: Piece[] = [];
    let start = 0;
    const close = (end: number) => {
      // A sliver between two neighbouring openings is all slot: leave it out.
      if (end - start >= slotWidth * 1.5) {
        const joints = at.flatMap((v, j) => (v >= start - eps && v <= end + eps && !(rows ? opened(k, j) : opened(j, k)) ? [j] : []));
        pieces.push({ line, start, end, joints, id: line.id });
      }
    };
    for (const [a, b] of gaps) {
      if (b <= start) continue;
      if (a > start) close(a);
      start = Math.max(start, b);
    }
    if (line.length > start) close(line.length);
    return pieces;
  };
  let rows = specs.rows.flatMap((r, i) => split(r, i, true));
  let cols = specs.cols.flatMap((c, j) => split(c, j, false));
  // Keep only joints both ribs still have, and pieces that still have a joint.
  const size = () => [...rows, ...cols].reduce((n, p) => n + 1 + p.joints.length, 0);
  for (let before = -1; before !== size(); ) {
    before = size();
    const fromRows = new Set(rows.flatMap((p) => p.joints.map((j) => `${p.line.index},${j}`)));
    const fromCols = new Set(cols.flatMap((p) => p.joints.map((i) => `${i},${p.line.index}`)));
    for (const p of rows) p.joints = p.joints.filter((j) => fromCols.has(`${p.line.index},${j}`));
    for (const p of cols) p.joints = p.joints.filter((i) => fromRows.has(`${i},${p.line.index}`));
    rows = rows.filter((p) => p.joints.length > 0);
    cols = cols.filter((p) => p.joints.length > 0);
  }
  // Letters for split ribs, then crossing ids that name the piece crossed.
  for (const set of [rows, cols]) {
    const by = new Map<number, Piece[]>();
    for (const p of set) by.set(p.line.index, [...(by.get(p.line.index) ?? []), p]);
    for (const ps of by.values()) if (ps.length > 1) ps.forEach((p, n) => (p.id = p.line.id + String.fromCharCode(97 + n)));
  }
  const pieceAt = (set: Piece[], k: number, v: number) => set.find((p) => p.line.index === k && v >= p.start - 1e-6 && v <= p.end + 1e-6)?.id ?? '';
  const toSpec = (p: Piece, rowsSet: boolean): RibSpec => {
    const { line } = p;
    return {
      ...line,
      id: p.id,
      offset: p.start,
      origin: [line.origin[0] + line.dir[0] * p.start, line.origin[1] + line.dir[1] * p.start],
      length: p.end - p.start,
      centre: line.centre - p.start,
      crossings: p.joints.map((j) =>
        rowsSet ? { at: xs[j] - p.start, id: pieceAt(cols, j, ys[line.index]) } : { at: ys[j] - p.start, id: pieceAt(rows, j, xs[line.index]) },
      ),
    };
  };
  return { rows: rows.map((p) => toSpec(p, true)), cols: cols.map((p) => toSpec(p, false)) };
}

export function buildGridPlan(g: GridDesign): GridPlan {
  const W = Math.max(1, g.width);
  const H = Math.max(1, g.height);
  const t = Math.max(0.1, g.thickness);
  const f = gridField(g);
  const diagonal = !!g.diagonal;
  const lines = diagonal ? diagonalSpecs(g, W, H, t) : straightSpecs(g, W, H);
  const openings = resolveShelves(g, lines.xs, lines.ys, t);
  const slotWidth = t + Math.max(0, g.clearance);
  const depthAt = flattenAround((x, y) => g.baseDepth + g.relief * f(x, y), openings, t, Math.max(W / lines.xs.length, H / lines.ys.length));
  const specs = openings.length ? { ...lines, ...cutOpenings(lines, openings, slotWidth) } : lines;
  const zs = g.slotHeight;
  const N = Math.max(16, Math.round(g.samples));
  const rowsFrom = g.frontSet === 'rows' ? 'back' : 'front';
  const colsFrom = g.frontSet === 'rows' ? 'front' : 'back';

  const make = (spec: RibSpec, index: number, key: number): GridRib => {
    const { origin, dir, length } = spec;
    const top = (s: number) => depthAt(origin[0] + dir[0] * s, origin[1] + dir[1] * s);
    const slotsFrom = spec.set === 'rows' ? rowsFrom : colsFrom;
    const slots: GridSlot[] = spec.crossings.map(({ at, id }) => {
      const depth = top(at);
      return {
        at,
        a: at - slotWidth / 2,
        b: at + slotWidth / 2,
        z0: slotsFrom === 'back' ? 0 : zs,
        z1: slotsFrom === 'back' ? zs : depth,
        depth,
        crossing: id,
        atEnd: at - slotWidth / 2 <= 1e-6 || at + slotWidth / 2 >= length - 1e-6,
      };
    });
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
    return {
      set: spec.set,
      index,
      key,
      id: spec.id,
      line: spec.line,
      offset: spec.offset,
      pos: spec.pos,
      length,
      origin,
      dir,
      centre: spec.centre,
      slotsFrom,
      slots,
      profile,
      outline: ribOutline(length, profile, slots, slotsFrom, zs, top),
      minDepth,
      maxDepth,
    };
  };

  const rows = specs.rows.map((r, i) => make(r, r.index, i));
  const cols = specs.cols.map((c, j) => make(c, c.index, rows.length + j));
  let zMax = 0;
  for (const r of [...rows, ...cols]) zMax = Math.max(zMax, r.maxDepth);
  const D = (W + H) * C45;
  return {
    width: W,
    height: H,
    thickness: t,
    slotWidth,
    slotHeight: zs,
    xs: specs.xs,
    ys: specs.ys,
    spacing: diagonal ? { x: D / Math.max(1, Math.round(g.cols)), y: D / Math.max(1, Math.round(g.rows)) } : { x: W / specs.xs.length, y: H / specs.ys.length },
    diagonal,
    rows,
    cols,
    openings,
    depthAt,
    bounds: { min: [0, 0, 0], max: [W, H, zMax] },
  };
}

/**
 * Closed outline of a rib in (s, z): straight back along z = 0, front edge along the profile,
 * with half-lap slots notched in from the back or the front.
 */
function ribOutline(
  L: number,
  profile: [number, number][],
  slots: GridSlot[],
  from: 'back' | 'front',
  zs: number,
  top: (s: number) => number,
): [number, number][] {
  const pts: [number, number][] = [[0, 0]];
  const sorted = [...slots].sort((p, q) => p.at - q.at);
  if (from === 'back') {
    for (const sl of sorted) pts.push([sl.a, 0], [sl.a, zs], [sl.b, zs], [sl.b, 0]);
    pts.push([L, 0]);
    for (let k = profile.length - 1; k >= 0; k--) pts.push(profile[k]);
  } else {
    pts.push([L, 0]);
    const desc = [...sorted].reverse();
    let si = 0;
    const inside = (s: number) => sorted.some((sl) => s >= sl.a - 1e-9 && s <= sl.b + 1e-9);
    for (let k = profile.length - 1; k >= 0; k--) {
      const [s] = profile[k];
      while (si < desc.length && desc[si].b >= s) {
        const sl = desc[si++];
        pts.push([sl.b, top(sl.b)], [sl.b, zs], [sl.a, zs], [sl.a, top(sl.a)]);
      }
      if (!inside(s)) pts.push(profile[k]);
    }
  }
  // Drop the closing duplicate and consecutive repeats.
  const out: [number, number][] = [];
  for (const p of pts) {
    const q = out[out.length - 1];
    if (!q || Math.abs(q[0] - p[0]) > 1e-9 || Math.abs(q[1] - p[1]) > 1e-9) out.push(p);
  }
  const first = out[0];
  const last = out[out.length - 1];
  if (out.length > 1 && Math.abs(first[0] - last[0]) < 1e-9 && Math.abs(first[1] - last[1]) < 1e-9) out.pop();
  return dropSpikes(out);
}

/**
 * Remove zero-width spikes from a closed outline: points where the edge doubles straight back
 * on itself. They appear where a slot runs off the end of a rib.
 */
function dropSpikes(pts: [number, number][]): [number, number][] {
  const out = [...pts];
  for (let changed = true; changed && out.length > 3; ) {
    changed = false;
    for (let i = 0; i < out.length && out.length > 3; i++) {
      const p = out[(i + out.length - 1) % out.length];
      const q = out[i];
      const r = out[(i + 1) % out.length];
      const ux = q[0] - p[0];
      const uy = q[1] - p[1];
      const vx = r[0] - q[0];
      const vy = r[1] - q[1];
      const same = Math.hypot(ux, uy) < 1e-9 || Math.hypot(vx, vy) < 1e-9;
      if (same || (Math.abs(ux * vy - uy * vx) < 1e-9 && ux * vx + uy * vy < 0)) {
        out.splice(i, 1);
        changed = true;
        i--;
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Nesting: rectangular blanks on plywood sheets.

export interface BlankPlacement<R = GridRib> {
  rib: R;
  sheet: number;
  /** Top-left of the blank on its sheet (sheet x along the width, y down from the top edge). */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface GridNest {
  /** Blank height per set: every blank in a set is ripped to the same height so slots can be gang-cut. */
  blankHeight: Record<RibSet, number>;
  placements: BlankPlacement[];
  sheets: number;
  /** Ribs that do not fit on a sheet at all. */
  overflow: GridRib[];
}

/** Allowance above a set's tallest rib, so the profile cut stays inside the blank. */
export const BLANK_ALLOWANCE = 3;

/**
 * Shelf-pack rectangular blanks onto sheets. Each group (one set of ribs) shares one blank
 * height, so its blanks go on shelves of their own: longest first, first shelf with room,
 * new shelves below the last one on the first sheet with space, kerf between everything.
 */
export function packBlanks<R extends { length: number }>(
  groups: { h: number; ribs: R[] }[],
  sheet: { width: number; height: number },
  kerf: number,
): { placements: BlankPlacement<R>[]; sheets: number; overflow: R[] } {
  const SW = Math.max(1, sheet.width);
  const SH = Math.max(1, sheet.height);
  const k = Math.max(0, kerf);
  const placements: BlankPlacement<R>[] = [];
  const overflow: R[] = [];
  const shelves: { sheet: number; y: number; h: number; x: number; group: number }[] = [];
  const bottoms: number[] = []; // next free y on each sheet (0 = empty)

  groups.forEach(({ h, ribs }, gi) => {
    const sorted = [...ribs].sort((p, q) => q.length - p.length);
    for (const rib of sorted) {
      const w = rib.length;
      if (w > SW || h > SH) {
        overflow.push(rib);
        continue;
      }
      let shelf = shelves.find((s) => s.group === gi && s.x + k + w <= SW);
      if (!shelf) {
        let si = bottoms.findIndex((b) => b + k + h <= SH);
        if (si < 0) {
          si = bottoms.length;
          bottoms.push(-k); // so the first shelf starts at y = 0
        }
        shelf = { sheet: si, y: bottoms[si] + k, h, x: -k, group: gi };
        bottoms[si] = shelf.y + h;
        shelves.push(shelf);
      }
      const x = shelf.x + k;
      placements.push({ rib, sheet: shelf.sheet, x, y: shelf.y, w, h });
      shelf.x = x + w;
    }
  });
  return { placements, sheets: bottoms.length, overflow };
}

/**
 * Rip every blank in a set to the same height and pack them onto sheets. The pieces of a rib
 * split by a shelf share one full-length blank, so its slots are gang-cut with the rest of the set.
 */
export function nestGrid(plan: GridPlan, g: GridDesign): GridNest {
  const tallest = (ribs: GridRib[]) => Math.max(0, ...ribs.map((r) => r.maxDepth));
  const blankHeight: Record<RibSet, number> = {
    rows: Math.ceil(tallest(plan.rows) + BLANK_ALLOWANCE),
    cols: Math.ceil(tallest(plan.cols) + BLANK_ALLOWANCE),
  };
  const blanks = (ribs: GridRib[]) => {
    const by = new Map<number, GridRib[]>();
    for (const r of ribs) by.set(r.index, [...(by.get(r.index) ?? []), r]);
    return [...by.values()].map((pieces) => {
      const from = Math.min(...pieces.map((p) => p.offset));
      return { pieces, from, length: Math.max(...pieces.map((p) => p.offset + p.length)) - from };
    });
  };
  const packed = packBlanks(
    [
      { h: blankHeight.rows, ribs: blanks(plan.rows) },
      { h: blankHeight.cols, ribs: blanks(plan.cols) },
    ],
    g.sheet,
    g.kerf,
  );
  return {
    blankHeight,
    placements: packed.placements.flatMap((p) => p.rib.pieces.map((rib) => ({ ...p, rib, x: p.x + rib.offset - p.rib.from, w: rib.length }))),
    sheets: packed.sheets,
    overflow: packed.overflow.flatMap((b) => b.pieces),
  };
}
