import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { defaultDesign, defaultSlats } from '../core/defaults';
import { buildSlatsPlan, slatAngle } from './slats';
import { validateSlats } from './slatsValidate';
import { buildSlatsTemplate } from './slatsTemplate';
import { slatMatrices } from './SlatsArtwork3D';
import { parseDesign } from '../export/project';
import { expectAscii } from './linesTestUtil';
import type { SlatsDesign } from '../core/types';

const sl = (patch: Partial<SlatsDesign> = {}): SlatsDesign => ({ ...defaultSlats(), ...patch });

describe('angled slats', () => {
  it('the defaults pass every check in both mappings, with angles within the limit', () => {
    for (const mapping of ['relief', 'shade'] as const) {
      const g = sl({ mapping });
      const plan = buildSlatsPlan(g);
      expect(plan.slats.length).toBeGreaterThan(5);
      expect(plan.collisions).toEqual([]);
      expect(plan.hitsWall).toEqual([]);
      for (const s of plan.slats) expect(Math.abs(s.angle)).toBeLessThanOrEqual(g.maxAngle + 1e-9);
      expect(validateSlats(g, plan).filter((i) => i.severity !== 'info')).toEqual([]);
    }
  });

  it('slats are pitch apart, centred, and inside the piece', () => {
    const g = sl();
    const plan = buildSlatsPlan(g);
    for (let i = 1; i < plan.slats.length; i++) expect(plan.slats[i].x - plan.slats[i - 1].x).toBeCloseTo(g.pitch, 9);
    expect((plan.slats[0].x + plan.slats[plan.slats.length - 1].x) / 2).toBeCloseTo(g.width / 2, 9);
    expect(plan.slats[0].x - g.slatWidth / 2).toBeGreaterThanOrEqual(0);
    expect(plan.slatLength).toBe(g.height - 2 * g.thickness - 2);
  });

  it('relief: no relief means flat slats; a slope up to the right turns the right edge forward', () => {
    expect(buildSlatsPlan(sl({ mapping: 'relief', relief: 0 })).slats.every((s) => s.angle === 0)).toBe(true);
    const g = sl({ mapping: 'relief' });
    expect(slatAngle(g, 0.5, 0.3)).toBeGreaterThan(0);
    expect(slatAngle(g, 0.5, -0.3)).toBeLessThan(0);
    expect(slatAngle(g, 0.5, 100)).toBe(g.maxAngle);
  });

  it('shade: brighter turns the slat further toward the light, never past it or the limit', () => {
    const g = sl({ mapping: 'shade', light: 40, maxAngle: 60 });
    let prev = -Infinity;
    for (let v = 0; v <= 1.0001; v += 0.05) {
      const a = slatAngle(g, v, 0);
      expect(a).toBeGreaterThanOrEqual(prev - 1e-9);
      expect(a).toBeGreaterThanOrEqual(-60 - 1e-9);
      expect(a).toBeLessThanOrEqual(40 + 1e-9);
      prev = a;
    }
    // Brightness cos(angle - light) rises with the value.
    expect(Math.cos(((slatAngle(g, 1, 0) - 40) * Math.PI) / 180)).toBeGreaterThan(Math.cos(((slatAngle(g, 0, 0) - 40) * Math.PI) / 180));
  });

  it('close slats at steep angles collide, and shallow rails hit the wall; both are errors', () => {
    const a = sl({ pitch: 40, relief: 300 });
    const pa = buildSlatsPlan(a);
    expect(pa.collisions.length).toBeGreaterThan(0);
    expect(validateSlats(a, pa).some((i) => i.severity === 'error' && i.message.includes('touch'))).toBe(true);
    const b = sl({ railDepth: 30, relief: 300 });
    const pb = buildSlatsPlan(b);
    expect(pb.hitsWall.length).toBeGreaterThan(0);
  });

  it('template: one angle line and pivot per slat, ASCII notes', () => {
    const g = sl();
    const plan = buildSlatsPlan(g);
    const t = buildSlatsTemplate(g, plan, 'mm', { fills: false });
    expect(t.prims.filter((p) => p.k === 'poly' && p.cls === 'cut')).toHaveLength(plan.slats.length);
    expect(t.prims.filter((p) => p.k === 'poly' && p.cls === 'reg')).toHaveLength(plan.slats.length);
    expectAscii(t.prims.flatMap((p) => (p.k === 'text' ? [p.text] : [])));
  });

  it('3D: a positive angle brings the right edge forward', () => {
    const g = sl();
    const plan = buildSlatsPlan(g);
    const m = slatMatrices(plan);
    plan.slats.forEach((s, i) => {
      const right = new THREE.Vector3(0.5, 0, 0).applyMatrix4(m[i]);
      expect(right.z - plan.railDepth / 2).toBeCloseTo((g.slatWidth / 2) * Math.sin((s.angle * Math.PI) / 180), 6);
    });
  });

  it('old project files load with slat defaults', () => {
    expect(parseDesign(JSON.stringify({ design: {} })).slats).toEqual(defaultDesign().slats);
  });
});
