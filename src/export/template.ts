import type { CutPlan, Design } from '../core/types';
import { piecePoly } from '../core/pieceNest';
import { flatRailYs, flatRails } from '../core/flatRails';
import { formatRanges, paintAt, paintSchedule, sideColours, TARGET_LABEL } from '../core/paint';

/**
 * Template drawing primitives in sheet millimetres with y pointing DOWN
 * (template y = sheetLength − sheet y, so the top of the template is the top of the piece).
 * The same primitives feed the on-screen view, the SVG export and the tiled PDF so they
 * can never disagree.
 */
export type PrimClass = 'sheet' | 'strip' | 'cut' | 'kerf' | 'reg' | 'mark' | 'label' | 'note';

export type Prim =
  | { k: 'poly'; pts: [number, number][]; closed?: boolean; cls: PrimClass; strip?: number; fill?: string }
  /** Filled colour square (paint swatch), top-left at x, y. */
  | { k: 'swatch'; x: number; y: number; size: number; fill: string }
  | { k: 'text'; x: number; y: number; size: number; text: string; cls: PrimClass; anchor: 'start' | 'middle' | 'end' };

export interface TemplateDrawing {
  prims: Prim[];
  /** Sheet extents (mm). */
  width: number;
  height: number;
  /** Drawing extents incl. annotations (mm). */
  view: { x: number; y: number; w: number; h: number };
  /**
   * Horizontal bands that may be tiled independently when printing (e.g. the two ends of the
   * glue guide). Each band can start on a fresh row of pages if that saves paper.
   */
  sections?: { y: number; h: number }[];
}

export interface TemplateOptions {
  /** Include filled strip regions (screen only). */
  fills: boolean;
  /** Draw both sides of each kerf. */
  kerfLines: boolean;
  /** Backplate to note on the template (board size to cut), if any. */
  plate?: { w: number; h: number; t: number; surface: string };
}

const r2 = (v: number) => Math.round(v * 100) / 100;

