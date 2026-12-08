import { paintAt, sideColours, variesAlongStrip } from './paint';
import type { GridPlan, RibSet } from './grid';
import type { Paint } from './types';

/**
 * Paint colour for a rib, or null for natural wood. `index` counts along the rib's own set
 * (a gradient "across" is one shade per rib); `v` is how far up the piece the point is
 * (0 = bottom, 1 = top), used by gradients along and diagonal. Scheme "bySet" gives each set
 * one colour. Pass `side` (0 or 1) for a broad face when the two faces are painted separately.
 */
export function ribPaintAt(
  p: Paint,
  set: RibSet,
  index: number,
  counts: Record<RibSet, number>,
  v: number,
  side?: number,
): string | null {
  if (p.mode === 'natural') return null;
  if (p.mode === 'bySet') {
    const sides = side !== undefined ? sideColours(p) : null;
    if (sides) return sides[Math.abs(Math.round(side ?? 0)) % 2];
    const c = p.colors.length ? p.colors : ['#ffffff'];
    return set === 'rows' ? c[0] : c[1] ?? c[0];
  }
  return paintAt(p, index, counts[set], v, side);
}

export interface RibColour {
  color: string;
  /** Rib ids, in plan order. */
  ribs: string[];
}

/** Which ribs get which colour, for painting in batches; null when colour changes along the ribs. */
export function ribSchedule(p: Paint, plan: Pick<GridPlan, 'rows' | 'cols'>): RibColour[] | null {
  if (p.mode === 'natural' || variesAlongStrip(p)) return null;
  const counts = { rows: plan.rows.length, cols: plan.cols.length };
  const map = new Map<string, string[]>();
  for (const rib of [...plan.rows, ...plan.cols]) {
    const c = ribPaintAt(p, rib.set, rib.index, counts, 0.5);
    if (!c) continue;
    if (!map.has(c)) map.set(c, []);
    (map.get(c) as string[]).push(rib.id);
  }
  return [...map].map(([color, ribs]) => ({ color, ribs }));
}

/** Does paint cover the cut edges / the broad faces of the ribs? */
export function ribPaintedSurfaces(p: Paint): { edges: boolean; faces: boolean } {
  const on = p.mode !== 'natural';
  return { edges: on && p.target !== 'sides', faces: on && p.target !== 'front' };
}
