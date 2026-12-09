import { describe, expect, it } from 'vitest';
import { defaultHex, defaultKagome } from '../core/defaults';
import { buildKagomePlan } from './kagome';
import { buildHexPlan } from './hex';
import { nestLines, stackGroups } from './lines';
import { validateLines } from './linesValidate';
import { expectBuildable, expectInside, minWeb } from './linesTestUtil';
import type { KagomeDesign } from '../core/types';

const kag = (patch: Partial<KagomeDesign> = {}): KagomeDesign => ({ ...defaultKagome(), ...patch });

const VARIANTS: Partial<KagomeDesign>[] = [{}, { shift: 0.5 }, { shift: 0.2, pitch: 110, orientation: 'vertical' }, { shift: 0.42, frontSet: 2, width: 1200, height: 600 }];

describe('kagome slider', () => {
  it('every variant is buildable: two ribs per joint at 60°', () => {
    for (const v of VARIANTS) {
      const g = kag(v);
      const plan = buildKagomePlan(g);
      expectBuildable(plan);
      expectInside(plan);
      for (const r of plan.ribs) for (const s of r.slots) expect(s.angle).toBeCloseTo(60, 6);
    }
  });

  it('the defaults pass every check', () => {
    const g = kag();
    const plan = buildKagomePlan(g);
    expect(validateLines(g, plan, nestLines(plan, g)).filter((i) => i.severity !== 'info')).toEqual([]);
  });

  it('crossings along every rib alternate 2·pitch·shift and 2·pitch·(1 − shift) apart', () => {
    for (const v of VARIANTS) {
      const g = kag(v);
      const plan = buildKagomePlan(g);
      const short = 2 * g.pitch * g.shift;
      const long = 2 * g.pitch * (1 - g.shift);
      for (const r of plan.ribs) {
        const gaps = r.slots.slice(1).map((s, k) => s.at - r.slots[k].at);
        gaps.forEach((d, k) => {
          expect(Math.min(Math.abs(d - short), Math.abs(d - long))).toBeLessThan(1e-6);
          if (k) expect(Math.abs(d - gaps[k - 1]) < 1e-6).toBe(Math.abs(short - long) < 1e-6);
        });
      }
    }
  });

  it('a small triangle of side 2·pitch·shift is centred on the piece', () => {
    const g = kag();
    const plan = buildKagomePlan(g);
    const c = [g.width / 2, g.height / 2];
    const pts = new Map<string, number[]>();
    for (const r of plan.ribs) for (const s of r.slots) pts.set(`${s.x.toFixed(4)},${s.y.toFixed(4)}`, [s.x, s.y]);
    const near = [...pts.values()].sort((p, q) => Math.hypot(p[0] - c[0], p[1] - c[1]) - Math.hypot(q[0] - c[0], q[1] - c[1])).slice(0, 3);
    const side = 2 * g.pitch * g.shift;
    for (let k = 0; k < 3; k++) {
      const p = near[k];
      const q = near[(k + 1) % 3];
      expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeCloseTo(side, 6);
    }
    expect((near[0][0] + near[1][0] + near[2][0]) / 3).toBeCloseTo(c[0], 6);
    expect((near[0][1] + near[1][1] + near[2][1]) / 3).toBeCloseTo(c[1], 6);
  });

  it('at shift 0.5 it is the Hex pattern: same rib spacing, joints a pitch apart, same slot widths', () => {
    const g = kag({ shift: 0.5, pitch: 80 });
    const plan = buildKagomePlan(g);
    const hex = buildHexPlan({ ...defaultHex(), pitch: 80, thickness: g.thickness, clearance: g.clearance });
    for (const r of plan.ribs) for (let k = 1; k < r.slots.length; k++) expect(r.slots[k].at - r.slots[k - 1].at).toBeCloseTo(80, 6);
    expect(plan.ribs[0].slots[0].width).toBeCloseTo(hex.slotWidth, 9);
    // Neighbouring parallel ribs are √3 × pitch apart in both.
    const off = (r: { start: [number, number]; dir: [number, number] }) => -r.dir[1] * r.start[0] + r.dir[0] * r.start[1];
    const a = plan.bySet[0].map(off).sort((p, q) => p - q);
    const h = hex.bySet.a.map(off).sort((p, q) => p - q);
    expect(a[1] - a[0]).toBeCloseTo(Math.sqrt(3) * 80, 6);
    expect(h[1] - h[0]).toBeCloseTo(Math.sqrt(3) * 80, 6);
  });

  it('shift 0 is tri-grid: three ribs meet at every joint, which the checks reject', () => {
    const g = kag({ shift: 0 });
    const plan = buildKagomePlan(g);
    expect(minWeb(plan)).toBeLessThan(0);
    expect(validateLines(g, plan, nestLines(plan, g)).some((i) => i.severity === 'error')).toBe(true);
  });

  it('it repeats, so each set is gang-cut in at most two stacks', () => {
    for (const v of VARIANTS) {
      const plan = buildKagomePlan(kag(v));
      const groups = stackGroups(plan);
      for (let set = 0; set < 3; set++) expect(groups.filter((gr) => gr.set === set).length).toBeLessThanOrEqual(2);
    }
  });
});
