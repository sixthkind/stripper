import { describe, expect, it } from 'vitest';
import { defaultDesign, defaultGrid } from './defaults';
import { buildGridPlan, nestGrid, type GridPlan, type GridRib } from './grid';
import { validateGrid } from './gridValidate';
import { buildGridTemplate } from '../export/gridTemplate';
import { parseDesign, serializeDesign } from '../export/project';
import { buildRibGeometry } from '../ui/GridArtwork3D';
import type { GridDesign, GridShelf } from './types';

const shelf = (patch: Partial<GridShelf> = {}): GridShelf => ({ col: 2, row: 2, w: 3, h: 2, flat: true, depth: 150, ...patch });
const grid = (patch: Partial<GridDesign> = {}): GridDesign => ({ ...defaultGrid(), ...patch });

function area(pts: [number, number][]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    a += x0 * y1 - x1 * y0;
  }
  return a / 2;
}

const all = (p: GridPlan) => [...p.rows, ...p.cols];
/** Piece position of a slot centre. */
const where = (r: GridRib, at: number): [number, number] => [r.origin[0] + r.dir[0] * at, r.origin[1] + r.dir[1] * at];

describe('grid shelves', () => {
  // Default 9 × 9 grid; cells 2..4 across and 2..3 up: walls V3 and V6, floor H3, top H5.
  const g = grid({ shelves: [shelf()] });
  const plan = buildGridPlan(g);

  it('splits the ribs crossing the opening and keeps the others whole', () => {
    expect(plan.openings).toHaveLength(1);
    const ids = all(plan).map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining(['H4a', 'H4b', 'V4a', 'V4b', 'V5a', 'V5b', 'H3', 'H5', 'V3', 'V6']));
    expect(ids).not.toContain('H4');
    expect(plan.rows.filter((r) => r.line === 'H4')).toHaveLength(2);
  });

  it('ends cut ribs flush with the outer face of the wall rib, in a half-lap tongue', () => {
    const half = plan.slotWidth / 2;
    const [a, b] = plan.rows.filter((r) => r.line === 'H4');
    expect(a.offset + a.length).toBeCloseTo(plan.xs[2] + half, 6);
    expect(b.offset).toBeCloseTo(plan.xs[5] - half, 6);
    const endSlot = a.slots[a.slots.length - 1];
    expect(endSlot.atEnd).toBe(true);
    expect(endSlot.b).toBeCloseTo(a.length, 6);
    // The outline is a clean polygon reaching the end, with no zero-width spike there.
    expect(Math.max(...a.outline.map(([s]) => s))).toBeCloseTo(a.length, 6);
    expect(area(a.outline)).toBeGreaterThan(0);
    const atEnd = a.outline.filter(([s]) => Math.abs(s - a.length) < 1e-6).map(([, z]) => z);
    expect(atEnd).toHaveLength(2);
  });

  it('draws clean outlines for pieces slotted from the back and from the front', () => {
    for (const frontSet of ['rows', 'cols'] as const) {
      const p = buildGridPlan(grid({ frontSet, shelves: [shelf()] }));
      for (const r of all(p)) {
        const o = r.outline;
        expect(area(o), r.id).toBeGreaterThan(0);
        for (let i = 0; i < o.length; i++) {
          const [px, py] = o[(i + o.length - 1) % o.length];
          const [qx, qy] = o[i];
          const [rx, ry] = o[(i + 1) % o.length];
          const cross = (qx - px) * (ry - qy) - (qy - py) * (rx - qx);
          const dot = (qx - px) * (rx - qx) + (qy - py) * (ry - qy);
          expect(Math.abs(cross) < 1e-9 && dot < 0, `${frontSet} ${r.id} spike at ${qx},${qy}`).toBe(false);
        }
        // Everything stays inside the piece's length and under its profile.
        for (const [s, z] of o) {
          expect(s).toBeGreaterThanOrEqual(-1e-9);
          expect(s).toBeLessThanOrEqual(r.length + 1e-9);
          expect(z).toBeGreaterThanOrEqual(-1e-9);
        }
      }
    }
  });

  it('drops the joints inside the opening and keeps every remaining joint on both ribs', () => {
    const inside = (x: number, y: number) => x > plan.openings[0].x0 && x < plan.openings[0].x1 && y > plan.openings[0].y0 && y < plan.openings[0].y1;
    const byId = new Map(all(plan).map((r) => [r.id, r]));
    for (const r of all(plan)) {
      for (const sl of r.slots) {
        const [x, y] = where(r, sl.at);
        expect(inside(x, y)).toBe(false);
        const other = byId.get(sl.crossing)!;
        expect(other, `${r.id} crosses ${sl.crossing}`).toBeDefined();
        const back = other.slots.find((q) => q.crossing === r.id)!;
        expect(back).toBeDefined();
        const [x2, y2] = where(other, back.at);
        expect(x2).toBeCloseTo(x, 6);
        expect(y2).toBeCloseTo(y, 6);
        expect(back.depth).toBeCloseTo(sl.depth, 6);
      }
    }
  });

  it('levels the shelf floor to the shelf depth', () => {
    const floor = plan.rows.find((r) => r.id === 'H3')!;
    const o = plan.openings[0];
    for (const [s, z] of floor.profile) if (s >= o.x0 - g.thickness && s <= o.x1 + g.thickness) expect(z).toBeCloseTo(150, 6);
    // Without Flat the floor follows the relief.
    const wavy = buildGridPlan(grid({ shelves: [shelf({ flat: false })] })).rows.find((r) => r.id === 'H3')!;
    const zs = wavy.profile.filter(([s]) => s >= o.x0 && s <= o.x1).map(([, z]) => z);
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(1);
  });

  it('keeps a split rib on one full-length blank so its slots gang-cut with the set', () => {
    const nest = nestGrid(plan, g);
    const [a, b] = nest.placements.filter((p) => p.rib.line === 'H4');
    expect(a.sheet).toBe(b.sheet);
    expect(a.y).toBe(b.y);
    expect(b.x - a.x).toBeCloseTo(b.rib.offset - a.rib.offset, 6);
    // Slots sit where they do on a whole rib.
    const whole = plan.rows.find((r) => r.id === 'H1')!;
    for (const p of [a, b]) for (const sl of p.rib.slots) expect(whole.slots.some((w) => Math.abs(w.at - (sl.at + p.rib.offset)) < 1e-6)).toBe(true);
  });

  it('passes the checks, with no end-slot warning for the tongues', () => {
    const issues = validateGrid(g, plan, nestGrid(plan, g));
    expect(issues.filter((i) => /end slot|shelf/i.test(i.message))).toEqual([]);
  });

  it('builds 3D geometry for the pieces', () => {
    for (const r of plan.rows.filter((q) => q.line === 'H4')) {
      const geo = buildRibGeometry(r, g.thickness);
      geo.computeBoundingBox();
      const bb = geo.boundingBox!;
      expect(Number.isFinite(bb.min.x) && Number.isFinite(bb.max.x)).toBe(true);
      expect(bb.max.x - bb.min.x).toBeCloseTo(r.length, 3);
    }
  });

  it('notes the shelves and the waste cut on the template', () => {
    const text = buildGridTemplate(g, plan, nestGrid(plan, g), 'mm', { fills: false })
      .prims.flatMap((p) => (p.k === 'text' ? [p.text] : []))
      .join('\n');
    expect(text).toMatch(/Split ribs \(H4, V4, V5\)/);
    expect(text).toMatch(/Shelf 1: \d+ mm wide × \d+ mm high inside, 150 mm deep; floor H3, walls V3 and V6/);
  });

  it('turns a shared wall into a free-standing divider', () => {
    const p = buildGridPlan(grid({ shelves: [shelf({ col: 1, w: 2 }), shelf({ col: 3, w: 2 })] }));
    // H4 is cut on both sides of V4: the sliver between is dropped, and V4 loses that joint.
    expect(p.rows.filter((r) => r.line === 'H4').map((r) => r.id)).toEqual(['H4a', 'H4b']);
    expect(p.rows.every((r) => r.length > p.slotWidth * 1.5)).toBe(true);
    const wall = p.cols.find((c) => c.id === 'V4')!;
    expect(wall.slots.map((s) => s.crossing)).not.toContain('H4a');
    expect(wall.slots.some((s) => s.crossing.startsWith('H4'))).toBe(false);
    expect(wall.slots.map((s) => s.crossing)).toEqual(expect.arrayContaining(['H3', 'H5']));
  });

  it('leaves out shelves outside the grid, and all shelves on a turned grid', () => {
    const out = grid({ shelves: [shelf({ col: 6, w: 3 })] }); // walls would be V7 and V10 of 9
    const p = buildGridPlan(out);
    expect(p.openings).toEqual([]);
    expect(validateGrid(out, p, nestGrid(p, out)).some((i) => i.severity === 'warning' && /Shelf 1 runs past/.test(i.message))).toBe(true);
    const diag = grid({ diagonal: true, shelves: [shelf()] });
    const pd = buildGridPlan(diag);
    expect(pd.openings).toEqual([]);
    expect(validateGrid(diag, pd, nestGrid(pd, diag)).some((i) => i.severity === 'info' && /turned 45/.test(i.message))).toBe(true);
  });

  it('warns about pieces held by one joint and shallow shelves', () => {
    // Walls on the outer ribs: the stubs outside them hang on their end tongue alone.
    const edge = grid({ shelves: [shelf({ col: 0, w: 8, flat: false })], baseDepth: 30, relief: 0 });
    const p = buildGridPlan(edge);
    const msgs = validateGrid(edge, p, nestGrid(p, edge)).map((i) => i.message);
    expect(msgs.some((m) => /held by a single joint/.test(m))).toBe(true);
    expect(msgs.some((m) => /Shelf 1 is only 30 mm deep/.test(m))).toBe(true);
  });

  it('loads older saves without shelves, and round-trips shelves', () => {
    const d = defaultDesign();
    const { shelves: _s, ...old } = d.grid;
    expect(parseDesign(JSON.stringify({ ...d, grid: old })).grid.shelves).toEqual([]);
    const withShelf = { ...d, grid: { ...d.grid, shelves: [shelf()] } };
    expect(parseDesign(serializeDesign(withShelf)).grid.shelves).toEqual([shelf()]);
  });

  it('leaves a grid without shelves unchanged', () => {
    const p = buildGridPlan(grid());
    expect(all(p).every((r) => r.id === r.line && r.offset === 0)).toBe(true);
    expect(all(p).flatMap((r) => r.slots).some((s) => s.atEnd)).toBe(false);
  });

  it('the shelves toggle leaves every shelf out but keeps them, and old files load with shelves on', () => {
    const off = grid({ shelves: [shelf(), shelf({ col: 6, row: 5, w: 2, h: 2 })], shelvesOn: false });
    const p = buildGridPlan(off);
    expect(p.openings).toEqual([]);
    expect(JSON.stringify(p.rows.map((r) => r.outline))).toBe(JSON.stringify(buildGridPlan(grid()).rows.map((r) => r.outline)));
    expect(validateGrid(off, p, nestGrid(p, off)).some((i) => /shel/i.test(i.message))).toBe(false);
    expect(off.shelves).toHaveLength(2);
    expect(buildGridPlan({ ...off, shelvesOn: true }).openings).toHaveLength(2);
    expect(parseDesign(JSON.stringify({ design: { grid: { shelves: [shelf()] } } })).grid.shelvesOn).toBe(true);
  });
});
