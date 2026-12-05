import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { defaultDesign } from '../core/defaults';
import { buildCutPlan } from '../core/cuts';
import { assemble } from '../core/assembly';
import { isRocking } from '../core/validate';
import type { Design, PresetName } from '../core/types';
import { buildMountingTemplate, END_INSET, mountingBoard, mountingCover, mountPoints } from './mounting';
import { buildTiledPdf, layoutTiles } from './pdfTiled';
import { templateToSvg } from './svg';

function setup(preset: PresetName = 'flow', gap = 6, plateOn = true) {
  const d: Design = { ...defaultDesign(), straightEdges: true, alignment: 'sheet', restOnBack: true, gap };
  d.pattern = { ...d.pattern, preset };
  d.backplate = { ...d.backplate, enabled: plateOn, margin: 40 };
  const plan = buildCutPlan(d);
  const asm = assemble(plan, 'sheet', { restOnBack: true });
  return { d, plan, asm };
}

const crosshairCircles = (prims: ReturnType<typeof buildMountingTemplate>['prims']) =>
  prims.filter((p) => p.k === 'poly' && p.cls === 'cut' && p.closed);

describe('mounting template', () => {
  it('draws one footprint per strip at its x position, honouring gaps', () => {
    const { d, plan, asm } = setup();
    const m = buildMountingTemplate(d, plan, asm, { mirrored: false, fills: false });
    const { box } = mountingBoard(d, asm);
    const feet = m.prims.filter((p) => p.k === 'poly' && p.cls === 'mark' && p.closed);
    expect(feet.length).toBe(asm.strips.length);
    feet.forEach((p, i) => {
      if (p.k !== 'poly') throw new Error();
      const xs = p.pts.map((q) => q[0]);
      expect(Math.min(...xs)).toBeCloseTo(asm.strips[i].x0 - box.x0, 1);
      expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(d.sheet.thickness, 1);
    });
    // 18 mm strip + 6 mm gap
    expect(asm.strips[1].x0 - asm.strips[0].x0).toBeCloseTo(24);
  });

  it('puts a crosshair at every contact point, on the board', () => {
    const { d, plan, asm } = setup();
    const { box } = mountingBoard(d, asm);
    const pts = mountPoints(asm, box);
    expect(pts.length).toBeGreaterThanOrEqual(asm.strips.length);
    for (const s of asm.strips) {
      const mine = pts.filter((p) => p.strip === s.index);
      const ys = [...s.yBack, ...s.yFront];
      const lo = Math.min(...ys) + END_INSET;
      const hi = Math.max(...ys) - END_INSET;
      if (s.contacts![1] - s.contacts![0] >= 1) {
        // At the contact points, nudged inboard only when a contact is right at an end.
        const want = s.contacts!.map((c) => Math.min(hi, Math.max(lo, c)) - box.y0);
        mine.forEach((p, k) => expect(p.y).toBeCloseTo(want[k], 6));
      }
      for (const p of mine) {
        expect(p.y + box.y0).toBeGreaterThanOrEqual(lo - 1e-6);
        expect(p.y + box.y0).toBeLessThanOrEqual(hi + 1e-6);
      }
    }
    for (const p of pts) {
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(box.x1 - box.x0);
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(box.y1 - box.y0);
    }
    const m = buildMountingTemplate(d, plan, asm, { mirrored: false, fills: false });
    expect(crosshairCircles(m.prims).length).toBe(pts.length);
  });

  it('mirrored version flips across the board for drilling from behind', () => {
    const { d, plan, asm } = setup();
    const W = mountingBoard(d, asm).box;
    const width = W.x1 - W.x0;
    const front = crosshairCircles(buildMountingTemplate(d, plan, asm, { mirrored: false, fills: false }).prims);
    const back = crosshairCircles(buildMountingTemplate(d, plan, asm, { mirrored: true, fills: false }).prims);
    const cx = (p: (typeof front)[number]) => {
      if (p.k !== 'poly') throw new Error();
      return p.pts.reduce((s, q) => s + q[0], 0) / p.pts.length;
    };
    front.forEach((p, i) => expect(cx(back[i])).toBeCloseTo(width - cx(p), 1));
  });

  it('adds shim notes only for strips that rock', () => {
    const { d, plan, asm } = setup('flow');
    const rocking = asm.strips.filter((s) => isRocking(s, asm)).length;
    expect(rocking).toBeGreaterThan(0);
    const m = buildMountingTemplate(d, plan, asm, { mirrored: false, fills: false });
    const shims = m.prims.filter((p) => p.k === 'text' && p.text.startsWith('shim '));
    expect(shims.length).toBe(2 * rocking);
  });

  it('falls back to ¼ / ¾ points when strips are not resting on their backs', () => {
    const d = { ...defaultDesign(), alignment: 'back' as const }; // flat back alignment
    const plan = buildCutPlan(d);
    const asm = assemble(plan, d.alignment);
    const { box } = mountingBoard(d, asm);
    const pts = mountPoints(asm, box);
    expect(pts.length).toBe(2 * asm.strips.length);
  });

  it('builds a tiled PDF and SVG', () => {
    const { d, plan, asm } = setup('perlin', 6, false);
    const m = buildMountingTemplate(d, plan, asm, { mirrored: false, fills: false });
    expect(templateToSvg(m, { trueScale: true })).toContain('no backplate set');
    const o = { paper: 'a4' as const, margin: 10, overlap: 10 };
    const cover = mountingCover(d, asm, false);
    expect(cover.table!.rows.length).toBe(asm.strips.length);
    const doc = buildTiledPdf(m, o, 'Mounting template', cover);
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(layoutTiles(m, o).tiles.length + 1);
    if (process.env.EXPORT_DIR) {
      writeFileSync(`${process.env.EXPORT_DIR}/mounting.svg`, templateToSvg(buildMountingTemplate(d, plan, asm, { mirrored: false, fills: true }), { trueScale: false }).replace('width="100%" height="100%"', 'width="1300" height="900"'));
      writeFileSync(`${process.env.EXPORT_DIR}/mounting.pdf`, Buffer.from(doc.output('arraybuffer')));
    }
  });

  it('stays portrait on a page-count tie, and honours a forced orientation', () => {
    // 6 mm gaps make the board slightly wider than tall (~786 × 730): on A3 both
    // orientations need the same number of sheets, so it must stay portrait.
    const { d, plan, asm } = setup('wave', 6, true);
    const m = buildMountingTemplate(d, plan, asm, { mirrored: false, fills: false });
    expect(m.view.w).toBeGreaterThan(m.view.h);
    const o = { paper: 'a3' as const, margin: 10, overlap: 10 };
    const auto = layoutTiles(m, o);
    const land = layoutTiles(m, { ...o, orientation: 'landscape' });
    expect(auto.tiles.length).toBe(land.tiles.length);
    expect(auto.orientation).toBe('portrait');
    expect(land.orientation).toBe('landscape');
    // Forcing portrait on A4, where landscape would save sheets, is respected.
    const a4 = layoutTiles(m, { ...o, paper: 'a4', orientation: 'portrait' });
    expect(a4.orientation).toBe('portrait');
    const doc = buildTiledPdf(m, { ...o, paper: 'a4', orientation: 'portrait' }, 'M', mountingCover(d, asm, false));
    const sz = doc.internal.pageSize; // last page is a tile
    expect(sz.getHeight()).toBeGreaterThan(sz.getWidth());
  });
});
