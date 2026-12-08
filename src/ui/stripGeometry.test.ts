import { describe, expect, it } from 'vitest';
import { defaultDesign } from '../core/defaults';
import { buildCutPlan } from '../core/cuts';
import { assemble } from '../core/assembly';
import { buildStripGeometry } from './stripGeometry';

describe('strip geometry', () => {
  it('passes a side index for the two glue faces', () => {
    const d = defaultDesign();
    const asm = assemble(buildCutPlan(d), 'sheet');
    const sides = new Set<string>();
    buildStripGeometry(asm.strips[0], asm.ys, (face, _y, side) => {
      if (face === 'side') sides.add(String(side));
      return [1, 1, 1];
    });
    expect([...sides].sort()).toEqual(['0', '1']);
  });

  for (const alignment of ['back', 'front', 'center', 'sheet'] as const) {
    it(`triangles wind outward (${alignment})`, () => {
      const d = defaultDesign();
      const asm = assemble(buildCutPlan(d), alignment);
      for (const s of asm.strips.slice(0, 5)) {
        const g = buildStripGeometry(s, asm.ys);
        const p = g.getAttribute('position').array;
        const n = g.getAttribute('normal').array;
        expect(g.groups.length).toBe(3);
        expect(g.getAttribute('color').count).toBe(g.getAttribute('position').count);
        let bad = 0;
        for (let i = 0; i < p.length; i += 9) {
          const ab = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]];
          const ac = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]];
          const c = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
          if (Math.hypot(...c) < 1e-9) continue; // degenerate
          if (c[0] * n[i] + c[1] * n[i + 1] + c[2] * n[i + 2] <= 0) bad++;
        }
        expect(bad).toBe(0);
        g.computeBoundingBox();
        const bb = g.boundingBox!;
        expect(bb.max.x - bb.min.x).toBeCloseTo(d.sheet.thickness);
        expect(bb.max.y - bb.min.y).toBeCloseTo(d.sheet.length);
      }
    });
  }
});
