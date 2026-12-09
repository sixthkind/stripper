import type { EdgeCurve, Heightmap, ImageSettings, PatternConfig } from '../types';
import { demoHeightmap, sampleHeightmap } from './heightmap';

/**
 * Logo reading of an image. The picture is binarised, laid on the piece (fit / fill / stretch /
 * custom), and turned into a signed distance field in piece millimetres. Every relief rule
 * (edge curve, outline groove, waves, shape spans) is a function of that distance, so all ridges
 * of a logo get the same cross-section no matter how the strips happen to cross the edge.
 *
 * Piece space: x across (0..W), y up (0..H). The image's top is the piece's top.
 */

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smoothstep = (t: number) => {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
};

/** Otsu's threshold (0..1) of a grayscale image. */
export function otsu(hm: Heightmap): number {
  const hist = new Array<number>(256).fill(0);
  for (const v of hm.data) hist[Math.min(255, Math.max(0, Math.round(v * 255)))]++;
  const total = hm.data.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let wB = 0;
  let sumB = 0;
  let best = -1;
  let lo = 127;
  let hi = 127;
  for (let i = 0; i < 256; i++) {
    wB += hist[i];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += i * hist[i];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    // Ties (a two-level image) span a plateau of equally good cut-offs: take its middle.
    if (between > best * (1 + 1e-9)) {
      best = between;
      lo = hi = i;
    } else if (between >= best * (1 - 1e-9)) hi = i;
  }
  return ((lo + hi) / 2 + 0.5) / 255;
}

/** True when the logo is the dark part: the image border is mostly light. */
function logoIsDark(hm: Heightmap): boolean {
  let sum = 0;
  let n = 0;
  const add = (x: number, y: number) => {
    sum += hm.data[y * hm.w + x] ?? 0;
    n++;
  };
  for (let x = 0; x < hm.w; x++) {
    add(x, 0);
    add(x, hm.h - 1);
  }
  for (let y = 1; y < hm.h - 1; y++) {
    add(0, y);
    add(hm.w - 1, y);
  }
  return sum / Math.max(1, n) >= 0.5;
}

/** Logo pixels of an image (1 = logo), by the same rules the field uses. */
export function logoMask(hm: Heightmap, threshold: number, invert: boolean): Uint8Array {
  const t = threshold < 0 ? otsu(hm) : threshold;
  const dark = logoIsDark(hm) !== invert;
  return Uint8Array.from(hm.data, (v) => ((dark ? v < t : v >= t) ? 1 : 0));
}

/** Image size on the piece (mm) and its centre, for a fit mode. */
export function imagePlacement(
  s: Pick<ImageSettings, 'fit' | 'scale' | 'x' | 'y'>,
  W: number,
  H: number,
  hm: Pick<Heightmap, 'w' | 'h'>,
): { w: number; h: number; cx: number; cy: number } {
  const contain = Math.min(W / hm.w, H / hm.h);
  const cover = Math.max(W / hm.w, H / hm.h);
  let w: number;
  let h: number;
  let cx = W / 2;
  let cy = H / 2;
  switch (s.fit) {
    case 'fill':
      w = hm.w * cover;
      h = hm.h * cover;
      break;
    case 'stretch':
      w = W;
      h = H;
      break;
    case 'custom': {
      const k = contain * Math.max(0.01, s.scale);
      w = hm.w * k;
      h = hm.h * k;
      cx += s.x * W;
      cy += s.y * H;
      break;
    }
    case 'fit':
    default:
      w = hm.w * contain;
      h = hm.h * contain;
  }
  return { w, h, cx, cy };
}

/** Image coordinates (u across, v up, both 0..1) of a piece point, or null outside the image. */
function toImage(p: ReturnType<typeof imagePlacement>, x: number, y: number): [number, number] | null {
  const u = (x - (p.cx - p.w / 2)) / p.w;
  const v = (y - (p.cy - p.h / 2)) / p.h;
  if (u < 0 || u > 1 || v < 0 || v > 1) return null;
  return [u, v];
}

// ---------------------------------------------------------------------------
// Distance transform (Felzenszwalb & Huttenlocher), squared distances.

const BIG = 1e12;

function dt1d(f: Float64Array, n: number, out: Float64Array, v: Int32Array, z: Float64Array) {
  let k = 0;
  v[0] = 0;
  z[0] = -BIG;
  z[1] = BIG;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = BIG;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    out[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
  }
}

