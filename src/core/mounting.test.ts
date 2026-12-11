import { describe, expect, it } from 'vitest';
import { defaultDesign } from './defaults';
import { buildCutPlan } from './cuts';
import { assemble } from './assembly';
import { flatRailFit, bandHeight, buildMountingParts, mountingMethod, mountingSheets, withMountingMethod, buildSupports, MIN_GROOVE, MIN_WEB, supportStock, glueCoverage, mountingBounds, railBoxes, reliefFloor, spacerBoxes, validateMounting } from './mounting';
import { parseDesign } from '../export/project';
import { buildTemplate } from '../export/template';
import { restsOnBack } from './flatRails';
import { buildPartsTemplate } from '../export/mountingParts';
import { templateToSvg } from '../export/svg';
import { buildTiledPdf } from '../export/pdfTiled';
import type { Design } from './types';

function setup(patch: Partial<Design> = {}, mounting: Partial<Design['mounting']> = {}) {
  const base = defaultDesign();
  const d: Design = { ...base, alignment: 'back', ...patch, mounting: { ...base.mounting, ...mounting } };
  const asm = assemble(buildCutPlan(d), d.alignment, { restOnBack: restsOnBack(d) });
  return { d, asm };
}

describe('spacer bars', () => {
  it('fill every gap exactly, from the back plane up one band', () => {
    const { d, asm } = setup();
    const bars = spacerBoxes(asm, d);
    expect(bars).toHaveLength(asm.strips.length - 1);
    bars.forEach((b, i) => {
      expect(b.x0).toBeCloseTo(asm.strips[i].x1);
      expect(b.x1).toBeCloseTo(asm.strips[i + 1].x0);
      expect(b.x1 - b.x0).toBeCloseTo(d.gap);
      expect(b.z0).toBeCloseTo(asm.bounds.min[2]);
      expect(b.z1 - b.z0).toBeCloseTo(bandHeight(d));
    });
  });

  it('are absent when off or when the gap is 0', () => {
    expect(spacerBoxes(setup({}, { spacers: false }).asm, setup({}, { spacers: false }).d)).toEqual([]);
    const { d, asm } = setup({ gap: 0 });
    expect(spacerBoxes(asm, d)).toEqual([]);
    expect(validateMounting(d, asm).some((i) => i.severity === 'info')).toBe(true);
  });

  it('count one piece per gap per layer in the parts list', () => {
    const { d, asm } = setup({}, { layers: 2 });
    const mp = buildMountingParts(d, asm);
    expect(mp.bars).toBe((asm.strips.length - 1) * 2);
    expect(mp.placements.length).toBe(mp.parts.length);
    expect(mp.overflow).toHaveLength(0);
  });
});

describe('rails', () => {
  it('sit past the strip ends and overlap them by the slot depth, with a slot per strip', () => {
    const { d, asm } = setup({}, { rails: { ...defaultDesign().mounting.rails, enabled: true } });
    const [bottom, top] = railBoxes(asm, d);
    const r = d.mounting.rails;
    expect(bottom.y1).toBeCloseTo(asm.bounds.min[1] + r.slotDepth);
    expect(top.y0).toBeCloseTo(asm.bounds.max[1] - r.slotDepth);
    expect(top.y1 - top.y0).toBeCloseTo(r.width);
    expect(top.slots).toHaveLength(asm.strips.length);
    top.slots.forEach(([a, b], i) => {
      expect(b - a).toBeCloseTo(d.sheet.thickness + r.clearance);
      expect(a).toBeLessThan(asm.strips[i].x0);
    });
    const b = mountingBounds(asm, d);
    expect(b.max[1]).toBeGreaterThan(asm.bounds.max[1]);
    expect(b.min[0]).toBeCloseTo(-r.overhang);
  });

  it('are cut as notched blanks inside the sheet', () => {
    const { d, asm } = setup({}, { rails: { ...defaultDesign().mounting.rails, enabled: true }, spacers: false });
    const mp = buildMountingParts(d, asm);
    expect(mp.rails).toBe(2);
    const outline = mp.parts[0].outline;
    const xs = outline.map((p) => p[0]);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(-1e-6);
    expect(Math.max(...xs)).toBeCloseTo(mp.parts[0].length);
    // every slot floor sits slotDepth below the top edge
    expect(outline.filter((p) => Math.abs(p[1] - (d.mounting.rails.width - d.mounting.rails.slotDepth)) < 1e-9)).toHaveLength(asm.strips.length * 2);
  });
});

