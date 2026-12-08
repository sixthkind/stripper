import type { Alignment, CutPlan } from './types';

export interface AssembledStrip {
  index: number;
  x0: number;
  x1: number;
  /** Height of each front-face sample. Equals the shared `ys` unless the strip is tilted. */
  yFront: number[];
  /** Depth of the front face at each sample (+z faces the viewer). */
  zFront: number[];
  /** Height of each back-face sample. */
  yBack: number[];
  /** Depth of the back face at each sample. */
  zBack: number[];
  /** When resting on its back: the two heights (y) where the back touches the board. */
  contacts?: [number, number];
  /** The same contact points measured along the strip (untilted) from its bottom end. */
  contactsAlong?: [number, number];
  /** Tilt applied to rest the strip on its back, radians (in the y–z plane). */
  tilt?: number;
  /** Shape / outline images: the kept y ranges (see `Strip.spans`). Absent = the whole strip. */
  spans?: [number, number][];
}

export interface Assembly {
  ys: number[];
  strips: AssembledStrip[];
  bounds: { min: [number, number, number]; max: [number, number, number] };
}

export interface AssembleOptions {
  /**
   * 'sheet' alignment only: tilt each strip into the pose it settles into when laid back-down
   * on a flat board (two contact points with its centre of mass between them), then lower
   * all strips onto one plane, so the piece's back sits flat on a board.
   */
  restOnBack?: boolean;
}

type P = [number, number]; // (y, z)

/** Area centroid of a simple polygon (shoelace). */
export function polygonCentroid(pts: P[]): P {
  let a = 0;
  let cy = 0;
  let cz = 0;
  for (let i = 0; i < pts.length; i++) {
    const [y0, z0] = pts[i];
    const [y1, z1] = pts[(i + 1) % pts.length];
    const cr = y0 * z1 - y1 * z0;
    a += cr;
    cy += (y0 + y1) * cr;
    cz += (z0 + z1) * cr;
  }
  if (Math.abs(a) < 1e-12) {
    const n = pts.length || 1;
    return [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n];
  }
  return [cy / (3 * a), cz / (3 * a)];
}

/** Convex hull, counter-clockwise (Andrew's monotone chain). */
export function convexHull(points: P[]): P[] {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const cross = (o: P, a: P, b: P) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: P[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 1e-12) lower.pop();
    lower.push(p);
  }
  const upper: P[] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 1e-12) upper.pop();
    upper.push(p);
  }
  upper.pop();
  lower.pop();
  return lower.concat(upper);
}

/**
 * Find the stable pose of a rigid 2D body (y horizontal, z up) set down on the plane z = 0
 * with its back (−z side) down. Starting from the hull edge facing straight down, the body
 * rolls towards its centre of mass until the centroid lies over a hull edge. Returns the
 * rotation (about the centroid) and the two contact points before rotation.
 */
export function restingPose(poly: P[]): { angle: number; c: P; a: P; b: P } {
  const c = polygonCentroid(poly);
  const hull = convexHull(poly);
  const n = hull.length;
  if (n < 2) return { angle: 0, c, a: poly[0], b: poly[0] };
  const edge = (i: number) => {
    const a = hull[((i % n) + n) % n];
    const b = hull[(((i + 1) % n) + n) % n];
    const dy = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dy, dz) || 1;
    // CCW hull: outward normal is the edge direction rotated clockwise.
    return { a, b, ny: dz / len, nz: -dy / len, dy, dz, len };
  };
  // Edge whose outward normal points most nearly straight down.
  let i = 0;
  let best = -Infinity;
  for (let k = 0; k < n; k++) {
    const e = edge(k);
    if (-e.nz > best) {
      best = -e.nz;
      i = k;
    }
  }
  for (let guard = 0; guard < n; guard++) {
    const e = edge(i);
    const s = ((c[0] - e.a[0]) * e.dy + (c[1] - e.a[1]) * e.dz) / (e.len * e.len);
    if (s < -1e-9) i -= 1; // centroid beyond a: tip over a onto the previous edge
    else if (s > 1 + 1e-9) i += 1; // beyond b: tip onto the next edge
    else break;
  }
  const e = edge(i);
  // Rotate so the contact edge's outward normal points straight down (−z).
  const angle = -Math.PI / 2 - Math.atan2(e.nz, e.ny);
  return { angle, c, a: e.a, b: e.b };
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Place each strip in the finished piece. The strip is rotated 90° so its sheet face
 * becomes a glue face; its front cut edge becomes the visible front and its back cut edge
 * the back. Alignment decides how strips sit relative to each other in depth.
 */
