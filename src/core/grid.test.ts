import { describe, expect, it } from 'vitest';
import { defaultDesign, defaultGrid } from './defaults';
import { buildGridPlan, nestGrid, ribPositions, type GridRib } from './grid';
import { validateGrid } from './gridValidate';
import { buildGridTemplate } from '../export/gridTemplate';
import { parseDesign } from '../export/project';
import { buildRibGeometry } from '../ui/GridArtwork3D';
import type { GridDesign } from './types';
import * as THREE from 'three';

const grid = (patch: Partial<GridDesign> = {}): GridDesign => ({ ...defaultGrid(), ...patch });

/** Signed shoelace area (positive = counter-clockwise). */
function area(pts: [number, number][]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    a += x0 * y1 - x1 * y0;
  }
  return a / 2;
}

/** Area under the front profile (trapezoids). */
function profileArea(r: GridRib): number {
  let a = 0;
  for (let k = 1; k < r.profile.length; k++) {
    const [s0, z0] = r.profile[k - 1];
    const [s1, z1] = r.profile[k];
    a += ((z0 + z1) / 2) * (s1 - s0);
  }
  return a;
}

describe('egg-crate grid', () => {
  it('spaces ribs evenly, half a spacing in from the edges', () => {
    expect(ribPositions(800, 4)).toEqual([100, 300, 500, 700]);
  });

  it('crossing ribs meet: same depth, and their slots fill the full depth between them', () => {
    for (const frontSet of ['rows', 'cols'] as const) {
      const p = buildGridPlan(grid({ frontSet }));
      for (const row of p.rows) {
        row.slots.forEach((sl, j) => {
          const col = p.cols[j];
          const other = col.slots[row.index];
          expect(other.crossing).toBe(row.id);
          expect(sl.crossing).toBe(col.id);
          expect(sl.depth).toBeCloseTo(other.depth, 9);
          // One slot runs 0..zs, the other zs..depth.
          const [lo, hi] = sl.z0 === 0 ? [sl, other] : [other, sl];
          expect(lo.z0).toBe(0);
          expect(lo.z1).toBeCloseTo(hi.z0, 9);
          expect(hi.z1).toBeCloseTo(sl.depth, 9);
        });
      }
      expect(p.rows[0].slotsFrom).toBe(frontSet === 'rows' ? 'back' : 'front');
      expect(p.cols[0].slotsFrom).toBe(frontSet === 'rows' ? 'front' : 'back');
    }
  });

  it('rib outlines are counter-clockwise and enclose the profile minus the slots', () => {
    const p = buildGridPlan(grid());
    for (const r of [...p.rows, ...p.cols]) {
      const slotArea = r.slots.reduce((a, sl) => a + (sl.b - sl.a) * (sl.z1 - sl.z0), 0);
      const a = area(r.outline);
      expect(a).toBeGreaterThan(0);
      expect(a).toBeCloseTo(profileArea(r) - slotArea, -2);
      expect(Math.min(...r.outline.map(([, z]) => z))).toBe(0);
    }
  });

  it('depth spans base to base + relief for an image pattern', () => {
    const g = grid({
      baseDepth: 30,
      relief: 50,
      pattern: { ...defaultGrid().pattern, kind: 'heightmap', heightmap: { w: 2, h: 1, data: [0, 1], name: 't' } },
    });
    const p = buildGridPlan(g);
    expect(p.depthAt(0, g.height / 2)).toBeCloseTo(30, 6);
    expect(p.depthAt(g.width, g.height / 2)).toBeCloseTo(80, 6);
  });

  it('nests blanks inside the sheets without overlaps, one height per set', () => {
    const g = grid({ sheet: { width: 1000, height: 400 } });
    const p = buildGridPlan(g);
    const n = nestGrid(p, g);
    expect(n.placements).toHaveLength(p.rows.length + p.cols.length);
    expect(n.sheets).toBeGreaterThan(1);
    for (const a of n.placements) {
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.y).toBeGreaterThanOrEqual(0);
      expect(a.x + a.w).toBeLessThanOrEqual(1000 + 1e-9);
      expect(a.y + a.h).toBeLessThanOrEqual(400 + 1e-9);
      expect(a.h).toBe(n.blankHeight[a.rib.set]);
      expect(a.h).toBeGreaterThan(a.rib.maxDepth);
      for (const b of n.placements) {
        if (a === b || a.sheet !== b.sheet) continue;
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(overlap).toBe(false);
      }
    }
  });

  it('reports ribs too long for the sheet', () => {
    const g = grid({ sheet: { width: 500, height: 1220 } });
    const p = buildGridPlan(g);
    const n = nestGrid(p, g);
    expect(n.overflow).toHaveLength(p.rows.length + p.cols.length);
    expect(validateGrid(g, p, n).some((i) => i.severity === 'error')).toBe(true);
  });

  it('the default grid passes every check', () => {
    const g = grid();
    const p = buildGridPlan(g);
    expect(validateGrid(g, p, nestGrid(p, g)).filter((i) => i.severity !== 'info')).toEqual([]);
  });

  it('flags a slot height above the shallowest crossing and overcrowded ribs', () => {
    const high = grid({ slotHeight: 60, baseDepth: 40, relief: 0 });
    const p1 = buildGridPlan(high);
    expect(validateGrid(high, p1, nestGrid(p1, high)).some((i) => i.severity === 'error' && /Slot height/.test(i.message))).toBe(true);
    const crowded = grid({ rows: 70, cols: 70 });
    const p2 = buildGridPlan(crowded);
    expect(validateGrid(crowded, p2, nestGrid(p2, crowded)).some((i) => /overlap/.test(i.message))).toBe(true);
  });

  it('template draws one closed red outline per rib', () => {
    const g = grid();
    const p = buildGridPlan(g);
    const t = buildGridTemplate(g, p, nestGrid(p, g), 'mm', { fills: false });
    const cuts = t.prims.filter((x) => x.k === 'poly' && x.cls === 'cut' && x.closed);
    expect(cuts).toHaveLength(p.rows.length + p.cols.length);
  });

  it('3D ribs sit where the plan says', () => {
    const p = buildGridPlan(grid());
    const t = p.thickness;
    const box = (r: GridRib) => {
      const geo = buildRibGeometry(r, t);
      geo.computeBoundingBox();
      return geo.boundingBox as THREE.Box3;
    };
    const row = box(p.rows[2]);
    expect(row.min.y).toBeCloseTo(p.rows[2].pos - t / 2, 3);
    expect(row.max.y).toBeCloseTo(p.rows[2].pos + t / 2, 3);
    expect(row.min.x).toBeCloseTo(0, 3);
    expect(row.max.x).toBeCloseTo(p.width, 3);
    expect(row.min.z).toBeCloseTo(0, 3);
    expect(row.max.z).toBeCloseTo(p.rows[2].maxDepth, 3);
    const col = box(p.cols[1]);
    expect(col.min.x).toBeCloseTo(p.cols[1].pos - t / 2, 3);
    expect(col.max.y).toBeCloseTo(p.height, 3);
  });

  it('older projects load with the default grid and strip mode', () => {
    const old = { ...defaultDesign() } as Partial<ReturnType<typeof defaultDesign>>;
    delete old.grid;
    delete old.mode;
    const d = parseDesign(JSON.stringify({ app: 'stripart', version: 1, design: old }));
    expect(d.mode).toBe('strips');
    expect(d.grid).toEqual(defaultGrid());
  });
});