describe('flat rails', () => {
  const flat = (patch: Partial<Design> = {}, rails: Partial<Design['mounting']['rails']> = {}) =>
    setup({ alignment: 'sheet', ...patch }, { spacers: false, rails: { ...defaultDesign().mounting.rails, enabled: true, style: 'flat', ...rails } });

  it('flatten the pattern over each rail so every strip back touches it on one plane', () => {
    const { d, asm } = flat();
    expect(restsOnBack(d)).toBe(false);
    const fits = flatRailFit(asm, d);
    expect(fits).toHaveLength(2);
    for (const fit of fits) {
      expect(fit.spread).toBeLessThan(0.01);
      expect(fit.y1 - fit.y0).toBeCloseTo(d.mounting.rails.width);
    }
    expect(fits[0].y0 + d.mounting.rails.width / 2).toBeCloseTo(d.mounting.rails.inset);
    // The front relief is flat there too, but not elsewhere.
    const mid = asm.strips.map((s) => s.zFront[Math.floor(s.zFront.length / 2)]);
    expect(Math.max(...mid) - Math.min(...mid)).toBeGreaterThan(1);
    expect(validateMounting(d, asm).filter((i) => i.severity !== 'info')).toEqual([]);
  });

  it('leave the cuts alone without flat rails or with flat back alignment', () => {
    const plain = buildCutPlan({ ...defaultDesign() });
    const comb = flat({}, { style: 'comb' });
    expect(buildCutPlan(comb.d).cuts).toEqual(plain.cuts);
    const back = flat({ alignment: 'back' });
    expect(buildCutPlan(back.d).cuts).toEqual(buildCutPlan({ ...back.d, mounting: defaultDesign().mounting }).cuts);
    expect(flatRailFit(back.asm, back.d).every((f) => f.spread < 0.01)).toBe(true);
  });

  it('flatten heightmap strips too', () => {
    const base = defaultDesign();
    const img = { w: 4, h: 4, data: Array.from({ length: 16 }, (_, i) => ((i * 37) % 256) / 255), name: 'test' };
    const { d, asm } = flat({ pattern: { ...base.pattern, kind: 'heightmap', heightmap: img, image: { ...base.pattern.image, mode: 'grayscale' } } as Design['pattern'] }, { inset: 60 });
    for (const fit of flatRailFit(asm, d)) expect(fit.spread).toBeLessThan(0.01);
  });

  it('sit behind the strips as plain bars and are cut as rectangles', () => {
    const { d, asm } = flat();
    const fits = flatRailFit(asm, d);
    const boxes = railBoxes(asm, d);
    expect(boxes).toHaveLength(2);
    boxes.forEach((b, i) => {
      expect(b.slots).toEqual([]);
      expect(b.z1).toBeCloseTo(fits[i].plane);
      expect(b.z1 - b.z0).toBeCloseTo(bandHeight(d));
    });
    expect(mountingBounds(asm, d).min[2]).toBeCloseTo(boxes[0].z0);
    const mp = buildMountingParts(d, asm);
    expect(mp.rails).toBe(2);
    expect(mp.parts[0].outline).toHaveLength(4);
    const svg = templateToSvg(buildPartsTemplate(d, asm, { fills: false }), { trueScale: true });
    expect(svg).toContain('Flat rails');
    const strips = buildTemplate(d, buildCutPlan(d), { fills: false, kerfLines: false });
    expect(strips.prims.filter((p) => p.k === 'text' && p.text === 'R')).toHaveLength(4);
  });

  it('stop spacer bars short of the rails', () => {
    const { d, asm } = flat({}, {});
    const withBars = { ...d, mounting: { ...d.mounting, spacers: true } };
    const fits = flatRailFit(asm, withBars);
    for (const b of spacerBoxes(asm, withBars)) for (const f of fits) expect(b.y1 <= f.y0 || b.y0 >= f.y1).toBe(true);
  });

  it('flag a rail inset off the strips', () => {
    const bad = flat({}, { inset: 5 });
    expect(validateMounting(bad.d, bad.asm).some((i) => i.severity === 'error' && /inset/.test(i.message))).toBe(true);
  });

  it('bend the strips back over the rails so the rails sit flush with the rearmost back', () => {
    const base = defaultDesign();
    const img = { w: 4, h: 4, data: Array.from({ length: 16 }, (_, i) => ((i * 37) % 256) / 255), name: 'test' };
    const deep = { amplitude: 40, minRadius: 1, sheet: { ...base.sheet, thickness: 6 } };
    const cases: Partial<Design>[] = [
      deep,
      { ...deep, straightEdges: true },
      { ...deep, alignment: 'front' },
      { ...deep, alignment: 'center' },
      { ...deep, amplitude: 10, pattern: { ...base.pattern, kind: 'heightmap', heightmap: img, image: { ...base.pattern.image, mode: 'grayscale' } } as Design['pattern'] },
    ];
    for (const patch of cases) {
      const { d, asm } = flat(patch, { inset: 60 });
      const plan = buildCutPlan(d);
      expect(plan.railOffset ?? 0).toBeGreaterThan(1);
      const rear = Math.min(...asm.strips.flatMap((s) => s.zBack));
      for (const r of railBoxes(asm, d)) expect(r.z0).toBeCloseTo(rear, 1);
      for (const fit of flatRailFit(asm, d)) expect(fit.spread).toBeLessThan(0.05);
      expect(validateMounting(d, asm).filter((i) => i.severity !== 'info')).toEqual([]);
      expect(plan.layout.requiredSheetWidth).toBeGreaterThanOrEqual(Math.max(...plan.cuts.flatMap((c) => c.x)) - 0.01);
    }
  });

  it('take a set thickness from their own stock instead of plies', () => {
    const plies = flat({ amplitude: 40, minRadius: 1 }, { inset: 60 });
    const set = flat({ amplitude: 40, minRadius: 1 }, { inset: 60, thicknessBy: 'custom', thickness: 30 });
    const rear = Math.min(...set.asm.strips.flatMap((s) => s.zBack));
    for (const r of railBoxes(set.asm, set.d)) {
      expect(r.z1 - r.z0).toBeCloseTo(30);
      expect(r.z0).toBeCloseTo(rear, 1);
    }
    // A thicker rail needs less bend.
    expect(buildCutPlan(set.d).railOffset!).toBeCloseTo(buildCutPlan(plies.d).railOffset! - (30 - plies.d.sheet.thickness), 1);
    const mp = buildMountingParts(set.d, set.asm);
    expect(mp.rails).toBe(2);
    expect(mp.railStock).toBe(30);
    expect(mp.placements.some((p) => p.rib.kind === 'rail')).toBe(false);
    expect(templateToSvg(buildPartsTemplate(set.d, set.asm, { fills: false }), { trueScale: true })).toContain('thick stock');
    // Plies still set the spacer bars.
    expect(bandHeight(set.d)).toBeCloseTo(set.d.sheet.thickness);
  });

  it('need no bend when the rail is thicker than the relief behind it', () => {
    const { d, asm } = flat({ amplitude: 5 });
    expect(buildCutPlan(d).railOffset).toBeUndefined();
    const rear = Math.min(...asm.strips.flatMap((s) => s.zBack));
    for (const r of railBoxes(asm, d)) expect(r.z0).toBeLessThanOrEqual(rear + 1e-6);
  });

  it('load old files as comb rails', () => {
    const d = parseDesign(JSON.stringify({ design: { mounting: { rails: { enabled: true, width: 25 } } } }));
    expect(d.mounting.rails.style).toBe('comb');
    expect(d.mounting.rails.inset).toBe(defaultDesign().mounting.rails.inset);
  });
});

