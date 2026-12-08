import type { Paint } from './types';

export type RGB = [number, number, number];

/** Curated starting palettes. */
export const PALETTES: Record<string, string[]> = {
  Sunset: ['#2b1d4e', '#a2345c', '#f0754b', '#ffd27a'],
  Ocean: ['#0b2545', '#13315c', '#2a7ab0', '#8ecae6', '#e0f4ff'],
  Forest: ['#1b3a2b', '#3e6b48', '#8fae6b', '#e3d9a6'],
  Terracotta: ['#7a3b2e', '#c8553d', '#e8a87c', '#f6e3c5'],
  Mono: ['#111111', '#f2f2f2'],
  Bauhaus: ['#1f3b57', '#e8b04a', '#c8553d', '#f2ece0'],
  Pastel: ['#f4b6c2', '#b5d8eb', '#c9e4c5', '#fbe7a1', '#d7c4ec'],
};

export function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function rgbToHex([r, g, b]: RGB): string {
  const c = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

// Interpolate in linear light so mid-gradient colours don't go muddy/dark.
const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const toSrgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

export function mixHex(a: string, b: string, t: number): string {
  const A = hexToRgb(a).map(toLin);
  const B = hexToRgb(b).map(toLin);
  return rgbToHex(A.map((v, i) => toSrgb(v + (B[i] - v) * t)) as RGB);
}

/** Colour at t ∈ [0,1] along a multi-stop gradient. */
export function gradientAt(stops: string[], t: number): string {
  if (stops.length === 0) return '#ffffff';
  if (stops.length === 1) return stops[0];
  const x = Math.min(1, Math.max(0, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  return mixHex(stops[i], stops[i + 1], x - i);
}

function hash01(i: number, seed: number): number {
  let h = Math.imul(i + 1, 2654435761) ^ Math.imul(Math.round(seed) + 7, 1597334677);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

const pickCache = new Map<string, number[]>();

/**
 * Colour index for band b: seeded random, but never the same as the previous band's
 * final choice (when there is more than one colour). Picks are made in order and cached.
 */
function randomPick(b: number, count: number, seed: number): number {
  const key = `${Math.round(seed)}|${count}`;
  let picks = pickCache.get(key);
  if (!picks) {
    picks = [];
    pickCache.set(key, picks);
  }
  while (picks.length <= b) {
    const i = picks.length;
    let k = Math.floor(hash01(i, seed) * count);
    if (count > 1 && i > 0 && k === picks[i - 1]) {
      k = (k + 1 + Math.floor(hash01(i, seed + 99) * (count - 1))) % count;
    }
    picks.push(k);
  }
  return picks[b];
}

/** Does this paint scheme vary along each strip (so a strip is not a single colour)? */
export function variesAlongStrip(p: Paint): boolean {
  return p.mode === 'gradient' && p.direction !== 'across';
}

/** The two side-face colours in the "sides" scheme (left / face A, right / face B), else null. */
export function sideColours(p: Paint): [string, string] | null {
  if (p.mode !== 'sides') return null;
  const first = p.colors[0] ?? '#ffffff';
  return [first, p.colors[1] ?? first];
}

/** Front-edge colour in the "sides" scheme: the third colour, painted only when `target` is 'all'. */
export function sidesEdgeColour(p: Paint): string | null {
  return p.mode === 'sides' && p.target === 'all' ? p.colors[2] ?? p.colors[0] ?? '#ffffff' : null;
}

/**
 * Paint colour for strip i of n at position v (0 = bottom, 1 = top) along it,
 * or null for unpainted (natural wood). Pass `side` (0 or 1) for a side face; only the
 * "sides" scheme tells the two faces apart.
 */
export function paintAt(p: Paint, i: number, n: number, v: number, side?: number): string | null {
  const cols = p.colors.length ? p.colors : ['#ffffff'];
  if (p.mode === 'sides') {
    const sides = sideColours(p) as [string, string];
    return side !== undefined ? sides[Math.abs(Math.round(side)) % 2] : sidesEdgeColour(p);
  }
  const band = Math.max(1, Math.round(p.band));
  const b = Math.floor(i / band);
  switch (p.mode) {
    case 'natural':
      return null;
    case 'solid':
      return cols[0];
    case 'alternate':
      return b % 2 === 0 ? cols[0] : cols[1] ?? cols[0];
    case 'palette':
      return cols[b % cols.length];
    case 'random':
      return cols[randomPick(b, cols.length, p.seed)];
    case 'gradient': {
      const u = n > 1 ? i / (n - 1) : 0;
      let t = p.direction === 'across' ? u : p.direction === 'along' ? v : (u + v) / 2;
      const steps = Math.round(p.steps);
      if (steps >= 2) t = Math.min(steps - 1, Math.floor(t * steps)) / (steps - 1);
      return gradientAt(cols, t);
    }
    default:
      return null;
  }
}

/** Collapse sorted 0-based indices into "1–3, 5, 7–9" (1-based). */
export function formatRanges(idx: number[]): string {
  const out: string[] = [];
  let i = 0;
  while (i < idx.length) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1] === idx[j] + 1) j++;
    out.push(i === j ? `${idx[i] + 1}` : `${idx[i] + 1}–${idx[j] + 1}`);
    i = j + 1;
  }
  return out.join(', ');
}

export interface ScheduleEntry {
  color: string;
  strips: number[];
}

/**
 * Which strips get which colour, for painting in batches. Returns null when every strip
 * changes colour along its length (directional gradients): those need blending, not batches.
 */
export function paintSchedule(p: Paint, n: number): ScheduleEntry[] | null {
  if (p.mode === 'natural' || variesAlongStrip(p)) return null;
  const map = new Map<string, number[]>();
  for (let i = 0; i < n; i++) {
    const c = paintAt(p, i, n, 0.5);
    if (!c) continue;
    if (!map.has(c)) map.set(c, []);
    map.get(c)!.push(i);
  }
  return [...map.entries()].map(([color, strips]) => ({ color, strips }));
}

export const TARGET_LABEL: Record<Paint['target'], string> = {
  front: 'front edges',
  sides: 'side faces',
  all: 'all surfaces',
};

/**
 * Older saves painted the two faces with a `splitSides` checkbox on top of another scheme.
 * That is now the "sides" scheme: the face colours carry over, and with every surface
 * painted the scheme's first colour goes on the front edges.
 */
export function migratePaint(raw: Record<string, unknown>): Record<string, unknown> {
  const { splitSides, sideColors, ...rest } = raw;
  if (!splitSides || rest.mode === 'natural' || rest.target === 'front') return rest;
  const faces = Array.isArray(sideColors) && sideColors.length ? (sideColors as string[]) : ((rest.colors as string[]) ?? []);
  const first = faces[0] ?? '#ffffff';
  const colors = [first, faces[1] ?? first];
  if (rest.target === 'all') colors.push(((rest.colors as string[]) ?? [])[0] ?? first);
  return { ...rest, mode: 'sides', colors };
}
