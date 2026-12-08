import { describe, expect, it } from 'vitest';
import { defaultDesign } from './defaults';
import { buildCutPlan } from './cuts';
import { assemble } from './assembly';
import { resolveLayout } from './dimensions';
import { perlin2, warpedPerlin } from './patterns/perlin';
import { presetDisplacement } from './patterns/presets';
import type { Design, PresetName } from './types';

function finishedDesign(gap: number, preset: PresetName): Design {
  const d = defaultDesign();
  d.dimMode = 'finished';
  d.finished = { width: 600, height: 600 };
  d.sheet = { ...d.sheet, thickness: 18 };
  d.gap = gap;
  d.alignment = 'sheet';
  d.pattern = { ...d.pattern, kind: 'preset', preset };
  return d;
}

describe('gaps between strips', () => {
  it('positions strips at thickness + gap', () => {
    const d = finishedDesign(6, 'wave');
    const asm = assemble(buildCutPlan(d), 'back');
    asm.strips.forEach((s, i) => {
      expect(s.x0).toBeCloseTo(i * 24);
      expect(s.x1 - s.x0).toBeCloseTo(18);
    });
  });

  it('finished mode keeps the requested width by using fewer strips', () => {
    const a = resolveLayout(finishedDesign(0, 'wave'));
    const b = resolveLayout(finishedDesign(18, 'wave'));
    expect(b.stripCount).toBeLessThan(a.stripCount);
    expect(Math.abs(b.finishedWidth - 600)).toBeLessThan(18);
    expect(b.patternWidth).toBe(a.patternWidth);
  });

  for (const preset of ['wave', 'perlin', 'flow', 'ripple'] as PresetName[]) {
    it(`does not stretch the pattern (${preset})`, () => {
      // 600 wide, t = 18: gap 0 → 33 strips at 18 mm pitch, gap 18 → 17 strips at 36 mm.
      // Both are 594 mm wide, so strip i with the gap sits exactly where strip 2i sits
      // without it and must show the same front profile.
      const plain = assemble(buildCutPlan(finishedDesign(0, preset)), 'sheet');
      const gapped = assemble(buildCutPlan(finishedDesign(18, preset)), 'sheet');
      expect(gapped.strips.length).toBe(17);
      for (let i = 1; i < gapped.strips.length; i++) {
        const a = gapped.strips[i];
        const b = plain.strips[2 * i];
        expect(a.x0).toBeCloseTo(b.x0);
        a.zFront.forEach((z, j) => expect(z).toBeCloseTo(b.zFront[j], 6));
      }
    });
  }

  it('sheet mode keeps strip count and widens the piece', () => {
    const d = { ...defaultDesign(), gap: 0 };
    const a = resolveLayout(d);
    const b = resolveLayout({ ...d, gap: 5 });
    expect(b.stripCount).toBe(a.stripCount);
    expect(b.finishedWidth).toBeCloseTo(a.finishedWidth + (a.stripCount - 1) * 5);
  });
});

describe('perlin noise', () => {
  it('is deterministic per seed and differs between seeds', () => {
    expect(perlin2(1.3, 2.7, 5)).toBe(perlin2(1.3, 2.7, 5));
    expect(perlin2(1.3, 2.7, 5)).not.toBe(perlin2(1.3, 2.7, 6));
  });

  it('is zero on lattice points and continuous', () => {
    expect(perlin2(3, 4, 1)).toBeCloseTo(0);
    const a = warpedPerlin(0.5, 0.5, 2, 4, 0.5, 1.5);
    const b = warpedPerlin(0.5001, 0.5, 2, 4, 0.5, 1.5);
    expect(Math.abs(a - b)).toBeLessThan(0.01);
  });

  it('presets stay within [-1, 1] and use the range', () => {
    const p = { ...defaultDesign().pattern.params, warp: 2, octaves: 5 };
    for (const name of ['perlin', 'flow'] as PresetName[]) {
      let lo = Infinity, hi = -Infinity;
      for (let s = 0; s < 60; s++) {
        for (let v = 0; v <= 1; v += 0.01) {
          const d = presetDisplacement(name, p, { s, u: s / 60 }, v, { n: 60, aspect: 1 });
          lo = Math.min(lo, d);
          hi = Math.max(hi, d);
        }
      }
      expect(lo).toBeGreaterThanOrEqual(-1);
      expect(hi).toBeLessThanOrEqual(1);
      expect(hi - lo).toBeGreaterThan(1);
    }
  });
});

describe('image pattern width', () => {
  it('stretches the image across the full finished width, with or without gaps', async () => {
    const { sampleHeightmap } = await import('./patterns/heightmap');
    // A horizontal ramp: brightness = position across the image.
    const w = 101, h = 3, data: number[] = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.push(x / (w - 1));
    const hm = { w, h, data, name: 'ramp' };
    for (const gap of [0, 12]) {
      const d = defaultDesign();
      d.gap = gap;
      d.pattern = { ...d.pattern, kind: 'heightmap', heightmap: hm, image: { ...d.pattern.image, mode: 'grayscale' } };
      const plan = buildCutPlan(d);
      const n = plan.strips.length;
      const t = plan.layout.thickness;
      const widths = plan.strips.map((s) => s.back[50] - s.front[50]);
      // width = pitch + A·(2h − 1): recover the sampled brightness per strip.
      const hs = widths.map((wd) => (wd - d.pitch) / (2 * d.amplitude) + 0.5);
      // First and last strips sample the image's outer edges (their centres).
      expect(hs[0]).toBeCloseTo(t / 2 / plan.layout.finishedWidth, 2);
      expect(hs[n - 1]).toBeCloseTo(1 - t / 2 / plan.layout.finishedWidth, 2);
      // Never clamped: all strips get distinct samples.
      expect(new Set(hs.map((v) => v.toFixed(4))).size).toBe(n);
      expect(sampleHeightmap(hm, 0.5, 0.5)).toBeCloseTo(0.5);
    }
  });
});

describe('image aspect ratio', () => {
  it('keeps the image proportions: full width, height = width × h/w, centred', () => {
    // Vertical ramp: brightness 1 at the top row of the image, 0 at the bottom.
    const w = 50, h = 25, data: number[] = []; // 2:1 landscape image
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.push(1 - y / (h - 1));
    const d = defaultDesign();
    d.pattern = { ...d.pattern, kind: 'heightmap', heightmap: { w, h, data, name: 'vramp' }, image: { ...d.pattern.image, mode: 'grayscale' } };
    const plan = buildCutPlan(d);
    const W = plan.layout.finishedWidth; // 29 × 18 = 522
    const L = plan.layout.sheetLength; // 600
    const imgH = W / 2; // keeps 2:1
    const s = plan.strips[5];
    const bright = (j: number) => (s.back[j] - s.front[j] - d.pitch) / (2 * d.amplitude) + 0.5;
    const at = (y: number) => plan.ys.reduce((best, yy, j) => (Math.abs(yy - y) < Math.abs(plan.ys[best] - y) ? j : best), 0);
    // Centre of the piece = middle of the image.
    expect(bright(at(L / 2))).toBeCloseTo(0.5, 1);
    // Halfway from the centre to the image's top edge = 75 % up the image.
    const jq = at(L / 2 + imgH / 4);
    expect(bright(jq)).toBeCloseTo(0.5 + (plan.ys[jq] - L / 2) / imgH, 2);
    // Beyond the image (piece is taller than the 261 mm image): edge rows continue.
    expect(bright(plan.ys.length - 1)).toBeCloseTo(1, 5);
    expect(bright(0)).toBeCloseTo(0, 5);
  });
});