export function buildTemplate(d: Design, plan: CutPlan, opts: TemplateOptions): TemplateDrawing {
  const { layout, ys, cuts, strips } = plan;
  const W = Math.max(layout.sheetWidth, layout.requiredSheetWidth);
  const L = layout.sheetLength;
  const Y = (y: number) => r2(L - y);
  // Cut-short strips (shape / through-outline): only the kept pieces, packed onto the sheet.
  const nest = plan.nest;
  const SH = nest && d.dimMode === 'finished' ? Math.max(1, nest.length) : L;
  const prims: Prim[] = [];
  const n = strips.length;
  const paint = d.paint;
  const painted = paint.mode !== 'natural';
  const splitSides = paint.target !== 'front' ? sideColours(paint) : null;

  prims.push({
    k: 'poly',
    cls: 'sheet',
    closed: true,
    pts: [
      [0, 0],
      [r2(layout.sheetWidth), 0],
      [r2(layout.sheetWidth), SH],
      [0, SH],
    ],
  });

  if (nest) {
    for (const pl of nest.placements) {
      const pts = piecePoly(plan, pl).map(([x, y]) => [r2(x), r2(y)] as [number, number]);
      const fill = painted ? (paint.target === 'sides' && splitSides ? splitSides[0] : paintAt(paint, pl.strip, n, 0.5)) ?? undefined : undefined;
      if (opts.fills) prims.push({ k: 'poly', cls: 'strip', closed: true, pts, strip: pl.strip, fill });
      prims.push({ k: 'poly', cls: 'cut', closed: true, pts });
      const cx = r2(pl.x + pl.w / 2);
      const cy = r2(pl.y + pl.h / 2);
      const size = Math.max(2.5, Math.min(9, d.pitch * 0.3, pl.w * 0.3));
      prims.push({ k: 'text', cls: 'label', x: cx, y: r2(cy + size * 0.35), size, text: String(pl.strip + 1), anchor: 'middle' });
      // Chevron towards the edge that faces FRONT, then the piece length.
      const ax = cx - size * 0.9;
      const h = size * 0.35;
      prims.push({ k: 'poly', cls: 'mark', pts: [[r2(ax), r2(cy - h)], [r2(ax - h), r2(cy)], [r2(ax), r2(cy + h)]] });
      prims.push({ k: 'text', cls: 'note', x: cx, y: r2(pl.y + 3.5), size: Math.min(3.5, pl.w * 0.3), text: String(Math.round(pl.h)), anchor: 'middle' });
    }
    for (const pl of nest.overflow) {
      prims.push({ k: 'text', cls: 'note', x: 0, y: r2(SH + 4), size: 4, text: `Strip ${pl.strip + 1} piece does not fit the sheet`, anchor: 'start' });
    }
  }

  if (opts.fills && !nest) {
    for (const s of strips) {
      const pts: [number, number][] = [];
      s.front.forEach((x, j) => pts.push([r2(x), Y(ys[j])]));
      for (let j = s.back.length - 1; j >= 0; j--) pts.push([r2(s.back[j]), Y(ys[j])]);
      const fill = painted ? (paint.target === 'sides' && splitSides ? splitSides[0] : paintAt(paint, s.index, n, 0.5)) ?? undefined : undefined;
      prims.push({ k: 'poly', cls: 'strip', closed: true, pts, strip: s.index, fill });
    }
  }

  // Registration lines: draw across the sheet before cutting so strips line up in height.
  for (const [f, name] of nest ? [] : ([
    [0.15, 'A'],
    [0.85, 'B'],
  ] as const)) {
    const y = r2(L * (1 - f));
    prims.push({ k: 'poly', cls: 'reg', pts: [[0, y], [r2(W), y]] });
    prims.push({ k: 'text', cls: 'note', x: -3, y: y + 1.5, size: 5, text: name, anchor: 'end' });
  }
  // Flat rails: the edges of each rail, where the pattern is flat, to mark across the strip backs.
  const railLines = !nest && flatRails(d) && !strips.some((s) => s.spans);
  if (railLines) {
    const w = d.mounting.rails.width;
    for (const c of flatRailYs(d, L)) {
      for (const e of [c - w / 2, c + w / 2]) {
        const y = Y(e);
        prims.push({ k: 'poly', cls: 'reg', pts: [[0, y], [r2(W), y]] });
        prims.push({ k: 'text', cls: 'note', x: -3, y: y + 1.5, size: 4, text: 'R', anchor: 'end' });
      }
    }
  }

  // Cut lines (skip factory edges, which are the sheet outline).
  (nest ? [] : cuts).forEach((c) => {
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
  for (const s of nest ? [] : strips) {
    let minW = Infinity;
    for (let j = 0; j < s.front.length; j++) minW = Math.min(minW, s.back[j] - s.front[j]);
    const size = Math.max(2.5, Math.min(9, d.pitch * 0.3, minW * 0.5));
    for (let r = 0; r < rows; r++) {
      const j = Math.round(((r + 0.5) / rows) * (ys.length - 1));
      const cx = (s.front[j] + s.back[j]) / 2;
      const cy = Y(ys[j]);
      const text = String(s.index + 1);
      prims.push({ k: 'text', cls: 'label', x: r2(cx), y: r2(cy + size * 0.35), size, text, anchor: 'middle' });
      if (painted) {
        // Paint swatch to the right of the number (colour at this height on the strip).
        const digits = text.length;
        const sw = size * 0.7;
        const sx = cx + size * 0.35 * digits + size * 0.2;
        const hex = paintAt(paint, s.index, n, L > 0 ? ys[j] / L : 0);
        if (paint.target === 'sides' && splitSides) {
          // Two swatches: left face, then right face.
          prims.push({ k: 'swatch', x: r2(sx), y: r2(cy - sw / 2), size: r2(sw), fill: splitSides[0] });
          prims.push({ k: 'swatch', x: r2(sx + sw + size * 0.15), y: r2(cy - sw / 2), size: r2(sw), fill: splitSides[1] });
        } else if (hex) {
          prims.push({ k: 'swatch', x: r2(sx), y: r2(cy - sw / 2), size: r2(sw), fill: hex });
        }
      }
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

  // Shape / outline images: crosscut each blank to its kept pieces; the rest is waste.
  const cutTo = !nest && strips.some((s) => s.spans);
  if (cutTo) {
    const near = (y: number) => Math.min(ys.length - 1, Math.max(0, Math.round((y / L) * (ys.length - 1))));
    for (const s of strips) {
      for (const [a, b] of s.spans ?? []) {
        for (const e of [a, b]) {
          if (e <= 0.01 || e >= L - 0.01) continue;
          const j = near(e);
          prims.push({ k: 'poly', cls: 'cut', pts: [[r2(s.front[j] - 1), Y(e)], [r2(s.back[j] + 1), Y(e)]] });
        }
        const j = near((a + b) / 2);
        const size = Math.max(2.2, Math.min(4, (s.back[j] - s.front[j]) * 0.35));
        prims.push({ k: 'text', cls: 'note', x: r2((s.front[j] + s.back[j]) / 2), y: r2(Y(a) - 2), size, text: String(Math.round(b - a)), anchor: 'middle' });
      }
      if (!(s.spans ?? []).length) {
        const j = near(L / 2);
        prims.push({ k: 'text', cls: 'note', x: r2((s.front[j] + s.back[j]) / 2), y: r2(Y(L / 2)), size: 3, text: 'waste', anchor: 'middle' });
      }
    }
  }

  // Annotations below the sheet.
  const unit = d.units === 'in' ? 25.4 : 1;
  const u = d.units;
  const f = (mm: number) => (mm / unit).toFixed(u === 'in' ? 2 : 0) + ' ' + u;
  prims.push({ k: 'text', cls: 'note', x: r2(W / 2), y: -4, size: 6, text: 'TOP', anchor: 'middle' });
  const base = SH + 10;
  prims.push({
    k: 'text',
    cls: 'note',
    x: 0,
    y: base,
    size: 5,
    text: `Sheet ${f(layout.sheetWidth)} × ${f(SH)} × ${f(layout.thickness)} | ${nest ? `${nest.placements.length} pieces from ${new Set(nest.placements.map((p) => p.strip)).size} of ${layout.stripCount} strips (${Math.round((nest.area / Math.max(1, layout.sheetWidth * SH)) * 100)}% of the sheet)` : `${layout.stripCount} strips`} | kerf ${f(d.kerf)} | finished ${f(layout.finishedWidth)} × ${f(layout.finishedHeight)}`,
    anchor: 'start',
  });
  prims.push({
    k: 'text',
    cls: 'note',
    x: 0,
    y: base + 7,
    size: 4,
    text: (opts.plate ? `Backplate: cut ${f(opts.plate.w)} × ${f(opts.plate.h)} × ${f(opts.plate.t)} (${opts.plate.surface}). ` : '') +
      (layout.gap > 0 ? `Space strips ${f(layout.gap)} apart (${d.mounting.spacers || d.mounting.rails.enabled ? 'spacer bars / rails: see the Parts sheet' : 'spacers'}). ` : '') + (nest ? 'Only the pieces that make up the shape are drawn, packed to save wood: cut each along its red outline (the number is its strip, the small figure its length in mm). ' : '') + (d.alignment !== 'sheet' && !nest ? `Each strip is cut on its own: the ${d.alignment === 'center' ? 'centre of each strip' : d.alignment === 'back' ? 'back edge' : 'front edge'} is straight and the rest is waste. ` : '') + (cutTo ? 'Crosscut every blank at the short cut lines; the number is the piece length in mm, anything else is waste. ' : '') + (railLines ? `Lines R: the flat rail edges; the relief is flat between each pair${plan.railOffset ? ` and set back ${f(plan.railOffset)} so the rails sit flush with the deepest point of the back` : ''}, so mark them across the strip backs for gluing the rails. ` : '') + 'Red = cut line. Chevron < points to the edge that faces FRONT. Rotate each strip the same way and glue in number order. Lines A/B: draw across the sheet before cutting to line strips up.',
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

  // Paint schedule: which strips get which colour, so they can be painted in batches.
  let bottom = sb + 6;
  if (painted) {
    const lineH = 6;
    let y = sb + 12;
    const finish = `${paint.stain ? 'stain' : 'paint'}, ${paint.finish}`;
    const head = (text: string) => {
      prims.push({ k: 'text', cls: 'note', x: 0, y, size: 4.5, text, anchor: 'start' });
      y += lineH;
    };
    const entry = (hex: string, text: string) => {
      prims.push({ k: 'swatch', x: 0, y: y - 3.6, size: 4.5, fill: hex });
      prims.push({ k: 'text', cls: 'note', x: 7, y, size: 4, text, anchor: 'start' });
      y += lineH;
    };
    const sideEntries = () => {
      if (!splitSides) return;
      head('Side faces (different colour each side):');
      entry(splitSides[0], 'Left face: all strips');
      entry(splitSides[1], 'Right face: all strips');
    };
    const smoothGradient = paint.mode === 'gradient' && Math.round(paint.steps) < 2;
    const schedule = smoothGradient ? null : paintSchedule(paint, n);
    if (paint.target === 'sides' && splitSides) {
      sideEntries();
    } else if (schedule) {
      head(`Colour schedule (${paint.mode === 'sides' ? 'front edges' : TARGET_LABEL[paint.target]}, ${finish}):`);
      const MAX = 16;
      schedule.slice(0, MAX).forEach((e) => entry(e.color, `${e.color.toUpperCase()}: strips ${formatRanges(e.strips)}`));
      if (schedule.length > MAX) head(`…and ${schedule.length - MAX} more colours (see swatches on each strip).`);
      sideEntries();
    } else {
      const where =
        paint.direction === 'across'
          ? 'across the strips, one shade per strip'
          : paint.direction === 'along'
            ? 'along each strip, bottom to top'
            : 'diagonally: across the strips and along each one';
      head(`Gradient ${where} (${TARGET_LABEL[paint.target]}, ${finish}). Swatches on each strip show its colour at that height. Stops:`);
      paint.colors.forEach((c, i) => entry(c, `${i + 1}. ${c.toUpperCase()}`));
      sideEntries();
    }
    bottom = y;
  }

  return {
    prims,
    width: W,
    height: SH,
    view: { x: -12, y: -12, w: Math.max(W, 260) + 20, h: Math.max(SH + 40, bottom + 6 + 12) },
  };
}