describe('profiled supports', () => {
  const on = { ...defaultDesign().mounting.supports, enabled: true };
  const curvy = () => {
    const { d, asm } = setup({ alignment: 'sheet', restOnBack: true }, { spacers: false, supports: on });
    return { d, asm, sups: buildSupports(asm, d) };
  };

  it('are two cross pieces with a groove per strip, straight back edge at the wall', () => {
    const { d, asm, sups } = curvy();
    expect(sups).toHaveLength(2);
    expect(sups[0].y).toBeCloseTo(asm.bounds.min[1] + on.inset);
    expect(sups[1].y).toBeCloseTo(asm.bounds.max[1] - on.inset);
    for (const s of sups) {
      expect(s.grooves).toHaveLength(asm.strips.length);
      expect(Math.min(...s.outline.map((p) => p[1]))).toBeCloseTo(0);
      expect(Math.min(...s.outline.map((p) => p[0]))).toBeCloseTo(0);
      expect(Math.max(...s.outline.map((p) => p[0]))).toBeCloseTo(s.length);
      // the deepest groove leaves `web` of solid wood
      expect(Math.min(...s.grooves.map((g) => g.floor))).toBeCloseTo(on.web);
      for (const g of s.grooves) expect(g.r - g.l).toBeCloseTo(d.sheet.thickness + on.clearance);
    }
  });

  it('follow the strip backs: each strip rests on its groove floor without cutting into it', () => {
    const { d, asm, sups } = curvy();
    const t = d.sheet.thickness;
    for (const s of sups) {
      const floors = s.grooves.map((g) => g.floor);
      expect(Math.max(...floors) - Math.min(...floors)).toBeGreaterThan(1); // really follows a curve
      asm.strips.forEach((st, i) => {
        const floorZ = s.zBack + s.grooves[i].floor;
        let touch = Infinity;
        st.yBack.forEach((y, j) => {
          if (Math.abs(y - s.y) <= t / 2) {
            expect(st.zBack[j]).toBeGreaterThanOrEqual(floorZ - 1e-6);
            touch = Math.min(touch, st.zBack[j] - floorZ);
          }
        });
        expect(touch).toBeLessThan(1); // resting, not floating
      });
    }
  });

  it('keep their teeth behind the strip fronts', () => {
    const { d, asm, sups } = curvy();
    const t = d.sheet.thickness;
    for (const s of sups) {
      // Highest outline point next to each strip (its two teeth) stays below that strip's front.
      asm.strips.forEach((st, i) => {
        const g = s.grooves[i];
        const front = Math.min(...st.zFront.filter((_, j) => Math.abs(st.yFront[j] - s.y) <= t / 2));
        const near = s.outline.filter(([x]) => x >= g.l - 1e-6 && x <= g.r + 1e-6).map(([, z]) => z);
        const top = s.zBack + Math.max(...near);
        if (g.depth > 0) expect(top).toBeLessThanOrEqual(front - 2 + 0.5);
      });
    }
  });

  it('split the spacer bars where they cross', () => {
    const { d, asm } = setup({}, { supports: on });
    const bars = spacerBoxes(asm, d);
    expect(bars).toHaveLength((asm.strips.length - 1) * 3);
    const t = d.sheet.thickness;
    for (const b of bars) for (const s of buildSupports(asm, d)) expect(b.y1 <= s.y - t / 2 || b.y0 >= s.y + t / 2).toBe(true);
  });

  it('extend the bounds behind the strips and nest on the parts sheet', () => {
    const { d, asm, sups } = curvy();
    expect(mountingBounds(asm, d).min[2]).toBeCloseTo(sups[0].zBack < sups[1].zBack ? sups[0].zBack : sups[1].zBack);
    const mp = buildMountingParts(d, asm);
    expect(mp.supports).toBe(2);
    expect(mp.overflow).toHaveLength(0);
    const t = buildPartsTemplate(d, asm, { fills: false });
    const texts = t.prims.filter((p) => p.k === 'text').map((p) => (p as { text: string }).text);
    expect(texts.some((x) => x.startsWith('S1 BOTTOM'))).toBe(true);
    expect(texts.filter((x) => x === String(asm.strips.length))).toHaveLength(2);
    expect(texts.every((x) => /^[\x20-\x7e]*$/.test(x))).toBe(true);
  });

  it('flag a bad inset and too-shallow grooves', () => {
    const bad = setup({}, { spacers: false, supports: { ...on, inset: 2 } });
    expect(validateMounting(bad.d, bad.asm).some((i) => i.severity === 'error' && /inset/.test(i.message))).toBe(true);
    const shallow = setup({}, { spacers: false, supports: { ...on, grooveDepth: MIN_GROOVE / 2 } });
    expect(validateMounting(shallow.d, shallow.asm).some((i) => i.severity === 'warning' && /groove/.test(i.message))).toBe(true);
  });
});

