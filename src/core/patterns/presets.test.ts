import { describe, expect, it } from 'vitest';
import { defaultDesign, defaultGrid } from '../defaults';
import { buildCutPlan } from '../cuts';
import { validate } from '../validate';
import { buildGridPlan, nestGrid } from '../grid';
import { validateGrid } from '../gridValidate';
import { DEFAULT_PRESET_PARAMS, EXPERIMENTAL_PRESETS, PRESET_COUNT, PRESET_LABELS, presetDisplacement } from './presets';
import type { PresetName } from '../types';

const NAMES = Object.keys(PRESET_LABELS) as PresetName[];
// Tuned to pass every check (saw radius included) at their defaults; older presets need only be error-free.
const TUNED: readonly PresetName[] = EXPERIMENTAL_PRESETS;
const ctx = { n: 60, aspect: 0.8 };

describe('pattern presets', () => {
  for (const name of NAMES) {
    it(`${name} stays in [-1, 1], uses the range and is continuous along each cut`, () => {
      const p = { ...DEFAULT_PRESET_PARAMS, phaseStep: 0.01 };
      let lo = Infinity, hi = -Infinity, jump = 0;
      for (let s = 0; s < 60; s++) {
        let prev = NaN;
        for (let v = 0; v <= 1.0001; v += 0.002) {
          const d = presetDisplacement(name, p, { s, u: s / 60 }, v, ctx);
          expect(Number.isFinite(d)).toBe(true);
          lo = Math.min(lo, d);
          hi = Math.max(hi, d);
          if (!Number.isNaN(prev)) jump = Math.max(jump, Math.abs(d - prev));
          prev = d;
        }
      }
      expect(lo).toBeGreaterThanOrEqual(-1);
      expect(hi).toBeLessThanOrEqual(1);
      expect(hi - lo).toBeGreaterThan(0.8);
      // No steps: a cut must be a smooth curve the saw can follow.
      expect(jump).toBeLessThan(0.15);
    });
  }

  it('spiral closes on itself (no seam at the negative x axis)', () => {
    const p = { ...DEFAULT_PRESET_PARAMS, across: 3, cx: 0.5, cy: 0.5 };
    const above = presetDisplacement('spiral', p, { s: 10, u: 0.2 }, 0.5001, { n: 60, aspect: 1 });
    const below = presetDisplacement('spiral', p, { s: 10, u: 0.2 }, 0.4999, { n: 60, aspect: 1 });
    expect(Math.abs(above - below)).toBeLessThan(0.01);
  });

  it('seeded presets change with the seed', () => {
    for (const name of ['dunes', 'ridges', 'terraces', 'pebbles', 'raindrops'] as PresetName[]) {
      const a = presetDisplacement(name, { ...DEFAULT_PRESET_PARAMS, seed: 1 }, { s: 20, u: 0.33 }, 0.41, ctx);
      const b = presetDisplacement(name, { ...DEFAULT_PRESET_PARAMS, seed: 7 }, { s: 20, u: 0.33 }, 0.41, ctx);
      expect(a).not.toBeCloseTo(b, 3);
    }
  });

  for (const name of NAMES) {
    it(`${name} is buildable in Strips and Grid at default settings`, () => {
      // Picking a preset sets its own count, as the UI does.
      const params = { ...DEFAULT_PRESET_PARAMS, count: PRESET_COUNT[name] ?? DEFAULT_PRESET_PARAMS.count };
      const d = defaultDesign();
      d.pattern = { ...d.pattern, kind: 'preset', preset: name, params: { ...d.pattern.params, ...params } };
      const issues = validate(d, buildCutPlan(d)).filter((i) => i.severity === 'error' || (TUNED.includes(name) && i.severity !== 'info'));
      expect(issues.map((e) => e.message)).toEqual([]);

      const g = defaultGrid();
      g.pattern = { ...g.pattern, kind: 'preset', preset: name, params: { ...g.pattern.params, count: params.count } };
      const plan = buildGridPlan(g);
      const gissues = validateGrid(g, plan, nestGrid(plan, g)).filter((i) => i.severity === 'error' || (TUNED.includes(name) && i.severity !== 'info'));
      expect(gissues.map((e) => e.message)).toEqual([]);
    });
  }
});

describe('side taper strength', () => {
  it('scales the taper from none to full', async () => {
    const { presetDisplacement, DEFAULT_PRESET_PARAMS } = await import('./presets');
    const ctx = { n: 20, aspect: 1 };
    const pt = { s: 1, u: 0.1 };
    const at = (patch: object) => presetDisplacement('ripple', { ...DEFAULT_PRESET_PARAMS, ...patch }, pt, 0.3, ctx);
    const raw = at({ taper: false });
    expect(at({ taper: true, taperStrength: 0 })).toBeCloseTo(raw);
    expect(at({ taper: true, taperStrength: 1 })).toBeCloseTo(raw * Math.sin(Math.PI * 0.1));
    const half = at({ taper: true, taperStrength: 0.5 });
    expect(half).toBeCloseTo(raw * (0.5 + 0.5 * Math.sin(Math.PI * 0.1)));
  });

  it('starts the taper a set fraction in from each side', async () => {
    const { presetDisplacement, DEFAULT_PRESET_PARAMS } = await import('./presets');
    const ctx = { n: 20, aspect: 1 };
    const at = (u: number, patch: object) => presetDisplacement('ripple', { ...DEFAULT_PRESET_PARAMS, ...patch }, { s: 1, u }, 0.3, ctx);
    const narrow = { taper: true, taperStart: 0.2 };
    // Untouched inside the start, tapered towards the side, symmetric on both sides.
    expect(at(0.3, narrow)).toBeCloseTo(at(0.3, { taper: false }));
    expect(at(0.1, narrow)).toBeCloseTo(at(0.1, { taper: false }) * Math.sin(Math.PI / 4));
    expect(at(0.9, narrow)).toBeCloseTo(at(0.9, { taper: false }) * Math.sin(Math.PI / 4));
    expect(at(0, narrow)).toBeCloseTo(0);
  });

  it('tapers strips over the whole piece even when gaps spread them past the pattern width', () => {
    const base = defaultDesign();
    const d = { ...base, gap: 15, pattern: { ...base.pattern, preset: 'wave' as const, params: { ...base.pattern.params, taper: true, taperStart: 0.1 } } };
    const plan = buildCutPlan(d);
    const n = plan.cuts.length - 1;
    const swing = (c: { x: number[] }) => Math.max(...c.x) - Math.min(...c.x);
    // A cut 20% in from the side is past the taper and keeps its full swing; only the outer cuts are flat.
    const ref = buildCutPlan({ ...d, pattern: { ...d.pattern, params: { ...d.pattern.params, taper: false } } });
    const k = Math.round(n * 0.2);
    expect(swing(plan.cuts[k])).toBeCloseTo(swing(ref.cuts[k]), 3);
    expect(swing(plan.cuts[0])).toBeLessThan(0.01);
    expect(swing(plan.cuts[n])).toBeLessThan(0.01);
  });
});
