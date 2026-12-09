import { describe, expect, it } from 'vitest';
import { defaultPenrose } from '../core/defaults';
import { ammannOffsets, buildPenrosePlan, penroseLines, PHI, widestPenrose } from './penrose';
import { nestLines } from './lines';
import { validateLines } from './linesValidate';
import { buildLinesTemplate } from './linesTemplate';
import { expectAscii, expectBuildable, expectInside, minWeb } from './linesTestUtil';
import type { PenroseDesign } from '../core/types';

const pen = (patch: Partial<PenroseDesign> = {}): PenroseDesign => ({ ...defaultPenrose(), ...patch });

describe('penrose (Ammann bars)', () => {
  it('gaps are short or golden-ratio long, long ones φ times as common, never two shorts in a row', () => {
    const xs = ammannOffsets(100, 0.3, 0.2, 20000);
    const gaps = xs.slice(1).map((x, k) => x - xs[k]);
    for (const d of gaps) expect([100, 100 * PHI].some((v) => Math.abs(d - v) < 1e-6)).toBe(true);
    const long = gaps.filter((d) => d > 150).length;
    expect(long / (gaps.length - long)).toBeCloseTo(PHI, 1);
    for (let k = 1; k < gaps.length; k++) expect(gaps[k] < 150 && gaps[k - 1] < 150).toBe(false);
    expect(xs).toContain(20);
  });

  it('five sets, each the first turned by a multiple of 72° about the centre', () => {
    const g = pen();
    const lines = penroseLines(g);
    const c = [g.width / 2, g.height / 2];
    const bySet = [0, 1, 2, 3, 4].map((s) => lines.filter((l) => l.set === s));
    for (let s = 1; s < 5; s++) {
      const a = (s * 72 * Math.PI) / 180;
      bySet[s].forEach((l, k) => {
        const l0 = bySet[0][k];
        const rx = c[0] + (l0.p[0] - c[0]) * Math.cos(a) - (l0.p[1] - c[1]) * Math.sin(a);
        const ry = c[1] + (l0.p[0] - c[0]) * Math.sin(a) + (l0.p[1] - c[1]) * Math.cos(a);
        expect(rx).toBeCloseTo(l.p[0], 6);
        expect(ry).toBeCloseTo(l.p[1], 6);
      });
    }
  });

  it('the defaults are buildable and pass every check; crossings are 36° or 72°', () => {
    const g = pen();
    const plan = buildPenrosePlan(g);
    expectBuildable(plan);
    expectInside(plan);
    expect(new Set(plan.ribs.map((r) => r.set)).size).toBe(5);
    expect(validateLines(g, plan, nestLines(plan, g)).filter((i) => i.severity !== 'info')).toEqual([]);
    for (const r of plan.ribs) for (const s of r.slots) expect([36, 72]).toContain(Math.round(s.angle));
  });

  it('other settings stay buildable (nothing touches without a joint)', () => {
    for (const v of [{ frontSet: 3 }, { rotation: 30, width: 1300, height: 800 }, { spacing: 200, phase: 0.1, offset: 0.4 }]) {
      const plan = buildPenrosePlan(pen(v));
      expectBuildable(plan);
      expectInside(plan);
    }
  });

  it('offset 0 puts all five sets through the centre, which the checks reject', () => {
    const g = pen({ offset: 0 });
    const plan = buildPenrosePlan(g);
    expect(minWeb(plan)).toBeLessThan(0);
    expect(validateLines(g, plan, nestLines(plan, g)).some((i) => i.severity === 'error')).toBe(true);
  });

  it('the widest-joint search never makes things worse and is repeatable', () => {
    const g = pen({ spacing: 170, phase: 0, offset: 0 });
    const before = minWeb(buildPenrosePlan(g));
    const best = widestPenrose(g);
    expect(best.web).toBeGreaterThan(before);
    expect(best.web).toBeGreaterThan(8);
    expect(minWeb(buildPenrosePlan({ ...g, ...best }))).toBeCloseTo(best.web, 1);
    expect(widestPenrose(g)).toEqual(best);
  });

  it('template: every rib gets a slot table (nothing repeats), ASCII only', () => {
    const g = pen();
    const plan = buildPenrosePlan(g);
    const t = buildLinesTemplate(g, plan, nestLines(plan, g), 'mm', { fills: false, title: 'Penrose', sets: 'five sets at 36 deg steps' });
    const notes = t.prims.flatMap((p) => (p.k === 'text' ? [p.text] : []));
    expectAscii(notes);
    expect(notes.filter((s) => /^ {3}[A-E]\d+: /.test(s)).length).toBeGreaterThan(plan.ribs.length / 2);
  });
});