describe('support stock', () => {
  const base = defaultDesign().mounting.supports;
  // Wide gaps make the piece wider than the 1220 mm strip sheet.
  const wide = (supports: Partial<typeof base>) =>
    setup({ alignment: 'sheet', restOnBack: true, gap: 40 }, { spacers: false, supports: { ...base, enabled: true, ...supports } });

  it('supports wider than the strip sheet overflow it and the error points to other stock', () => {
    const { d, asm } = wide({});
    const sup = buildSupports(asm, d);
    expect(sup[0].length).toBeGreaterThan(d.sheet.width);
    const errs = validateMounting(d, asm).filter((i) => i.severity === 'error');
    expect(errs.some((i) => /separate sheet or a plank/.test(i.message))).toBe(true);
  });

  it('a plank: one support per shelf, the profile fills the plank width, thickness is the plank', () => {
    const plank = { width: 89, thickness: 19, length: 3000 };
    const { d, asm } = wide({ stock: 'plank', plank });
    const sups = buildSupports(asm, d);
    for (const s of sups) {
      expect(s.thickness).toBe(19);
      expect(s.height).toBeCloseTo(89);
      expect(s.web).toBeGreaterThanOrEqual(MIN_WEB);
    }
    const mp = buildMountingParts(d, asm);
    expect(mp.overflow).toHaveLength(0);
    expect(mp.supportNest?.overflow).toHaveLength(0);
    expect(mp.supportNest?.sheets).toBe(2); // each 1.7 m support needs its own 3 m plank
    expect(validateMounting(d, asm).filter((i) => i.severity === 'error')).toEqual([]);
    const texts = buildPartsTemplate(d, asm, { fills: false }).prims.filter((p) => p.k === 'text').map((p) => (p as { text: string }).text);
    expect(texts.some((x) => x.startsWith('Supports: plank 1 of 2'))).toBe(true);
    expect(texts.every((x) => /^[\x20-\x7e]*$/.test(x))).toBe(true);
  });

  it('a plank too narrow for the profile is an error', () => {
    const { d, asm } = wide({ stock: 'plank', plank: { width: 20, thickness: 19, length: 3000 } });
    expect(validateMounting(d, asm).some((i) => i.severity === 'error' && /plank at least/.test(i.message))).toBe(true);
  });

  it('a plank too short is an error naming the plank', () => {
    const { d, asm } = wide({ stock: 'plank', plank: { width: 89, thickness: 19, length: 1000 } });
    expect(validateMounting(d, asm).some((i) => i.severity === 'error' && /plank/.test(i.message) && /long/.test(i.message))).toBe(true);
  });

  it('a separate sheet is turned long side along the supports and drawn below the strip-sheet parts', () => {
    const { d, asm } = setup(
      { alignment: 'sheet', restOnBack: true, gap: 40 },
      { spacers: true, supports: { ...base, enabled: true, stock: 'board', board: { width: 1220, length: 2440, thickness: 12 } } },
    );
    expect(supportStock(d).sheet).toEqual({ width: 2440, height: 1220 });
    expect(buildSupports(asm, d)[0].thickness).toBe(12);
    const mp = buildMountingParts(d, asm);
    expect(mp.parts.filter((p) => p.kind === 'support')).toHaveLength(2);
    expect(mp.placements.every((p) => p.rib.kind !== 'support')).toBe(true);
    expect(mp.supportNest?.placements).toHaveLength(2);
    const t = buildPartsTemplate(d, asm, { fills: false });
    const texts = t.prims.filter((p) => p.k === 'text').map((p) => (p as { text: string }).text);
    expect(texts.some((x) => x.startsWith('Strip sheet 1'))).toBe(true);
    expect(texts.some((x) => x.startsWith('Supports: sheet 1'))).toBe(true);
    expect(templateToSvg(t, { trueScale: true })).toContain('<svg');
    expect(buildTiledPdf(t, { paper: 'a4', margin: 10, overlap: 10, orientation: 'auto' }, 'Parts')).toBeTruthy();
  });
});

