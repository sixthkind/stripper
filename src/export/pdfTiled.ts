import { jsPDF } from 'jspdf';
import type { Prim, PrimClass, TemplateDrawing } from './template';
import { hexToRgb } from '../core/paint';

export type PaperSize = 'a4' | 'a3' | 'letter';

export interface TileOptions {
  paper: PaperSize;
  /** Unprintable border kept clear on every page, mm. */
  margin: number;
  /** Content repeated on neighbouring pages for alignment, mm. */
  overlap: number;
  /** Force a page orientation; 'auto' (default) picks the one needing the fewest sheets. */
  orientation?: PageOrientation;
}

export type PageOrientation = 'auto' | 'portrait' | 'landscape';

/** Drawings at least this much wider than tall count as "long" and prefer landscape on a tie. */
const LONG_ASPECT = 1.5;

const PAPER: Record<PaperSize, [number, number]> = {
  a4: [210, 297],
  a3: [297, 420],
  letter: [215.9, 279.4],
};

const PT_PER_MM = 72 / 25.4;

type RGB = [number, number, number];
const COLORS: Partial<Record<PrimClass, { rgb: RGB; lw: number; dash?: number[] }>> = {
  sheet: { rgb: [30, 30, 30], lw: 0.5 },
  cut: { rgb: [208, 2, 27], lw: 0.35 },
  kerf: { rgb: [150, 150, 150], lw: 0.15 },
  reg: { rgb: [34, 102, 204], lw: 0.25, dash: [4, 3] },
  mark: { rgb: [30, 30, 30], lw: 0.3 },
};

export interface TileGrid {
  orientation: 'portrait' | 'landscape';
  pageW: number;
  pageH: number;
  cols: number;
  rows: number;
  stepX: number;
  stepY: number;
  printW: number;
  printH: number;
}

/** Full tile grid (blank tiles included) for the orientation needing the fewest pages. */
export function planTiles(width: number, height: number, o: TileOptions): TileGrid {
  const p = gridFor(o, width, height, 'portrait');
  const l = gridFor(o, width, height, 'landscape');
  return l.cols * l.rows < p.cols * p.rows ? l : p;
}

function drawPrim(doc: jsPDF, p: Prim, ox: number, oy: number, scale: number): void {
  if (p.k === 'swatch') {
    const [r, g, b] = hexToRgb(p.fill).map((v) => Math.round(v * 255));
    doc.setFillColor(r, g, b);
    doc.setDrawColor(30);
    doc.setLineWidth(0.2);
    doc.setLineDashPattern([], 0);
    doc.rect(ox + p.x * scale, oy + p.y * scale, p.size * scale, p.size * scale, 'FD');
    return;
  }
  if (p.k === 'poly') {
    if (p.cls === 'strip' || p.pts.length < 2) return;
    const c = COLORS[p.cls] ?? COLORS.mark!;
    doc.setDrawColor(...c.rgb);
    doc.setLineWidth(c.lw);
    doc.setLineDashPattern(c.dash ?? [], 0);
    const [x0, y0] = p.pts[0];
    const deltas: [number, number][] = [];
    for (let i = 1; i < p.pts.length; i++) {
      deltas.push([(p.pts[i][0] - p.pts[i - 1][0]) * scale, (p.pts[i][1] - p.pts[i - 1][1]) * scale]);
    }
    doc.lines(deltas, ox + x0 * scale, oy + y0 * scale, [1, 1], 'S', !!p.closed);
    return;
  }
  doc.setTextColor(p.cls === 'label' ? 20 : 70);
  doc.setFont('helvetica', p.cls === 'label' ? 'bold' : 'normal');
  doc.setFontSize(p.size * scale * PT_PER_MM);
  doc.text(p.text, ox + p.x * scale, oy + p.y * scale, { align: p.anchor === 'middle' ? 'center' : p.anchor === 'end' ? 'right' : 'left' });
}

function primBBox(p: Prim): [number, number, number, number] {
  if (p.k === 'swatch') return [p.x, p.y, p.x + p.size, p.y + p.size];
  if (p.k === 'text') {
    const w = p.text.length * p.size * 0.6;
    return [p.x - w, p.y - p.size, p.x + w, p.y + p.size];
  }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of p.pts) {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  return [x0, y0, x1, y1];
}

