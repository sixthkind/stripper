import type { Heightmap } from '../core/types';

/** Decode an image file into a downsampled grayscale heightmap (luminance 0..1). */
export async function loadHeightmap(file: File, maxSize = 200): Promise<Heightmap> {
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
export function heightmapThumb(hm: Heightmap): string {
  const c = document.createElement('canvas');
  c.width = hm.w;
  c.height = hm.h;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(hm.w, hm.h);
  hm.data.forEach((v, i) => {
    const g = Math.round(v * 255);
    img.data.set([g, g, g, 255], i * 4);
  });
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}
