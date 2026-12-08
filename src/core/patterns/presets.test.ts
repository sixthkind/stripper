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
