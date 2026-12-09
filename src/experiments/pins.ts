import type { PinsDesign } from '../core/types';
import { gridField } from '../core/grid';

/**
 * Pin-art.
 *
 * Workshop process: rip the ply into strips `plies × thickness` wide and glue `plies` strips
 * face to face, so each stick is square. Crosscut the sticks into pins, one stop-block setting
 * per length (only `levels` different lengths), and letter each batch. Spray-mount the 1:1
 * placement sheet on the backboard and glue each pin end-on in its square.
 */

export interface Pin {
  key: number;
  /** Centre on the piece, mm. */
  x: number;
  y: number;
  /** Length index (0 = shortest), its letter and length. */
  level: number;
  letter: string;
  length: number;
}

export interface PinsPlan {
  width: number;
  height: number;
  thickness: number;
  /** Pin width (square), mm, and the grid pitch. */
  pinWidth: number;
  pitch: number;
  pins: Pin[];
  /** Length of each level, and how many pins use it. */
  lengths: number[];
  counts: number[];
  letters: string[];
  /** Laminated sticks (each a sheet length), strips to rip, and sheets. */
  sticks: number;
  strips: number;
  stripsPerSheet: number;
  sheets: number;
  bounds: { min: [number, number, number]; max: [number, number, number] };
}

export const letterOf = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : `Z${i - 25}`);

/** Pin lengths for `levels` stop settings from base to base + relief. */
export function pinLengths(g: Pick<PinsDesign, 'baseDepth' | 'relief' | 'levels'>): number[] {
  const n = Math.max(1, Math.round(g.levels));
  return Array.from({ length: n }, (_, i) => Math.max(1, g.baseDepth) + (n === 1 ? 0 : (Math.max(0, g.relief) * i) / (n - 1)));
}

export function buildPinsPlan(g: PinsDesign): PinsPlan {
  const W = Math.max(1, g.width);
  const H = Math.max(1, g.height);
  const t = Math.max(0.5, g.thickness);
  const w = Math.max(1, Math.round(g.plies)) * t;
  const gap = Math.max(0, g.gap);
  const pitch = w + gap;
  const f = gridField({ ...g, thickness: t });
  const lengths = pinLengths(g);
  const n = lengths.length;
  const letters = lengths.map((_, i) => letterOf(i));
  const counts = new Array(n).fill(0);

  // Centred grid; brick rows are shifted half a pitch and drop a pin if it would overhang.
  const cols = Math.max(0, Math.floor((W + gap) / pitch));
  const rows = Math.max(0, Math.floor((H + gap) / pitch));
  const x0 = (W - (cols * pitch - gap)) / 2 + w / 2;
  const y0 = (H - (rows * pitch - gap)) / 2 + w / 2;
  const pins: Pin[] = [];
  for (let r = 0; r < rows; r++) {
    const shift = g.layout === 'brick' && r % 2 === 1 ? pitch / 2 : 0;
    for (let c = 0; c < cols; c++) {
      const x = x0 + c * pitch + shift;
      if (x + w / 2 > W + 1e-9) continue;
      const y = y0 + r * pitch;
      const v = Math.max(0, Math.min(1, f(x, y)));
      const level = n === 1 ? 0 : Math.round(v * (n - 1));
      counts[level]++;
      pins.push({ key: pins.length, x, y, level, letter: letters[level], length: lengths[level] });
    }
  }

  // Sticks: first-fit decreasing of the pin lengths (plus a kerf each) into sheet-length sticks.
  const kerf = Math.max(0, g.kerf);
  const L = Math.max(1, g.sheet.width);
  const bins: number[] = [];
  for (const len of pins.map((p) => p.length + kerf).sort((a, b) => b - a)) {
    const i = bins.findIndex((used) => used + len <= L);
    if (i >= 0) bins[i] += len;
    else bins.push(len);
  }
  const sticks = bins.length;
  const strips = sticks * Math.max(1, Math.round(g.plies));
  const stripsPerSheet = Math.max(0, Math.floor((Math.max(1, g.sheet.height) + kerf) / (w + kerf)));
  const sheets = stripsPerSheet ? Math.ceil(strips / stripsPerSheet) : Infinity;

  const maxLen = Math.max(0, ...pins.map((p) => p.length));
  return {
    width: W,
    height: H,
    thickness: t,
    pinWidth: w,
    pitch,
    pins,
    lengths,
    counts,
    letters,
    sticks,
    strips,
    stripsPerSheet,
    sheets,
    // The backboard is one ply thick; pins stand on it.
    bounds: { min: [0, 0, 0], max: [W, H, t + maxLen] },
  };
}
