import type { DepthMap, Heightmap, ModelSettings, PatternConfig } from '../types';
import { defaultImage } from '../defaults';
import { autoRamp, blur, imagePlacement, logoField, type ReliefContext } from './logo';

/**
 * 3D model import. The mesh is rendered straight on (orthographic, viewer on +z) into a depth
 * image, which is laid on the piece like an image and smoothed until the saw can follow it.
 * The silhouette doubles as a logo mask, so Shape mode reuses the logo cutting (spans, nesting,
 * outline sheet) unchanged.
 */

export interface View {
  yaw: number;
  pitch: number;
  roll: number;
}

const rad = (deg: number) => (deg * Math.PI) / 180;

/** Row-major 3×3 rotation: spin (roll, z) · tilt (pitch, x) · turn (yaw, y). */
export function viewMatrix(v: View): number[] {
  const [cy, sy] = [Math.cos(rad(v.yaw)), Math.sin(rad(v.yaw))];
  const [cp, sp] = [Math.cos(rad(v.pitch)), Math.sin(rad(v.pitch))];
  const [cr, sr] = [Math.cos(rad(v.roll)), Math.sin(rad(v.roll))];
  const Ry = [cy, 0, sy, 0, 1, 0, -sy, 0, cy];
  const Rx = [1, 0, 0, 0, cp, -sp, 0, sp, cp];
  const Rz = [cr, -sr, 0, sr, cr, 0, 0, 0, 1];
  const mul = (a: number[], b: number[]) =>
    Array.from({ length: 9 }, (_, i) => {
      const r = Math.floor(i / 3), c = i % 3;
      return a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
    });
  return mul(Rz, mul(Rx, Ry));
}

/**
 * Z-buffer a triangle soup (9 floats per triangle) into a depth image whose longer side is
 * `maxSize` pixels, with a 2 px empty border. Depth is normalised over the model: 1 = nearest.
 */
export function renderDepth(tris: Float32Array, view: View, name: string, maxSize = 256): DepthMap {
  const n = Math.floor(tris.length / 9);
  if (n === 0) throw new Error('The model has no triangles');
  const R = viewMatrix(view);
  const P = new Float64Array(n * 9);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < n * 3; i++) {
    const x = tris[i * 3], y = tris[i * 3 + 1], z = tris[i * 3 + 2];
    const X = R[0] * x + R[1] * y + R[2] * z;
    const Y = R[3] * x + R[4] * y + R[5] * z;
    const Z = R[6] * x + R[7] * y + R[8] * z;
    P[i * 3] = X;
    P[i * 3 + 1] = Y;
    P[i * 3 + 2] = Z;
    if (!Number.isFinite(X + Y + Z)) throw new Error('The model has invalid coordinates');
    x0 = Math.min(x0, X); x1 = Math.max(x1, X);
    y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
  }
  const span = Math.max(x1 - x0, y1 - y0);
  if (!(span > 0)) throw new Error('The model is flat from this view');
  const pad = 2;
  const k = (Math.max(8, maxSize) - 2 * pad) / span;
  const w = Math.max(4, Math.ceil((x1 - x0) * k) + 2 * pad);
  const h = Math.max(4, Math.ceil((y1 - y0) * k) + 2 * pad);
  const zb = new Float64Array(w * h).fill(-Infinity);
  const px = (X: number) => (X - x0) * k + pad;
  const py = (Y: number) => (y1 - Y) * k + pad; // row 0 = top

  for (let t = 0; t < n; t++) {
    const o = t * 9;
    const ax = px(P[o]), ay = py(P[o + 1]), az = P[o + 2];
    const bx = px(P[o + 3]), by = py(P[o + 4]), bz = P[o + 5];
    const cx = px(P[o + 6]), cy = py(P[o + 7]), cz = P[o + 8];
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-12) continue;
    const i0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), i1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx, cx)));
    const j0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), j1 = Math.min(h - 1, Math.ceil(Math.max(ay, by, cy)));
    for (let j = j0; j <= j1; j++) {
      const sy = j + 0.5;
      for (let i = i0; i <= i1; i++) {
        const sx = i + 0.5;
        const wa = ((bx - sx) * (cy - sy) - (by - sy) * (cx - sx)) / area;
        const wb = ((cx - sx) * (ay - sy) - (cy - sy) * (ax - sx)) / area;
        const wc = 1 - wa - wb;
        if (wa < -1e-9 || wb < -1e-9 || wc < -1e-9) continue;
        const z = wa * az + wb * bz + wc * cz;
        if (z > zb[j * w + i]) zb[j * w + i] = z;
      }
    }
  }
  let z0 = Infinity, z1 = -Infinity;
  for (const z of zb) if (z > -Infinity) { z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  if (z0 === Infinity) throw new Error('The model is too thin to see from this view');
  const dz = z1 - z0 || 1;
  const depth: number[] = [];
  const mask: number[] = [];
  for (const z of zb) {
    const hit = z > -Infinity;
    mask.push(hit ? 1 : 0);
    depth.push(hit ? Math.round(((z - z0) / dz) * 1000) / 1000 : 0);
  }
  return { w, h, depth, mask, name };
}

