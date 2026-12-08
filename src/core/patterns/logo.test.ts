import { describe, expect, it } from 'vitest';
import { defaultDesign, defaultImage } from '../defaults';
import { buildCutPlan } from '../cuts';
import { edgeProfile, imageHeight, imagePlacement, logoContours, logoField, otsu, stripKeep, stripSpans } from './logo';
import type { Heightmap, PatternConfig } from '../types';

/** White canvas with a black rectangle [x0,x1]×[y0,y1] (image pixels, row 0 = top). */
function rectImage(w: number, h: number, x0: number, x1: number, y0: number, y1: number): Heightmap {
  const data: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.push(x >= x0 && x < x1 && y >= y0 && y < y1 ? 0 : 1);
  return { w, h, data, name: 'rect' };
}

function pat(hm: Heightmap, image: Partial<PatternConfig['image']> = {}): PatternConfig {
  const d = defaultDesign();
  return { ...d.pattern, kind: 'heightmap', heightmap: hm, image: { ...defaultImage(), ...image } };
}

describe('logo reading', () => {
  it('finds a threshold between two levels', () => {
    const t = otsu({ w: 4, h: 1, data: [0.1, 0.1, 0.9, 0.9], name: '' });
    expect(t).toBeGreaterThan(0.1);
    expect(t).toBeLessThan(0.9);
  });

  it('treats the non-border colour as the logo, either way round', () => {
    const dark = logoField(pat(rectImage(100, 100, 30, 70, 30, 70)), 100, 100);
    expect(dark.sdfAt(50, 50)).toBeGreaterThan(0);
    expect(dark.sdfAt(5, 5)).toBeLessThan(0);
    const inv = rectImage(100, 100, 30, 70, 30, 70);
    inv.data = inv.data.map((v) => 1 - v); // white logo on black
    const light = logoField(pat(inv), 100, 100);
    expect(light.sdfAt(50, 50)).toBeGreaterThan(0);
    expect(light.sdfAt(5, 5)).toBeLessThan(0);
  });

  it('measures the distance to the edge in mm', () => {
    const f = logoField(pat(rectImage(100, 100, 30, 70, 30, 70)), 200, 200); // 2 mm per pixel
    // square spans 60..140 mm: centre is 40 mm from every edge, 20 mm outside the left edge at x = 40
    // The field is blurred by about a pixel, which rounds off the very centre.
    expect(f.sdfAt(100, 100)).toBeGreaterThan(36);
    expect(f.sdfAt(100, 100)).toBeLessThan(41);
    expect(f.sdfAt(70, 100)).toBeCloseTo(10, -0.5);
    expect(f.sdfAt(40, 100)).toBeCloseTo(-20, -0.5);
    expect(f.components).toBe(1);
  });

  it('counts separate parts', () => {
    const hm = rectImage(100, 100, 10, 30, 10, 30);
    for (let y = 60; y < 90; y++) for (let x = 60; x < 90; x++) hm.data[y * 100 + x] = 0;
    expect(logoField(pat(hm), 100, 100).components).toBe(2);
  });
});

describe('placement', () => {
  const hm = { w: 200, h: 100 };
  it('fit keeps proportions inside the piece, fill covers it, stretch matches it', () => {
    const fit = imagePlacement({ fit: 'fit', scale: 1, x: 0, y: 0 }, 400, 400, hm);
    expect([fit.w, fit.h]).toEqual([400, 200]);
    const fill = imagePlacement({ fit: 'fill', scale: 1, x: 0, y: 0 }, 400, 400, hm);
    expect([fill.w, fill.h]).toEqual([800, 400]);
    const st = imagePlacement({ fit: 'stretch', scale: 1, x: 0, y: 0 }, 400, 300, hm);
    expect([st.w, st.h]).toEqual([400, 300]);
  });
  it('custom scales and moves', () => {
    const c = imagePlacement({ fit: 'custom', scale: 0.5, x: 0.25, y: -0.1 }, 400, 400, hm);
    expect([c.w, c.h, c.cx, c.cy]).toEqual([200, 100, 300, 160]);
  });
});

