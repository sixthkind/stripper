import type { LinesDesign } from '../core/types';
import { gridField } from '../core/grid';
import { buildLines, type LineDef, type LinesPlan } from './lines';

/** A segment from (x1, y1) to (x2, y2), mm from the bottom-left corner. */
export type Segment = [number, number, number, number];

/** Read "x1 y1 x2 y2" per line (spaces or commas); blank lines and # comments are skipped. */
export function parseSegments(text: string): { segments: Segment[]; bad: number[] } {
  const segments: Segment[] = [];
  const bad: number[] = [];
  text.split('\n').forEach((raw, i) => {
    const line = raw.replace(/#.*/, '').trim();
    if (!line) return;
    const v = line.split(/[\s,;]+/).filter(Boolean).map(Number);
    if (v.length !== 4 || v.some((x) => !Number.isFinite(x)) || (v[0] === v[2] && v[1] === v[3])) bad.push(i + 1);
    else segments.push(v as Segment);
  });
  return { segments, bad };
}

/**
 * The segments for each generator, before stacking. Joints are kept within each segment; a
 * rib then runs one overhang past its end joints.
 * - star {n/k}: chords from point i to point i + k of n points on a circle. The two chords
 *   at each point cross there, so the points become small X's. With `extend` the chords run
 *   on to the edges.
 * - iris: n lines tangent to a circle, running to the edges. No three tangents of a circle
 *   meet at a point, so every joint is two ribs.
 * - stitch: string-art curve stitching in the bottom-left corner of the piece: point i up the
 *   left side joined to point i along the bottom, tangent to a parabola. Neighbouring lines
 *   cross at shallow angles, so only a few lines are buildable.
 * - custom: the user's segments.
 */
export function freeSegments(g: LinesDesign): { segments: Segment[]; extend: boolean; bad: number[] } {
  const n = Math.max(2, Math.round(g.count));
  const cx = g.width / 2;
  const cy = g.height / 2;
  const R = Math.max(1, g.radius);
  const rot = (g.rotation * Math.PI) / 180;
  const point = (i: number): [number, number] => {
    const a = rot + (2 * Math.PI * i) / n;
    return [cx + R * Math.cos(a), cy + R * Math.sin(a)];
  };
  if (g.kind === 'star') {
    const k = Math.max(1, Math.round(g.step));
    const segments: Segment[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < n; i++) {
      const j = (i + k) % n;
      const key = [Math.min(i, j), Math.max(i, j)].join(',');
      if (seen.has(key) || i === j) continue;
      seen.add(key);
      segments.push([...point(i), ...point(j)]);
    }
    return { segments, extend: g.extend, bad: [] };
  }
  if (g.kind === 'iris') {
    const segments: Segment[] = [];
    for (let i = 0; i < n; i++) {
      const [x, y] = point(i);
      const a = rot + (2 * Math.PI * i) / n;
      segments.push([x, y, x - Math.sin(a), y + Math.cos(a)]);
    }
    return { segments, extend: true, bad: [] };
  }
  if (g.kind === 'stitch') {
    const m = Math.max(0, g.overhang);
    const x0 = m;
    const y0 = m;
    const x1 = g.width - m;
    const y1 = g.height - m;
    const segments: Segment[] = [];
    for (let i = 1; i <= n; i++) {
      const f = i / (n + 1);
      segments.push([x0, y1 - (y1 - y0) * f, x0 + (x1 - x0) * f, y0]);
    }
    return { segments, extend: false, bad: [] };
  }
  const { segments, bad } = parseSegments(g.custom);
  return { segments, extend: false, bad };
}

/** Lines in list order; ribs stack in that order (first at the back) or the reverse. */
export function freeLines(g: LinesDesign): LineDef[] {
  const { segments, extend } = freeSegments(g);
  return segments.map(([x1, y1, x2, y2], i) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const dir: [number, number] = [(x2 - x1) / len, (y2 - y1) / len];
    return { set: 0, rank: g.order === 'reverse' ? -i : i, p: [x1, y1], dir, ...(extend ? {} : { lo: 0, hi: len }) };
  });
}

export function buildFreePlan(g: LinesDesign): LinesPlan {
  const f = gridField(g);
  return buildLines({
    width: g.width,
    height: g.height,
    thickness: g.thickness,
    overhang: g.overhang,
    slotHeight: g.slotHeight,
    clearance: g.clearance,
    samples: g.samples,
    depthAt: (x, y) => g.baseDepth + g.relief * f(x, y),
    lines: freeLines(g),
    setNames: ['L'],
    numbering: 'input',
  });
}
