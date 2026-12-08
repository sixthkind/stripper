import { describe, expect, it } from 'vitest';
import { defaultDesign, defaultGrid } from './defaults';
import { buildGridPlan, nestGrid, ribPositions, type GridRib } from './grid';
import { validateGrid } from './gridValidate';
import { buildGridTemplate } from '../export/gridTemplate';
import { parseDesign } from '../export/project';
import { buildRibGeometry, paintColours } from '../ui/GridArtwork3D';
import { ribPaintAt, ribSchedule } from './gridPaint';
import type { Paint } from './types';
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
      pattern: { ...defaultGrid().pattern, kind: 'heightmap', heightmap: { w: 2, h: 1, data: [0, 1], name: 't' }, image: { ...defaultGrid().pattern.image, mode: 'grayscale' } },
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

  describe('rotated 45°', () => {
    const turned = (patch: Partial<GridDesign> = {}) => grid({ diagonal: true, ...patch });
    /** Point on a rib at rib-local s. */
    const pt = (r: GridRib, s: number): [number, number] => [r.origin[0] + r.dir[0] * s, r.origin[1] + r.dir[1] * s];

    it('ribs run at ±45° and stay inside the same rectangle', () => {
      const g = turned({ width: 900, height: 600 });
      const p = buildGridPlan(g);
      expect(p.diagonal).toBe(true);
      expect(p.bounds.max.slice(0, 2)).toEqual([900, 600]);
      for (const r of [...p.rows, ...p.cols]) {
        expect(Math.abs(r.dir[0])).toBeCloseTo(Math.SQRT1_2, 9);
        expect(Math.abs(r.dir[1])).toBeCloseTo(Math.SQRT1_2, 9);
        for (const s of [0, r.length]) {
          const [x, y] = pt(r, s);
          expect(x).toBeGreaterThanOrEqual(-1e-6);
          expect(x).toBeLessThanOrEqual(900 + 1e-6);
          expect(y).toBeGreaterThanOrEqual(-1e-6);
          expect(y).toBeLessThanOrEqual(600 + 1e-6);
        }
      }
    });

    it('lengths shrink toward the corners, longest through the centre', () => {
      const p = buildGridPlan(turned());
      const len = p.rows.map((r) => r.length);
      // Centre rib: the diagonal, less the end inset (a square end's corner touches the edge).
      expect(Math.max(...len)).toBeCloseTo(2 * (400 - 12 * Math.SQRT1_2 * 0.5) * Math.SQRT2, 3);
      expect(len[0]).toBeLessThan(Math.max(...len) / 2);
      expect(len[0]).toBeCloseTo(len[len.length - 1], 6);
    });

    it('every rib has at least two joints and each joint is mirrored on the crossing rib', () => {
      const p = buildGridPlan(turned());
      for (const r of [...p.rows, ...p.cols]) expect(r.slots.length).toBeGreaterThanOrEqual(2);
      const byId = new Map([...p.rows, ...p.cols].map((r) => [r.id, r]));
      for (const r of [...p.rows, ...p.cols]) {
        for (const sl of r.slots) {
          const other = byId.get(sl.crossing) as GridRib;
          const back = other.slots.find((o) => o.crossing === r.id);
          expect(back).toBeDefined();
          const [x0, y0] = pt(r, sl.at);
          const [x1, y1] = pt(other, (back as GridRib['slots'][number]).at);
          expect(x0).toBeCloseTo(x1, 6);
          expect(y0).toBeCloseTo(y1, 6);
          expect(sl.depth).toBeCloseTo((back as GridRib['slots'][number]).depth, 9);
          expect(sl.z0 === 0).not.toBe((back as GridRib['slots'][number]).z0 === 0);
        }
      }
    });

    it('slots sit at the same offsets from the centre line on every rib of a set', () => {
      const p = buildGridPlan(turned());
      for (const set of [p.rows, p.cols]) {
        const widest = set.reduce((a, b) => (b.slots.length > a.slots.length ? b : a));
        const offsets = widest.slots.map((sl) => sl.at - widest.centre);
        for (const r of set) {
          for (const sl of r.slots) expect(offsets.some((o) => Math.abs(o - (sl.at - r.centre)) < 1e-6)).toBe(true);
        }
      }
    });

    it('no two ribs of different sets meet without a joint', () => {
      const p = buildGridPlan(turned());
      for (const a of p.rows) {
        for (const b of p.cols) {
          // Rows (a) and cols (b) cross where the centrelines intersect.
          const det = a.dir[0] * -b.dir[1] - a.dir[1] * -b.dir[0];
          const dx = b.origin[0] - a.origin[0];
          const dy = b.origin[1] - a.origin[1];
          const sa = (dx * -b.dir[1] - dy * -b.dir[0]) / det;
          const sb = (a.dir[0] * dy - a.dir[1] * dx) / det;
          const inside = sa >= -1e-6 && sa <= a.length + 1e-6 && sb >= -1e-6 && sb <= b.length + 1e-6;
          expect(a.slots.some((sl) => sl.crossing === b.id)).toBe(inside);
        }
      }
    });

    it('3D ribs stay inside the rectangle and nest and check cleanly', () => {
      const g = turned();
      const p = buildGridPlan(g);
      const t = p.thickness;
      for (const r of [...p.rows, ...p.cols]) {
        const geo = buildRibGeometry(r, t);
        geo.computeBoundingBox();
        const b = geo.boundingBox as THREE.Box3;
        expect(b.min.x).toBeGreaterThanOrEqual(-1e-3);
        expect(b.max.x).toBeLessThanOrEqual(g.width + 1e-3);
        expect(b.min.y).toBeGreaterThanOrEqual(-1e-3);
        expect(b.max.y).toBeLessThanOrEqual(g.height + 1e-3);
      }
      const n = nestGrid(p, g);
      expect(n.overflow).toEqual([]);
      expect(n.placements).toHaveLength(p.rows.length + p.cols.length);
      expect(validateGrid(g, p, n).filter((i) => i.severity === 'error')).toEqual([]);
      const t2 = buildGridTemplate(g, p, n, 'mm', { fills: false });
      expect(t2.prims.filter((x) => x.k === 'poly' && x.cls === 'cut' && x.closed)).toHaveLength(p.rows.length + p.cols.length);
    });

    it('turned off by default and in older saves', () => {
      expect(defaultGrid().diagonal).toBe(false);
      const old = defaultDesign();
      const grid0 = { ...old.grid } as Partial<GridDesign>;
      delete grid0.diagonal;
      const d = parseDesign(JSON.stringify({ app: 'stripart', version: 1, design: { ...old, grid: grid0 } }));
      expect(d.grid.diagonal).toBe(false);
    });
  });

  describe('paint', () => {
    const paint = (patch: Partial<Paint>): Paint => ({ ...defaultGrid().paint, ...patch });
    const counts = { rows: 9, cols: 9 };

    it('is natural wood by default, also in older saves', () => {
      expect(defaultGrid().paint.mode).toBe('natural');
      const old = defaultDesign();
      const g0 = { ...old.grid } as Partial<GridDesign>;
      delete g0.paint;
      const d = parseDesign(JSON.stringify({ app: 'stripart', version: 1, design: { ...old, grid: g0 } }));
      expect(d.grid.paint).toEqual(defaultGrid().paint);
    });

    it('picks colours per rib, per set or by height', () => {
      expect(ribPaintAt(paint({ mode: 'natural' }), 'rows', 0, counts, 0)).toBeNull();
      const two = paint({ mode: 'bySet', colors: ['#ff0000', '#0000ff'] });
      expect(ribPaintAt(two, 'rows', 3, counts, 0.2)).toBe('#ff0000');
      expect(ribPaintAt(two, 'cols', 3, counts, 0.9)).toBe('#0000ff');
      const alt = paint({ mode: 'alternate', colors: ['#111111', '#eeeeee'] });
      expect(ribPaintAt(alt, 'rows', 0, counts, 0)).toBe('#111111');
      expect(ribPaintAt(alt, 'cols', 1, counts, 0)).toBe('#eeeeee');
      const up = paint({ mode: 'gradient', direction: 'along', colors: ['#000000', '#ffffff'] });
      expect(ribPaintAt(up, 'rows', 0, counts, 0)).not.toBe(ribPaintAt(up, 'rows', 0, counts, 1));
    });

    it('can paint the two broad faces different colours', () => {
      const p = paint({ mode: 'sides', colors: ['#00ff00', '#eeeeee', '#ff0000'], target: 'sides' });
      expect(ribPaintAt(p, 'rows', 0, counts, 0.2, 0)).toBe('#00ff00');
      expect(ribPaintAt(p, 'cols', 1, counts, 0.2, 1)).toBe('#eeeeee');
      expect(ribPaintAt(p, 'rows', 0, counts, 0.2)).toBeNull();
      expect(ribPaintAt({ ...p, target: 'all' }, 'rows', 0, counts, 0.2)).toBe('#ff0000');
    });

    it('colours the two broad faces separately in 3D', () => {
      const p = buildGridPlan(grid());
      const rib = p.rows[0];
      const geo = buildRibGeometry(rib, p.thickness);
      paintColours(geo, rib, { rows: p.rows.length, cols: p.cols.length }, p.height, paint({ mode: 'sides', colors: ['#00ff00', '#0000ff'], target: 'sides' }));
      const nrm = geo.attributes.normal;
      const col = geo.attributes.color;
      const faces = new Set<string>();
      for (let i = 0; i < nrm.count; i++) {
        const dot = nrm.getX(i) * -rib.dir[1] + nrm.getY(i) * rib.dir[0];
        if (Math.abs(dot) > 0.9) faces.add(`${col.getX(i)},${col.getY(i)},${col.getZ(i)}`);
      }
      expect(faces.size).toBe(2);
    });

    it('lists which ribs get which colour, except for gradients along the ribs', () => {
      const p = buildGridPlan(grid());
      const s = ribSchedule(paint({ mode: 'bySet', colors: ['#ff0000', '#0000ff'] }), p);
      expect(s).toEqual([
        { color: '#ff0000', ribs: p.rows.map((r) => r.id) },
        { color: '#0000ff', ribs: p.cols.map((r) => r.id) },
      ]);
      expect(ribSchedule(paint({ mode: 'natural' }), p)).toBeNull();
      expect(ribSchedule(paint({ mode: 'gradient', direction: 'along' }), p)).toBeNull();
    });

    it('colours the 3D vertices, and leaves natural ribs white', () => {
      const p = buildGridPlan(grid());
      const colourOf = (pt: Paint) => {
        const geo = buildRibGeometry(p.rows[0], p.thickness);
        paintColours(geo, p.rows[0], { rows: p.rows.length, cols: p.cols.length }, p.height, pt);
        const c = geo.attributes.color;
        return [c.getX(0), c.getY(0), c.getZ(0)];
      };
      expect(colourOf(paint({ mode: 'natural' }))).toEqual([1, 1, 1]);
      const red = colourOf(paint({ mode: 'solid', colors: ['#ff0000'] }));
      expect(red[0]).toBeCloseTo(1, 5);
      expect(red[1]).toBeCloseTo(0, 5);
    });

    it('the template shows a swatch per rib and a paint step', () => {
      const g = grid({ paint: paint({ mode: 'bySet', colors: ['#c8553d', '#1f3b57'], stain: true }) });
      const p = buildGridPlan(g);
      const t = buildGridTemplate(g, p, nestGrid(p, g), 'mm', { fills: false });
      expect(t.prims.filter((x) => x.k === 'swatch')).toHaveLength(p.rows.length + p.cols.length);
      const text = t.prims.filter((x) => x.k === 'text').map((x) => (x as { text: string }).text).join('\n');
      expect(text).toMatch(/Paint \(stain/);
      expect(text).toContain('#C8553D: ribs H1');
      expect(text).toMatch(/^[\x20-\x7e×\n]*$/); // Latin-1 safe for the PDF
    });

    it('the template shows both broad-face colours and says which is which', () => {
      const g = grid({ paint: paint({ mode: 'sides', colors: ['#00ff00', '#0000ff'], target: 'sides' }) });
      const p = buildGridPlan(g);
      const t = buildGridTemplate(g, p, nestGrid(p, g), 'mm', { fills: false });
      expect(t.prims.filter((x) => x.k === 'swatch')).toHaveLength((p.rows.length + p.cols.length) * 2);
      const text = t.prims.filter((x) => x.k === 'text').map((x) => (x as { text: string }).text).join('\n');
      expect(text).toContain('#00FF00: face A of every rib');
      expect(text).toContain('#0000FF: face B of every rib');
      expect(text).toMatch(/^[\x20-\x7e×\n]*$/);
    });
  });

  it('drops the removed basketweave setting from older project files', () => {
    const old = { ...defaultDesign(), weave: { enabled: true, blocks: 4, flip: 'end', pattern: 'checker' } };
    const d = parseDesign(JSON.stringify({ app: 'stripart', version: 1, design: old }));
    expect('weave' in d).toBe(false);
    expect(d.pitch).toBe(defaultDesign().pitch);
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