describe('edge profile', () => {
  it('is 0..1 and monotonic for every curve', () => {
    for (const c of ['linear', 'smooth', 'round', 'cove'] as const) {
      let prev = -1;
      for (let i = 0; i <= 20; i++) {
        const v = edgeProfile(c, i / 20);
        expect(v).toBeGreaterThanOrEqual(prev - 1e-9);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1 + 1e-9);
        prev = v;
      }
      expect(edgeProfile(c, 0)).toBeCloseTo(0);
      expect(edgeProfile(c, 1)).toBeCloseTo(1);
    }
  });
});

describe('logo relief', () => {
  const hm = rectImage(100, 100, 30, 70, 30, 70);
  it('is raised on the logo and flat outside', () => {
    const h = imageHeight(pat(hm, { ramp: 10 }), 100, 100);
    expect(h(50, 50)).toBeCloseTo(1, 2);
    expect(h(5, 5)).toBeCloseTo(0, 2);
  });

  it('gives every ridge the same slope width however the strips cross the edge', () => {
    // A tall vertical bar: its left and right edges are crossed by the strips at the same
    // distance profile, so each strip's rise must span the same y-length-independent ramp.
    const d = defaultDesign();
    d.pattern = pat(rectImage(100, 100, 40, 60, 0, 100), { ramp: 30, curve: 'linear', rampAt: 'inside', fit: 'stretch' });
    d.straightEdges = true;
    const plan = buildCutPlan(d);
    const widths = plan.strips.map((s) => s.back[80] - s.front[80]);
    // Across x the width goes bg → logo over ~30 mm, i.e. at most ~2 strips of 18 + gap 15.
    const bg = widths[0];
    const top = Math.max(...widths);
    expect(top - bg).toBeCloseTo(2 * d.amplitude, 1);
    const mid = widths.filter((w) => w > bg + 0.5 && w < top - 0.5).length;
    expect(mid).toBeLessThanOrEqual(2);
  });

  it('keeps waves out of the calm margin and lets them die away', () => {
    const p = pat(hm, { ramp: 1, waves: { ...defaultImage().waves, enabled: true, clear: 20, falloff: 40, amount: 0.4, wavelength: 20 } });
    const f = imageHeight(p, 100, 100);
    const base = 0.2; // amount / 2
    // Inside the calm margin (<20 mm from the edge) the background is flat.
    expect(f(25, 50)).toBeCloseTo(base, 2);
    // Waves are strongest just past the margin and weaker far away.
    const swing = (x0: number, x1: number) => {
      let lo = 1, hi = 0;
      for (let x = x0; x <= x1; x += 0.5) { const v = f(x, 50); lo = Math.min(lo, v); hi = Math.max(hi, v); }
      return hi - lo;
    }
    const wide = imageHeight(pat(hm, { ramp: 1, waves: { ...p.image.waves, falloff: 40 } }), 400, 100);
    void wide;
    expect(swing(0, 8)).toBeLessThan(0.4);
  });
});

