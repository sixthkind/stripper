import { describe, expect, it } from 'vitest';
import { defaultDesign, defaultGrid, defaultModel } from '../defaults';
import { buildCutPlan } from '../cuts';
import { gridField } from '../grid';
import { curvatureRadii, validate } from '../validate';
import { cutPattern, demoMesh, modelHeight, patternDepth, renderDepth } from './model';
import { buildOutlineTemplate, needsOutlineSheet } from '../../export/logoTemplate';
import { parseDesign, serializeDesign } from '../../export/project';
import type { DepthMap, ModelSettings, PatternConfig } from '../types';

/** Axis-aligned box as 12 triangles. */
function box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): number[] {
  const c = [
    [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
    [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
  ];
  const quads = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [0, 3, 7, 4]];
  return quads.flatMap(([a, b, cc, d]) => [...c[a], ...c[b], ...c[cc], ...c[a], ...c[cc], ...c[d]]);
}

/** A wide base slab with a tall block on its middle and a low ledge on the right. */
const stepped = Float32Array.from([...box(-2, 2, -1, 1, 0, 0.5), ...box(-0.5, 0.5, -0.5, 0.5, 0.5, 2), ...box(1, 1.8, -0.5, 0.5, 0.5, 1)]);

const front = { yaw: 0, pitch: 0, roll: 0 };

function pat(dm: DepthMap | null, model: Partial<ModelSettings> = {}): PatternConfig {
  return { ...defaultDesign().pattern, kind: 'model', depthmap: dm, model: { ...defaultModel(), ...model } };
}

describe('depth rendering', () => {
  it('renders nearer parts lighter and keeps the aspect', () => {
    const dm = renderDepth(stepped, front, 'step', 200);
    expect(dm.w).toBeGreaterThan(dm.h * 1.8);
    const at = (u: number, v: number) => dm.depth[Math.round(v * (dm.h - 1)) * dm.w + Math.round(u * (dm.w - 1))];
    expect(at(0.5, 0.5)).toBeCloseTo(1, 2); // top of the block
    expect(at(0.15, 0.5)).toBeCloseTo(0, 2); // slab top: the farthest visible surface
    expect(at(0.85, 0.5)).toBeCloseTo(1 / 3, 1); // ledge: halfway up the lower third
    expect(dm.mask[0]).toBe(0); // empty border
    expect(dm.mask.reduce((a, b) => a + b, 0)).toBeGreaterThan(dm.w * dm.h * 0.7);
  });

  it('turns the model with the view', () => {
    const side = renderDepth(stepped, { yaw: 90, pitch: 0, roll: 0 }, 'step', 200);
    expect(Math.abs(side.w - side.h)).toBeLessThanOrEqual(2); // seen from the side: 2 deep × 2 high
    const top = renderDepth(stepped, { yaw: 0, pitch: 90, roll: 0 }, 'step', 200);
    expect(top.w).toBeGreaterThan(top.h);
    const spun = renderDepth(stepped, { yaw: 0, pitch: 0, roll: 90 }, 'step', 200);
    expect(spun.h).toBeGreaterThan(spun.w * 1.8);
  });

  it('rejects empty or flat models', () => {
    expect(() => renderDepth(new Float32Array(0), front, 'x')).toThrow();
    expect(() => renderDepth(Float32Array.from([0, 0, 0, 0, 0, 1, 0, 0, 2]), front, 'x')).toThrow();
  });

  it('shows a demo torus until a model is loaded, seen from the chosen view', () => {
    const a = patternDepth(pat(null));
    const b = patternDepth(pat(null, { yaw: 60 }));
    expect(a.name).toBe('demo');
    expect(a).not.toBe(b);
    expect(demoMesh().length % 9).toBe(0);
  });
});

describe('model relief', () => {
  const dm = renderDepth(stepped, front, 'step', 200);

  it('raises the model off a flat background, nearest part highest', () => {
    const f = modelHeight(pat(dm, { fit: 'stretch', flatten: 0 }), 800, 400);
    expect(f(400, 200)).toBeGreaterThan(f(100, 200) + 0.2);
    expect(f(100, 200)).toBeGreaterThan(0.15);
    const g = modelHeight(pat(dm, { fit: 'fit', scale: 1 }), 2000, 400);
    expect(g(50, 200)).toBeLessThan(0.02); // background beside the fitted model
  });

  it('flattening lifts the far parts towards the near ones', () => {
    const lin = modelHeight(pat(dm, { fit: 'stretch', flatten: 0, lift: 0 }), 800, 400);
    const flat = modelHeight(pat(dm, { fit: 'stretch', flatten: 1, lift: 0 }), 800, 400);
    expect(flat(680, 200)).toBeGreaterThan(lin(680, 200) + 0.1);
    expect(flat(400, 200)).toBeCloseTo(lin(400, 200), 1);
  });

  it('keeps every strip cut within the saw radius on automatic smoothing', () => {
    const d = defaultDesign();
    d.alignment = 'back';
    d.pattern = pat(renderDepth(stepped, front, 'step', 256));
    const plan = buildCutPlan(d);
    const worst = Math.min(...plan.cuts.filter((c) => c.kerf).map((c) => Math.min(...curvatureRadii(c.x, plan.ys))));
    expect(worst).toBeGreaterThan(d.minRadius * 0.85);
  });
});

describe('models through the builders', () => {
  const dm = renderDepth(demoMesh(), { yaw: 0, pitch: 25, roll: 0 }, 'torus', 160);

  it('relief keeps strips whole; shape cuts them to the silhouette and packs only the pieces', () => {
    const d = defaultDesign();
    d.alignment = 'back';
    d.pattern = pat(dm);
    expect(buildCutPlan(d).strips.every((s) => !s.spans)).toBe(true);
    d.pattern = pat(dm, { mode: 'shape' });
    const plan = buildCutPlan(d);
    expect(plan.strips.every((s) => s.spans)).toBe(true);
    // The torus has a hole: some strips are cut in two.
    expect(plan.strips.some((s) => s.spans!.length === 2)).toBe(true);
    expect(plan.nest?.placements.length).toBeGreaterThan(0);
    expect(validate(d, plan).some((i) => i.severity === 'error')).toBe(false);
  });

  it('trimmed shape gets the outline sheet', () => {
    const d = defaultDesign();
    d.alignment = 'back';
    d.pattern = pat(dm, { mode: 'shape', edge: 'trim' });
    expect(needsOutlineSheet(d)).toBe(true);
    const sheet = buildOutlineTemplate(d, buildCutPlan(d));
    expect(sheet.prims.some((p) => 'cls' in p && p.cls === 'cut')).toBe(true);
    expect(cutPattern(d.pattern).image.mode).toBe('shape');
  });

  it('says when no model is loaded, and warns about too little smoothing', () => {
    const d = defaultDesign();
    d.alignment = 'back';
    d.pattern = pat(null, { smooth: 2 });
    const issues = validate(d, buildCutPlan(d));
    expect(issues.some((i) => /No 3D model/.test(i.message))).toBe(true);
    expect(issues.some((i) => /Smoothing 2 mm/.test(i.message))).toBe(true);
  });

  it('reads as a relief on a grid, even in shape mode', () => {
    const g = defaultGrid();
    g.pattern = pat(dm, { mode: 'shape' });
    const f = gridField(g);
    expect(f(g.width / 2, g.height / 2 + g.height * 0.3)).toBeGreaterThan(f(5, 5) + 0.2);
  });

  it('saves and loads, and old saves get model defaults', () => {
    const d = defaultDesign();
    d.pattern = pat(dm, { yaw: 30 });
    const back = parseDesign(serializeDesign(d));
    expect(back.pattern.kind).toBe('model');
    expect(back.pattern.model.yaw).toBe(30);
    expect(back.pattern.depthmap?.w).toBe(dm.w);
    const old = JSON.parse(serializeDesign(defaultDesign()));
    delete old.design?.pattern?.model;
    delete old.design?.pattern?.depthmap;
    delete old.pattern?.model;
    delete old.pattern?.depthmap;
    const loaded = parseDesign(JSON.stringify(old));
    expect(loaded.pattern.model).toEqual(defaultModel());
    expect(loaded.pattern.depthmap).toBeNull();
  });
});
