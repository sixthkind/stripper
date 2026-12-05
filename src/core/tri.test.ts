import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { defaultDesign, defaultTri } from './defaults';
import { buildTriPlan, nestTri, SLOT_FACTOR, TRI_SETS, type TriRib, type TriSlot } from './tri';
import { validateTri } from './triValidate';
import { buildTriTemplate } from '../export/triTemplate';
import { parseDesign } from '../export/project';
import { buildTriRibGeometry } from '../ui/TriArtwork3D';
import type { TriDesign } from './types';

const tri = (patch: Partial<TriDesign> = {}): TriDesign => ({ ...defaultTri(), ...patch });

function area(pts: [number, number][]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    a += x0 * y1 - x1 * y0;
  }
  return a / 2;
}

/** The z range where a rib keeps material at one of its slots. */
function solid(sl: TriSlot): [number, number] {
  return [sl.back ?? 0, sl.front ?? sl.depth];
}

const VARIANTS: Partial<TriDesign>[] = [
  {},
  { orientation: 'vertical' },
  { frontSet: 'b' },
  { frontSet: 'c', orientation: 'vertical', pitch: 95, width: 700, height: 1000 },
];

describe('tri-grid', () => {
  it('three ribs cross at every inner joint, and their solid bands stack without overlap', () => {
    for (const v of VARIANTS) {
      const p = buildTriPlan(tri(v));
      const byId = new Map(p.ribs.map((r) => [r.id, r]));
      let threeWay = 0;
      for (const rib of p.ribs) {
        for (const sl of rib.slots) {
          if (sl.crossing.length === 2) threeWay++;
          const here: [number, number][] = [solid(sl)];
          for (const id of sl.crossing) {
            const other = byId.get(id)!;
            const os = other.slots.find((o) => Math.hypot(o.x - sl.x, o.y - sl.y) < 1e-6);
            expect(os, `${id} has a slot where it crosses ${rib.id}`).toBeDefined();
            expect(os!.crossing).toContain(rib.id);
            expect(os!.depth).toBeCloseTo(sl.depth, 6);
            here.push(solid(os!));
          }
          here.sort((a, b) => a[0] - b[0]);
          for (let k = 1; k < here.length; k++) expect(here[k][0]).toBeGreaterThanOrEqual(here[k - 1][1] - 1e-9);
        }
      }
      expect(threeWay).toBeGreaterThan(0);
    }
  });

  it('every rib has slots at overhang + k·pitch and ends inside the piece', () => {
    const g = tri();
    const p = buildTriPlan(g);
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
      const p = buildTriPlan(tri(v));
      const t = p.thickness;
      for (let m = 0; m < p.ribs.length; m++) {
        for (let n = m + 1; n < p.ribs.length; n++) {
          const A = p.ribs[m];
          const B = p.ribs[n];
          if (A.set === B.set) continue;
          // Solve A.start + s·A.dir = B.start + r·B.dir.
          const det = A.dir[0] * -B.dir[1] - A.dir[1] * -B.dir[0];
          const dx = B.start[0] - A.start[0];
          const dy = B.start[1] - A.start[1];
          const s = (dx * -B.dir[1] - dy * -B.dir[0]) / det;
          const r = (A.dir[0] * dy - A.dir[1] * dx) / det;
          // Physical overlap reaches about a thickness past the centreline ends.
          if (s < -t || s > A.length + t || r < -t || r > B.length + t) continue;
          const sa = A.slots.find((sl) => Math.abs(sl.at - s) < 1e-6);
          const sb = B.slots.find((sl) => Math.abs(sl.at - r) < 1e-6);
          expect(sa && sb, `${A.id} meets ${B.id} away from a joint`).toBeTruthy();
          expect(sa!.crossing).toContain(B.id);
        }
      }
    }
  });

  it('assembles from the front: back set has no back notches, front set no front notches', () => {
    const p = buildTriPlan(tri());
    for (const rib of p.ribs) {
      for (const sl of rib.slots) {
        if (rib.layer === 'back') expect(sl.back).toBeNull();
        if (rib.layer === 'front') expect(sl.front).toBeNull();
        if (rib.layer === 'middle') expect(sl.back !== null && sl.front !== null).toBe(true);
      }
    }
    expect(new Set(TRI_SETS.map((s) => p.layers[s]))).toEqual(new Set(['back', 'middle', 'front']));
  });

  it('outlines are counter-clockwise with the notches removed', () => {
    const p = buildTriPlan(tri());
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
    const g = tri();
    const p = buildTriPlan(g);
    const issues = validateTri(g, p, nestTri(p, g));
    expect(issues.filter((i) => i.severity !== 'info')).toEqual([]);

    const errs = (patch: Partial<TriDesign>) => {
      const gg = tri(patch);
      const pp = buildTriPlan(gg);
      return validateTri(gg, pp, nestTri(pp, gg)).filter((i) => i.severity === 'error').map((i) => i.message);
    };
    expect(errs({ band2: 200 }).join(' ')).toMatch(/above the front/);
    expect(errs({ band1: 30, band2: 20 }).join(' ')).toMatch(/bands must rise/);
    expect(errs({ overhang: 110 }).join(' ')).toMatch(/runs into the next joint/);
    expect(errs({ pitch: 20, overhang: 15 }).join(' ')).toMatch(/overlap/);
    expect(errs({ width: 150, height: 150 }).join(' ')).toMatch(/No joints fit/);
  });

  it('nests blanks without overlaps, one height per set', () => {
    const g = tri({ sheet: { width: 1220, height: 400 } });
    const p = buildTriPlan(g);
    const n = nestTri(p, g);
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
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(overlap).toBe(false);
      }
    }
  });

  it('template draws one closed cut outline per rib, with ASCII-only text', () => {
    const g = tri();
    const p = buildTriPlan(g);
    const t = buildTriTemplate(g, p, nestTri(p, g), 'mm', { fills: false });
    expect(t.prims.filter((x) => x.k === 'poly' && x.cls === 'cut' && x.closed).length).toBe(p.ribs.length);
    for (const x of t.prims) if (x.k === 'text') expect(x.text).toMatch(/^[\x20-\x7e]*$/);
  });

  it('3D ribs sit on their lines, from the wall to their front edge', () => {
    const p = buildTriPlan(tri());
    for (const rib of [p.bySet.a[0], p.bySet.b[1], p.bySet.c[2]] as TriRib[]) {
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

  it('old projects load with the default tri-grid', () => {
    const old = { ...defaultDesign() } as Record<string, unknown>;
    delete old.tri;
    const d = parseDesign(JSON.stringify({ design: old }));
    expect(d.tri).toEqual(defaultTri());
    const saved = parseDesign(JSON.stringify({ design: { ...defaultDesign(), mode: 'tri', tri: { pitch: 90 } } }));
    expect(saved.mode).toBe('tri');
    expect(saved.tri.pitch).toBe(90);
    expect(saved.tri.sheet).toEqual(defaultTri().sheet);
  });
});
