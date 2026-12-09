import { describe, expect, it } from 'vitest';
import { defaultDesign, defaultOct } from '../core/defaults';
import { buildOctPlan } from './oct';
import { nestLines, stackGroups } from './lines';
import { validateLines } from './linesValidate';
import { buildLinesTemplate } from './linesTemplate';
import { buildLineRibGeometry } from './LineArtwork3D';
import { parseDesign } from '../export/project';
import { expectAscii, expectBuildable, expectInside, minWeb } from './linesTestUtil';
import type { OctDesign } from '../core/types';
import * as THREE from 'three';

const oct = (patch: Partial<OctDesign> = {}): OctDesign => ({ ...defaultOct(), ...patch });

const VARIANTS: Partial<OctDesign>[] = [
  {},
  { frontSet: 2 },
  { layout: 'repeat', spacing: 160 },
  { layout: 'repeat', spacing: 160, width: 700, height: 1100, frontSet: 3 },
  { spacing: 280, width: 1200, height: 900 },
];

describe('octagon', () => {
  it('every variant is buildable: two-rib half-laps, nothing touching without a joint', () => {
    for (const v of VARIANTS) {
      const plan = buildOctPlan(oct(v));
      expect(plan.ribs.length).toBeGreaterThan(8);
      expectBuildable(plan);
      expectInside(plan);
      expect(new Set(plan.ribs.map((r) => r.set)).size).toBe(4);
    }
  });

  it('the defaults pass every check', () => {
    const g = oct();
    const plan = buildOctPlan(g);
    const issues = validateLines(g, plan, nestLines(plan, g));
    expect(issues.filter((i) => i.severity !== 'info')).toEqual([]);
    expect(minWeb(plan)).toBeGreaterThan(8);
  });

  it('rosette: the eight crossings nearest the centre are the corners of a regular octagon', () => {
    const g = oct();
    const plan = buildOctPlan(g);
    const pts = new Map<string, [number, number]>();
    for (const r of plan.ribs) for (const s of r.slots) pts.set(`${s.x.toFixed(4)},${s.y.toFixed(4)}`, [s.x - g.width / 2, s.y - g.height / 2]);
    const near = [...pts.values()].sort((p, q) => Math.hypot(...p) - Math.hypot(...q)).slice(0, 9);
    // Regular octagon with inradius spacing/2: circumradius (spacing/2) / cos 22.5°.
    const R = g.spacing / 2 / Math.cos(Math.PI / 8);
    for (const p of near.slice(0, 8)) expect(Math.hypot(...p)).toBeCloseTo(R, 6);
    expect(Math.hypot(...near[8])).toBeGreaterThan(R + 1);
  });

  it('rosette: crossings come within slot width of each other at small spacings, and the checks say so', () => {
    const g = oct({ spacing: 160 });
    const plan = buildOctPlan(g);
    expect(minWeb(plan)).toBeLessThan(0);
    const issues = validateLines(g, plan, nestLines(plan, g));
    expect(issues.some((i) => i.severity === 'error' && /Slots overlap/.test(i.message))).toBe(true);
  });

  it('repeat: each set is cut in at most two stacks, and slots repeat every 2 spacings along A', () => {
    const g = oct({ layout: 'repeat', spacing: 160 });
    const plan = buildOctPlan(g);
    const groups = stackGroups(plan);
    for (let set = 0; set < 4; set++) expect(groups.filter((gr) => gr.set === set).length).toBeLessThanOrEqual(2);
    const a = plan.bySet[0][0];
    const at = a.slots.map((s) => s.at);
    for (let k = 0; k + 4 < at.length; k++) expect(at[k + 4] - at[k]).toBeCloseTo(2 * g.spacing, 6);
    expect(minWeb(plan)).toBeGreaterThan(20);
  });

  it('crossing angles are 45° or 90°, with matching slot widths', () => {
    const g = oct();
    const plan = buildOctPlan(g);
    for (const r of plan.ribs) {
      for (const s of r.slots) {
        expect([45, 90]).toContain(Math.round(s.angle));
        const want = Math.round(s.angle) === 90 ? g.thickness : (1 + Math.SQRT2) * g.thickness;
        expect(s.width).toBeCloseTo(want + g.clearance, 6);
      }
    }
  });

  it('template: one outline per rib, ASCII notes with slot tables and the assembly order', () => {
    const g = oct();
    const plan = buildOctPlan(g);
    const nest = nestLines(plan, g);
    const t = buildLinesTemplate(g, plan, nest, 'mm', { fills: false, title: 'Octagon', sets: 'A across, B up, C and D at 45 deg' });
    expect(t.prims.filter((p) => p.k === 'poly' && p.cls === 'cut')).toHaveLength(plan.ribs.length);
    const notes = t.prims.flatMap((p) => (p.k === 'text' ? [p.text] : []));
    expectAscii(notes);
    expect(notes.some((s) => s.startsWith('5. Stand the B ribs'))).toBe(true);
  });

  it('3D ribs stay inside the piece', () => {
    const g = oct();
    const plan = buildOctPlan(g);
    for (const rib of plan.ribs) {
      const geo = buildLineRibGeometry(rib, plan.thickness);
      geo.computeBoundingBox();
      const b = geo.boundingBox as THREE.Box3;
      expect(b.min.x).toBeGreaterThan(-plan.thickness);
      expect(b.max.x).toBeLessThan(g.width + plan.thickness);
      expect(b.min.z).toBeCloseTo(0, 3);
      geo.dispose();
    }
  });

  it('old project files load with octagon defaults, and saved woods keep one per set', () => {
    const d = parseDesign(JSON.stringify({ design: { mode: 'strips' } }));
    expect(d.oct).toEqual(defaultDesign().oct);
    const e = parseDesign(JSON.stringify({ design: { oct: { spacing: 300, woods: ['walnut'] } } }));
    expect(e.oct.spacing).toBe(300);
    expect(e.oct.woods).toEqual(['walnut', 'birch', 'birch', 'birch']);
  });
});