/** Squared distance (in cells) from every cell to the nearest cell where `target` is 1. */
function edt2d(target: Uint8Array, nx: number, ny: number): Float64Array {
  const d = new Float64Array(nx * ny);
  for (let i = 0; i < d.length; i++) d[i] = target[i] ? 0 : BIG;
  const m = Math.max(nx, ny);
  const f = new Float64Array(m);
  const o = new Float64Array(m);
  const v = new Int32Array(m);
  const z = new Float64Array(m + 1);
  for (let x = 0; x < nx; x++) {
    for (let y = 0; y < ny; y++) f[y] = d[y * nx + x];
    dt1d(f, ny, o, v, z);
    for (let y = 0; y < ny; y++) d[y * nx + x] = o[y];
  }
  for (let y = 0; y < ny; y++) {
    for (let x = 0; x < nx; x++) f[x] = d[y * nx + x];
    dt1d(f, nx, o, v, z);
    for (let x = 0; x < nx; x++) d[y * nx + x] = o[x];
  }
  return d;
}

/** In-place separable Gaussian blur, sigma in cells (edges clamp). */
export function blur(a: Float32Array, nx: number, ny: number, sigma: number) {
  const r = Math.ceil(sigma * 3);
  const k: number[] = [];
  let sum = 0;
  for (let i = -r; i <= r; i++) sum += (k[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma)));
  for (let i = 0; i < k.length; i++) k[i] /= sum;
  const tmp = new Float32Array(Math.max(nx, ny));
  const pass = (n: number, stride: number, lines: number, lineStride: number) => {
    for (let l = 0; l < lines; l++) {
      const o = l * lineStride;
      for (let i = 0; i < n; i++) {
        let v = 0;
        for (let j = -r; j <= r; j++) v += k[j + r] * a[o + Math.min(n - 1, Math.max(0, i + j)) * stride];
        tmp[i] = v;
      }
      for (let i = 0; i < n; i++) a[o + i * stride] = tmp[i];
    }
  };
  pass(nx, 1, ny, nx);
  pass(ny, nx, nx, 1);
}

// ---------------------------------------------------------------------------

export interface LogoField {
  W: number;
  H: number;
  /** Grid node spacing, mm. Node (i, j) sits at (i·cell, j·cell). */
  cell: number;
  nx: number;
  ny: number;
  /** Signed distance to the logo edge at each node, mm: positive inside the logo. */
  sdf: Float32Array;
  /** Bilinear signed distance at a piece point, mm. */
  sdfAt(x: number, y: number): number;
  /** Separate logo parts (4-connected), ignoring specks. */
  components: number;
}

const MAX_DIST = 1e4;
const fieldCache = new WeakMap<Heightmap, Map<string, LogoField>>();
let demo: Heightmap | null = null;

/** The image of a pattern, or the demo dome until one is loaded. */
export function patternImage(p: Pick<PatternConfig, 'heightmap'>): Heightmap {
  return p.heightmap ?? (demo ??= demoHeightmap());
}

