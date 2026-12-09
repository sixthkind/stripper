import type { SlatsDesign } from '../core/types';
import { gridField } from '../core/grid';

/**
 * Angled slats.
 *
 * Workshop process: rip identical slats and crosscut them to length. Drill a dowel hole in
 * the middle of each end (a dowelling jig). Two rails, one at the top and one at the bottom,
 * stand out from the wall; drill them at the pivot spacing from the 1:1 rail template. Glue
 * the dowels into the slats, spray-mount the template on the bottom rail's top face, drop the
 * slats in, fit the top rail, then turn each slat until its foot lies on its printed line and
 * fix it (a dot of glue on the dowel, or a brad up through the rail).
 *
 * A full-height slat has one angle, so the pattern is averaged down each slat's column and
 * the picture changes only across the piece.
 *
 * Plan view: x across, z out from the wall. A slat at angle θ has its right edge turned
 * forward by θ (0 = flat to the wall).
 */

export interface Slat {
  key: number;
  /** "S1", "S2", … from the left. */
  id: string;
  /** Pivot position across the piece, mm. */
  x: number;
  /** Degrees; positive turns the right edge forward. */
  angle: number;
  /** The pattern averaged down the slat (0..1). */
  value: number;
}

export interface SlatsPlan {
  width: number;
  height: number;
  thickness: number;
  slatWidth: number;
  slatLength: number;
  pitch: number;
  railDepth: number;
  slats: Slat[];
  /** Neighbouring slats that touch at their angles, and slats that hit the wall. */
  collisions: [Slat, Slat][];
  hitsWall: Slat[];
  bounds: { min: [number, number, number]; max: [number, number, number] };
}

/** Clearance kept between neighbouring slats and from the wall, mm. */
export const SLAT_GAP = 1;

/** A slat's footprint in plan (x, z): corners of the w × t rectangle around its pivot. */
export function slatFootprint(x: number, z: number, angleDeg: number, w: number, t: number): [number, number][] {
  const a = (angleDeg * Math.PI) / 180;
  const u: [number, number] = [Math.cos(a), Math.sin(a)];
  const v: [number, number] = [-Math.sin(a), Math.cos(a)];
  return [
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ].map(([p, q]) => [x + (p * w * u[0]) / 2 + (q * t * v[0]) / 2, z + (p * w * u[1]) / 2 + (q * t * v[1]) / 2] as [number, number]);
}

/** Separation of two convex polygons along their best separating axis (< 0 when they overlap). */
function separation(a: [number, number][], b: [number, number][]): number {
  let best = -Infinity;
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      const q = poly[(i + 1) % poly.length];
      const n: [number, number] = [-(q[1] - p[1]), q[0] - p[0]];
      const len = Math.hypot(n[0], n[1]);
      const pa = a.map((v) => (v[0] * n[0] + v[1] * n[1]) / len);
      const pb = b.map((v) => (v[0] * n[0] + v[1] * n[1]) / len);
      best = Math.max(best, Math.max(Math.min(...pb) - Math.max(...pa), Math.min(...pa) - Math.max(...pb)));
    }
  }
  return best;
}

/** Slat angle from the pattern: relief follows the surface slope, shade turns toward the light. */
export function slatAngle(g: Pick<SlatsDesign, 'mapping' | 'maxAngle' | 'light' | 'relief'>, value: number, slope: number): number {
  const max = Math.max(0, Math.min(85, g.maxAngle));
  if (g.mapping === 'relief') {
    const a = (Math.atan(slope) * 180) / Math.PI;
    return Math.max(-max, Math.min(max, a));
  }
  // Brightness of a face turned θ, lit from the left φ round from straight on, is cos(θ − φ).
  // Over θ in [−max, min(φ, max)] it rises steadily, so brightness picks one angle.
  const phi = Math.max(0, Math.min(85, g.light));
  const lo = -max;
  const hi = Math.min(phi, max);
  const rad = Math.PI / 180;
  const bLo = Math.cos((lo - phi) * rad);
  const bHi = Math.cos((hi - phi) * rad);
  const b = bLo + Math.max(0, Math.min(1, value)) * (bHi - bLo);
  return phi - Math.acos(Math.max(-1, Math.min(1, b))) / rad;
}

export function buildSlatsPlan(g: SlatsDesign): SlatsPlan {
  const W = Math.max(1, g.width);
  const H = Math.max(1, g.height);
  const t = Math.max(0.5, g.thickness);
  const w = Math.max(1, g.slatWidth);
  const pitch = Math.max(1, g.pitch);
  const D = Math.max(1, g.railDepth);
  const f = gridField({ ...g, thickness: t });
  const column = (x: number) => {
    const xc = Math.max(0, Math.min(W, x));
    let s = 0;
    const N = 24;
    for (let k = 0; k < N; k++) s += f(xc, t + ((k + 0.5) * (H - 2 * t)) / N);
    return s / N;
  };
  const n = Math.max(0, Math.floor((W - w) / pitch) + 1);
  const x0 = (W - (n - 1) * pitch) / 2;
  const h = pitch / 2;
  const slats: Slat[] = [];
  for (let i = 0; i < n; i++) {
    const x = x0 + i * pitch;
    const value = column(x);
    const slope = (Math.max(0, g.relief) * (column(x + h) - column(x - h))) / (2 * h);
    slats.push({ key: i, id: `S${i + 1}`, x, angle: slatAngle(g, value, slope), value });
  }
  const z = D / 2;
  const collisions: [Slat, Slat][] = [];
  for (let i = 1; i < slats.length; i++) {
    const a = slatFootprint(slats[i - 1].x, z, slats[i - 1].angle, w, t);
    const b = slatFootprint(slats[i].x, z, slats[i].angle, w, t);
    if (separation(a, b) < SLAT_GAP) collisions.push([slats[i - 1], slats[i]]);
  }
  const hitsWall = slats.filter((s) => Math.min(...slatFootprint(s.x, z, s.angle, w, t).map((p) => p[1])) < SLAT_GAP);
  return {
    width: W,
    height: H,
    thickness: t,
    slatWidth: w,
    // A millimetre of play at each end so the slats turn without rubbing the rails.
    slatLength: Math.max(0, H - 2 * t - 2),
    pitch,
    railDepth: D,
    slats,
    collisions,
    hitsWall,
    bounds: { min: [0, 0, 0], max: [W, H, Math.max(D, ...slats.map((s) => Math.max(...slatFootprint(s.x, z, s.angle, w, t).map((p) => p[1]))))] },
  };
}
