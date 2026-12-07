import type { Unit } from './units';
import { fmt, unitLabel } from './units';
import type { CutLayout } from './cuts';
import type { SolvedDesign } from './dimensions';
import type { DesignParams } from './params';

/** Annotation margin around the sheet, in mm. The sheet itself stays 1:1. */
export const TEMPLATE_PAD = 32;

export interface TileViewBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TemplateOptions {
  /** window into the full drawing; defaults to the whole sheet + padding */
  viewBox?: TileViewBox;
  /** physical output size; defaults to the viewBox size */
  widthMM?: number;
  heightMM?: number;
}

const n = (v: number): string => {
  const r = Math.round(v * 1000) / 1000;
  return Object.is(r, -0) ? '0' : String(r);
};

const esc = (s: string): string =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function pathD(xs: number[], ys: number[]): string {
  let d = `M ${n(xs[0])} ${n(ys[0])}`;
  for (let k = 1; k < xs.length; k++) d += ` L ${n(xs[k])} ${n(ys[k])}`;
  return d;
}

const TEXT = 'font-family="Helvetica,Arial,sans-serif"';

function hDim(x1: number, x2: number, y: number, label: string): string {
  return [
    `<line x1="${n(x1)}" y1="${n(y)}" x2="${n(x2)}" y2="${n(y)}" stroke="#3b3b3b" stroke-width="1" vector-effect="non-scaling-stroke"/>`,
    `<line x1="${n(x1)}" y1="${n(y - 2.5)}" x2="${n(x1)}" y2="${n(y + 2.5)}" stroke="#3b3b3b" stroke-width="1" vector-effect="non-scaling-stroke"/>`,
    `<line x1="${n(x2)}" y1="${n(y - 2.5)}" x2="${n(x2)}" y2="${n(y + 2.5)}" stroke="#3b3b3b" stroke-width="1" vector-effect="non-scaling-stroke"/>`,
    `<text x="${n((x1 + x2) / 2)}" y="${n(y - 2.2)}" text-anchor="middle" ${TEXT} font-size="4.6" fill="#3b3b3b">${esc(label)}</text>`,
  ].join('');
}

function vDim(y1: number, y2: number, x: number, label: string): string {
  const cx = x - 3.2;
  const cy = (y1 + y2) / 2;
  return [
    `<line x1="${n(x)}" y1="${n(y1)}" x2="${n(x)}" y2="${n(y2)}" stroke="#3b3b3b" stroke-width="1" vector-effect="non-scaling-stroke"/>`,
    `<line x1="${n(x - 2.5)}" y1="${n(y1)}" x2="${n(x + 2.5)}" y2="${n(y1)}" stroke="#3b3b3b" stroke-width="1" vector-effect="non-scaling-stroke"/>`,
    `<line x1="${n(x - 2.5)}" y1="${n(y2)}" x2="${n(x + 2.5)}" y2="${n(y2)}" stroke="#3b3b3b" stroke-width="1" vector-effect="non-scaling-stroke"/>`,
    `<text transform="rotate(-90 ${n(cx)} ${n(cy)})" x="${n(cx)}" y="${n(cy)}" text-anchor="middle" ${TEXT} font-size="4.6" fill="#3b3b3b">${esc(label)}</text>`,
  ].join('');
}

function crop(x: number, y: number, sx: number, sy: number): string {
  const L = 7;
  return `<path d="M ${n(x + sx * L)} ${n(y)} L ${n(x)} ${n(y)} L ${n(x)} ${n(y + sy * L)}" fill="none" stroke="#3b3b3b" stroke-width="1" vector-effect="non-scaling-stroke"/>`;
}

/**
 * Build a self-contained SVG at true 1:1 scale. One SVG user unit = 1 mm,
 * so `width`/`height` in mm make the sheet print at exactly its real size.
 * Strokes use `non-scaling-stroke`: crisp on screen, ~0.26 mm when printed.
 */