/** A torus tilted towards the viewer: the stand-in until a model is loaded. */
export function demoMesh(seg = 48, sides = 20, R = 1, r = 0.42): Float32Array {
  const pt = (a: number, b: number) => {
    const u = (a / seg) * 2 * Math.PI, v = (b / sides) * 2 * Math.PI;
    return [(R + r * Math.cos(v)) * Math.cos(u), (R + r * Math.cos(v)) * Math.sin(u), r * Math.sin(v)];
  };
  const out: number[] = [];
  for (let a = 0; a < seg; a++) {
    for (let b = 0; b < sides; b++) {
      const p00 = pt(a, b), p10 = pt(a + 1, b), p01 = pt(a, b + 1), p11 = pt(a + 1, b + 1);
      out.push(...p00, ...p10, ...p11, ...p00, ...p11, ...p01);
    }
  }
  return Float32Array.from(out);
}

let demoTris: Float32Array | null = null;
const demoCache = new Map<string, DepthMap>();

/** The pattern's depth image, or the demo torus (seen from the current view) until a model is loaded. */
export function patternDepth(p: Pick<PatternConfig, 'depthmap' | 'model'>): DepthMap {
  if (p.depthmap) return p.depthmap;
  const v = { yaw: p.model.yaw, pitch: p.model.pitch + 25, roll: p.model.roll };
  const key = `${v.yaw}|${v.pitch}|${v.roll}`;
  let dm = demoCache.get(key);
  if (!dm) {
    if (demoCache.size > 16) demoCache.clear();
    dm = renderDepth((demoTris ??= demoMesh()), v, 'demo', 160);
    demoCache.set(key, dm);
  }
  return dm;
}

const silCache = new WeakMap<DepthMap, Heightmap>();

/** Silhouette as a logo image: black model on a white border. */
function silhouetteImage(dm: DepthMap): Heightmap {
  let hm = silCache.get(dm);
  if (!hm) silCache.set(dm, (hm = { w: dm.w, h: dm.h, data: dm.mask.map((m) => (m ? 0 : 1)), name: dm.name }));
  return hm;
}

/**
 * The model's silhouette as an image pattern (logo, or shape when cutting to it), so the logo
 * cutting, checks and outline sheet work on models unchanged. Image patterns pass through.
 */
export function cutPattern(p: PatternConfig): PatternConfig {
  if (p.kind !== 'model') return p;
  const m = p.model;
  return {
    ...p,
    kind: 'heightmap',
    heightmap: silhouetteImage(patternDepth(p)),
    heightInvert: false,
    image: {
      ...defaultImage(),
      mode: m.mode === 'shape' ? 'shape' : 'logo',
      threshold: 0.5,
      fit: m.fit,
      scale: m.scale,
      x: m.x,
      y: m.y,
      edge: m.edge,
      trimAllowance: m.trimAllowance,
    },
  };
}

/** Smoothing radius in use, mm: the setting, or enough for the saw's tightest curve. */
export function modelSmoothing(m: Pick<ModelSettings, 'smooth'>, ctx: ReliefContext): number {
  // A ridge blurred with sigma s over a swing A bends tightest at about 0.5·A/s²; autoRamp/3.5 keeps that under 1/minRadius.
  return m.smooth > 0 ? m.smooth : autoRamp(ctx) / 3.5;
}

