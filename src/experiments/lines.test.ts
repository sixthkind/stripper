import { describe, expect, it } from 'vitest';
import { buildLines, cyclicRank, nestLines, slotWidthAt, stackGroups, type LineDef, type LinesInput } from './lines';
import { expectBuildable, expectInside, minWeb } from './linesTestUtil';

const base = (lines: LineDef[], patch: Partial<LinesInput> = {}): LinesInput => ({
  width: 400,
  height: 400,
  thickness: 12,
  overhang: 30,
  slotHeight: 30,
  clearance: 0,
  samples: 40,
  depthAt: () => 60,
  lines,
  setNames: ['A', 'B', 'C'],
  ...patch,
});

const H = (y: number, rank = 0, extra: Partial<LineDef> = {}): LineDef => ({ set: 0, rank, p: [0, y], dir: [1, 0], ...extra });
const V = (x: number, rank = 1, extra: Partial<LineDef> = {}): LineDef => ({ set: 1, rank, p: [x, 0], dir: [0, 1], ...extra });

describe('line engine', () => {
  it('slot width is thickness × cot(angle / 2) + clearance', () => {
    expect(slotWidthAt(12, Math.PI / 2, 0)).toBeCloseTo(12, 9);
    expect(slotWidthAt(12, Math.PI / 3, 0)).toBeCloseTo(12 * Math.sqrt(3), 9);
    expect(slotWidthAt(12, Math.PI / 4, 0.3)).toBeCloseTo(12 * (1 + Math.SQRT2) + 0.3, 9);
    // Obtuse angles fold to the acute one.
    expect(slotWidthAt(12, (2 * Math.PI) / 3, 0)).toBeCloseTo(12 * Math.sqrt(3), 9);
  });

  it('a square grid: half-laps at every crossing, ends one overhang past the end joints', () => {
    const plan = buildLines(base([H(100), H(200), H(300), V(100), V(200), V(300)]));
    expect(plan.ribs).toHaveLength(6);
    expect(plan.joints).toBe(9);
    expectBuildable(plan);
    expectInside(plan);
    for (const r of plan.ribs) {
      expect(r.length).toBeCloseTo(260, 9);
      expect(r.slots.map((s) => s.at)).toEqual([30, 130, 230].map((v) => expect.closeTo(v, 9)));
      // A (rank 0) is at the back: front slots only; B only back slots.
      for (const s of r.slots) expect(r.set === 0 ? s.front : s.back).toBe(30);
    }
    // One gang-cut stack per set.
    const groups = stackGroups(plan);
    expect(groups).toHaveLength(2);
    expect(groups.every((g) => g.members.length === 3 && g.members.every((m) => Math.abs(m.shift) < 1e-6))).toBe(true);
  });

  it('drops lines with fewer than two joints, and joints stay an overhang inside the edges', () => {
    // V(20) is closer to the edge than the overhang, so it has no joints; H(380) likewise.
    const plan = buildLines(base([H(100), H(200), H(380), V(100), V(200), V(20)]));
    expect(plan.ribs.map((r) => r.id).sort()).toEqual(['A1', 'A2', 'B1', 'B2']);
    expect(plan.dropped).toBe(2);
  });

  it('cuts back a rib end that would run into a rib it has no joint with', () => {
    // V(315) may only have joints above y = 215, so its joints are A(230) and A(300) and it
    // would run down to y = 200, into A(200)'s overhang past V(300), which ends at x = 330.
    const lines = [H(200), H(230), H(300), V(100), V(300), V(315, 1, { lo: 215 })];
    const plan = buildLines(base(lines));
    const v3 = plan.ribs.find((r) => r.set === 1 && Math.abs(r.start[0] - 315) < 1e-6)!;
    const a1 = plan.ribs.find((r) => r.set === 0 && Math.abs(r.start[1] - 200) < 1e-6)!;
    expect(v3.slots.map((s) => s.crossing[0])).not.toContain(a1.id);
    expect([...v3.trimmedBy, ...a1.trimmedBy].length).toBeGreaterThan(0);
    expectBuildable(plan);
  });

  it('flags near-parallel ribs closer than the thickness', () => {
    const plan = buildLines(base([H(100), H(105), H(200), V(100), V(200)]));
    expect(plan.clashes).toHaveLength(1);
  });

  it('three lines through one point make overlapping slots', () => {
    const d: [number, number] = [Math.SQRT1_2, Math.SQRT1_2];
    const plan = buildLines(base([H(100), H(200), H(300), V(100), V(200), V(300), { set: 2, rank: 2, p: [200, 200], dir: d }]));
    expect(minWeb(plan)).toBeLessThan(0);
  });

  it('stacks in rank order: the set further forward is slotted from the back', () => {
    const plan = buildLines(base([H(100, 1), H(200, 1), V(100, 0), V(200, 0)]));
    for (const r of plan.ribs) for (const s of r.slots) expect(s.back !== null).toBe(r.set === 0);
    expect(plan.order[0].set).toBe(1);
    expectBuildable(plan);
  });

  it('cyclic ranks: the front set is last and the next set is first', () => {
    expect([0, 1, 2, 3].map((s) => cyclicRank(s, 1, 4))).toEqual([2, 3, 0, 1]);
  });

  it('nests one blank height per set', () => {
    const plan = buildLines(base([H(100), H(200), V(100), V(200)], { depthAt: (x) => 40 + x / 10 }));
    const nest = nestLines(plan, { sheet: { width: 2440, height: 1220 }, kerf: 2 });
    expect(nest.placements).toHaveLength(4);
    for (const p of nest.placements) expect(p.h).toBe(nest.blankHeight[p.rib.set]);
  });
});
