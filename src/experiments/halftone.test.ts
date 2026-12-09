import { describe, expect, it } from 'vitest';
import { defaultDesign, defaultHalftone } from '../core/defaults';
import { buildHalftonePlan, holeCentres } from './halftone';
import { validateHalftone } from './halftoneValidate';
import { buildHalftoneTemplate } from './halftoneTemplate';
import { halftoneSlabs } from './HalftoneArtwork3D';
import { gridField } from '../core/grid';
import { parseDesign } from '../export/project';
import { expectAscii } from './linesTestUtil';
import type { HalftoneDesign } from '../core/types';

const ht = (patch: Partial<HalftoneDesign> = {}): HalftoneDesign => ({ ...defaultHalftone(), ...patch });

describe('halftone drill panel', () => {
  it('neighbouring holes keep the minimum web, and every hole is a bit you have', () => {
    for (const v of [{}, { layout: 'square' as const }, { pitch: 30, bits: [6, 10, 15, 20, 25, 30] }, { mode: 'depth' as const }]) {
      const g = ht(v);
      const plan = buildHalftonePlan(g);
      expect(plan.holes.length).toBeGreaterThan(50);
      for (const h of plan.holes) {
        if (g.mode === 'size') expect(g.bits).toContain(h.d);
        expect(h.d).toBeLessThanOrEqual(g.pitch - g.minWeb + 1e-9);
      }
      for (let a = 0; a < plan.holes.length; a++) {
        for (let b = a + 1; b < plan.holes.length; b++) {
          const p = plan.holes[a];
          const q = plan.holes[b];
          const d = Math.hypot(p.x - q.x, p.y - q.y);
          if (d < g.pitch * 1.5) expect(d - (p.d + q.d) / 2).toBeGreaterThanOrEqual(g.minWeb - 1e-9);
        }
      }
    }
  });

  it('holes keep the edge margin; the hex grid is pitch apart', () => {
    const g = ht();
    const plan = buildHalftonePlan(g);
    for (const h of plan.holes) {
      expect(h.x - h.d / 2).toBeGreaterThanOrEqual(g.margin - 1e-9);
      expect(h.y - h.d / 2).toBeGreaterThanOrEqual(g.margin - 1e-9);
      expect(h.x + h.d / 2).toBeLessThanOrEqual(g.width - g.margin + 1e-9);
      expect(h.y + h.d / 2).toBeLessThanOrEqual(g.height - g.margin + 1e-9);
    }
    const c = holeCentres(900, 800, 40, 'hex', 30);
    let nearest = Infinity;
    for (let i = 1; i < c.length; i++) nearest = Math.min(nearest, Math.hypot(c[i][0] - c[0][0], c[i][1] - c[0][1]));
    expect(nearest).toBeCloseTo(40, 6);
  });

  it('a higher pattern value never gets a smaller hole (size) or a shallower one (depth)', () => {
    for (const mode of ['size', 'depth'] as const) {
      const g = ht({ mode });
      const plan = buildHalftonePlan(g);
      const f = gridField({ ...g, relief: 0 });
      const byValue = plan.holes.map((h) => ({ v: f(h.x, h.y), s: mode === 'size' ? h.d : h.depth })).sort((a, b) => a.v - b.v);
      for (let k = 1; k < byValue.length; k++) expect(byValue[k].s).toBeGreaterThanOrEqual(byValue[k - 1].s);
    }
  });

  it('counts per letter add up, and the defaults pass the checks', () => {
    for (const mode of ['size', 'depth'] as const) {
      const g = ht({ mode });
      const plan = buildHalftonePlan(g);
      expect(plan.counts.reduce((a, b) => a + b, 0)).toBe(plan.holes.length);
      expect(validateHalftone(g, plan).filter((i) => i.severity !== 'info')).toEqual([]);
    }
  });

  it('bits too wide for the spacing are left out; blind holes too deep are an error', () => {
    const a = ht({ pitch: 25 });
    const pa = buildHalftonePlan(a);
    expect(pa.tooWide).toEqual([25, 30, 35]);
    expect(validateHalftone(a, pa).some((i) => i.severity === 'info' && i.message.includes('too wide'))).toBe(true);
    const b = ht({ pitch: 8 });
    expect(validateHalftone(b, buildHalftonePlan(b)).some((i) => i.severity === 'error')).toBe(true);
    const c = ht({ mode: 'depth', maxDepth: 11 });
    expect(validateHalftone(c, buildHalftonePlan(c)).some((i) => i.severity === 'error' && i.message.includes('break through'))).toBe(true);
  });

  it('template: a circle and crosshair per hole, ASCII notes', () => {
    const g = ht();
    const plan = buildHalftonePlan(g);
    const t = buildHalftoneTemplate(g, plan, 'mm', { fills: false });
    expect(t.prims.filter((p) => p.k === 'poly' && p.cls === 'reg')).toHaveLength(plan.holes.length);
    expect(t.prims.filter((p) => p.k === 'text' && p.cls === 'label')).toHaveLength(plan.holes.length);
    expectAscii(t.prims.flatMap((p) => (p.k === 'text' ? [p.text] : [])));
  });

  it('3D: blind holes are plugged up to their depth', () => {
    const g = ht({ mode: 'depth' });
    const plan = buildHalftonePlan(g);
    const { holed, solid, plugs } = halftoneSlabs(plan);
    expect(solid).not.toBeNull();
    for (const p of plugs) expect(p.z1).toBeLessThanOrEqual(plan.thickness);
    const byHole = new Map(plan.holes.map((h) => [`${h.x},${h.y}`, h]));
    for (const p of plugs) expect(plan.thickness - p.z1).toBeCloseTo(byHole.get(`${p.x},${p.y}`)!.depth, 9);
    holed.dispose();
    solid?.dispose();
  });

  it('old project files load with halftone defaults; a bad bit list falls back to the default', () => {
    expect(parseDesign(JSON.stringify({ design: {} })).halftone).toEqual(defaultDesign().halftone);
    expect(parseDesign(JSON.stringify({ design: { halftone: { bits: 'oops' } } })).halftone.bits).toEqual(defaultHalftone().bits);
    expect(parseDesign(JSON.stringify({ design: { halftone: { bits: [8, 12] } } })).halftone.bits).toEqual([8, 12]);
  });
});
