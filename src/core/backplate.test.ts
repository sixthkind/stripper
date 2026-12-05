import { describe, expect, it } from 'vitest';
import { defaultDesign } from './defaults';
import { buildCutPlan } from './cuts';
import { assemble } from './assembly';
import { plateBox } from './backplate';
import { WOOD_ORDER, WOODS } from './wood';
import { parseDesign } from '../export/project';
import { buildTemplate } from '../export/template';

describe('backplate', () => {
  it('sits directly behind the piece with an even border', () => {
    const d = { ...defaultDesign(), alignment: 'back' as const };
    const asm = assemble(buildCutPlan(d), d.alignment);
    const bp = { ...d.backplate, enabled: true, margin: 40, thickness: 12 };
    const b = plateBox(bp, asm);
    expect(b.x1 - b.x0).toBeCloseTo(asm.bounds.max[0] - asm.bounds.min[0] + 80);
    expect(b.y1 - b.y0).toBeCloseTo(asm.bounds.max[1] - asm.bounds.min[1] + 80);
    expect(b.z1).toBeCloseTo(asm.bounds.min[2]);
    expect(b.z1 - b.z0).toBeCloseTo(12);
  });

  it('resting strips touch the plate at their contact points', () => {
    const d = { ...defaultDesign(), alignment: 'sheet' as const, restOnBack: true };
    d.pattern = { ...d.pattern, preset: 'perlin' };
    const asm = assemble(buildCutPlan(d), 'sheet', { restOnBack: true });
    const b = plateBox({ ...d.backplate, enabled: true }, asm);
    for (const s of asm.strips) expect(Math.min(...s.zBack) - b.z1).toBeCloseTo(0, 6);
  });

  it('is off by default and old projects get default backplate + wood', () => {
    const d = defaultDesign();
    expect(d.backplate.enabled).toBe(false);
    const old = parseDesign(JSON.stringify({ design: { pitch: 30, paint: { mode: 'solid' } } }));
    expect(old.backplate).toEqual(d.backplate);
    expect(old.paint.wood).toBe('birch');
    expect(old.paint.mode).toBe('solid');
  });

  it('is noted on the cutting template', () => {
    const d = defaultDesign();
    const t = buildTemplate(d, buildCutPlan(d), { fills: false, kerfLines: false, plate: { w: 600, h: 680, t: 12, surface: 'walnut' } });
    expect(t.prims.some((p) => p.k === 'text' && p.text.includes('Backplate: cut 600 mm × 680 mm × 12 mm (walnut)'))).toBe(true);
  });
});

describe('wood types', () => {
  it('range from light to dark', () => {
    const lum = (hex: string) => {
      const n = parseInt(hex.slice(1), 16);
      return 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
    };
    const l = WOOD_ORDER.map((w) => lum(WOODS[w].face[0]));
    expect(l[0]).toBeGreaterThan(l[l.length - 1] + 100); // maple far lighter than wenge
    expect(WOOD_ORDER.length).toBe(7);
    for (const w of WOOD_ORDER) {
      expect(WOODS[w].face.length).toBeGreaterThanOrEqual(2);
      expect(WOODS[w].plies.length).toBe(2);
    }
  });
});
