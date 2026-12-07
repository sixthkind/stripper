import { describe, expect, it } from 'vitest';
import { DEFAULT_PARAMS, type DesignParams } from './params';
import { DEFAULT_CURVE, makeCurve } from './curve';
import { solve } from './dimensions';
import { buildCuts } from './cuts';
import { buildStripTriangles, depthTotal } from './assembly';
import { buildTemplateSVG } from './template';

const IN = 25.4;

function base(overrides: Partial<DesignParams> = {}): DesignParams {
  return {
    ...DEFAULT_PARAMS,
    curve: { ...DEFAULT_CURVE },
    thickness: 0.5 * IN,
    amplitude: 1 * IN,
    waveDepthRatio: 0.1,
    sheetWidth: 24 * IN,
    sheetHeight: 18 * IN,
    kerf: 0.125 * IN,
    ...overrides,
  };
}

describe('curve', () => {
  it('normalises every preset into [-1, 1]', () => {
    for (const preset of ['sine', 'triangle', 'harmonic', 'complex', 'flat'] as const) {
      const g = makeCurve({ ...DEFAULT_CURVE, preset });
      let min = Infinity;
      let max = -Infinity;
      for (let i = 0; i <= 500; i++) {
        const v = g(i / 500);
        min = Math.min(min, v);
        max = Math.max(max, v);
      }
      expect(min).toBeGreaterThanOrEqual(-1.00001);
      expect(max).toBeLessThanOrEqual(1.00001);
      if (preset !== 'flat') expect(max).toBeGreaterThan(0.98);
    }
  });
});

describe('sheet-first dimension solver', () => {
  const s = solve(base());

  it('computes the strip count, sheet cut band and finished depth', () => {
    expect(s.N).toBe(14);
    expect(s.finishedWidth).toBeCloseTo(24 * IN, 6);
    expect(s.patternHeight).toBeCloseTo(444.5, 6);
    expect(s.finishedDepth).toBeCloseTo(14 * 12.7, 6);
    expect(s.waveDepth).toBeCloseTo(44.45, 6);
    expect(s.waste).toBeCloseTo(12.7, 6);
    expect(s.errors).toEqual([]);
  });

  it('makes the assembled piece only one strip tall (A + 2w), not N*A + 2w', () => {
    // 1 in amplitude + 2 x 1.75 in wave depth = 4.5 in, not 17.5 in.
    expect(s.finishedHeight).toBeCloseTo(4.5 * IN, 6);
    expect(s.finishedHeight).toBeCloseTo(s.amplitude + 2 * s.waveDepth, 6);
    expect(s.finishedHeight).toBeLessThan(s.patternHeight / 3);
  });

  it('keeps the cut band on the sheet equal to N*A + 2w', () => {
    expect(s.patternHeight).toBeCloseTo(s.N * s.amplitude + 2 * s.waveDepth, 6);
  });

  it('fits inside the sheet with equal top/bottom waste', () => {
    expect(s.patternHeight + s.waste).toBeCloseTo(s.sheetHeight, 6);
  });
});

describe('finished-first dimension solver', () => {
  const sheet = solve(base());
  const f = solve(
    base({
      mode: 'finished',
      finishedWidth: sheet.finishedWidth,
      finishedDepth: sheet.finishedDepth,
      finishedHeight: sheet.finishedHeight,
    }),
  );

  it('round-trips sheet-first results exactly', () => {
    expect(f.N).toBe(sheet.N);
    expect(f.amplitude).toBeCloseTo(sheet.amplitude, 6);
    expect(f.finishedHeight).toBeCloseTo(sheet.finishedHeight, 6);
    expect(f.finishedDepth).toBeCloseTo(sheet.finishedDepth, 6);
    expect(f.waveDepth).toBeCloseTo(sheet.waveDepth, 6);
    expect(f.patternHeight).toBeCloseTo(sheet.patternHeight, 6);
    expect(f.errors).toEqual([]);
  });

  it('quantises depth to a whole number of plywood sheets', () => {
    const params = base({ mode: 'finished', finishedDepth: 180, finishedHeight: 450 });
    const odd = solve(params);
    expect(odd.finishedDepth / params.thickness).toBeCloseTo(odd.N, 6);
    expect(odd.finishedDepth).toBeCloseTo(odd.N * params.thickness, 6);
    expect(odd.warnings.some((w) => w.includes('quantised'))).toBe(true);
  });

  it('derives a short finished height when amplitude is pinned', () => {
    const pinned = solve(
      base({
        mode: 'finished',
        pinAmplitude: true,
        finishedWidth: 600,
        finishedDepth: 10 * 12.7,
        amplitude: 25.4,
      }),
    );
    expect(pinned.N).toBe(10);
    expect(pinned.finishedHeight).toBeCloseTo(pinned.amplitude + 2 * pinned.waveDepth, 6);
    expect(pinned.patternHeight).toBeCloseTo(
      pinned.N * pinned.amplitude + 2 * pinned.waveDepth,
      6,
    );
    expect(pinned.finishedHeight).toBeLessThan(pinned.patternHeight);
  });

  it('uses a much taller sheet than the finished piece', () => {
    expect(f.sheetHeight).toBeGreaterThan(f.finishedHeight * 3);
  });
});

describe('validation', () => {
  it('rejects an amplitude smaller than kerf + minimum strip width', () => {
    const s = solve(base({ amplitude: 2 }));
    expect(s.errors.some((e) => e.includes('cuttable minimum'))).toBe(true);
  });

  it('clamps wave depth so at least two strips remain', () => {
    const s = solve(base({ waveDepthRatio: 0.45 }));
    expect(s.N).toBeGreaterThanOrEqual(2);
    expect(s.patternHeight).toBeLessThanOrEqual(s.sheetHeight + 1e-6);
  });
});