describe('validateMounting', () => {
  it('is silent when nothing is switched on', () => {
    const { d, asm } = setup({}, { spacers: false });
    expect(validateMounting(d, asm)).toEqual([]);
  });

  it('errors when the band is taller than the shallowest relief', () => {
    const { d, asm } = setup({}, { layers: 50 });
    expect(bandHeight(d)).toBeGreaterThan(reliefFloor(asm));
    expect(validateMounting(d, asm).some((i) => i.severity === 'error' && /relief/.test(i.message))).toBe(true);
  });

  it('errors on a slot as deep as the rail is wide', () => {
    const rails = { ...defaultDesign().mounting.rails, enabled: true, width: 20, slotDepth: 20 };
    const { d, asm } = setup({}, { rails });
    expect(validateMounting(d, asm).some((i) => i.severity === 'error' && /slots/.test(i.message))).toBe(true);
  });

  it('reports full glue contact when the strip backs are flat', () => {
    const { d, asm } = setup({}, { layers: 1 });
    for (const c of glueCoverage(asm, d)) expect(c).toBeCloseTo(1, 6);
  });
});

describe('project files and template', () => {
  it('old projects get the default mounting', () => {
    const old = parseDesign(JSON.stringify({ design: { pitch: 30 } }));
    expect(old.mounting).toEqual(defaultDesign().mounting);
    const partial = parseDesign(JSON.stringify({ design: { mounting: { layers: 2, rails: { enabled: true } } } }));
    expect(partial.mounting.layers).toBe(2);
    expect(partial.mounting.rails.enabled).toBe(true);
    expect(partial.mounting.rails.width).toBe(defaultDesign().mounting.rails.width);
    expect(partial.mounting.supports).toEqual(defaultDesign().mounting.supports);
  });

  it('builds a parts sheet that exports to SVG and PDF', () => {
    const { d, asm } = setup({}, { rails: { ...defaultDesign().mounting.rails, enabled: true } });
    const t = buildPartsTemplate(d, asm, { fills: false });
    const mp = buildMountingParts(d, asm);
    const notes = t.prims.filter((p) => p.k === 'text').map((p) => (p as { text: string }).text).join('\n');
    expect(notes).toContain(`${mp.bars} spacer bar`);
    expect(notes).toContain('Glue-up');
    expect(templateToSvg(t, { trueScale: true })).toContain('<svg');
    expect(buildTiledPdf(t, { paper: 'a4', margin: 10, overlap: 10, orientation: 'auto' }, 'Parts')).toBeTruthy();
  });
});

