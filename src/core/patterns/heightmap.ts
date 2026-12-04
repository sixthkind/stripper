import type { Heightmap } from '../types';

/**
 * Bilinear sample of a grayscale heightmap.
 * @param u 0..1 across the finished piece (left → right)
 * @param v 0..1 along the strip (0 = bottom of the piece, 1 = top)
 */
export function sampleHeightmap(hm: Heightmap, u: number, v: number): number {
  const x = Math.min(1, Math.max(0, u)) * (hm.w - 1);
  // Image row 0 is the top of the picture, which is the top (v = 1) of the piece.
  const y = (1 - Math.min(1, Math.max(0, v))) * (hm.h - 1);
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(hm.w - 1, x0 + 1);
  const y1 = Math.min(hm.h - 1, y0 + 1);
  const fx = x - x0;
  const fy = y - y0;
  const at = (cx: number, cy: number) => hm.data[cy * hm.w + cx] ?? 0;
  const top = at(x0, y0) * (1 - fx) + at(x1, y0) * fx;
  const bot = at(x0, y1) * (1 - fx) + at(x1, y1) * fx;
  return top * (1 - fy) + bot * fy;
}

/** A soft radial dome used until the user loads an image. */
export function demoHeightmap(size = 64): Heightmap {
  const data: number[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x / (size - 1) - 0.5;
      const dy = y / (size - 1) - 0.5;
      const r = Math.hypot(dx, dy) * 2;
      data.push(Math.max(0, Math.cos(Math.min(1, r) * Math.PI) * 0.5 + 0.5));
    }
  }
  return { w: size, h: size, data, name: 'demo dome' };
}
