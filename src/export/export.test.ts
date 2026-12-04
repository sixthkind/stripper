import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { defaultDesign } from '../core/defaults';
import { buildCutPlan } from '../core/cuts';
import { buildTemplate } from './template';
import { templateToSvg } from './svg';
import { buildTiledPdf, layoutTiles, planTiles } from './pdfTiled';
import { parseDesign, serializeDesign } from './project';

// Set EXPORT_DIR to write sample files for manual inspection.
const OUT = process.env.EXPORT_DIR;

describe('exports', () => {
  const d = defaultDesign();
  const plan = buildCutPlan(d);
  const t = buildTemplate(d, plan, { fills: false, kerfLines: true });

  it('SVG is true scale in mm', () => {
    const svg = templateToSvg(t, { trueScale: true });
    expect(svg).toContain(`width="${t.view.w}mm"`);
    expect(svg).toContain(`viewBox="${t.view.x} ${t.view.y} ${t.view.w} ${t.view.h}"`);
    // One polyline per inner cut, plus two kerf lines each.
    const inner = plan.cuts.filter((c) => c.kerf > 0).length;
    expect((svg.match(/stroke:#d0021b/g) ?? []).length).toBe(inner);
    if (OUT) writeFileSync(`${OUT}/template.svg`, svg);
  });

  it('tiles cover the drawing with overlap', () => {
    const g = planTiles(t.view.w, t.view.h, { paper: 'a4', margin: 10, overlap: 10 });
    expect(g.cols * g.stepX + 10).toBeGreaterThanOrEqual(t.view.w);
    expect(g.rows * g.stepY + 10).toBeGreaterThanOrEqual(t.view.h);
  });

  it('builds a multi-page PDF', () => {
    const doc = buildTiledPdf(t, { paper: 'a4', margin: 10, overlap: 10 }, 'Test');
    const g = layoutTiles(t, { paper: 'a4', margin: 10, overlap: 10 });
    expect(doc.getNumberOfPages()).toBe(g.tiles.length + 1);
    if (OUT) writeFileSync(`${OUT}/template.pdf`, Buffer.from(doc.output('arraybuffer')));
  });

  it('A3 needs fewer pages than A4 and has A3-sized pages', () => {
    const o = { margin: 10, overlap: 10 };
    const a4 = planTiles(t.view.w, t.view.h, { ...o, paper: 'a4' });
    const a3 = planTiles(t.view.w, t.view.h, { ...o, paper: 'a3' });
    expect(a3.cols * a3.rows).toBeLessThan(a4.cols * a4.rows);
    const doc = buildTiledPdf(t, { ...o, paper: 'a3' }, 'Test');
    expect(doc.getNumberOfPages()).toBe(layoutTiles(t, { ...o, paper: 'a3' }).tiles.length + 1);
    const sz = doc.internal.pageSize;
    expect(Math.round(Math.min(sz.getWidth(), sz.getHeight()))).toBe(297);
    expect(Math.round(Math.max(sz.getWidth(), sz.getHeight()))).toBe(420);
  });

  it('project round-trips and fills missing fields', () => {
    expect(parseDesign(serializeDesign(d))).toEqual(d);
    const partial = parseDesign(JSON.stringify({ pitch: 55 }));
    expect(partial.pitch).toBe(55);
    expect(partial.pattern.params.frequency).toBe(d.pattern.params.frequency);
  });
});
