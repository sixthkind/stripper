import { describe, expect, it } from 'vitest';
import { defaultSkew } from '../core/defaults';
import { buildSkewPlan, rampedOffsets, skewSets } from './skew';
import { nestLines, stackGroups } from './lines';
import { validateLines } from './linesValidate';
import { buildLinesTemplate } from './linesTemplate';
import { expectAscii, expectBuildable, expectInside } from './linesTestUtil';
import type { SkewDesign } from '../core/types';

const skew = (patch: Partial<SkewDesign> = {}): SkewDesign => ({ ...defaultSkew(), ...patch });

const VARIANTS: Partial<SkewDesign>[] = [
  {},
  { angle: 90 },
  { angle: 45, orientation: 'vertical', spacingA: 130, spacingB: 90 },
  { rampA: 0.5, rampShape: 'bulge', frontSet: 1 },
  { angle: 70, rampA: -0.4, rampB: 0.3, width: 1200, height: 700 },
];

describe('skew grid', () => {
  it('every variant is buildable, with every crossing at the set angle', () => {
    for (const v of VARIANTS) {
      const g = skew(v);
      const plan = buildSkewPlan(g);
      expect(plan.bySet[0].length).toBeGreaterThan(3);
      expect(plan.bySet[1].length).toBeGreaterThan(3);
      expectBuildable(plan);
      expectInside(plan);
      const want = g.thickness / Math.tan((g.angle * Math.PI) / 360) + g.clearance;
      for (const r of plan.ribs) {
        for (const s of r.slots) {
          expect(s.angle).toBeCloseTo(g.angle, 6);
          expect(s.width).toBeCloseTo(want, 6);
        }
      }
    }
  });

  it('the defaults pass every check', () => {
    const g = skew();
    const plan = buildSkewPlan(g);
    expect(validateLines(g, plan, nestLines(plan, g)).filter((i) => i.severity !== 'info')).toEqual([]);
  });

  it('at 90° it is a square grid: slots are thickness + clearance and ribs are spacing apart', () => {
    const g = skew({ angle: 90 });
    const plan = buildSkewPlan(g);
    const a = plan.bySet[0][0];
    for (let k = 1; k < a.slots.length; k++) expect(a.slots[k].at - a.slots[k - 1].at).toBeCloseTo(g.spacingB, 6);
    expect(a.slots[0].width).toBeCloseTo(g.thickness + g.clearance, 9);
  });

  it('with ramped spacing, every rib of a set has a run of the same slot gaps, so a set stacks', () => {
    for (const v of VARIANTS.slice(3)) {
      const plan = buildSkewPlan(skew(v));
      const groups = stackGroups(plan);
      for (const set of [0, 1]) {
        const mine = groups.filter((g) => g.set === set);
        const ribs = mine.reduce((n, g) => n + g.members.length, 0);
        expect(ribs).toBe(plan.bySet[set].length);
        // Most ribs share a stack (short corner ribs past the master's ends may not).
        expect(mine.length).toBeLessThanOrEqual(Math.ceil(ribs / 2));
      }
      // And the gaps themselves: along every A rib they are a run of B's spacings / sin(angle).
      const g = skew(v);
      const b = skewSets(g)[1].offsets;
      const sin = Math.sin((g.angle * Math.PI) / 180);
      const gaps = b.slice(1).map((x, k) => (Math.round(((x - b[k]) / sin) * 100) / 100).toFixed(2));
      const want = `${gaps.join(',')} | ${[...gaps].reverse().join(',')}`;
      for (const r of plan.bySet[0]) {
        const mine = r.slots.slice(1).map((s, k) => (Math.round((s.at - r.slots[k].at) * 100) / 100).toFixed(2));
        expect(want).toContain(mine.join(','));
      }
    }
  });

  it('ramped offsets: steady ramp widens across, bulge widens toward the middle', () => {
    const steady = rampedOffsets(100, 0.5, 'ramp', 500, 10);
    const d = steady.slice(1).map((x, k) => x - steady[k]);
    for (let k = 1; k < d.length; k++) expect(d[k]).toBeGreaterThanOrEqual(d[k - 1] - 1e-9);
    const bulge = rampedOffsets(100, 0.5, 'bulge', 500, 10);
    const mid = bulge.findIndex((x) => x > 0);
    expect(bulge[mid] - bulge[mid - 1]).toBeGreaterThan(bulge[bulge.length - 1] - bulge[bulge.length - 2]);
    expect(rampedOffsets(100, 0, 'ramp', 500, 10).slice(1).every((x, k, arr) => k === 0 || Math.abs(x - arr[k - 1] - 100) < 1e-9)).toBe(true);
  });

  it('template notes are ASCII and list the stacks', () => {
    const g = skew({ rampA: 0.3 });
    const plan = buildSkewPlan(g);
    const t = buildLinesTemplate(g, plan, nestLines(plan, g), 'in', { fills: true, title: 'Skew grid', sets: 'A across, B at 60 deg to A' });
    const notes = t.prims.flatMap((p) => (p.k === 'text' ? [p.text] : []));
    expectAscii(notes);
    expect(notes.some((s) => s.startsWith('3. Gang-cut these stacks'))).toBe(true);
  });
});
