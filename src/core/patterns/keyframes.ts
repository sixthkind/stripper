import type { KeyCurve, KeyPoint } from '../types';

/** Evaluate a key curve at v (0..1) with a cubic Hermite spline through its points. */
export function evalKeyCurve(points: KeyPoint[], v: number): number {
  if (points.length === 0) return 0;
  const pts = [...points].sort((a, b) => a.v - b.v);
  if (pts.length === 1 || v <= pts[0].v) return pts[0].d;
  const last = pts[pts.length - 1];
  if (v >= last.v) return last.d;

  let j = 0;
  while (j < pts.length - 2 && v > pts[j + 1].v) j++;
  const p0 = pts[j];
  const p1 = pts[j + 1];
  const h = p1.v - p0.v;
  if (h <= 1e-9) return p1.d;

  const slope = (k: number): number => {
    const a = pts[Math.max(0, k - 1)];
    const b = pts[Math.min(pts.length - 1, k + 1)];
    const dv = b.v - a.v;
    return dv > 1e-9 ? (b.d - a.d) / dv : 0;
  };
  const m0 = slope(j) * h;
  const m1 = slope(j + 1) * h;
  const t = (v - p0.v) / h;
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * p0.d +
    (t3 - 2 * t2 + t) * m0 +
    (-2 * t3 + 3 * t2) * p1.d +
    (t3 - t2) * m1
  );
}

/**
 * Displacement for the cut at normalised stack position u, interpolated between the
 * nearest key curves on either side.
 */
export function keyframeDisplacement(keys: KeyCurve[], u: number, v: number, smooth: boolean): number {
  if (keys.length === 0) return 0;
  const sorted = [...keys].sort((a, b) => a.u - b.u);
  if (u <= sorted[0].u) return evalKeyCurve(sorted[0].points, v);
  const last = sorted[sorted.length - 1];
  if (u >= last.u) return evalKeyCurve(last.points, v);
  let j = 0;
  while (j < sorted.length - 2 && u > sorted[j + 1].u) j++;
  const a = sorted[j];
  const b = sorted[j + 1];
  let t = (u - a.u) / Math.max(1e-9, b.u - a.u);
  if (smooth) t = t * t * (3 - 2 * t);
  return evalKeyCurve(a.points, v) * (1 - t) + evalKeyCurve(b.points, v) * t;
}

let idCounter = 0;
export function newKeyId(): string {
  idCounter += 1;
  return `k${Date.now().toString(36)}${idCounter}`;
}

export function defaultKeys(): KeyCurve[] {
  return [
    {
      id: 'k-a',
      u: 0,
      points: [
        { v: 0, d: 0 },
        { v: 0.5, d: 0 },
        { v: 1, d: 0 },
      ],
    },
    {
      id: 'k-b',
      u: 0.5,
      points: [
        { v: 0, d: 0 },
        { v: 0.3, d: 0.9 },
        { v: 0.7, d: -0.9 },
        { v: 1, d: 0 },
      ],
    },
    {
      id: 'k-c',
      u: 1,
      points: [
        { v: 0, d: 0 },
        { v: 0.5, d: 0 },
        { v: 1, d: 0 },
      ],
    },
  ];
}
