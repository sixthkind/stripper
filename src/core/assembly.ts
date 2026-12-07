import type { CutLayout } from './cuts';

/** Total depth of the assembled (optionally exploded) piece, in mm. */
export function depthTotal(N: number, T: number, gap: number): number {
  return N * T + Math.max(0, N - 1) * gap;
}

type V3 = [number, number, number];

/**
 * Build a solid ribbon for one strip.
 *
 * Sheet y becomes assembled height (three.js y); plywood thickness T becomes
 * assembled depth (three.js z). Coordinates are left in raw assembled space
 * (x: 0..W, y: 0..A+2w, z: 0..depth); the scene centres the whole group.
 *
 * All strips use the SAME aligned height band, so the top and bottom of the
 * finished piece are one wavy plane repeated across the depth.
 *
 * When the strips are packed (gap = 0), strip i's back face and strip i+1's
 * front face are exactly coincident internal surfaces. Rendering both would
 * z-fight, so those internal faces are omitted; they come back as soon as the
 * exploded view creates a real gap.
 */
export function buildStripTriangles(
  layout: CutLayout,
  stripIndex: number,
  T: number,
  gap: number,
): Float32Array {
  const { xs, alignedBottom: lo, alignedTop: hi, N } = layout;
  const d0 = stripIndex * (T + gap);
  const d1 = d0 + T;
  const emitFront = gap > 0 || stripIndex === 0;
  const emitBack = gap > 0 || stripIndex === N - 1;
  const pos: number[] = [];

  const tri = (a: V3, b: V3, c: V3) => {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  for (let k = 0; k < xs.length - 1; k++) {
    const x0 = xs[k];
    const x1 = xs[k + 1];
    const b0 = lo[k];
    const t0 = hi[k];
    const b1 = lo[k + 1];
    const t1 = hi[k + 1];

    const A0: V3 = [x0, b0, d0]; // front bottom
    const B0: V3 = [x0, t0, d0]; // front top
    const C0: V3 = [x0, b0, d1]; // back bottom
    const D0: V3 = [x0, t0, d1]; // back top
    const A1: V3 = [x1, b1, d0];
    const B1: V3 = [x1, t1, d0];
    const C1: V3 = [x1, b1, d1];
    const D1: V3 = [x1, t1, d1];

    if (emitFront) {
      // outward -z
      tri(A0, B1, A1);
      tri(A0, B0, B1);
    }
    if (emitBack) {
      // outward +z
      tri(C0, C1, D1);
      tri(C0, D1, D0);
    }
    // top (cut) edge, outward +y
    tri(B0, D1, B1);
    tri(B0, D0, D1);
    // bottom (cut) edge, outward -y
    tri(A0, A1, C1);
    tri(A0, C1, C0);
  }

  // end caps
  const last = xs.length - 1;
  const xL = xs[last];
  const x0 = xs[0];
  const b0 = lo[0];
  const t0 = hi[0];
  const bL = lo[last];
  const tL = hi[last];

  // x = 0, outward -x
  tri([x0, b0, d0], [x0, t0, d1], [x0, t0, d0]);
  tri([x0, b0, d0], [x0, b0, d1], [x0, t0, d1]);
  // x = W, outward +x
  tri([xL, bL, d0], [xL, tL, d0], [xL, tL, d1]);
  tri([xL, bL, d0], [xL, tL, d1], [xL, bL, d1]);

  return new Float32Array(pos);
}

/**
 * Polyline overlay for the cut edges. Every strip shows the same two wavy
 * curves at its own depth, lifted slightly clear of the top/bottom surfaces
 * so the laminate lines stay visible when the strips are packed.
 */
export function buildEdgeSegments(
  layout: CutLayout,
  T: number,
  gap: number,
): Float32Array {
  const { xs, alignedBottom, alignedTop, N } = layout;
  const lift = 0.35;
  const out: number[] = [];
  for (let i = 0; i < N; i++) {
    const z = i * (T + gap);
    for (const [ys, off] of [
      [alignedTop, lift],
      [alignedBottom, -lift],
    ] as const) {
      for (let k = 0; k < xs.length - 1; k++) {
        out.push(xs[k], ys[k] + off, z, xs[k + 1], ys[k + 1] + off, z);
      }
    }
  }
  return new Float32Array(out);
}