function cropMarks(doc: jsPDF, x: number, y: number, w: number, h: number): void {
  doc.setDrawColor(0);
  doc.setLineWidth(0.2);
  doc.setLineDashPattern([], 0);
  const m = 4;
  for (const [cx, cy, dx, dy] of [
    [x, y, -1, -1],
    [x + w, y, 1, -1],
    [x, y + h, -1, 1],
    [x + w, y + h, 1, 1],
  ]) {
    doc.line(cx, cy, cx + dx * m, cy);
    doc.line(cx, cy, cx, cy + dy * m);
  }
}

export interface CoverContent {
  /** Extra paragraphs under the standard printing instructions. */
  lines?: string[];
  /** A table printed on the cover (continues onto further cover pages if long). */
  table?: { title: string; headers: string[]; rows: string[][] };
  /** Side of the scale-check square, mm (default 100). */
  testSquare?: number;
  /** Draw an overview map of the pages (default true). */
  map?: boolean;
}

function gridFor(o: TileOptions, width: number, height: number, orientation: 'portrait' | 'landscape'): TileGrid {
  const [a, b] = PAPER[o.paper];
  const [pageW, pageH] = orientation === 'portrait' ? [a, b] : [b, a];
  const printW = pageW - 2 * o.margin;
  const printH = pageH - 2 * o.margin;
  const stepX = printW - o.overlap;
  const stepY = printH - o.overlap;
  const cols = Math.max(1, Math.ceil((width - o.overlap) / stepX));
  const rows = Math.max(1, Math.ceil((height - o.overlap) / stepY));
  return { orientation, pageW, pageH, cols, rows, stepX, stepY, printW, printH };
}

/** One printed page: the drawing-space rectangle it shows. */
export interface Tile {
  tx: number;
  ty: number;
  /** Printable height actually used (shorter when a section ends mid-page). */
  h: number;
  r: number;
  c: number;
  rows: number;
  cols: number;
  /** Section index when the drawing is tiled band by band. */
  band: number;
}

export interface TileLayout {
  orientation: 'portrait' | 'landscape';
  pageW: number;
  pageH: number;
  printW: number;
  printH: number;
  /** Non-blank pages, in print order. */
  tiles: Tile[];
  /** Number of independently tiled bands (1 = whole drawing). */
  bands: number;
  /** Pages in the full grid(s), including blank ones that are left out. */
  gridTotal: number;
}

/**
 * Pick paper orientation and list the non-blank pages. Tries both orientations, and for
 * drawings with sections both "whole drawing" and "each section on its own row of pages";
 * keeps whichever prints the fewest sheets. On a tie the paper's long side follows the
 * drawing's long side.
 */
export function layoutTiles(t: TemplateDrawing, o: TileOptions): TileLayout {
  const boxes = t.prims.map(primBBox);
  const whole = [{ y: t.view.y, h: t.view.h }];
  const strategies = t.sections && t.sections.length > 1 ? [whole, t.sections] : [whole];
  const candidates: TileLayout[] = [];
  const forced = o.orientation && o.orientation !== 'auto' ? [o.orientation] : (['portrait', 'landscape'] as const);
  for (const orientation of forced) {
    const g = gridFor(o, t.view.w, t.view.h, orientation);
    for (const regions of strategies) {
      const tiles: Tile[] = [];
      let gridTotal = 0;
      regions.forEach((reg, band) => {
        const cols = Math.max(1, Math.ceil((t.view.w - o.overlap) / g.stepX));
        const rows = Math.max(1, Math.ceil((reg.h - o.overlap) / g.stepY));
        gridTotal += cols * rows;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const tx = t.view.x + c * g.stepX;
            const ty = reg.y + r * g.stepY;
            const h = Math.min(g.printH, reg.y + reg.h - ty);
            const used = boxes.some(([x0, y0, x1, y1]) => x1 >= tx && x0 <= tx + g.printW && y1 >= ty && y0 <= ty + h);
            if (used) tiles.push({ tx, ty, h, r, c, rows, cols, band });
          }
        }
      });
      candidates.push({
        orientation,
        pageW: g.pageW,
        pageH: g.pageH,
        printW: g.printW,
        printH: g.printH,
        tiles,
        bands: regions.length,
        gridTotal,
      });
    }
  }
  // On a tie, stay portrait (like a normal printout) unless the drawing is clearly long.
  const longWay = t.view.w >= LONG_ASPECT * t.view.h ? 'landscape' : 'portrait';
  candidates.sort(
    (a, b) =>
      a.tiles.length - b.tiles.length ||
      a.bands - b.bands ||
      Number(b.orientation === longWay) - Number(a.orientation === longWay),
  );
  return candidates[0];
}