export function buildTemplateSVG(
  layout: CutLayout,
  solved: SolvedDesign,
  p: DesignParams,
  opts: TemplateOptions = {},
): string {
  const { W, H, N, A, w, margin, xs, lines } = layout;
  const pad = TEMPLATE_PAD;
  const fullW = W + 2 * pad;
  const fullH = H + 2 * pad;
  const vb: TileViewBox = opts.viewBox ?? { x: -pad, y: -pad, w: fullW, h: fullH };
  const outW = opts.widthMM ?? vb.w;
  const outH = opts.heightMM ?? vb.h;
  const u: Unit = p.units;

  const parts: string[] = [];

  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(outW)}mm" height="${n(outH)}mm" ` +
      `viewBox="${n(vb.x)} ${n(vb.y)} ${n(vb.w)} ${n(vb.h)}" preserveAspectRatio="xMidYMid meet">`,
  );

  parts.push(
    `<defs><pattern id="waste" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">` +
      `<line x1="0" y1="0" x2="0" y2="6" stroke="#b09a72" stroke-width="0.6"/>` +
      `</pattern></defs>`,
  );

  // paper + sheet
  parts.push(
    `<rect x="${n(vb.x)}" y="${n(vb.y)}" width="${n(vb.w)}" height="${n(vb.h)}" fill="#ffffff"/>`,
  );
  parts.push(
    `<rect x="0" y="0" width="${n(W)}" height="${n(H)}" fill="#f1ddb6" stroke="#7a5a30" ` +
      `stroke-width="1" vector-effect="non-scaling-stroke"/>`,
  );

  // waste bands
  if (margin > 0.01) {
    parts.push(`<rect x="0" y="0" width="${n(W)}" height="${n(margin)}" fill="url(#waste)" opacity="0.6"/>`);
    parts.push(
      `<rect x="0" y="${n(H - margin)}" width="${n(W)}" height="${n(margin)}" fill="url(#waste)" opacity="0.6"/>`,
    );
    for (const y of [margin, H - margin]) {
      parts.push(
        `<line x1="0" y1="${n(y)}" x2="${n(W)}" y2="${n(y)}" stroke="#9a8055" stroke-width="1" ` +
          `stroke-dasharray="3 2" vector-effect="non-scaling-stroke"/>`,
      );
    }
    parts.push(
      `<text x="${n(W / 2)}" y="${n(margin / 2 + 1.6)}" text-anchor="middle" ${TEXT} font-size="4" fill="#8a7350">WASTE — TRIM OFF</text>`,
    );
    parts.push(
      `<text x="${n(W / 2)}" y="${n(H - margin / 2 + 1.6)}" text-anchor="middle" ${TEXT} font-size="4" fill="#8a7350">WASTE — TRIM OFF</text>`,
    );
  }

  // kerf allowance (dashed lines either side of each cut)
  if (p.showKerf && p.kerf > 0) {
    for (let j = 0; j <= N; j++) {
      for (const off of [-p.kerf / 2, p.kerf / 2]) {
        parts.push(
          `<path d="${pathD(xs, lines[j].map((v) => v + off))}" fill="none" stroke="#7d7d7d" ` +
            `stroke-width="1" stroke-dasharray="3 2" opacity="0.55" vector-effect="non-scaling-stroke"/>`,
        );
      }
    }
  }

  // the actual cut lines
  for (let j = 0; j <= N; j++) {
    parts.push(
      `<path d="${pathD(xs, lines[j])}" fill="none" stroke="#c0392b" stroke-width="1.4" ` +
        `stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`,
    );
  }

  // strip numbers
  if (p.showStripNumbers) {
    const every = Math.max(1, Math.ceil(7 / Math.max(A, 1)));
    for (let i = 0; i < N; i++) {
      if (i % every !== 0) continue;
      const y = (lines[i][0] + lines[i + 1][0]) / 2;
      parts.push(
        `<text x="5" y="${n(y + 1.7)}" ${TEXT} font-size="4.5" fill="#5a3d1c">${i + 1}</text>`,
      );
    }
  }

  if (p.showDimensions) {
    // overall dimensions
    parts.push(hDim(0, W, -12, `Sheet width ${fmt(W, u)}`));
    parts.push(vDim(0, H, -12, `Sheet height ${fmt(H, u)}`));

    // amplitude callout between the first two cut lines near the left edge
    if (A >= 12) {
      const cx = 18;
      const ya = lines[0][0];
      const yb = lines[1][0];
      parts.push(
        `<line x1="${n(cx)}" y1="${n(ya)}" x2="${n(cx)}" y2="${n(yb)}" stroke="#1d6f8b" stroke-width="1" vector-effect="non-scaling-stroke"/>`,
      );
      parts.push(
        `<line x1="${n(cx - 2)}" y1="${n(ya)}" x2="${n(cx + 2)}" y2="${n(ya)}" stroke="#1d6f8b" stroke-width="1" vector-effect="non-scaling-stroke"/>`,
      );
      parts.push(
        `<line x1="${n(cx - 2)}" y1="${n(yb)}" x2="${n(cx + 2)}" y2="${n(yb)}" stroke="#1d6f8b" stroke-width="1" vector-effect="non-scaling-stroke"/>`,
      );
      parts.push(
        `<text x="${n(cx + 3)}" y="${n((ya + yb) / 2 + 1.5)}" ${TEXT} font-size="4" fill="#1d6f8b">` +
          `step ${fmt(A, u)}</text>`,
      );
    }

    // crop marks
    parts.push(crop(0, 0, -1, -1));
    parts.push(crop(W, 0, 1, -1));
    parts.push(crop(0, H, -1, 1));
    parts.push(crop(W, H, 1, 1));

    // title block
    const l1 = `STRIP ART · CUT TEMPLATE · 1:1 SCALE`;
    const l2 =
      `Sheet ${fmt(W, u)} × ${fmt(H, u)} × ${fmt(p.thickness, u)}   |   ` +
      `Amplitude (step) ${fmt(A, u)}   |   Wave depth ${fmt(w, u)} (½ peak-to-peak)   |   ` +
      `${N} strips / ${N + 1} cuts`;
    const l3 =
      `Cut on the red lines · discard hatched waste · rotate each strip 90° · ` +
      `glue face-to-face in number order · kerf ${fmt(p.kerf, u)} · ` +
      `finished ${fmt(solved.finishedWidth, u)} × ${fmt(solved.finishedHeight, u)} × ${fmt(solved.finishedDepth, u)}`;
    for (const [i, line] of [l1, l2, l3].entries()) {
      parts.push(
        `<text x="0" y="${n(H + 9 + i * 6)}" ${TEXT} font-size="${i === 0 ? 4.8 : 4}" ` +
          `font-weight="${i === 0 ? 'bold' : 'normal'}" fill="#3b3b3b">${esc(line)}</text>`,
      );
    }

    // scale bar — lets you verify the print really is 1:1
    const bar = u === 'in' ? 25.4 : 50;
    const bx = W - bar - 2;
    const by = H + 22;
    const seg = bar / 5;
    for (let s = 0; s < 5; s++) {
      parts.push(
        `<rect x="${n(bx + s * seg)}" y="${n(by)}" width="${n(seg)}" height="2.6" ` +
          `fill="${s % 2 === 0 ? '#3b3b3b' : '#ffffff'}" stroke="#3b3b3b" stroke-width="0.5"/>`,
      );
    }
    parts.push(
      `<text x="${n(bx + bar / 2)}" y="${n(by + 6.5)}" text-anchor="middle" ${TEXT} font-size="4" fill="#3b3b3b">` +
        `${u === 'in' ? '1 in' : '50 mm'}</text>`,
    );
    parts.push(
      `<text x="${n(W)}" y="${n(H + 9)}" text-anchor="end" ${TEXT} font-size="4" fill="#8a7350">` +
        `units: ${unitLabel(u)}</text>`,
    );
  }

  parts.push('</svg>');
  return parts.join('');
}

/** Trigger a browser download of an SVG string. */
export function downloadSVG(svg: string, filename: string): void {
  const blob = new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${svg}`], {
    type: 'image/svg+xml;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function templateFilename(p: DesignParams, solved: SolvedDesign): string {
  const u = unitLabel(p.units);
  const w = Math.round(solved.sheetWidth * (p.units === 'in' ? 1 / 25.4 : 1) * 10) / 10;
  const h = Math.round(solved.sheetHeight * (p.units === 'in' ? 1 / 25.4 : 1) * 10) / 10;
  return `stripart-${w}x${h}${u}-${solved.N}strips.svg`;
}