describe('mounting method', () => {
  it('picks one method; rails and supports exclude each other and the drill template', () => {
    const { d } = setup();
    expect(mountingMethod(d.mounting)).toBe('screw');
    const rails = withMountingMethod(d.mounting, 'rails');
    expect(mountingMethod(rails)).toBe('rails');
    const sup = withMountingMethod(rails, 'supports');
    expect(sup.rails.enabled).toBe(false);
    expect(mountingMethod(sup)).toBe('supports');
    expect(mountingSheets({ ...d, mounting: sup })).toEqual({ board: false, parts: true });
    const screw = withMountingMethod(sup, 'screw');
    expect(mountingSheets({ ...d, mounting: { ...screw, spacers: false } })).toEqual({ board: true, parts: false });
    // Spacer bars go with screwing, so both drawings apply.
    expect(mountingSheets({ ...d, mounting: { ...screw, spacers: true } })).toEqual({ board: true, parts: true });
  });
});

describe('mounting method in old saves', () => {
  it('keeps supports when a file had both rails and supports on', () => {
    const d = defaultDesign();
    d.mounting.rails.enabled = true;
    d.mounting.supports.enabled = true;
    const back = parseDesign(JSON.stringify(d));
    expect(back.mounting.rails.enabled).toBe(false);
    expect(mountingMethod(back.mounting)).toBe('supports');
  });
});
