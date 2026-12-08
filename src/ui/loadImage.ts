import type { Heightmap } from '../core/types';
import { logoMask } from '../core/patterns/logo';

const maskOf = logoMask;

/** Decode an image file into a downsampled grayscale heightmap (luminance 0..1), transparency flattened onto white. */
export async function loadHeightmap(file: File, maxSize = 400): Promise<Heightmap> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Could not read image'));
      i.src = url;
    });
    const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
    const w = Math.max(2, Math.round(img.width * scale));
    const h = Math.max(2, Math.round(img.height * scale));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    // Transparent logos (PNG / SVG) count as white, not black.
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const px = ctx.getImageData(0, 0, w, h).data;
    const data: number[] = [];
    for (let i = 0; i < w * h; i++) {
      const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
      data.push(Math.round(((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255) * 1000) / 1000);
    }
    return { w, h, data, name: file.name };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Render a heightmap to a data URL for a thumbnail. */
export function heightmapThumb(hm: Heightmap, mask: { threshold: number; invert: boolean } | null = null): string {
  const c = document.createElement('canvas');
  c.width = hm.w;
  c.height = hm.h;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(hm.w, hm.h);
  // Logo reading: show the black-and-white cut-off, black = logo.
  const m = mask ? maskOf(hm, mask.threshold, mask.invert) : null;
  hm.data.forEach((v, i) => {
    const g = m ? (m[i] ? 0 : 255) : Math.round(v * 255);
    img.data.set([g, g, g, 255], i * 4);
  });
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}

/** The relief field of a pattern drawn over a piece, as a data URL (white = highest). */
export function fieldThumb(f: (x: number, y: number) => number, W: number, H: number, cols = 120): string {
  const w = cols;
  const h = Math.max(2, Math.round((cols * H) / Math.max(1, W)));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const g = Math.round(f(((i + 0.5) / w) * W, (1 - (j + 0.5) / h) * H) * 255);
      img.data.set([g, g, g, 255], (j * w + i) * 4);
    }
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}