export function assemble(plan: CutPlan, alignment: Alignment, opts: AssembleOptions = {}): Assembly {
  const t = plan.layout.thickness;
  const step = t + plan.layout.gap;
  const ys = plan.ys;
  const rest = alignment === 'sheet' && !!opts.restOnBack;
  let zMin = Infinity;
  let zMax = -Infinity;
  let yMin = Infinity;
  let yMax = -Infinity;

  const strips = plan.strips.map((s, i): AssembledStrip => {
    const zFront: number[] = [];
    const zBack: number[] = [];
    for (let j = 0; j < s.front.length; j++) {
      const w = s.back[j] - s.front[j];
      let f: number;
      let b: number;
      switch (alignment) {
        case 'back':
          b = 0;
          f = w;
          break;
        case 'front':
          f = 0;
          b = -w;
          break;
        case 'center':
          f = w / 2;
          b = -w / 2;
          break;
        case 'sheet':
        default:
          // Keep each cut's displacement: the front face shows the cut pattern itself.
          f = plan.nominalFront[i] - s.front[j];
          b = plan.nominalFront[i] - s.back[j];
          break;
      }
      zFront.push(f);
      zBack.push(b);
    }
    const out: AssembledStrip = {
      index: i,
      x0: i * step,
      x1: i * step + t,
      yFront: ys.slice(),
      zFront,
      yBack: ys.slice(),
      zBack,
    };
    if (s.spans) out.spans = s.spans;

    if (rest) {
      // Outline of the strip's cross-section: front bottom→top, then back top→bottom.
      const poly: P[] = [];
      for (let j = 0; j < ys.length; j++) poly.push([ys[j], zFront[j]]);
      for (let j = ys.length - 1; j >= 0; j--) poly.push([ys[j], zBack[j]]);
      const pose = restingPose(poly);
      const angle = wrap(pose.angle);
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const [cy, cz] = pose.c;
      const rot = (y: number, z: number): P => [cy + (y - cy) * cos - (z - cz) * sin, cz + (y - cy) * sin + (z - cz) * cos];
      const fr = ys.map((y, j) => rot(y, zFront[j]));
      const bk = ys.map((y, j) => rot(y, zBack[j]));
      // Lower onto the board: the contact edge goes to z = 0.
      const ca = rot(pose.a[0], pose.a[1]);
      const cb = rot(pose.b[0], pose.b[1]);
      const drop = Math.min(ca[1], cb[1]);
      out.yFront = fr.map((p) => p[0]);
      out.zFront = fr.map((p) => p[1] - drop);
      out.yBack = bk.map((p) => p[0]);
      out.zBack = bk.map((p) => p[1] - drop);
      out.contacts = ca[0] <= cb[0] ? [ca[0], cb[0]] : [cb[0], ca[0]];
      const along = [pose.a[0] - ys[0], pose.b[0] - ys[0]].sort((p, q) => p - q);
      out.contactsAlong = [along[0], along[1]];
      out.tilt = angle;
    }

    for (let j = 0; j < out.zFront.length; j++) {
      zMin = Math.min(zMin, out.zFront[j], out.zBack[j]);
      zMax = Math.max(zMax, out.zFront[j], out.zBack[j]);
      yMin = Math.min(yMin, out.yFront[j], out.yBack[j]);
      yMax = Math.max(yMax, out.yFront[j], out.yBack[j]);
    }
    return out;
  });

  if (!isFinite(zMin)) {
    zMin = zMax = 0;
    yMin = 0;
    yMax = plan.layout.sheetLength;
  }
  return {
    ys,
    strips,
    bounds: {
      min: [0, Math.min(0, yMin), zMin],
      max: [plan.layout.finishedWidth, Math.max(plan.layout.sheetLength, yMax), zMax],
    },
  };
}

/**
 * The part of a strip between sheet heights a..b, with interpolated end samples so the cut
 * ends sit exactly on the span. Returns the sliced strip and its own sample heights.
 */
export function sliceStrip(strip: AssembledStrip, ys: number[], a: number, b: number): { strip: AssembledStrip; ys: number[] } {
  const at = (arr: number[], y: number): number => {
    if (y <= ys[0]) return arr[0];
    for (let j = 1; j < ys.length; j++) {
      if (y <= ys[j]) {
        const t = (y - ys[j - 1]) / (ys[j] - ys[j - 1] || 1);
        return arr[j - 1] + (arr[j] - arr[j - 1]) * t;
      }
    }
    return arr[arr.length - 1];
  };
  const inner: number[] = [];
  ys.forEach((y, j) => {
    if (y > a && y < b) inner.push(j);
  });
  const pick = (arr: number[]) => [at(arr, a), ...inner.map((j) => arr[j]), at(arr, b)];
  const sy = [a, ...inner.map((j) => ys[j]), b];
  return {
    ys: sy,
    strip: { ...strip, yFront: pick(strip.yFront), zFront: pick(strip.zFront), yBack: pick(strip.yBack), zBack: pick(strip.zBack), spans: undefined },
  };
}