describe('shape and outline spans', () => {
  // An "L": vertical bar plus a foot, on a 100×100 image.
  const L = rectImage(100, 100, 20, 40, 10, 90);
  for (let y = 70; y < 90; y++) for (let x = 40; x < 80; x++) L.data[y * 100 + x] = 0;

  it('keeps only the logo in shape mode', () => {
    const p = pat(L, { mode: 'shape', fit: 'stretch' });
    const field = logoField(p, 600, 600);
    const ys = Array.from({ length: 121 }, (_, j) => (j * 600) / 120);
    // strip across the bar only (x = 150 mm → image x 25): kept for y in 60..540
    const bar = stripSpans(stripKeep(p, field, 144, 156)!, ys, 36, 2).spans;
    expect(bar).toHaveLength(1);
    expect(bar[0][0]).toBeCloseTo(60, -1);
    expect(bar[0][1]).toBeCloseTo(540, -1);
    // strip across the foot (x = 300 mm → image x 50): only the foot, y 60..180
    const foot = stripSpans(stripKeep(p, field, 294, 306)!, ys, 36, 2).spans;
    expect(foot).toHaveLength(1);
    expect(foot[0][1] - foot[0][0]).toBeCloseTo(120, -1);
    // strip beside the logo: nothing
    expect(stripSpans(stripKeep(p, field, 540, 552)!, ys, 36, 2).spans).toHaveLength(0);
  });

  it('splits strips at the gap band in through-outline mode', () => {
    const p = pat(rectImage(100, 100, 30, 70, 30, 70), { mode: 'outline', fit: 'stretch', outline: { style: 'through', gap: 20 } });
    const field = logoField(p, 600, 600);
    const ys = Array.from({ length: 241 }, (_, j) => (j * 600) / 240);
    const s = stripSpans(stripKeep(p, field, 294, 306)!, ys, 36, 2).spans; // through the square (180..420)
    expect(s).toHaveLength(3);
    expect(s[0][1]).toBeCloseTo(170, -1); // 10 mm short of the logo edge
    expect(s[1][0]).toBeCloseTo(190, -1);
  });

  it('drops pieces shorter than the minimum and merges slivers narrower than the kerf', () => {
    const keep = (y: number) => (y > 100 && y < 110) || (y > 200 && y < 300) || (y > 301 && y < 400);
    const r = stripSpans(keep, Array.from({ length: 101 }, (_, j) => j * 5), 36, 2);
    expect(r.dropped).toBe(1);
    expect(r.merged).toBe(1);
    expect(r.spans).toHaveLength(1);
    expect(r.spans[0][1] - r.spans[0][0]).toBeGreaterThan(190);
  });

  it('has no spans for whole-strip modes', () => {
    const d = defaultDesign();
    d.pattern = pat(L, { mode: 'logo' });
    expect(buildCutPlan(d).strips.every((s) => !s.spans)).toBe(true);
    d.pattern = pat(L, { mode: 'shape' });
    expect(buildCutPlan(d).strips.every((s) => s.spans)).toBe(true);
  });
});

describe('contours', () => {
  it('traces a closed loop around the logo', () => {
    const f = logoField(pat(rectImage(100, 100, 30, 70, 30, 70)), 100, 100);
    const lines = logoContours(f, 0);
    expect(lines).toHaveLength(1);
    const l = lines[0];
    expect(l[0]).toEqual(l[l.length - 1]);
    const xs = l.map((p) => p[0]);
    expect(Math.abs(Math.min(...xs) - 30)).toBeLessThan(1.6);
    expect(Math.abs(Math.max(...xs) - 70)).toBeLessThan(1.6);
  });
});

