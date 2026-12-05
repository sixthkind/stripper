import type { GridDesign, Heightmap } from './types';
import { presetDisplacement } from './patterns/presets';
import { demoHeightmap, sampleHeightmap } from './patterns/heightmap';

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
}

export interface GridRib {
  set: RibSet;
  index: number;
  /** Global index: rows first, then cols (used for hover highlighting). */
  key: number;
  /** "H1", "V3", … */
  id: string;
  /** Centre position across the set: y for rows, x for cols. */
  pos: number;
  length: number;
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
  rows: GridRib[];
  cols: GridRib[];
  /** Relief depth h(x, y), mm. */
  depthAt: (x: number, y: number) => number;
  bounds: { min: [number, number, number]; max: [number, number, number] };
}

let demo: Heightmap | null = null;

/** The relief pattern as a field over the piece, 0..1. */
export function gridField(g: Pick<GridDesign, 'width' | 'height' | 'thickness' | 'pattern'>): (x: number, y: number) => number {
  const W = Math.max(1, g.width);
  const H = Math.max(1, g.height);
  const t = Math.max(0.1, g.thickness);
  const p = g.pattern;
  if (p.kind === 'heightmap') {
    const hm = p.heightmap ?? (demo ??= demoHeightmap());
    // The image spans the full width at its own proportions, centred vertically.
    const imgH = (W * hm.h) / Math.max(1, hm.w);
    return (x, y) => {
      const v = 0.5 + (y - H / 2) / imgH;
      const b = sampleHeightmap(hm, x / W, v);
      return clamp01(p.heightInvert ? 1 - b : b);
    };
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

export function buildGridPlan(g: GridDesign): GridPlan {
  const W = Math.max(1, g.width);
  const H = Math.max(1, g.height);
  const t = Math.max(0.1, g.thickness);
  const f = gridField(g);
  const depthAt = (x: number, y: number) => g.baseDepth + g.relief * f(x, y);
  const xs = ribPositions(W, g.cols);
  const ys = ribPositions(H, g.rows);
  const slotWidth = t + Math.max(0, g.clearance);
  const zs = g.slotHeight;
  const N = Math.max(16, Math.round(g.samples));
  const rowsFrom = g.frontSet === 'rows' ? 'back' : 'front';
  const colsFrom = g.frontSet === 'rows' ? 'front' : 'back';

  const make = (set: RibSet, index: number, key: number): GridRib => {
    const isRow = set === 'rows';
    const pos = isRow ? ys[index] : xs[index];
    const length = isRow ? W : H;
    const top = (s: number) => (isRow ? depthAt(s, pos) : depthAt(pos, s));
    const crossings = isRow ? xs : ys;
    const slotsFrom = isRow ? rowsFrom : colsFrom;
    const slots: GridSlot[] = crossings.map((at, j) => {
      const depth = top(at);
      return {
        at,
        a: at - slotWidth / 2,
        b: at + slotWidth / 2,
        z0: slotsFrom === 'back' ? 0 : zs,
        z1: slotsFrom === 'back' ? zs : depth,
        depth,
        crossing: `${isRow ? 'V' : 'H'}${j + 1}`,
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
      set,
      index,
      key,
      id: `${isRow ? 'H' : 'V'}${index + 1}`,
      pos,
      length,
      slotsFrom,
      slots,
      profile,
      outline: ribOutline(length, profile, slots, slotsFrom, zs, top),
      minDepth,
      maxDepth,
    };
  };

  const rows = ys.map((_, i) => make('rows', i, i));
  const cols = xs.map((_, j) => make('cols', j, ys.length + j));
  let zMax = 0;
  for (const r of [...rows, ...cols]) zMax = Math.max(zMax, r.maxDepth);
  return {
    width: W,
    height: H,
    thickness: t,
    slotWidth,
    slotHeight: zs,
    xs,
    ys,
    rows,
    cols,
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
    const inside = (s: number) => sorted.some((sl) => s > sl.a && s < sl.b);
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

/** Rip every blank in a set to the same height and pack them onto sheets. */
export function nestGrid(plan: GridPlan, g: GridDesign): GridNest {
  const tallest = (ribs: GridRib[]) => Math.max(0, ...ribs.map((r) => r.maxDepth));
  const blankHeight: Record<RibSet, number> = {
    rows: Math.ceil(tallest(plan.rows) + BLANK_ALLOWANCE),
    cols: Math.ceil(tallest(plan.cols) + BLANK_ALLOWANCE),
  };
  const packed = packBlanks(
    [
      { h: blankHeight.rows, ribs: plan.rows },
      { h: blankHeight.cols, ribs: plan.cols },
    ],
    g.sheet,
    g.kerf,
  );
  return { blankHeight, ...packed };
}
