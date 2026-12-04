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
}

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

/** Choose the orientation that needs the fewest pages and compute the tile grid. */
export function planTiles(width: number, height: number, o: TileOptions): TileGrid {
  const [a, b] = PAPER[o.paper];
  const grid = (pageW: number, pageH: number, orientation: 'portrait' | 'landscape'): TileGrid => {
    const printW = pageW - 2 * o.margin;
    const printH = pageH - 2 * o.margin;
    const stepX = printW - o.overlap;
    const stepY = printH - o.overlap;
    const cols = Math.max(1, Math.ceil((width - o.overlap) / stepX));
    const rows = Math.max(1, Math.ceil((height - o.overlap) / stepY));
    return { orientation, pageW, pageH, cols, rows, stepX, stepY, printW, printH };
  };
  const p = grid(a, b, 'portrait');
  const l = grid(b, a, 'landscape');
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

/**
 * Build a 1:1 template split across printer pages. Page 1 is an assembly map with a
 * 100 mm test square; each following page is one tile with crop marks and overlap guides.
 */
export function buildTiledPdf(t: TemplateDrawing, o: TileOptions, title: string): jsPDF {
  // Tile the sheet plus the annotations around it.
  const vx = t.view.x;
  const vy = t.view.y;
  const g = planTiles(t.view.w, t.view.h, o);
  const doc = new jsPDF({ unit: 'mm', format: o.paper, orientation: 'portrait' });
  const [pw, ph] = PAPER[o.paper];
  const total = g.cols * g.rows;

  // ---- Cover / assembly map -------------------------------------------------
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(title, o.margin + 5, o.margin + 10);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const info = [
    `Template: ${t.view.w.toFixed(0)} × ${t.view.h.toFixed(0)} mm on ${total} ${o.paper.toUpperCase()} ${g.orientation} pages (${g.cols} across × ${g.rows} down).`,
    `Print at 100% / "Actual size" (no fit-to-page). Check the square below measures exactly 100 mm.`,
    `Trim each page on one side at the crop marks and overlap by ${o.overlap} mm (to the dashed line), then tape.`,
  ];
  info.forEach((s, i) => doc.text(s, o.margin + 5, o.margin + 20 + i * 6, { maxWidth: pw - 2 * o.margin - 10 }));

  // 100 mm test square.
  const sqY = o.margin + 42;
  doc.setDrawColor(0);
  doc.setLineWidth(0.3);
  doc.setLineDashPattern([], 0);
  doc.rect(o.margin + 5, sqY, 100, 100);
  doc.setFontSize(9);
  doc.text('100 mm × 100 mm test square', o.margin + 10, sqY + 6);

  // Mini map of the tile grid.
  const mapTop = sqY + 108;
  const mapW = pw - 2 * o.margin - 10;
  const mapH = ph - mapTop - o.margin - 5;
  const gridW = (g.cols - 1) * g.stepX + g.printW;
  const gridH = (g.rows - 1) * g.stepY + g.printH;
  const s = Math.min(mapW / gridW, mapH / gridH);
  const mx = o.margin + 5 - vx * s;
  const my = mapTop - vy * s;
  for (const p of t.prims) if (p.k === 'poly' && (p.cls === 'sheet' || p.cls === 'cut')) drawPrim(doc, { ...p }, mx, my, s);
  doc.setDrawColor(34, 102, 204);
  doc.setLineWidth(0.2);
  doc.setTextColor(34, 102, 204);
  doc.setFontSize(7);
  for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      const x = o.margin + 5 + c * g.stepX * s;
      const y = mapTop + r * g.stepY * s;
      doc.rect(x, y, g.printW * s, g.printH * s);
      doc.text(`${r * g.cols + c + 2}`, x + 1.5, y + 3.5);
    }
  }
  doc.setTextColor(0);

  // ---- Tiles ------------------------------------------------------------------
  const bboxes = t.prims.map(primBBox);
  for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      doc.addPage(o.paper, g.orientation);
      const page = r * g.cols + c + 2;
      const tx = vx + c * g.stepX;
      const ty = vy + r * g.stepY;
      const ox = o.margin - tx;
      const oy = o.margin - ty;

      doc.saveGraphicsState();
      // A path-only rectangle (style null) becomes the clipping region.
      doc.rect(o.margin, o.margin, g.printW, g.printH, null as unknown as string);
      doc.clip();
      doc.discardPath();
      t.prims.forEach((p, i) => {
        const [x0, y0, x1, y1] = bboxes[i];
        if (x1 < tx || x0 > tx + g.printW || y1 < ty || y0 > ty + g.printH) return;
        drawPrim(doc, p, ox, oy, 1);
      });
      doc.restoreGraphicsState();

      cropMarks(doc, o.margin, o.margin, g.printW, g.printH);
      // Overlap guides: the strip of this page that lies under its left/top neighbour.
      doc.setDrawColor(120);
      doc.setLineWidth(0.15);
      doc.setLineDashPattern([2, 2], 0);
      if (c > 0) doc.line(o.margin + o.overlap, o.margin, o.margin + o.overlap, o.margin + g.printH);
      if (r > 0) doc.line(o.margin, o.margin + o.overlap, o.margin + g.printW, o.margin + o.overlap);
      doc.setLineDashPattern([], 0);

      doc.setTextColor(60);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(
        `Page ${page}/${total + 1}  ·  row ${r + 1} of ${g.rows}, column ${c + 1} of ${g.cols}  ·  ${title}`,
        o.margin,
        o.margin - 3,
      );
      // 50 mm scale check in the bottom margin.
      const by = g.pageH - o.margin + 4;
      doc.setDrawColor(0);
      doc.setLineWidth(0.25);
      doc.line(o.margin, by, o.margin + 50, by);
      doc.line(o.margin, by - 1.5, o.margin, by + 1.5);
      doc.line(o.margin + 50, by - 1.5, o.margin + 50, by + 1.5);
      doc.text('50 mm', o.margin + 52, by + 1);
    }
  }
  return doc;
}
