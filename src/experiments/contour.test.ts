import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { defaultContour, defaultDesign } from '../core/defaults';
import { buildContourPlan, isWood, nestContour, pointInPoly, woodPoint, type ContourPiece } from './contour';
import { validateContour } from './contourValidate';
import { buildContourTemplate } from './contourTemplate';
import { buildPieceGeometry } from './ContourArtwork3D';
import { parseDesign } from '../export/project';
import { expectAscii } from './linesTestUtil';
import type { ContourDesign } from '../core/types';

const con = (patch: Partial<ContourDesign> = {}): ContourDesign => ({ ...defaultContour(), ...patch });
const solid = (p: ContourPiece, q: [number, number]) => pointInPoly(q, p.outer) && !p.holes.some((h) => pointInPoly(q, h));
const withPreset = (preset: string, frequency = 1): Partial<ContourDesign> => {
  const b = defaultContour();
  return { pattern: { ...b.pattern, preset: preset as ContourDesign['pattern']['preset'], params: { ...b.pattern.params, frequency } } };
};

const VARIANTS: Partial<ContourDesign>[] = [{}, { relief: 120 }, withPreset('wave', 1.5), { ...withPreset('perlin', 1), thickness: 9 }, { width: 600, height: 1100 }];

describe('contour layers', () => {
  it('layer 0 is the whole board and the layer count rounds relief to whole plies', () => {
    const plan = buildContourPlan(con());
    expect(plan.byLayer[0]).toHaveLength(1);
    expect(plan.byLayer[0][0].area).toBeCloseTo(900 * 800, 3);
    expect(plan.layers).toBe(6);
    expect(buildContourPlan(con({ relief: 5 })).layers).toBe(0);
  });

  it('every layer sits on wood: points of layer k are inside layer k - 1', () => {
    for (const v of VARIANTS) {
      const g = con(v);
      const plan = buildContourPlan(g);
      for (let k = 1; k < plan.byLayer.length; k++) {
        for (const p of plan.byLayer[k]) {
          let checked = 0;
          for (let i = 1; i < 20; i++) {
            for (let j = 1; j < 20; j++) {
              const q: [number, number] = [p.box.x0 + ((p.box.x1 - p.box.x0) * i) / 20, p.box.y0 + ((p.box.y1 - p.box.y0) * j) / 20];
              if (!solid(p, q)) continue;
              checked++;
              expect(plan.byLayer[k - 1].some((below) => solid(below, q)), `${p.id} at ${q}`).toBe(true);
            }
          }
          expect(checked).toBeGreaterThan(0);
        }
      }
    }
  });

  it('piece areas match the area of the relief at or above each level', () => {
    for (const v of VARIANTS.slice(0, 3)) {
      const g = con(v);
      const plan = buildContourPlan(g);
      for (let k = 1; k <= plan.layers; k++) {
        const level = (k - 0.5) * g.thickness;
        let n = 0;
        const N = 120;
        for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (plan.heightAt(((i + 0.5) * g.width) / N, ((j + 0.5) * g.height) / N) >= level) n++;
        const want = (n / (N * N)) * g.width * g.height;
        const got = plan.byLayer[k].reduce((s, p) => s + p.area, 0);
        expect(Math.abs(got - want)).toBeLessThan(0.02 * g.width * g.height);
      }
    }
  });

  it('each piece above the board is printed (outline and cut-outs) on exactly one piece of the layer below', () => {
    for (const v of [{}, { relief: 120 }]) {
      const plan = buildContourPlan(con(v));
      for (let k = 1; k < plan.byLayer.length; k++) {
        const printed = plan.byLayer[k - 1].reduce((s, p) => s + p.next.length, 0);
        expect(printed).toBe(plan.byLayer[k].reduce((s, p) => s + 1 + p.holes.length, 0));
        for (const up of plan.byLayer[k]) {
          const hosts = plan.byLayer[k - 1].filter((p) => p.next.includes(up.outer));
          expect(hosts, up.id).toHaveLength(1);
          expect(isWood(hosts[0], woodPoint(up))).toBe(true);
          for (const h of up.holes) expect(hosts[0].next).toContain(h);
        }
      }
    }
  });

  it('the defaults pass every check', () => {
    const g = con();
    const plan = buildContourPlan(g);
    expect(validateContour(g, plan, nestContour(plan, g)).filter((i) => i.severity !== 'info')).toEqual([]);
  });

  it('narrow necks and tight curves are flagged where they are', () => {
    const g = con(withPreset('perlin', 0.8));
    const plan = buildContourPlan(g);
    const issues = validateContour(g, plan, nestContour(plan, g));
    expect(issues.some((i) => i.message.includes('narrower than'))).toBe(true);
    for (const n of plan.narrow) {
      expect(n.x).toBeGreaterThanOrEqual(0);
      expect(n.x).toBeLessThanOrEqual(g.width);
    }
  });

  it('nesting keeps pieces apart and on their sheets', () => {
    const g = con({ relief: 120 });
    const plan = buildContourPlan(g);
    const nest = nestContour(plan, g);
    expect(nest.overflow).toEqual([]);
    expect(nest.placements).toHaveLength(plan.pieces.length);
    for (const p of nest.placements) {
      expect(p.x + p.rib.length).toBeLessThanOrEqual(g.sheet.width + 1e-6);
      expect(p.y + p.h).toBeLessThanOrEqual(g.sheet.height + 1e-6);
    }
    for (let a = 0; a < nest.placements.length; a++) {
      for (let b = a + 1; b < nest.placements.length; b++) {
        const p = nest.placements[a];
        const q = nest.placements[b];
        if (p.sheet !== q.sheet) continue;
        const apart = p.x + p.w <= q.x + 1e-6 || q.x + q.w <= p.x + 1e-6 || p.y + p.h <= q.y + 1e-6 || q.y + q.h <= p.y + 1e-6;
        expect(apart).toBe(true);
      }
    }
  });

  it('template: an outline per piece, start holes in cut-outs, ASCII notes', () => {
    const g = con({ relief: 120 });
    const plan = buildContourPlan(g);
    const t = buildContourTemplate(g, plan, nestContour(plan, g), 'mm', { fills: false });
    const holes = plan.pieces.reduce((s, p) => s + p.holes.length, 0);
    expect(t.prims.filter((p) => p.k === 'poly' && p.cls === 'cut')).toHaveLength(plan.pieces.length + holes);
    expectAscii(t.prims.flatMap((p) => (p.k === 'text' ? [p.text] : [])));
  });

  it('3D: each piece is one ply thick at its layer height', () => {
    const plan = buildContourPlan(con());
    for (const p of plan.pieces) {
      const geo = buildPieceGeometry(p.outer, p.holes, plan.thickness, p.layer * plan.thickness);
      geo.computeBoundingBox();
      const b = geo.boundingBox as THREE.Box3;
      expect(b.min.z).toBeCloseTo(p.layer * plan.thickness, 3);
      expect(b.max.z).toBeCloseTo((p.layer + 1) * plan.thickness, 3);
      geo.dispose();
    }
  });

  it('old project files load with contour defaults', () => {
    expect(parseDesign(JSON.stringify({ design: { mode: 'strips' } })).contour).toEqual(defaultDesign().contour);
  });
});