/** Binary logo mask and its signed distance field on the piece. Memoised. */
export function logoField(p: Pick<PatternConfig, 'heightmap' | 'heightInvert' | 'image'>, W: number, H: number): LogoField {
  const hm = patternImage(p);
  const im = p.image;
  const key = JSON.stringify([im.threshold, im.fit, im.scale, im.x, im.y, p.heightInvert, W, H]);
  let per = fieldCache.get(hm);
  if (!per) fieldCache.set(hm, (per = new Map()));
  const hit = per.get(key);
  if (hit) return hit;
  if (per.size > 8) per.clear();

  const cell = Math.max(2, Math.max(W, H) / 500);
  const nx = Math.max(2, Math.ceil(W / cell) + 1);
  const ny = Math.max(2, Math.ceil(H / cell) + 1);
  const place = imagePlacement(im, W, H, hm);
  const t = im.threshold < 0 ? otsu(hm) : im.threshold;
  const dark = logoIsDark(hm) !== p.heightInvert;
  const inside = new Uint8Array(nx * ny);
  const outside = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const uv = toImage(place, i * cell, j * cell);
      let on = false;
      if (uv) {
        const lum = sampleHeightmap(hm, uv[0], uv[1]);
        on = dark ? lum < t : lum >= t;
      }
      inside[j * nx + i] = on ? 1 : 0;
      outside[j * nx + i] = on ? 0 : 1;
    }
  }
  const dIn = edt2d(outside, nx, ny); // inside cells: distance to nearest outside cell
  const dOut = edt2d(inside, nx, ny);
  const sdf = new Float32Array(nx * ny);
  for (let i = 0; i < sdf.length; i++) {
    const v = inside[i] ? Math.sqrt(dIn[i]) - 0.5 : -(Math.sqrt(dOut[i]) - 0.5);
    sdf[i] = Math.max(-MAX_DIST, Math.min(MAX_DIST, v * cell));
  }

  // The mask is as coarse as the image's pixels, so its distance field has staircase noise.
  // Blur it by about one source pixel: the field is linear away from the edge, so only the noise goes.
  blur(sdf, nx, ny, Math.min(6, Math.max(1.5, place.w / hm.w / cell)));

  // Connected parts, ignoring anything smaller than a few cells.
  const seen = new Uint8Array(nx * ny);
  let components = 0;
  const stack: number[] = [];
  for (let s = 0; s < inside.length; s++) {
    if (!inside[s] || seen[s]) continue;
    let area = 0;
    seen[s] = 1;
    stack.push(s);
    while (stack.length) {
      const c = stack.pop()!;
      area++;
      const cx = c % nx;
      const cy = (c - cx) / nx;
      if (cx > 0 && inside[c - 1] && !seen[c - 1]) (seen[c - 1] = 1), stack.push(c - 1);
      if (cx < nx - 1 && inside[c + 1] && !seen[c + 1]) (seen[c + 1] = 1), stack.push(c + 1);
      if (cy > 0 && inside[c - nx] && !seen[c - nx]) (seen[c - nx] = 1), stack.push(c - nx);
      if (cy < ny - 1 && inside[c + nx] && !seen[c + nx]) (seen[c + nx] = 1), stack.push(c + nx);
    }
    if (area >= 6) components++;
  }

  const sdfAt = (x: number, y: number) => {
    const gx = Math.min(nx - 1, Math.max(0, x / cell));
    const gy = Math.min(ny - 1, Math.max(0, y / cell));
    const x0 = Math.min(nx - 2, Math.floor(gx));
    const y0 = Math.min(ny - 2, Math.floor(gy));
    const fx = gx - x0;
    const fy = gy - y0;
    const a = sdf[y0 * nx + x0];
    const b = sdf[y0 * nx + x0 + 1];
    const c = sdf[(y0 + 1) * nx + x0];
    const d = sdf[(y0 + 1) * nx + x0 + 1];
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  };
  const field: LogoField = { W, H, cell, nx, ny, sdf, sdfAt, components };
  per.set(key, field);
  return field;
}

// ---------------------------------------------------------------------------

/** Cross-section of the rise: t in 0..1 (outer foot to top) → 0..1. All monotonic. */
export function edgeProfile(curve: EdgeCurve, t: number): number {
  const x = clamp01(t);
  switch (curve) {
    case 'linear':
      return x;
    case 'round': // bullnose: steep at the foot, flat on top
      return Math.sqrt(1 - (1 - x) * (1 - x));
    case 'cove': // concave: gentle at the foot, steep at the top
      return 1 - Math.sqrt(1 - x * x);
    case 'smooth':
    default:
      // Smootherstep: zero slope AND zero curvature at both ends, so no visible kink where the rise starts.
      return x * x * x * (x * (x * 6 - 15) + 10);
  }
}

/** What the relief swings by and the saw's tightest curve, for sizing the automatic rise. */
export interface ReliefContext {
  /** Full height difference of the relief, mm. */
  swing: number;
  /** Tightest radius the saw follows, mm. */
  minRadius: number;
}

/**
 * Rise width that keeps a cut curve at least `minRadius` round: a smootherstep over width w
 * climbing `swing` bends tightest at about 5.8·swing / w².
 */
export function autoRamp(ctx: ReliefContext): number {
  return Math.max(5, Math.ceil(Math.sqrt(5.8 * Math.max(0, ctx.swing) * Math.max(1, ctx.minRadius))));
}

/** The rise width in use: the setting, or the automatic one when it is 0. */
export function effectiveRamp(im: Pick<ImageSettings, 'ramp'>, ctx: ReliefContext): number {
  return im.ramp > 0 ? im.ramp : autoRamp(ctx);
}

/** Rise of the logo edge (0..1) at signed distance d (mm, positive inside). */
function rise(im: ImageSettings, d: number, ramp: number): number {
  const w = Math.max(0.01, ramp);
  const t = im.rampAt === 'inside' ? d / w : im.rampAt === 'outside' ? (d + w) / w : (d + w / 2) / w;
  const prof = edgeProfile(im.curve, t);
  const top = im.dome > 0 ? 1 - im.dome + im.dome * smoothstep(d / (4 * w)) : 1;
  return prof * top;
}

