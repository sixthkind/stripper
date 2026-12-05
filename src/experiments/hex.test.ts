import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { defaultDesign, defaultHex } from '../core/defaults';
import { buildHexPlan, middleTypes, nestHex } from './hex';
import { validateHex } from './hexValidate';
import { SLOT_FACTOR, TRI_SETS, type LatticeRib } from './lattice';
import { buildHexTemplate } from './hexTemplate';
import { parseDesign } from '../export/project';
import { buildTriRibGeometry } from './TriArtwork3D';
import type { HexDesign } from '../core/types';

const hex = (patch: Partial<HexDesign> = {}): HexDesign => ({ ...defaultHex(), ...patch });

function area(pts: [number, number][]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    a += x0 * y1 - x1 * y0;
  }
  return a / 2;
}

const VARIANTS: Partial<HexDesign>[] = [
  {},
  { orientation: 'vertical' },
  { frontSet: 'b' },
  { frontSet: 'c', orientation: 'vertical', pitch: 70, width: 700, height: 1000 },
];

/** Where two rib centrelines cross: distances along each, or null when parallel. */
function crossAt(A: LatticeRib, B: LatticeRib): { s: number; r: number } | null {
  const det = A.dir[0] * -B.dir[1] - A.dir[1] * -B.dir[0];
  if (Math.abs(det) < 1e-9) return null;
  const dx = B.start[0] - A.start[0];
  const dy = B.start[1] - A.start[1];
  return { s: (dx * -B.dir[1] - dy * -B.dir[0]) / det, r: (A.dir[0] * dy - A.dir[1] * dx) / det };
}