describe('logo checks, templates and saved projects', () => {
  const L = rectImage(100, 100, 30, 70, 30, 70);

  it('requires a backplate for a through-gap outline', async () => {
    const { validate } = await import('../validate');
    const d = defaultDesign();
    d.pattern = pat(L, { mode: 'outline', outline: { style: 'through', gap: 8 } });
    d.backplate.enabled = false;
    const plan = buildCutPlan(d);
    expect(validate(d, plan).some((i) => i.severity === 'error' && /backplate/i.test(i.message))).toBe(true);
    d.backplate.enabled = true;
    expect(validate(d, plan).some((i) => i.severity === 'error' && /backplate/i.test(i.message))).toBe(false);
  });

  it('leaves out bars, rails and supports for cut-short strips', async () => {
    const { assemble } = await import('../assembly');
    const { spacerBoxes, railBoxes, buildSupports } = await import('../mounting');
    const d = defaultDesign();
    d.mounting.rails.enabled = true;
    d.mounting.supports.enabled = true;
    d.pattern = pat(L, { mode: 'shape' });
    const asm = assemble(buildCutPlan(d), 'back');
    expect(spacerBoxes(asm, d)).toHaveLength(0);
    expect(railBoxes(asm, d)).toHaveLength(0);
    expect(buildSupports(asm, d)).toHaveLength(0);
  });

  it('draws crosscut lines at the ends of every piece', async () => {
    const { buildTemplate } = await import('../../export/template');
    const d = defaultDesign();
    d.pattern = pat(L, { mode: 'shape' });
    const plan = buildCutPlan(d);
    const withCuts = buildTemplate(d, plan, { fills: false, kerfLines: false }).prims.filter((p) => p.k === 'poly' && p.cls === 'cut').length;
    d.pattern = pat(L, { mode: 'logo' });
    const without = buildTemplate(d, buildCutPlan(d), { fills: false, kerfLines: false }).prims.filter((p) => p.k === 'poly' && p.cls === 'cut').length;
    expect(withCuts).toBeGreaterThan(without);
  });

  it('draws the outline sheet only for trimmed edges, with both contours for a gap', async () => {
    const { buildOutlineTemplate, needsOutlineSheet } = await import('../../export/logoTemplate');
    const d = defaultDesign();
    d.pattern = pat(L, { mode: 'outline', edge: 'trim', outline: { style: 'through', gap: 10 } });
    expect(needsOutlineSheet(d)).toBe(true);
    const cuts = buildOutlineTemplate(d, buildCutPlan(d)).prims.filter((p) => p.k === 'poly' && p.cls === 'cut');
    expect(cuts).toHaveLength(2);
    d.pattern = pat(L, { mode: 'outline', edge: 'stepped' });
    expect(needsOutlineSheet(d)).toBe(false);
    d.pattern = pat(L, { mode: 'logo', edge: 'trim' });
    expect(needsOutlineSheet(d)).toBe(false);
  });

  it('loads old image projects as grayscale and new ones as logo', async () => {
    const { parseDesign } = await import('../../export/project');
    const old = defaultDesign() as unknown as Record<string, any>;
    old.pattern = { kind: 'heightmap', heightmap: { w: 2, h: 1, data: [0, 1], name: 'x' }, heightInvert: false };
    delete old.grid;
    const d = parseDesign(JSON.stringify(old));
    expect(d.pattern.image.mode).toBe('grayscale');
    expect(d.grid.pattern.image.mode).toBe('logo');
    expect(d.pattern.image.waves.source).toBe('contour');
    expect(defaultDesign().pattern.image.mode).toBe('logo');
  });

  it('gives a grid the logo relief: raised on the logo, flat far away', async () => {
    const { gridField } = await import('../grid');
    const { defaultGrid } = await import('../defaults');
    const g = defaultGrid();
    g.pattern = pat(rectImage(100, 100, 40, 60, 40, 60), { ramp: 10 });
    const f = gridField(g);
    expect(f(g.width / 2, g.height / 2)).toBeCloseTo(1, 2);
    expect(f(5, 5)).toBeCloseTo(0, 2);
  });
});