/** Wave strength at distance `dist` (mm) from the edge: calm near the logo, then dispersing outward. */
function waveFade(im: ImageSettings['waves'], dist: number): number {
  const a = dist - im.clear;
  if (a <= 0) return 0;
  const grow = smoothstep(a / 25);
  const decay = im.falloff > 0 ? Math.exp(-a / im.falloff) : 1;
  return grow * decay;
}

export type WaveFn = (x: number, y: number) => number;

/**
 * Relief height 0..1 at a piece point. `waveAt` (−1..1) supplies the pattern waves when the
 * wave source is a preset.
 */
export function imageHeight(
  p: PatternConfig,
  W: number,
  H: number,
  waveAt?: WaveFn,
  ctx: ReliefContext = { swing: 24, minRadius: 15 },
): (x: number, y: number) => number {
  const im = p.image;
  const hm = patternImage(p);
  if (im.mode === 'grayscale') {
    const place = imagePlacement(im, W, H, hm);
    return (x, y) => {
      const u = (x - (place.cx - place.w / 2)) / place.w;
      const v = (y - (place.cy - place.h / 2)) / place.h;
      const b = sampleHeightmap(hm, u, v);
      return clamp01(p.heightInvert ? 1 - b : b);
    };
  }
  const field = logoField(p, W, H);
  const wv = im.waves;
  const grooved = im.mode === 'outline' && im.outline.style === 'groove';
  const ramp = effectiveRamp(im, ctx);
  // A groove has to dip below its surroundings, so the surface sits at mid-relief to leave room.
  const B = Math.max(wv.enabled ? clamp01(wv.amount) / 2 : 0, grooved ? 0.5 : 0);
  const logoLevel = B + (1 - B) * clamp01(im.logoHeight);
  return (x, y) => {
    const d = field.sdfAt(x, y);
    let h = B + (logoLevel - B) * rise(im, d, ramp);
    if (wv.enabled) {
      const dist = Math.abs(d);
      const region = wv.region === 'both' || (wv.region === 'outside' ? d < 0 : d >= 0);
      if (region) {
        const w =
          wv.source === 'preset' && waveAt ? waveAt(x, y) : Math.sin((2 * Math.PI * (dist - wv.clear)) / Math.max(1, wv.wavelength));
        h += (clamp01(wv.amount) / 2) * w * waveFade(wv, dist);
      }
    }
    if (grooved) {
      const half = Math.max(0, im.outline.gap) / 2;
      const wall = Math.max(0.01, ramp);
      h *= edgeProfile(im.curve, (Math.abs(d) - half) / wall);
    }
    return clamp01(h);
  };
}

// ---------------------------------------------------------------------------
// Shape / outline cutting.

/** Does cutting this image mode remove material from the strips (spans)? */
export function usesSpans(p: Pick<PatternConfig, 'kind' | 'image'>): boolean {
  if (p.kind !== 'heightmap') return false;
  const im = p.image;
  if (im.mode === 'shape') return true;
  return im.mode === 'outline' && im.outline.style === 'through' && im.edge === 'stepped';
}

/** Predicate "this point of the strip is kept" for the strip covering x0..x1, or null for whole strips. */
export function stripKeep(
  p: Pick<PatternConfig, 'kind' | 'heightmap' | 'heightInvert' | 'image'>,
  field: LogoField,
  x0: number,
  x1: number,
): ((y: number) => boolean) | null {
  if (!usesSpans(p as PatternConfig)) return null;
  const im = p.image;
  const xc = (x0 + x1) / 2;
  if (im.mode === 'shape') {
    if (im.edge === 'trim') {
      // Cut a little long, over the widest the logo gets across the strip's thickness.
      const xs = [x0, (x0 * 3 + x1) / 4, xc, (x0 + x1 * 3) / 4, x1];
      return (y) => xs.some((x) => field.sdfAt(x, y) >= -Math.max(0, im.trimAllowance));
    }
    return (y) => field.sdfAt(xc, y) >= 0;
  }
  const half = Math.max(0, im.outline.gap) / 2;
  return (y) => Math.abs(field.sdfAt(xc, y)) >= half;
}

export interface SpanResult {
  spans: [number, number][];
  dropped: number;
  merged: number;
}