/**
 * Build a 1:1 drawing split across printer pages. The cover carries printing instructions,
 * a scale-check square, optional extra content and a page map; each following page is one
 * non-blank tile with crop marks and overlap guides.
 */
export function buildTiledPdf(t: TemplateDrawing, o: TileOptions, title: string, cover: CoverContent = {}): jsPDF {
  const g = layoutTiles(t, o);
  const doc = new jsPDF({ unit: 'mm', format: o.paper, orientation: 'portrait' });
  const [pw, ph] = PAPER[o.paper];
  const left = o.margin + 5;
  const maxW = pw - 2 * o.margin - 10;
  const bottomLimit = ph - o.margin - 5;
  const square = cover.testSquare ?? 100;

  // ---- Cover ----------------------------------------------------------------
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(title, left, o.margin + 10);
  let y = o.margin + 20;
  const para = (s: string, size = 10, style: 'normal' | 'bold' = 'normal') => {
    doc.setFont('helvetica', style);
    doc.setFontSize(size);
    const lines = doc.splitTextToSize(s, maxW) as string[];
    doc.text(lines, left, y);
    y += lines.length * size * 0.42 + 1.5;
  };
  const skipped = g.gridTotal - g.tiles.length;
  para(
    `${t.view.w.toFixed(0)} × ${t.view.h.toFixed(0)} mm at full size on ${g.tiles.length} ${o.paper.toUpperCase()} ${g.orientation} page${g.tiles.length === 1 ? '' : 's'}` +
      (g.bands > 1 ? `, printed as ${g.bands} separate bands` : '') +
      (skipped > 0 ? ` (${skipped} blank page${skipped === 1 ? '' : 's'} left out).` : '.'),
  );
  para(`Print at 100% / "Actual size" (no fit-to-page). Check the square below measures exactly ${square} mm.`);
  if (g.tiles.length > 1) para(`Trim each page on one side at the crop marks and overlap by ${o.overlap} mm (to the dashed line), then tape.`);
  for (const l of cover.lines ?? []) para(l);

  y += 2;
  doc.setDrawColor(0);
  doc.setLineWidth(0.3);
  doc.setLineDashPattern([], 0);
  doc.rect(left, y, square, square);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`${square} mm test square`, left + 2, y + 5);
  y += square + 8;

  // Table, flowing into columns and onto extra cover pages.
  if (cover.table && cover.table.rows.length) {
    const tb = cover.table;
    const rowH = 4.6;
    const gapX = tb.headers.length > 3 ? 19 : 15;
    const cellX = (k: number) => (k ? 12 + k * gapX : 0);
    const colW = Math.max(36, cellX(tb.headers.length - 1) + 10);
    const colsPerPage = Math.max(1, Math.floor(maxW / colW));
    para(tb.title, 11, 'bold');
    let i = 0;
    while (i < tb.rows.length) {
      const rowsHere = Math.max(1, Math.floor((bottomLimit - y - rowH) / rowH));
      if (rowsHere < 3) {
        doc.addPage(o.paper, 'portrait');
        y = o.margin + 10;
        continue;
      }
      for (let c = 0; c < colsPerPage && i < tb.rows.length; c++) {
        const x = left + c * colW;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        tb.headers.forEach((h, k) => doc.text(h, x + cellX(k), y, { align: k ? 'right' : 'left' }));
        doc.setFont('helvetica', 'normal');
        for (let r = 0; r < rowsHere && i < tb.rows.length; r++, i++) {
          tb.rows[i].forEach((cell, k) => doc.text(cell, x + cellX(k), y + (r + 1) * rowH, { align: k ? 'right' : 'left' }));
        }
      }
      y += (rowsHere + 1) * rowH + 4;
      if (i < tb.rows.length) {
        doc.addPage(o.paper, 'portrait');
        y = o.margin + 10;
      }
    }
  }
  const coverPages = doc.getNumberOfPages();
  const total = coverPages + g.tiles.length;
  const pageOf = (k: number) => coverPages + k + 1;

  // Page map (only if there's room left on the last cover page).
  const mapH = bottomLimit - y;
  if ((cover.map ?? true) && mapH > 40 && g.tiles.length) {
    const minX = Math.min(...g.tiles.map((tl) => tl.tx));
    const minY = Math.min(...g.tiles.map((tl) => tl.ty));
    const maxX = Math.max(...g.tiles.map((tl) => tl.tx + g.printW));
    const maxY = Math.max(...g.tiles.map((tl) => tl.ty + tl.h));
    const sc = Math.min(maxW / (maxX - minX), mapH / (maxY - minY));
    const mx = left - minX * sc;
    const my = y - minY * sc;
    for (const p of t.prims) if (p.k === 'poly' && (p.cls === 'sheet' || p.cls === 'cut')) drawPrim(doc, p, mx, my, sc);
    doc.setLineWidth(0.2);
    doc.setFontSize(7);
    doc.setDrawColor(34, 102, 204);
    doc.setLineDashPattern([], 0);
    doc.setTextColor(34, 102, 204);
    g.tiles.forEach((tl, k) => {
      const x = mx + tl.tx * sc;
      const yy = my + tl.ty * sc;
      doc.rect(x, yy, g.printW * sc, tl.h * sc);
      doc.text(`${pageOf(k)}`, x + 1.5, yy + 3.5);
    });
    doc.setTextColor(0);
  }

  // ---- Tiles ------------------------------------------------------------------
  const bboxes = t.prims.map(primBBox);
  const pageH = g.pageH;
  g.tiles.forEach(({ tx, ty, h, r, c, rows, cols, band }, k) => {
    doc.addPage(o.paper, g.orientation);
    const page = pageOf(k);
    const ox = o.margin - tx;
    const oy = o.margin - ty;

    doc.saveGraphicsState();
    // A path-only rectangle (style null) becomes the clipping region.
    doc.rect(o.margin, o.margin, g.printW, h, null as unknown as string);
    doc.clip();
    doc.discardPath();
    t.prims.forEach((p, i) => {
      const [x0, y0, x1, y1] = bboxes[i];
      if (x1 < tx || x0 > tx + g.printW || y1 < ty || y0 > ty + h) return;
      drawPrim(doc, p, ox, oy, 1);
    });
    doc.restoreGraphicsState();

    cropMarks(doc, o.margin, o.margin, g.printW, h);
    // Overlap guides: the strip of this page that lies under its left/top neighbour.
    doc.setDrawColor(120);
    doc.setLineWidth(0.15);
    doc.setLineDashPattern([2, 2], 0);
    if (c > 0) doc.line(o.margin + o.overlap, o.margin, o.margin + o.overlap, o.margin + h);
    if (r > 0) doc.line(o.margin, o.margin + o.overlap, o.margin + g.printW, o.margin + o.overlap);
    doc.setLineDashPattern([], 0);

    doc.setTextColor(60);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(
      `Page ${page}/${total}  ·  ${g.bands > 1 ? `band ${band + 1} of ${g.bands}, ` : ''}row ${r + 1} of ${rows}, column ${c + 1} of ${cols}  ·  ${title}`,
      o.margin,
      o.margin - 3,
    );
    // 50 mm scale check in the bottom margin.
    const by = pageH - o.margin + 4;
    doc.setDrawColor(0);
    doc.setLineWidth(0.25);
    doc.line(o.margin, by, o.margin + 50, by);
    doc.line(o.margin, by - 1.5, o.margin, by + 1.5);
    doc.line(o.margin + 50, by - 1.5, o.margin + 50, by + 1.5);
    doc.text('50 mm', o.margin + 52, by + 1);
  });
  return doc;
}
