import { describe, expect, it } from 'vitest';
import { defaultDesign } from './defaults';
import { resolveLayout, stripsWidth } from './dimensions';
import { buildCutPlan, stripWidths } from './cuts';
import { assemble } from './assembly';
import { validate } from './validate';
import { evalKeyCurve } from './patterns/keyframes';
import type { Design } from './types';

const design = (patch: Partial<Design> = {}): Design => ({ ...defaultDesign(), straightEdges: true, gap: 0, ...patch });
const close = (a: number, b: number, eps = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(eps);

describe('dimensions', () => {
  it('fits strips into a sheet', () => {
    const d = design({ sheet: { width: 1000, length: 500, thickness: 12 }, pitch: 40, kerf: 2 });
    const l = resolveLayout(d);
    // floor((1000 + 2) / 42) = 23
    expect(l.stripCount).toBe(23);
    expect(l.finishedWidth).toBe(23 * 12);
    expect(l.requiredSheetWidth).toBeLessThanOrEqual(1000);
  });

  it('round-trips sheet → finished → sheet', () => {
    const d = design({ sheet: { width: 1000, length: 500, thickness: 12 } });
    const a = resolveLayout(d);
    const b = resolveLayout({
      ...d,
      dimMode: 'finished',
      finished: { width: a.finishedWidth, height: a.finishedHeight },
    });
    expect(b.stripCount).toBe(a.stripCount);
    expect(b.sheetLength).toBe(a.sheetLength);
    close(b.sheetWidth, a.requiredSheetWidth);
  });

  it('reserves margins when edges are cut', () => {
    const d = design({ straightEdges: false, amplitude: 10, kerf: 2 });
    const l = resolveLayout({ ...d, dimMode: 'finished', finished: { width: 180, height: 400 } });
    expect(l.stripCount).toBe(10);
    close(l.sheetWidth, stripsWidth(10, d.pitch, 2) + 2 * 12);
  });
});

describe('cut plan', () => {
  it('neighbouring strips share a cut, separated by the kerf', () => {
    const d = design();
    const plan = buildCutPlan(d);
    for (let i = 0; i < plan.strips.length - 1; i++) {
      const a = plan.strips[i];
      const b = plan.strips[i + 1];
      a.back.forEach((x, j) => close(b.front[j] - x, d.kerf));
    }
  });

  it('strip widths plus kerfs fill the used sheet width', () => {
    const d = design();
    const plan = buildCutPlan(d);
    const n = plan.strips.length;
    for (let j = 0; j < plan.ys.length; j += 17) {
      const sum = plan.strips.reduce((s, st) => s + stripWidths(st)[j], 0);
      close(sum + (n - 1) * d.kerf, stripsWidth(n, d.pitch, d.kerf), 1e-6);
    }
  });

  it('keeps factory edges straight and inside the sheet', () => {
    const plan = buildCutPlan(design());
    expect(plan.cuts[0].x.every((x) => x === 0)).toBe(true);
    const last = plan.cuts[plan.cuts.length - 1];
    expect(new Set(last.x).size).toBe(1);
  });

  it('starts with wavy outer edges', () => {
    expect(defaultDesign().straightEdges).toBe(false);
  });

  it('wavy outer cuts stay inside the sheet', () => {
    const d = design({ straightEdges: false });
    const plan = buildCutPlan(d);
    const minX = Math.min(...plan.cuts[0].x) - d.kerf / 2;
    const maxX = Math.max(...plan.cuts[plan.cuts.length - 1].x) + d.kerf / 2;
    expect(minX).toBeGreaterThanOrEqual(-1e-9);
    expect(maxX).toBeLessThanOrEqual(plan.layout.requiredSheetWidth + 1e-9);
  });

  it('widths stay positive while amplitude < pitch / 2', () => {
    const d = design({ amplitude: 19, pitch: 40 });
    const plan = buildCutPlan(d);
    for (const s of plan.strips) expect(Math.min(...stripWidths(s))).toBeGreaterThan(0);
  });

  it('heightmap mode produces the requested relief with back alignment', () => {
    const d = design();
    d.pattern = { ...d.pattern, kind: 'heightmap' };
    const plan = buildCutPlan(d);
    const asm = assemble(plan, 'back');
    for (const s of asm.strips) {
      for (const z of s.zFront) {
        expect(z).toBeGreaterThanOrEqual(d.pitch - d.amplitude - 1e-6);
        expect(z).toBeLessThanOrEqual(d.pitch + d.amplitude + 1e-6);
      }
    }
  });
});

describe('assembly', () => {
  it('back alignment makes a flat back', () => {
    const asm = assemble(buildCutPlan(design()), 'back');
    for (const s of asm.strips) expect(s.zBack.every((z) => z === 0)).toBe(true);
  });

  it('strips are thickness wide and adjacent', () => {
    const d = design();
    const asm = assemble(buildCutPlan(d), 'center');
    asm.strips.forEach((s, i) => {
      close(s.x0, i * d.sheet.thickness);
      close(s.x1 - s.x0, d.sheet.thickness);
    });
  });
});

describe('validation', () => {
  it('catches crossing cuts', () => {
    const d = design({ amplitude: 30, pitch: 20 });
    d.pattern = { ...d.pattern, params: { ...d.pattern.params, phaseStep: 0.25 } };
    const issues = validate(d, buildCutPlan(d));
    expect(issues.some((i) => i.severity === 'error' && /cross/.test(i.message))).toBe(true);
  });

  it('is quiet for a gentle design', () => {
    const d = design({ amplitude: 5 });
    const issues = validate(d, buildCutPlan(d));
    expect(issues.filter((i) => i.severity !== 'info')).toEqual([]);
  });
});

describe('keyframes', () => {
  it('passes through its points', () => {
    const pts = [
      { v: 0, d: 0 },
      { v: 0.4, d: 1 },
      { v: 1, d: -0.5 },
    ];
    pts.forEach((p) => close(evalKeyCurve(pts, p.v), p.d));
  });
});
