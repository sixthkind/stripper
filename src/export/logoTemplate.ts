import type { CutPlan, Design } from '../core/types';
import { logoContours, logoField } from '../core/patterns/logo';
import { cutPattern } from '../core/patterns/model';
import type { Prim, TemplateDrawing } from './template';

const r2 = (v: number) => Math.round(v * 100) / 100;

/** Does this design need the full-size outline sheet (trim to the logo after gluing)? */
export function needsOutlineSheet(d: Design): boolean {
  const p = cutPattern(d.pattern);
  if (p.kind !== 'heightmap') return false;
  const im = p.image;
  return im.edge === 'trim' && (im.mode === 'shape' || (im.mode === 'outline' && im.outline.style === 'through'));
}

/**
 * Full-size outline to glue the strips up on and trace: the logo's edge (shape) or the two
 * edges of the gap around it (outline), with strip joins marked along the top and bottom so
 * each strip lines up. Drawn as seen from the front, strip 1 on the left.
 */
export function buildOutlineTemplate(d: Design, plan: CutPlan): TemplateDrawing {
  const { layout } = plan;
  const W = layout.finishedWidth;
  const L = layout.sheetLength;
  const t = layout.thickness;
  const step = t + layout.gap;
  const pat = cutPattern(d.pattern);
  const im = pat.image;
  const field = logoField(pat, W, L);
  const Y = (y: number) => r2(L - y);
  const prims: Prim[] = [];

  prims.push({ k: 'poly', cls: 'sheet', closed: true, pts: [[0, 0], [r2(W), 0], [r2(W), L], [0, L]] });

  plan.strips.forEach((s, i) => {
    for (const x of [i * step, i * step + t]) {
      for (const [y0, y1] of [[0, 6], [L - 6, L]] as const) prims.push({ k: 'poly', cls: 'reg', pts: [[r2(x), y0], [r2(x), y1]] });
    }
    const cx = r2(i * step + t / 2);
    prims.push({ k: 'text', cls: 'label', x: cx, y: -3, size: 4, text: String(s.index + 1), anchor: 'middle' });
    prims.push({ k: 'text', cls: 'label', x: cx, y: r2(L + 7), size: 4, text: String(s.index + 1), anchor: 'middle' });
  });

  const levels = im.mode === 'shape' ? [0] : [im.outline.gap / 2, -im.outline.gap / 2];
  for (const level of levels) {
    for (const line of logoContours(field, level)) {
      prims.push({ k: 'poly', cls: 'cut', pts: line.map(([x, y]) => [r2(x), Y(y)] as [number, number]) });
    }
  }

  const base = L + 16;
  const note = (y: number, text: string, size = 4) => prims.push({ k: 'text', cls: 'note', x: 0, y, size, text, anchor: 'start' });
  prims.push({ k: 'text', cls: 'note', x: r2(W / 2), y: -9, size: 5, text: 'TOP', anchor: 'middle' });
  note(base, `Outline sheet, full size ${r2(W)} x ${r2(L)} mm. ${plan.strips.length} strips, ${r2(t)} mm thick${layout.gap > 0 ? `, ${r2(layout.gap)} mm apart` : ''}.`, 5);
  const steps =
    im.mode === 'shape'
      ? [
          '1. Print this sheet at 100% (tiled PDF) and tape the pages together on a flat bench.',
          '2. Glue the strips face to face (flat backs down on the sheet), matching each strip to its tick marks.',
          `3. Trace the red line onto the glued-up piece and cut along it. The strips were cut ${r2(im.trimAllowance)} mm long for this.`,
        ]
      : [
          '1. Print this sheet at 100% (tiled PDF) and tape the pages together on a flat bench.',
          '2. Glue the full-length strips face to face (flat backs down on the sheet), matching each strip to its tick marks.',
          `3. Trace both red lines and cut along them (the band between is the ${r2(im.outline.gap)} mm gap). Glue the logo and the surround to the backplate.`,
        ];
  steps.forEach((s, i) => note(base + 8 + i * 6, s));

  return { prims, width: W, height: L, view: { x: -12, y: -14, w: Math.max(W, 260) + 20, h: L + 24 + 8 + steps.length * 6 + 18 } };
}