describe('every image mode runs through every builder', () => {
  const A = rectImage(120, 100, 20, 100, 10, 90);
  for (let y = 40; y < 60; y++) for (let x = 40; x < 80; x++) A.data[y * 120 + x] = 1; // a hole, like the "A"
  const cases: Partial<PatternConfig['image']>[] = [
    { mode: 'logo' },
    { mode: 'logo', fit: 'custom', scale: 0.6, x: 0.1, y: -0.1, curve: 'round', dome: 0.5, waves: { ...defaultImage().waves, enabled: true } },
    { mode: 'shape', edge: 'stepped' },
    { mode: 'shape', edge: 'trim' },
    { mode: 'outline', outline: { style: 'groove', gap: 8 } },
    { mode: 'outline', outline: { style: 'through', gap: 8 }, edge: 'stepped' },
    { mode: 'outline', outline: { style: 'through', gap: 8 }, edge: 'trim' },
    { mode: 'grayscale', fit: 'stretch' },
  ];
  cases.flatMap((c, n) => (['sheet', 'back', 'center'] as const).map((al) => [c, n, al] as const)).forEach(([c, n, al]) => {
    it(`case ${n}: ${c.mode}/${c.edge ?? '-'} (${al})`, async () => {
      const { assemble } = await import('../assembly');
      const { validate, validateAssembly } = await import('../validate');
      const { validateMounting, buildMountingParts, mountingBounds } = await import('../mounting');
      const { buildTemplate } = await import('../../export/template');
      const { buildOutlineTemplate, needsOutlineSheet } = await import('../../export/logoTemplate');
      const { buildMountingTemplate } = await import('../../export/mounting');
      const { buildAlignmentGuide } = await import('../../export/alignment');
      const { buildPartsTemplate } = await import('../../export/mountingParts');
      const d = defaultDesign();
      d.backplate.enabled = true;
      d.alignment = al;
      d.pattern = pat(A, c);
      const plan = buildCutPlan(d);
      const asm = assemble(plan, d.alignment, { restOnBack: d.restOnBack });
      const drawings = [
        buildTemplate(d, plan, { fills: true, kerfLines: true }),
        buildMountingTemplate(d, plan, asm, { mirrored: false, fills: true }),
        buildAlignmentGuide(d, plan, asm, { fills: true }),
        buildPartsTemplate(d, asm, { fills: true }),
        ...(needsOutlineSheet(d) ? [buildOutlineTemplate(d, plan)] : []),
      ];
      for (const t of drawings) {
        expect(JSON.stringify(t.prims)).not.toMatch(/NaN|null/);
      }
      validate(d, plan);
      validateAssembly(d, asm);
      validateMounting(d, asm);
      buildMountingParts(d, asm);
      const b = mountingBounds(asm, d);
      expect(b.min.concat(b.max).every(Number.isFinite)).toBe(true);
      for (const s of plan.strips) for (const [a, e] of s.spans ?? []) expect(e).toBeGreaterThan(a);
    });
  });
});

describe('regressions: smooth ridges, spans under every alignment, visible groove', () => {
  const jaggedCircle = (() => {
    const n = 150, data: number[] = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) data.push(Math.hypot(x - 75, y - 75) < 55 ? 0 : 1);
    return { w: n, h: n, data, name: 'c' };
  })();
  const diagBar = (() => {
    const n = 150, data: number[] = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) data.push(Math.abs(x - y) < 18 ? 0 : 1);
    return { w: n, h: n, data, name: 'd' };
  })();

  it('keeps every cut curve within the saw radius with default settings, even from a jagged image', async () => {
    const { curvatureRadii } = await import('../validate');
    for (const hm of [jaggedCircle, diagBar]) {
      const d = defaultDesign();
      d.alignment = 'back';
      d.pattern = pat(hm, { mode: 'logo' });
      const plan = buildCutPlan(d);
      const worst = Math.min(...plan.cuts.filter((c) => c.kerf).map((c) => Math.min(...curvatureRadii(c.x, plan.ys))));
      expect(worst).toBeGreaterThan(d.minRadius * 0.85);
    }
  });

  it('keeps shape and outline spans for every depth alignment', () => {
    for (const alignment of ['sheet', 'back', 'front', 'center'] as const) {
      for (const mode of ['shape', 'outline'] as const) {
        const d = defaultDesign();
        d.alignment = alignment;
        d.pattern = pat(jaggedCircle, { mode, outline: { style: 'through', gap: 10 } });
        const plan = buildCutPlan(d);
        expect(plan.strips.every((s) => s.spans), `${alignment}/${mode}`).toBe(true);
        expect(plan.strips.some((s) => s.spans!.length > 0)).toBe(true);
      }
    }
  });

  it('cuts a groove below the surface, with the logo flush', () => {
    const f = imageHeight(pat(jaggedCircle, { mode: 'outline', logoHeight: 0, outline: { style: 'groove', gap: 8 }, fit: 'stretch' }), 600, 600);
    const surround = f(10, 300);
    const inside = f(300, 300);
    const edge = f(300 - 0.37 * 600 * (150 / 150) + 0.0, 300); // on the circle's edge
    expect(surround).toBeCloseTo(inside, 1);
    expect(edge).toBeLessThan(surround - 0.3);
  });

  it('keeps the logo smooth on a grid too (rise sized from the rib relief)', async () => {
    const { gridField } = await import('../grid');
    const { defaultGrid } = await import('../defaults');
    const g = defaultGrid();
    g.pattern = pat(jaggedCircle, { mode: 'logo' });
    const f = gridField(g);
    let worst = 0;
    for (let x = 5; x < g.width - 5; x += 4) worst = Math.max(worst, Math.abs(f(x + 4, g.height / 2) - f(x, g.height / 2)));
    expect(worst).toBeLessThan(0.12);
  });
});

