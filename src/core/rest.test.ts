import { describe, expect, it } from 'vitest';
import { defaultDesign } from './defaults';
import { buildCutPlan } from './cuts';
import { assemble, polygonCentroid, restingPose } from './assembly';
import type { Design, PresetName } from './types';

function design(preset: PresetName = 'wave', patch: Partial<Design> = {}): Design {
  const d = { ...defaultDesign(), straightEdges: true, alignment: 'sheet' as const, amplitude: 15, ...patch };
  d.pattern = { ...d.pattern, preset };
  return d;
}

describe('resting pose (2D)', () => {
  it('a flat-bottomed box does not tilt', () => {
    const r = restingPose([[0, 0], [100, 0], [100, 20], [0, 20]]);
    expect(Math.abs(Math.sin(r.angle))).toBeLessThan(1e-9);
  });

  it('a lopsided shape rolls until its centroid is over the contact edge', () => {
    // A heavy block whose bottom has a bump: initially resting on the bump's low corner,
    // the weight (to the right) tips it onto the bump and right foot.
    const poly: [number, number][] = [
      [0, 3], [10, 0], [20, 4], [200, 6], [200, 60], [0, 60],
    ];
    const r = restingPose(poly);
    const c = polygonCentroid(poly);
    const lo = Math.min(r.a[0], r.b[0]);
    const hi = Math.max(r.a[0], r.b[0]);
    expect(c[0]).toBeGreaterThanOrEqual(lo);
    expect(c[0]).toBeLessThanOrEqual(hi);
    expect(hi - lo).toBeGreaterThan(100);
  });
});

describe('rest on back (follow cut pattern)', () => {
  for (const preset of ['wave', 'perlin', 'flow', 'ripple', 'chirp'] as PresetName[]) {
    it(`every strip sits on the board on two points, balanced (${preset})`, () => {
      const d = design(preset);
      const asm = assemble(buildCutPlan(d), 'sheet', { restOnBack: true });
      for (const s of asm.strips) {
        // Nothing goes through the board; the back touches it.
        const zs = [...s.zBack, ...s.zFront];
        expect(Math.min(...zs)).toBeGreaterThan(-1e-6);
        expect(Math.min(...s.zBack)).toBeLessThan(1e-6);
        // Two distinct contact points, with the centre of mass between them.
        const [a, b] = s.contacts!;
        expect(b - a).toBeGreaterThan(1);
        const poly: [number, number][] = [
          ...s.yFront.map((y, j) => [y, s.zFront[j]] as [number, number]),
          ...s.yBack.map((y, j) => [y, s.zBack[j]] as [number, number]).reverse(),
        ];
        const [cy] = polygonCentroid(poly);
        expect(cy).toBeGreaterThanOrEqual(a - 1e-6);
        expect(cy).toBeLessThanOrEqual(b + 1e-6);
        // Back samples at the contact heights touch the board.
        const touching = s.zBack.filter((z) => z < 1e-6);
        expect(touching.length).toBeGreaterThanOrEqual(2);
      }
    });
  }

  it('strips stay rigid (only tilted and moved)', () => {
    const d = design('flow');
    const plan = buildCutPlan(d);
    const flat = assemble(plan, 'sheet');
    const rest = assemble(plan, 'sheet', { restOnBack: true });
    rest.strips.forEach((s, i) => {
      const f = flat.strips[i];
      for (let j = 0; j < s.zFront.length; j += 13) {
        const w0 = f.zFront[j] - f.zBack[j];
        const w1 = Math.hypot(s.yFront[j] - s.yBack[j], s.zFront[j] - s.zBack[j]);
        expect(w1).toBeCloseTo(w0, 6);
      }
      expect(Math.abs(s.tilt!)).toBeLessThan(0.2); // small tilts in practice
    });
  });

  it('a strip with a straight back does not tilt', () => {
    const d = design('wave');
    const asm = assemble(buildCutPlan(d), 'sheet', { restOnBack: true });
    const last = asm.strips[asm.strips.length - 1]; // back is the straight factory edge
    expect(Math.abs(last.tilt!)).toBeLessThan(1e-9);
    expect(last.contactsAlong![0]).toBeCloseTo(0);
    expect(last.contactsAlong![1]).toBeCloseTo(d.sheet.length);
  });

  it('only applies to follow-cut-pattern alignment', () => {
    const plan = buildCutPlan(design());
    const asm = assemble(plan, 'back', { restOnBack: true });
    expect(asm.strips.every((s) => s.contacts === undefined && s.zBack.every((z) => z === 0))).toBe(true);
  });

  it('is on by default for new and old designs', () => {
    expect(defaultDesign().restOnBack).toBe(true);
  });
});

describe('rocking check', () => {
  it('flags strips balanced on a single bump, and only those', async () => {
    const { validateAssembly } = await import('./validate');
    const d = design('flow');
    const asm = assemble(buildCutPlan(d), 'sheet', { restOnBack: true });
    const issues = validateAssembly(d, asm);
    const narrow = asm.strips.filter((s) => s.contactsAlong![1] - s.contactsAlong![0] < Math.max(30, 0.25 * d.sheet.length));
    expect(issues.length).toBe(narrow.length);
    expect(narrow.length).toBeGreaterThan(0); // the flow preset has one (strip 18)
    expect(issues[0].message).toMatch(/rock/);
    expect(validateAssembly({ ...d, restOnBack: false }, asm)).toEqual([]);
  });
});