describe('hex grid', () => {
  it('exactly two ribs meet at every joint, and their half-laps fit', () => {
    for (const v of VARIANTS) {
      const g = hex(v);
      const p = buildHexPlan(g);
      const byId = new Map(p.ribs.map((r) => [r.id, r]));
      for (const rib of p.ribs) {
        for (const sl of rib.slots) {
          expect(sl.crossing.length, `${rib.id} joint`).toBe(1);
          const other = byId.get(sl.crossing[0])!;
          const os = other.slots.find((o) => Math.hypot(o.x - sl.x, o.y - sl.y) < 1e-6);
          expect(os, `${other.id} has a slot where it crosses ${rib.id}`).toBeDefined();
          expect(os!.crossing).toEqual([rib.id]);
          expect(os!.depth).toBeCloseTo(sl.depth, 6);
          // One rib is cut from the back, the other from the front, at the same height.
          const mine = sl.back !== null ? sl.back : sl.front;
          const theirs = os!.back !== null ? os!.back : os!.front;
          expect(mine).toBe(g.slotHeight);
          expect(theirs).toBe(g.slotHeight);
          expect(sl.back === null).not.toBe(os!.back === null);
        }
      }
      // No lattice point carries three ribs.
      const counts = new Map<string, number>();
      for (const rib of p.ribs) {
        for (const sl of rib.slots) {
          const k = `${sl.x.toFixed(3)},${sl.y.toFixed(3)}`;
          counts.set(k, (counts.get(k) ?? 0) + 1);
        }
      }
      for (const n of counts.values()) expect(n).toBe(2);
    }
  });

  it('the further forward layer is slotted from the back, so the sets drop in back to front', () => {
    for (const v of VARIANTS) {
      const p = buildHexPlan(hex(v));
      for (const rib of p.ribs) {
        for (const sl of rib.slots) {
          if (rib.layer === 'back') expect(sl.back).toBeNull();
          if (rib.layer === 'front') expect(sl.front).toBeNull();
        }
      }
      const mid = p.ribs.filter((r) => r.layer === 'middle');
      expect(mid.some((r) => r.slots.some((s) => s.back !== null))).toBe(true);
      expect(mid.some((r) => r.slots.some((s) => s.front !== null))).toBe(true);
      expect(new Set(TRI_SETS.map((s) => p.layers[s]))).toEqual(new Set(['back', 'middle', 'front']));
    }
  });

  it('hexagon centres are open: the nearest rib is a hexagon apothem away', () => {
    for (const v of VARIANTS) {
      const g = hex(v);
      const p = buildHexPlan(g);
      const c = [g.width / 2, g.height / 2];
      let nearest = Infinity;
      for (const rib of p.ribs) {
        const d = Math.abs(rib.dir[0] * (c[1] - rib.start[1]) - rib.dir[1] * (c[0] - rib.start[0]));
        nearest = Math.min(nearest, d);
      }
      expect(nearest).toBeCloseTo((Math.sqrt(3) / 2) * g.pitch, 6);
    }
  });

  it('every rib has slots at overhang + k·pitch and ends inside the piece', () => {
    const g = hex();
    const p = buildHexPlan(g);
    expect(p.slotWidth).toBeCloseTo(SLOT_FACTOR * g.thickness + g.clearance, 9);
    for (const rib of p.ribs) {
      rib.slots.forEach((sl, k) => expect(sl.at).toBeCloseTo(g.overhang + k * g.pitch, 9));
      expect(rib.length).toBeCloseTo(2 * g.overhang + (rib.slots.length - 1) * g.pitch, 9);
      expect(rib.slots.length).toBeGreaterThanOrEqual(2);
      for (const s of [0, rib.length]) {
        const x = rib.start[0] + s * rib.dir[0];
        const y = rib.start[1] + s * rib.dir[1];
        expect(x).toBeGreaterThanOrEqual(-1e-6);
        expect(x).toBeLessThanOrEqual(g.width + 1e-6);
        expect(y).toBeGreaterThanOrEqual(-1e-6);
        expect(y).toBeLessThanOrEqual(g.height + 1e-6);
      }
    }
  });

  it('ribs only meet where both are slotted', () => {
    for (const v of VARIANTS) {
      const p = buildHexPlan(hex(v));
      const t = p.thickness;
      for (let m = 0; m < p.ribs.length; m++) {
        for (let n = m + 1; n < p.ribs.length; n++) {
          const A = p.ribs[m];
          const B = p.ribs[n];
          if (A.set === B.set) continue;
          const x = crossAt(A, B)!;
          if (x.s < -t || x.s > A.length + t || x.r < -t || x.r > B.length + t) continue;
          const sa = A.slots.find((sl) => Math.abs(sl.at - x.s) < 1e-6);
          const sb = B.slots.find((sl) => Math.abs(sl.at - x.r) < 1e-6);
          expect(sa && sb, `${A.id} meets ${B.id} away from a joint`).toBeTruthy();
          expect(sa!.crossing).toEqual([B.id]);
        }
      }
    }
  });

  it('outlines are counter-clockwise with the notches removed', () => {
    const p = buildHexPlan(hex());
    for (const rib of p.ribs) {
      let expected = 0;
      for (let k = 1; k < rib.profile.length; k++) {
        const [s0, z0] = rib.profile[k - 1];
        const [s1, z1] = rib.profile[k];
        expected += ((z0 + z1) / 2) * (s1 - s0);
      }
      for (const sl of rib.slots) {
        if (sl.back !== null) expected -= (sl.b - sl.a) * sl.back;
        if (sl.front !== null) expected -= (sl.b - sl.a) * (sl.depth - sl.front);
      }
      const a = area(rib.outline);
      expect(a).toBeGreaterThan(0);
      expect(Math.abs(a - expected) / expected).toBeLessThan(0.01);
    }
  });

  it('the default design passes every check, and bad joints are errors', () => {
    const g = hex();
    const p = buildHexPlan(g);
    expect(validateHex(g, p, nestHex(p, g)).filter((i) => i.severity !== 'info')).toEqual([]);

    const errs = (patch: Partial<HexDesign>) => {
      const gg = hex(patch);
      const pp = buildHexPlan(gg);
      return validateHex(gg, pp, nestHex(pp, gg)).filter((i) => i.severity === 'error').map((i) => i.message);
    };
    expect(errs({ slotHeight: 0 }).join(' ')).toMatch(/above 0/);
    expect(errs({ slotHeight: 200 }).join(' ')).toMatch(/above the front/);
    expect(errs({ overhang: 80 }).join(' ')).toMatch(/runs into the next joint/);
    expect(errs({ pitch: 20, overhang: 15 }).join(' ')).toMatch(/overlap/);
    expect(errs({ width: 120, height: 120 }).join(' ')).toMatch(/No joints fit/);
  });

  it('nests blanks without overlaps, one height per set', () => {
    const g = hex({ sheet: { width: 1220, height: 400 } });
    const p = buildHexPlan(g);
    const n = nestHex(p, g);
    expect(n.overflow).toEqual([]);
    expect(n.placements.length).toBe(p.ribs.length);
    for (const pl of n.placements) {
      expect(pl.h).toBe(n.blankHeight[pl.rib.set]);
      expect(pl.x + pl.w).toBeLessThanOrEqual(g.sheet.width + 1e-9);
      expect(pl.y + pl.h).toBeLessThanOrEqual(g.sheet.height + 1e-9);
    }
    for (let i = 0; i < n.placements.length; i++) {
      for (let j = i + 1; j < n.placements.length; j++) {
        const a = n.placements[i];
        const b = n.placements[j];
        if (a.sheet !== b.sheet) continue;
        expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false);
      }
    }
  });

  it('middle ribs split into two slotting types that cover every middle rib once', () => {
    for (const v of VARIANTS) {
      const p = buildHexPlan(hex(v));
      const { middle, type1, type2 } = middleTypes(p);
      expect(type1.length + type2.length).toBe(middle.length);
      // Which types occur depends on the layout; the template lists an empty type as "-".
      expect(type1.length + type2.length).toBeGreaterThan(0);
      // Within a type every rib alternates the same way, so a stack of them can be gang-cut.
      for (const [list, firstBack] of [[type1, true], [type2, false]] as const) {
        for (const rib of list) {
          rib.slots.forEach((sl, k) => expect(sl.back !== null).toBe(k % 2 === 0 ? firstBack : !firstBack));
        }
      }
    }
  });

  it('template draws one closed cut outline per rib, with ASCII-only text', () => {
    const g = hex();
    const p = buildHexPlan(g);
    const t = buildHexTemplate(g, p, nestHex(p, g), 'mm', { fills: false });
    expect(t.prims.filter((x) => x.k === 'poly' && x.cls === 'cut' && x.closed).length).toBe(p.ribs.length);
    for (const x of t.prims) if (x.k === 'text') expect(x.text).toMatch(/^[\x20-\x7e]*$/);
    const notes = t.prims.filter((x) => x.k === 'text').map((x) => (x.k === 'text' ? x.text : '')).join('\n');
    expect(notes).toMatch(/type 1/);
    expect(notes).toMatch(/type 2/);
  });

  it('3D ribs sit on their lines, from the wall to their front edge', () => {
    const p = buildHexPlan(hex());
    for (const rib of [p.bySet.a[0], p.bySet.b[2], p.bySet.c[3]]) {
      const geo = buildTriRibGeometry(rib, p.thickness);
      geo.computeBoundingBox();
      const bb = geo.boundingBox!;
      const mid = [rib.start[0] + (rib.length / 2) * rib.dir[0], rib.start[1] + (rib.length / 2) * rib.dir[1]];
      const c = bb.getCenter(new THREE.Vector3());
      expect(c.x).toBeCloseTo(mid[0], 3);
      expect(c.y).toBeCloseTo(mid[1], 3);
      expect(bb.min.z).toBeCloseTo(0, 3);
      expect(bb.max.z).toBeCloseTo(Math.max(...rib.outline.map(([, z]) => z)), 3);
      geo.dispose();
    }
  });

  it('old projects load with the default hex design', () => {
    const old = { ...defaultDesign() } as Record<string, unknown>;
    delete old.hex;
    expect(parseDesign(JSON.stringify({ design: old })).hex).toEqual(defaultHex());
    const saved = parseDesign(JSON.stringify({ design: { ...defaultDesign(), mode: 'hex', hex: { pitch: 90 } } }));
    expect(saved.mode).toBe('hex');
    expect(saved.hex.pitch).toBe(90);
    expect(saved.hex.sheet).toEqual(defaultHex().sheet);
  });
});
