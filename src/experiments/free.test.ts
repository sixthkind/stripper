import { describe, expect, it } from 'vitest';
import { defaultLines } from '../core/defaults';
import { buildFreePlan, freeSegments, parseSegments } from './free';
import { nestLines } from './lines';
import { validateLines, SHALLOW_ANGLE } from './linesValidate';
import { buildLinesTemplate } from './linesTemplate';
import { expectAscii, expectBuildable, expectInside, minWeb } from './linesTestUtil';
import type { LinesDesign } from '../core/types';

const free = (patch: Partial<LinesDesign> = {}): LinesDesign => ({ ...defaultLines(), ...patch });
const problems = (g: LinesDesign) => {
  const plan = buildFreePlan(g);
  return validateLines(g, plan, nestLines(plan, g)).filter((i) => i.severity !== 'info');
};

describe('free lines', () => {
  it('the defaults (star {7/2}) and the custom example are buildable and pass every check', () => {
    for (const g of [free(), free({ kind: 'custom' })]) {
      const plan = buildFreePlan(g);
      expectBuildable(plan);
      expectInside(plan);
      expect(problems(g)).toEqual([]);
    }
  });

  it('star: the two chords at every point cross there', () => {
    const g = free();
    const plan = buildFreePlan(g);
    expect(plan.ribs).toHaveLength(7);
    for (let i = 0; i < 7; i++) {
      const a = (g.rotation * Math.PI) / 180 + (2 * Math.PI * i) / 7;
      const p = [g.width / 2 + g.radius * Math.cos(a), g.height / 2 + g.radius * Math.sin(a)];
      const here = plan.ribs.flatMap((r) => r.slots.filter((s) => Math.hypot(s.x - p[0], s.y - p[1]) < 1e-6));
      expect(here).toHaveLength(2);
    }
    // {7/2}: each chord crosses the four chords that don't share a point with it, plus two at its ends.
    for (const r of plan.ribs) expect(r.slots).toHaveLength(4);
  });

  it('other stars and irises stay buildable; sharp stars are flagged, not hidden', () => {
    for (const v of [{ count: 5, step: 2 }, { count: 8, step: 3 }, { count: 11, step: 3, extend: true }, { kind: 'iris' as const, count: 8, radius: 200 }]) {
      const g = free(v);
      const plan = buildFreePlan(g);
      expectBuildable(plan);
      expectInside(plan);
      expect(problems(g)).toEqual([]);
    }
    const sharp = free({ count: 9, step: 4 });
    expect(problems(sharp).some((i) => i.message.includes(`above ${SHALLOW_ANGLE}°`))).toBe(true);
  });

  it('iris: n tangents, two at every joint, no point shared by three', () => {
    const g = free({ kind: 'iris', count: 9, radius: 220 });
    const plan = buildFreePlan(g);
    expect(plan.ribs).toHaveLength(9);
    const at = new Map<string, number>();
    for (const r of plan.ribs) for (const s of r.slots) at.set(`${s.x.toFixed(3)},${s.y.toFixed(3)}`, (at.get(`${s.x.toFixed(3)},${s.y.toFixed(3)}`) ?? 0) + 1);
    for (const n of at.values()) expect(n).toBe(2);
    expect(minWeb(plan)).toBeGreaterThan(8);
  });

  it('a star with k = n/2 is all diameters through the centre, which the checks reject', () => {
    const g = free({ count: 6, step: 3 });
    expect(freeSegments(g).segments).toHaveLength(3);
    expect(problems(g).some((i) => i.severity === 'error')).toBe(true);
  });

  it('string-art stitching crosses at shallow angles, and the checks say so', () => {
    const g = free({ kind: 'stitch', count: 4 });
    const plan = buildFreePlan(g);
    // Slots near the ends are wider than the overhang: the outline still stays on the rib.
    for (const r of plan.ribs) for (const [x] of r.outline) expect(x >= -1e-9 && x <= r.length + 1e-9).toBe(true);
    expect(problems(g).some((i) => i.message.includes('cross at only'))).toBe(true);
  });

  it('stacking order: list puts L1 at the back, reverse at the front', () => {
    const a = buildFreePlan(free());
    expect(a.order[0].id).toBe('L1');
    const b = buildFreePlan(free({ order: 'reverse' }));
    expect(b.order[0].id).toBe('L7');
    expectBuildable(b);
  });

  it('custom segments: comments and bad lines, ids follow the list even when a line is dropped', () => {
    const text = '# frame\n150 300 750 300\n10 10 20 20\n150 600 750 600\nnot a line\n300 150 300 750\n600 150 600 750, # last';
    const { segments, bad } = parseSegments(text);
    expect(segments).toHaveLength(5);
    expect(bad).toEqual([5]);
    const plan = buildFreePlan(free({ kind: 'custom', custom: text }));
    // The tiny segment (list line 2) has no joints, so it is dropped; the others keep their numbers.
    expect(plan.ribs.map((r) => r.id).sort()).toEqual(['L1', 'L3', 'L4', 'L5']);
    expect(plan.dropped).toBe(1);
  });

  it('template lists the assembly order rib by rib, in ASCII', () => {
    const g = free();
    const plan = buildFreePlan(g);
    const t = buildLinesTemplate(g, plan, nestLines(plan, g), 'mm', { fills: false, title: 'Free lines', sets: 'star {7/2}' });
    const notes = t.prims.flatMap((p) => (p.k === 'text' ? [p.text] : []));
    expectAscii(notes);
    expect(notes.some((s) => s.includes('Stand the L ribs on their backs'))).toBe(true);
  });
});
