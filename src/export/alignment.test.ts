import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { defaultDesign } from '../core/defaults';
import { buildCutPlan } from '../core/cuts';
import { assemble } from '../core/assembly';
import { buildAlignmentGuide, endOffsets, guideCover } from './alignment';
import { buildTiledPdf, layoutTiles } from './pdfTiled';
import { templateToSvg } from './svg';

function setup(gap = 0) {
  const d = defaultDesign();
  d.alignment = 'sheet';
  d.gap = gap;
  d.amplitude = 15;
  const plan = buildCutPlan(d);
  const asm = assemble(plan, 'sheet');
  return { d, plan, asm };
}

describe('alignment guide', () => {
  it('measures every end from a datum behind the whole piece', () => {
    const { asm } = setup();
    const { ends } = endOffsets(asm);
    const backs = ends.flatMap(([b, t]) => [b.back, t.back]);
    // The datum sits at the rear-most point of the whole piece, so no end is behind it
    // and the rear-most end is close to it.
    expect(Math.min(...backs)).toBeGreaterThanOrEqual(0);
    expect(Math.min(...backs)).toBeLessThan(1);
    for (const [b, t] of ends) {
      expect(b.front).toBeGreaterThan(b.back);
      expect(t.front).toBeGreaterThan(t.back);
    }
  });

  it('offsets match the assembled strip ends exactly', () => {
    const { asm } = setup();
    const { ends, datum } = endOffsets(asm);
    const last = asm.ys.length - 1;
    asm.strips.forEach((s, i) => {
      expect(ends[i][0].back + datum).toBeCloseTo(s.zBack[0]);
      expect(ends[i][0].front + datum).toBeCloseTo(s.zFront[0]);
      expect(ends[i][1].back + datum).toBeCloseTo(s.zBack[last]);
      expect(ends[i][1].front + datum).toBeCloseTo(s.zFront[last]);
    });
  });

  it('draws one true-size outline per strip end, honouring gaps', () => {
    const { d, plan, asm } = setup(6);
    const g = buildAlignmentGuide(d, plan, asm, { fills: false });
    const outlines = g.prims.filter((p) => p.k === 'poly' && p.cls === 'cut' && p.closed);
    expect(outlines.length).toBe(2 * asm.strips.length);
    const first = outlines[1];
    if (first.k !== 'poly') throw new Error();
    const xs = first.pts.map((p) => p[0]);
    expect(Math.min(...xs)).toBeCloseTo(asm.strips[1].x0, 1); // 24 mm: 18 thick + 6 gap
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(d.sheet.thickness, 1);
  });

  it('exports to SVG and tiled PDF', () => {
    const { d, plan, asm } = setup();
    const g = buildAlignmentGuide(d, plan, asm, { fills: false });
    expect(templateToSvg(g, { trueScale: true })).toContain('straight edge');
    const doc = buildTiledPdf(g, { paper: 'a3', margin: 10, overlap: 10 }, 'Guide');
    expect(doc.getNumberOfPages()).toBeGreaterThan(1);
    if (process.env.EXPORT_DIR) {
      writeFileSync(`${process.env.EXPORT_DIR}/guide.svg`, templateToSvg(g, { trueScale: false }).replace('width="100%" height="100%"', 'width="1400" height="1000"'));
    }
  });

  it('guide PDF tiles only the outlines, landscape for a long design, and uses fewer sheets', () => {
    const { d, plan, asm } = setup();
    const o = { paper: 'a4' as const, margin: 10, overlap: 10 };
    const full = layoutTiles(buildAlignmentGuide(d, plan, asm, { fills: false }), o);
    const compact = buildAlignmentGuide(d, plan, asm, { fills: false, compact: true });
    const lay = layoutTiles(compact, o);
    expect(compact.view.w).toBeGreaterThan(compact.view.h); // 522 mm wide piece
    expect(lay.orientation).toBe('landscape');
    expect(compact.view.w).toBeGreaterThan(1.5 * compact.view.h); // a 'long' drawing
    expect(lay.tiles.length).toBeLessThan(full.tiles.length);
    // Both ends still present, at full size.
    expect(compact.prims.filter((p) => p.k === 'poly' && p.cls === 'cut' && p.closed).length).toBe(2 * asm.strips.length);
    expect(compact.prims.some((p) => p.k === 'text' && /Distance/.test(p.text))).toBe(false);

    const doc = buildTiledPdf(compact, o, 'Guide', guideCover(d, plan, asm));
    expect(doc.getNumberOfPages()).toBe(1 + lay.tiles.length);
    if (process.env.EXPORT_DIR) writeFileSync(`${process.env.EXPORT_DIR}/guide.pdf`, Buffer.from(doc.output('arraybuffer')));
  });

  it('long guide tables continue onto extra cover pages', () => {
    const d = defaultDesign();
    d.alignment = 'sheet';
    d.sheet = { width: 2440 * 3, length: 600, thickness: 6 };
    d.pitch = 20;
    d.amplitude = 6;
    const plan = buildCutPlan(d);
    const asm = assemble(plan, 'sheet');
    const cover = guideCover(d, plan, asm);
    expect(cover.table!.rows.length).toBe(asm.strips.length);
    const compact = buildAlignmentGuide(d, plan, asm, { fills: false, compact: true });
    const lay = layoutTiles(compact, { paper: 'a4', margin: 10, overlap: 10 });
    const doc = buildTiledPdf(compact, { paper: 'a4', margin: 10, overlap: 10 }, 'Guide', cover);
    expect(doc.getNumberOfPages()).toBeGreaterThan(lay.tiles.length + 1);
  });
});