/** Kept y ranges of a strip. Gaps narrower than `kerf` are merged, pieces shorter than `minLen` dropped. */
export function stripSpans(keep: (y: number) => boolean, ys: number[], minLen: number, kerf: number): SpanResult {
  const n = ys.length;
  const flags = ys.map(keep);
  const bisect = (a: number, b: number) => {
    const fa = keep(a);
    for (let i = 0; i < 14; i++) {
      const m = (a + b) / 2;
      if (keep(m) === fa) a = m;
      else b = m;
    }
    return (a + b) / 2;
  };
  const raw: [number, number][] = [];
  let start: number | null = flags[0] ? ys[0] : null;
  for (let j = 1; j < n; j++) {
    if (flags[j] === flags[j - 1]) continue;
    const b = bisect(ys[j - 1], ys[j]);
    if (flags[j]) start = b;
    else if (start !== null) {
      raw.push([start, b]);
      start = null;
    }
  }
  if (start !== null) raw.push([start, ys[n - 1]]);

  const merged: [number, number][] = [];
  let mergedCount = 0;
  for (const s of raw) {
    const last = merged[merged.length - 1];
    if (last && s[0] - last[1] < kerf) {
      last[1] = s[1];
      mergedCount++;
    } else merged.push([s[0], s[1]]);
  }
  const spans = merged.filter((s) => s[1] - s[0] >= minLen);
  return { spans, dropped: merged.length - spans.length, merged: mergedCount };
}

// ---------------------------------------------------------------------------

/** Marching squares: the contour at signed-distance `level` (mm) as polylines in piece mm. */
export function logoContours(field: LogoField, level: number): [number, number][][] {
  return isoContours(field.sdf, field.nx, field.ny, field.cell, level);
}

/**
 * Marching squares on a grid of values (node (i, j) at (i·cell, j·cell), row-major): the
 * contour at `level` as polylines in mm. Closed loops repeat their first point at the end.
 */
export function isoContours(values: ArrayLike<number>, nx: number, ny: number, cell: number, level: number): [number, number][][] {
  const v = (i: number, j: number) => values[j * nx + i] - level;
  // Edge ids: horizontal edge from (i,j) to (i+1,j) = 2·(j·nx+i); vertical (i,j)–(i,j+1) = 2·(j·nx+i)+1.
  const pt = new Map<number, [number, number]>();
  const hEdge = (i: number, j: number) => {
    const id = 2 * (j * nx + i);
    if (!pt.has(id)) {
      const a = v(i, j);
      const b = v(i + 1, j);
      pt.set(id, [(i + a / (a - b)) * cell, j * cell]);
    }
    return id;
  };
  const vEdge = (i: number, j: number) => {
    const id = 2 * (j * nx + i) + 1;
    if (!pt.has(id)) {
      const a = v(i, j);
      const b = v(i, j + 1);
      pt.set(id, [i * cell, (j + a / (a - b)) * cell]);
    }
    return id;
  };
  const adj = new Map<number, number[]>();
  const link = (a: number, b: number) => {
    (adj.get(a) ?? adj.set(a, []).get(a)!).push(b);
    (adj.get(b) ?? adj.set(b, []).get(b)!).push(a);
  };
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const c = (v(i, j) > 0 ? 1 : 0) | (v(i + 1, j) > 0 ? 2 : 0) | (v(i + 1, j + 1) > 0 ? 4 : 0) | (v(i, j + 1) > 0 ? 8 : 0);
      if (c === 0 || c === 15) continue;
      const bot = () => hEdge(i, j);
      const right = () => vEdge(i + 1, j);
      const top = () => hEdge(i, j + 1);
      const left = () => vEdge(i, j);
      switch (c) {
        case 1: case 14: link(left(), bot()); break;
        case 2: case 13: link(bot(), right()); break;
        case 3: case 12: link(left(), right()); break;
        case 4: case 11: link(right(), top()); break;
        case 6: case 9: link(bot(), top()); break;
        case 7: case 8: link(left(), top()); break;
        case 5: link(left(), top()); link(bot(), right()); break;
        case 10: link(left(), bot()); link(right(), top()); break;
      }
    }
  }
  const used = new Set<number>();
  const lines: [number, number][][] = [];
  const walk = (startId: number) => {
    const line: [number, number][] = [];
    let prev = -1;
    let cur = startId;
    while (cur !== -1 && !used.has(cur)) {
      used.add(cur);
      line.push(pt.get(cur)!);
      const next = (adj.get(cur) ?? []).find((n) => n !== prev && !used.has(n));
      prev = cur;
      cur = next ?? -1;
    }
    return line;
  };
  // Open chains first (they start at nodes with one neighbour), then closed loops.
  for (const [id, ns] of adj) if (ns.length === 1 && !used.has(id)) lines.push(walk(id));
  for (const id of adj.keys()) if (!used.has(id)) {
    const l = walk(id);
    if (l.length > 2) l.push(l[0]);
    lines.push(l);
  }
  return lines.filter((l) => l.length > 1);
}
