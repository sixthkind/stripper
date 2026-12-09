import { describe, expect, it } from 'vitest';
import { defaultDesign, defaultPins } from '../core/defaults';
import { buildPinsPlan, pinLengths } from './pins';
import { validatePins } from './pinsValidate';
import { buildPinsTemplate } from './pinsTemplate';
import { pinMatrices } from './PinsArtwork3D';
import { parseDesign } from '../export/project';
import { expectAscii } from './linesTestUtil';
import * as THREE from 'three';
import type { PinsDesign } from '../core/types';

const pins = (patch: Partial<PinsDesign> = {}): PinsDesign => ({ ...defaultPins(), ...patch });

describe('pin-art', () => {
  it('every pin has one of the set lengths, and the cut list counts add up', () => {
    for (const v of [{}, { levels: 3 }, { layout: 'brick' as const, plies: 1, levels: 12 }]) {
      const g = pins(v);
      const plan = buildPinsPlan(g);
      const lengths = pinLengths(g);
      expect(plan.lengths).toEqual(lengths);
      for (const p of plan.pins) {
        expect(p.length).toBe(lengths[p.level]);
        expect(p.letter).toBe(plan.letters[p.level]);
      }
      expect(plan.counts.reduce((a, b) => a + b, 0)).toBe(plan.pins.length);
      expect(lengths[0]).toBe(g.baseDepth);
      expect(lengths[lengths.length - 1]).toBeCloseTo(g.baseDepth + g.relief, 9);
    }
  });

  it('the square grid fills the board without overhang, centred, pins pitch apart', () => {
    const g = pins();
    const plan = buildPinsPlan(g);
    const w = 2 * g.thickness;
    expect(plan.pinWidth).toBe(w);
    const cols = Math.floor((g.width + g.gap) / (w + g.gap));
    const rows = Math.floor((g.height + g.gap) / (w + g.gap));
    expect(plan.pins).toHaveLength(cols * rows);
    for (const p of plan.pins) {
      expect(p.x - w / 2).toBeGreaterThanOrEqual(-1e-9);
      expect(p.x + w / 2).toBeLessThanOrEqual(g.width + 1e-9);
      expect(p.y - w / 2).toBeGreaterThanOrEqual(-1e-9);
      expect(p.y + w / 2).toBeLessThanOrEqual(g.height + 1e-9);
    }
    const xs = plan.pins.map((p) => p.x);
    expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(g.width / 2, 6);
  });

  it('brick rows are offset half a pitch and still stay on the board', () => {
    const g = pins({ layout: 'brick' });
    const plan = buildPinsPlan(g);
    const rows = [...new Set(plan.pins.map((p) => p.y.toFixed(3)))].map(Number).sort((a, b) => a - b);
    const first = (y: number) => Math.min(...plan.pins.filter((p) => Math.abs(p.y - y) < 1e-3).map((p) => p.x));
    expect(first(rows[1]) - first(rows[0])).toBeCloseTo(plan.pitch / 2, 6);
    for (const p of plan.pins) expect(p.x + plan.pinWidth / 2).toBeLessThanOrEqual(g.width + 1e-9);
  });

  it('higher relief means longer pins', () => {
    const g = pins({ levels: 26 });
    const plan = buildPinsPlan(g);
    // The default ripple is highest at the centre.
    const c = plan.pins.reduce((b, p) => (Math.hypot(p.x - 450, p.y - 400) < Math.hypot(b.x - 450, b.y - 400) ? p : b));
    expect(c.level).toBeGreaterThan(plan.lengths.length / 2);
  });

  it('enough strips for every pin, and the defaults pass the checks', () => {
    const g = pins();
    const plan = buildPinsPlan(g);
    const total = plan.pins.reduce((s, p) => s + p.length + g.kerf, 0);
    expect(plan.sticks * g.sheet.width).toBeGreaterThanOrEqual(total);
    expect(plan.strips).toBe(plan.sticks * g.plies);
    expect(validatePins(g, plan).filter((i) => i.severity !== 'info')).toEqual([]);
  });

  it('slender pins are flagged', () => {
    const g = pins({ plies: 1, relief: 200 });
    expect(validatePins(g, buildPinsPlan(g)).some((i) => i.severity === 'warning' && i.message.includes('snap'))).toBe(true);
  });

  it('template: a lettered square per pin, ASCII notes', () => {
    const g = pins();
    const plan = buildPinsPlan(g);
    const t = buildPinsTemplate(g, plan, 'mm', { fills: false });
    const letters = t.prims.filter((p) => p.k === 'text' && p.cls === 'label');
    expect(letters).toHaveLength(plan.pins.length);
    expectAscii(t.prims.flatMap((p) => (p.k === 'text' ? [p.text] : [])));
  });

  it('3D pins stand on the backboard', () => {
    const plan = buildPinsPlan(pins());
    const m = pinMatrices(plan);
    const box = new THREE.Box3(new THREE.Vector3(-0.5, -0.5, -0.5), new THREE.Vector3(0.5, 0.5, 0.5));
    plan.pins.forEach((p, i) => {
      const b = box.clone().applyMatrix4(m[i]);
      expect(b.min.z).toBeCloseTo(plan.thickness, 6);
      expect(b.max.z).toBeCloseTo(plan.thickness + p.length, 6);
    });
  });

  it('old project files load with pin defaults', () => {
    expect(parseDesign(JSON.stringify({ design: {} })).pins).toEqual(defaultDesign().pins);
  });
});