describe('cut lines (flat template — unchanged by the assembly fix)', () => {
  const p = base();
  const s = solve(p);
  const layout = buildCuts(s, makeCurve(p.curve), 100);

  it('produces N+1 sequential cut lines', () => {
    expect(layout.lines.length).toBe(s.N + 1);
    expect(layout.xs.length).toBe(101);
    for (const line of layout.lines) expect(line.length).toBe(layout.xs.length);
  });

  it('spaces every cut line by exactly one amplitude step (sequential cuts)', () => {
    for (let j = 0; j < layout.N; j++) {
      for (let k = 0; k < layout.xs.length; k++) {
        expect(layout.lines[j + 1][k] - layout.lines[j][k]).toBeCloseTo(layout.A, 9);
      }
    }
  });

  it('never intersects and stays inside the sheet', () => {
    for (let k = 0; k < layout.xs.length; k++) {
      for (let j = 0; j <= layout.N; j++) {
        expect(layout.lines[j][k]).toBeGreaterThanOrEqual(-1e-6);
        expect(layout.lines[j][k]).toBeLessThanOrEqual(layout.H + 1e-6);
      }
      for (let j = 0; j < layout.N; j++) {
        expect(layout.lines[j + 1][k]).toBeGreaterThan(layout.lines[j][k]);
      }
    }
    expect(layout.minY).toBeCloseTo(s.waste / 2, 6);
    expect(layout.maxY).toBeCloseTo(layout.H - s.waste / 2, 6);
  });

  it('gives every strip the same aligned height band', () => {
    expect(layout.alignedBottom.length).toBe(layout.xs.length);
    expect(layout.alignedTop.length).toBe(layout.xs.length);
    for (let k = 0; k < layout.xs.length; k++) {
      expect(layout.alignedTop[k] - layout.alignedBottom[k]).toBeCloseTo(layout.A, 9);
      expect(layout.alignedBottom[k]).toBeGreaterThanOrEqual(-1e-6);
      expect(layout.alignedTop[k]).toBeLessThanOrEqual(s.finishedHeight + 1e-6);
    }
  });
});

describe('assembly geometry', () => {
  const p = base();
  const s = solve(p);
  const layout = buildCuts(s, makeCurve(p.curve), 40);

  it('emits finite triangle data for every strip', () => {
    for (let i = 0; i < layout.N; i++) {
      const tris = buildStripTriangles(layout, i, p.thickness, 0);
      expect(tris.length).toBeGreaterThan(0);
      expect(tris.length % 9).toBe(0);
      expect(Array.from(tris).every(Number.isFinite)).toBe(true);
    }
  });

  it('puts every strip at the same height (top/bottom independent of depth)', () => {
    const yValues = (i: number): number[] => {
      const tris = buildStripTriangles(layout, i, p.thickness, 0);
      const set = new Set<number>();
      for (let k = 1; k < tris.length; k += 3) set.add(Math.round(tris[k] * 1000) / 1000);
      return [...set].sort((a, b) => a - b);
    };
    expect(yValues(0)).toEqual(yValues(7));
    expect(yValues(0)).toEqual(yValues(layout.N - 1));
  });

  it('never exceeds the short assembled height', () => {
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < layout.N; i++) {
      const tris = buildStripTriangles(layout, i, p.thickness, 0);
      for (let k = 1; k < tris.length; k += 3) {
        minY = Math.min(minY, tris[k]);
        maxY = Math.max(maxY, tris[k]);
      }
    }
    expect(minY).toBeGreaterThanOrEqual(-1e-6);
    expect(maxY).toBeLessThanOrEqual(s.finishedHeight + 1e-6);
    expect(maxY - minY).toBeLessThan(s.patternHeight * 0.5);
  });

  it('omits coincident internal faces when packed, restores them when exploded', () => {
    const packed = buildStripTriangles(layout, 5, p.thickness, 0);
    const exploded = buildStripTriangles(layout, 5, p.thickness, 2);
    expect(exploded.length).toBeGreaterThan(packed.length);
  });

  it('packs to N*T with no explode and adds gaps when exploded', () => {
    expect(depthTotal(s.N, p.thickness, 0)).toBeCloseTo(s.finishedDepth, 6);
    expect(depthTotal(s.N, p.thickness, 5)).toBeCloseTo(
      s.finishedDepth + (s.N - 1) * 5,
      6,
    );
  });
});

describe('SVG template', () => {
  const p = base();
  const s = solve(p);
  const layout = buildCuts(s, makeCurve(p.curve), 60);
  const svg = buildTemplateSVG(layout, s, p);

  it('is a self-contained 1:1 SVG with the right physical size', () => {
    expect(svg.startsWith('<svg xmlns=')).toBe(true);
    expect(svg).toContain('mm"');
    expect(svg).toContain('viewBox=');
    expect(svg.trim().endsWith('</svg>')).toBe(true);
  });

  it('contains one path per cut line', () => {
    const cuts = svg.match(/stroke="#c0392b"/g) ?? [];
    expect(cuts.length).toBe(s.N + 1);
  });

  it('clips cleanly to a tile viewBox for tiled printing', () => {
    const tile = buildTemplateSVG(layout, s, p, {
      viewBox: { x: 0, y: 0, w: 200, h: 200 },
      widthMM: 200,
      heightMM: 200,
    });
    expect(tile).toContain('viewBox="0 0 200 200"');
    expect(tile).toContain('width="200mm"');
  });
});
