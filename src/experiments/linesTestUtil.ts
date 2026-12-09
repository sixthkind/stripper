import { expect } from 'vitest';
import type { LineRib, LinesPlan } from './lines';
export { minWeb } from './lines';

/** The footprint of a rib on the wall: a rectangle `length` × thickness around its line. */
function footprint(r: LineRib, t: number): [number, number][] {
  const [dx, dy] = r.dir;
  const n: [number, number] = [-dy, dx];
  const h = t / 2;
  const e: [number, number] = [r.start[0] + dx * r.length, r.start[1] + dy * r.length];
  return [
    [r.start[0] + n[0] * h, r.start[1] + n[1] * h],
    [e[0] + n[0] * h, e[1] + n[1] * h],
    [e[0] - n[0] * h, e[1] - n[1] * h],
    [r.start[0] - n[0] * h, r.start[1] - n[1] * h],
  ];
}

/** Overlap depth of two convex polygons (separating axis test); <= 0 when apart. */
function overlap(a: [number, number][], b: [number, number][]): number {
  let least = Infinity;
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      const q = poly[(i + 1) % poly.length];
      const ax: [number, number] = [-(q[1] - p[1]), q[0] - p[0]];
      const len = Math.hypot(ax[0], ax[1]);
      const proj = (pts: [number, number][]) => pts.map((v) => (v[0] * ax[0] + v[1] * ax[1]) / len);
      const pa = proj(a);
      const pb = proj(b);
      least = Math.min(least, Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb)));
    }
  }
  return least;
}

/**
 * What every line plan must satisfy to be buildable as drawn:
 * - each joint is a half-lap between exactly two ribs: both have a slot there, at the same
 *   depth and width, one cut from the back and one from the front, at the slot height;
 * - the rib cut from the back goes in later (assembly order);
 * - every slot is inside its rib;
 * - ribs without a joint don't touch (their footprints are apart).
 */
export function expectBuildable(plan: LinesPlan, opts: { allowClash?: boolean } = {}) {
  const byId = new Map(plan.ribs.map((r) => [r.id, r]));
  const joints = new Set<string>();
  for (const rib of plan.ribs) {
    for (const sl of rib.slots) {
      expect(sl.crossing.length).toBe(1);
      const other = byId.get(sl.crossing[0])!;
      const os = other.slots.find((o) => o.crossing[0] === rib.id);
      expect(os, `${other.id} has a slot for ${rib.id}`).toBeDefined();
      expect(Math.hypot(os!.x - sl.x, os!.y - sl.y)).toBeLessThan(1e-6);
      expect(os!.depth).toBeCloseTo(sl.depth, 6);
      expect(os!.width).toBeCloseTo(sl.width, 9);
      expect(sl.back === null).not.toBe(os!.back === null);
      const fromBack = sl.back !== null ? rib : other;
      const fromFront = sl.back !== null ? other : rib;
      expect(fromBack.step, `${fromBack.id} goes in after ${fromFront.id}`).toBeGreaterThan(fromFront.step);
      expect(sl.back ?? sl.front).toBe(plan.slotHeight);
      expect(sl.a).toBeGreaterThan(0);
      expect(sl.b).toBeLessThan(rib.length);
      joints.add([rib.id, other.id].sort().join('|'));
    }
  }
  expect(joints.size).toBe(plan.joints);
  if (opts.allowClash) return;
  const t = plan.thickness;
  const fp = plan.ribs.map((r) => footprint(r, t));
  for (let i = 0; i < plan.ribs.length; i++) {
    for (let j = i + 1; j < plan.ribs.length; j++) {
      if (joints.has([plan.ribs[i].id, plan.ribs[j].id].sort().join('|'))) continue;
      expect(overlap(fp[i], fp[j]), `${plan.ribs[i].id} and ${plan.ribs[j].id} touch without a joint`).toBeLessThan(0.01);
    }
  }
}

/** Every rib ends inside the piece (its centreline; the thickness may reach t/2 further). */
export function expectInside(plan: LinesPlan) {
  for (const r of plan.ribs) {
    for (const s of [0, r.length]) {
      const x = r.start[0] + r.dir[0] * s;
      const y = r.start[1] + r.dir[1] * s;
      expect(x).toBeGreaterThan(-1e-6);
      expect(y).toBeGreaterThan(-1e-6);
      expect(x).toBeLessThan(plan.width + 1e-6);
      expect(y).toBeLessThan(plan.height + 1e-6);
    }
  }
}

/** Template text must survive jsPDF's Latin-1 Helvetica. */
export function expectAscii(texts: string[]) {
  for (const s of texts) expect(s, s).toMatch(/^[\x20-\x7e]*$/);
}
