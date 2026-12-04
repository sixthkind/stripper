import type { CutPlan, Design } from '../core/types';

/**
 * Template drawing primitives in sheet millimetres with y pointing DOWN
 * (template y = sheetLength − sheet y, so the top of the template is the top of the piece).
 * The same primitives feed the on-screen view, the SVG export and the tiled PDF so they
 * can never disagree.
 */
export type PrimClass = 'sheet' | 'strip' | 'cut' | 'kerf' | 'reg' | 'mark' | 'label' | 'note';

export type Prim =
  | { k: 'poly'; pts: [number, number][]; closed?: boolean; cls: PrimClass; strip?: number }
  | { k: 'text'; x: number; y: number; size: number; text: string; cls: PrimClass; anchor: 'start' | 'middle' | 'end' };

export interface TemplateDrawing {
  prims: Prim[];
  /** Sheet extents (mm). */
  width: number;
  height: number;
  /** Drawing extents incl. annotations (mm). */
  view: { x: number; y: number; w: number; h: number };
}

export interface TemplateOptions {
  /** Include filled strip regions (screen only). */
  fills: boolean;
  /** Draw both sides of each kerf. */
  kerfLines: boolean;
}

const r2 = (v: number) => Math.round(v * 100) / 100;

export function buildTemplate(d: Design, plan: CutPlan, opts: TemplateOptions): TemplateDrawing {
  const { layout, ys, cuts, strips } = plan;
  const W = Math.max(layout.sheetWidth, layout.requiredSheetWidth);
  const L = layout.sheetLength;
  const Y = (y: number) => r2(L - y);
  const prims: Prim[] = [];

  prims.push({
    k: 'poly',
    cls: 'sheet',
    closed: true,
    pts: [
      [0, 0],
      [r2(layout.sheetWidth), 0],
      [r2(layout.sheetWidth), L],
      [0, L],
    ],
  });

  if (opts.fills) {
    for (const s of strips) {
      const pts: [number, number][] = [];
      s.front.forEach((x, j) => pts.push([r2(x), Y(ys[j])]));
      for (let j = s.back.length - 1; j >= 0; j--) pts.push([r2(s.back[j]), Y(ys[j])]);
      prims.push({ k: 'poly', cls: 'strip', closed: true, pts, strip: s.index });
    }
  }

  // Registration lines: draw across the sheet before cutting so strips line up in height.
  for (const [f, name] of [
    [0.15, 'A'],
    [0.85, 'B'],
  ] as const) {
    const y = r2(L * (1 - f));
    prims.push({ k: 'poly', cls: 'reg', pts: [[0, y], [r2(W), y]] });
    prims.push({ k: 'text', cls: 'note', x: -3, y: y + 1.5, size: 5, text: name, anchor: 'end' });
  }

  // Cut lines (skip factory edges, which are the sheet outline).
  cuts.forEach((c) => {
    if (c.kerf === 0) return;
    prims.push({ k: 'poly', cls: 'cut', pts: c.x.map((x, j) => [r2(x), Y(ys[j])]) });
    if (opts.kerfLines) {
      for (const s of [-1, 1]) {
        prims.push({ k: 'poly', cls: 'kerf', pts: c.x.map((x, j) => [r2(x + (s * c.kerf) / 2), Y(ys[j])]) });
      }
    }
  });

  // Labels: strip number plus a chevron pointing at the edge that faces FRONT.
  const rows = Math.max(2, Math.round(L / 180));
  for (const s of strips) {
    let minW = Infinity;
    for (let j = 0; j < s.front.length; j++) minW = Math.min(minW, s.back[j] - s.front[j]);
    const size = Math.max(2.5, Math.min(9, d.pitch * 0.3, minW * 0.5));
    for (let r = 0; r < rows; r++) {
      const frac = (r + 0.5) / rows;
      const j = Math.round(frac * (ys.length - 1));
      const cx = (s.front[j] + s.back[j]) / 2;
      const cy = Y(ys[j]);
      prims.push({ k: 'text', cls: 'label', x: r2(cx), y: r2(cy + size * 0.35), size, text: String(s.index + 1), anchor: 'middle' });
      // Chevron "<" towards the front edge, placed left of the number.
      const ax = cx - size * 0.9;
      const h = size * 0.35;
      prims.push({
        k: 'poly',
        cls: 'mark',
        pts: [
          [r2(ax), r2(cy - h)],
          [r2(ax - h), r2(cy)],
          [r2(ax), r2(cy + h)],
        ],
      });
    }
  }

  // Annotations below the sheet.
  const unit = d.units === 'in' ? 25.4 : 1;
  const u = d.units;
  const f = (mm: number) => (mm / unit).toFixed(u === 'in' ? 2 : 0) + ' ' + u;
  prims.push({ k: 'text', cls: 'note', x: r2(W / 2), y: -4, size: 6, text: 'TOP', anchor: 'middle' });
  const base = L + 10;
  prims.push({
    k: 'text',
    cls: 'note',
    x: 0,
    y: base,
    size: 5,
    text: `Sheet ${f(layout.sheetWidth)} × ${f(L)} × ${f(layout.thickness)} | ${layout.stripCount} strips | kerf ${f(d.kerf)} | finished ${f(layout.finishedWidth)} × ${f(layout.finishedHeight)}`,
    anchor: 'start',
  });
  prims.push({
    k: 'text',
    cls: 'note',
    x: 0,
    y: base + 7,
    size: 4,
    text: (layout.gap > 0 ? `Space strips ${f(layout.gap)} apart (spacers). ` : '') + 'Red = cut line. Chevron < points to the edge that faces FRONT. Rotate each strip the same way and glue in number order. Lines A/B: draw across the sheet before cutting to line strips up.',
    anchor: 'start',
  });
  // 100 mm scale bar.
  const sb = base + 14;
  prims.push({ k: 'poly', cls: 'mark', pts: [[0, sb], [100, sb]] });
  for (let i = 0; i <= 10; i++) {
    const h = i % 5 === 0 ? 3 : 1.5;
    prims.push({ k: 'poly', cls: 'mark', pts: [[i * 10, sb], [i * 10, sb + h]] });
  }
  prims.push({ k: 'text', cls: 'note', x: 102, y: sb + 2, size: 4, text: '100 mm', anchor: 'start' });

  return {
    prims,
    width: W,
    height: L,
    view: { x: -12, y: -12, w: Math.max(W, 260) + 20, h: L + 40 },
  };
}