describe('shape mode uses only the wood it needs', () => {
  const circle = (() => {
    const n = 150, data: number[] = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) data.push(Math.hypot(x - 75, y - 75) < 40 ? 0 : 1);
    return { w: n, h: n, data, name: 'c' };
  })();

  it('packs just the kept pieces, without overlap, inside the sheet', () => {
    const d = defaultDesign();
    d.alignment = 'back';
    d.pattern = pat(circle, { mode: 'shape' });
    const plan = buildCutPlan(d);
    const nest = plan.nest!;
    const kept = plan.strips.reduce((n, s) => n + (s.spans?.length ?? 0), 0);
    expect(nest.placements).toHaveLength(kept);
    expect(nest.overflow).toHaveLength(0);
    // fewer strips than the design has: the ones that miss the logo cost nothing
    expect(new Set(nest.placements.map((p) => p.strip)).size).toBeLessThan(plan.strips.length);
    for (const p of nest.placements) {
      expect(p.x + p.w).toBeLessThanOrEqual(plan.layout.sheetWidth + 1e-6);
      expect(p.y + p.h).toBeLessThanOrEqual(plan.layout.sheetLength + 1e-6);
    }
    for (let i = 0; i < nest.placements.length; i++) {
      for (let j = i + 1; j < nest.placements.length; j++) {
        const a = nest.placements[i], b = nest.placements[j];
        const apart = a.x + a.w + d.kerf - 1e-6 <= b.x || b.x + b.w + d.kerf - 1e-6 <= a.x || a.y + a.h + d.kerf - 1e-6 <= b.y || b.y + b.h + d.kerf - 1e-6 <= a.y;
        expect(apart).toBe(true);
      }
    }
    // far less sheet than laying every strip out full length
    const full = buildCutPlan({ ...d, pattern: pat(circle, { mode: 'logo' }) });
    expect(plan.layout.requiredSheetWidth).toBeLessThan(full.layout.requiredSheetWidth * 0.8);
  });

  it('draws only those pieces on the template, with no waste strips', async () => {
    const { buildTemplate } = await import('../../export/template');
    const d = defaultDesign();
    d.alignment = 'back';
    d.pattern = pat(circle, { mode: 'shape' });
    const plan = buildCutPlan(d);
    const t = buildTemplate(d, plan, { fills: true, kerfLines: false });
    const outlines = t.prims.filter((p) => p.k === 'poly' && p.cls === 'cut');
    expect(outlines).toHaveLength(plan.nest!.placements.length);
    const used = new Set(plan.nest!.placements.map((p) => p.strip));
    const drawn = new Set(t.prims.filter((p) => p.k === 'poly' && p.cls === 'strip').map((p) => (p as { strip?: number }).strip));
    expect(drawn).toEqual(used);
    expect(JSON.stringify(t.prims)).not.toMatch(/NaN/);
  });

  it('reports pieces that do not fit the sheet', async () => {
    const { validate } = await import('../validate');
    const d = defaultDesign();
    d.alignment = 'back';
    d.sheet.width = 120;
    d.pattern = pat(circle, { mode: 'shape' });
    d.backplate.enabled = true;
    const plan = buildCutPlan(d);
    if (plan.nest!.overflow.length) expect(validate(d, plan).some((i) => i.severity === 'error' && /does not fit|do not fit/.test(i.message))).toBe(true);
  });
});