const fieldCache = new WeakMap<DepthMap, Map<string, (x: number, y: number) => number>>();

/** Relief height 0..1 of a 3D model laid on a W × H mm piece. Memoised. */
export function modelHeight(
  p: Pick<PatternConfig, 'depthmap' | 'model'>,
  W: number,
  H: number,
  ctx: ReliefContext = { swing: 24, minRadius: 15 },
): (x: number, y: number) => number {
  const dm = patternDepth(p);
  const m = p.model;
  const key = JSON.stringify([m.mode, m.fit, m.scale, m.x, m.y, m.depth, m.lift, m.flatten, m.smooth, W, H, ctx.swing, ctx.minRadius]);
  let per = fieldCache.get(dm);
  if (!per) fieldCache.set(dm, (per = new Map()));
  const hit = per.get(key);
  if (hit) return hit;
  if (per.size > 8) per.clear();

  const cell = Math.max(2, Math.max(W, H) / 400);
  const nx = Math.max(2, Math.ceil(W / cell) + 1);
  const ny = Math.max(2, Math.ceil(H / cell) + 1);
  const place = imagePlacement(m, W, H, dm);
  const kf = 6 * Math.min(1, Math.max(0, m.flatten));
  const comp = kf > 0.01 ? (d: number) => (1 - Math.exp(-kf * d)) / (1 - Math.exp(-kf)) : (d: number) => d;
  const lift = Math.min(1, Math.max(0, m.lift));
  const depth = Math.min(1, Math.max(0, m.depth));
  const hgt = new Float32Array(nx * ny);
  const cover = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const u = (i * cell - (place.cx - place.w / 2)) / place.w;
      const v = (j * cell - (place.cy - place.h / 2)) / place.h;
      if (u < 0 || u > 1 || v < 0 || v > 1) continue;
      // Mask-weighted bilinear, so the background's zero depth doesn't bleed into the edge.
      const X = u * (dm.w - 1), Y = (1 - v) * (dm.h - 1);
      const xa = Math.min(dm.w - 2, Math.floor(X)), ya = Math.min(dm.h - 2, Math.floor(Y));
      const fx = X - xa, fy = Y - ya;
      let mw = 0, dw = 0;
      for (const [dx, dy, wt] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) {
        const q = (ya + dy) * dm.w + xa + dx;
        mw += wt * dm.mask[q];
        dw += wt * dm.mask[q] * dm.depth[q];
      }
      if (mw < 0.5) continue;
      cover[j * nx + i] = 1;
      hgt[j * nx + i] = depth * (lift + (1 - lift) * comp(dw / mw));
    }
  }
  const sigma = modelSmoothing(m, ctx) / cell;
  if (m.mode === 'shape') {
    // Cut to the silhouette: smooth inside only (normalised), so the edge keeps its height.
    const c = cover.slice();
    blur(hgt, nx, ny, sigma);
    blur(c, nx, ny, sigma);
    for (let q = 0; q < hgt.length; q++) hgt[q] = c[q] > 1e-3 ? hgt[q] / c[q] : 0;
  } else {
    blur(hgt, nx, ny, sigma);
  }
  const f = (x: number, y: number) => {
    const gx = Math.min(nx - 1, Math.max(0, x / cell));
    const gy = Math.min(ny - 1, Math.max(0, y / cell));
    const x0 = Math.min(nx - 2, Math.floor(gx));
    const y0 = Math.min(ny - 2, Math.floor(gy));
    const fx = gx - x0, fy = gy - y0;
    const a = hgt[y0 * nx + x0], b = hgt[y0 * nx + x0 + 1];
    const c = hgt[(y0 + 1) * nx + x0], d = hgt[(y0 + 1) * nx + x0 + 1];
    return Math.min(1, Math.max(0, (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy));
  };
  per.set(key, f);
  return f;
}

/** Silhouette field of the model on the piece (for checks). */
export function modelField(p: PatternConfig, W: number, H: number) {
  return logoField(cutPattern(p), W, H);
}
