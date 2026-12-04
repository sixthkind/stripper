import type { Alignment, CutPlan } from './types';

export interface AssembledStrip {
  index: number;
  x0: number;
  x1: number;
  /** Depth of the front face at each y sample (+z faces the viewer). */
  zFront: number[];
  /** Depth of the back face at each y sample. */
  zBack: number[];
}

export interface Assembly {
  ys: number[];
  strips: AssembledStrip[];
  bounds: { min: [number, number, number]; max: [number, number, number] };
}

/**
 * Place each strip in the finished piece. The strip is rotated 90° so its sheet face
 * becomes a glue face; its front cut edge becomes the visible front and its back cut edge
 * the back. Alignment decides how strips sit relative to each other in depth.
 */
export function assemble(plan: CutPlan, alignment: Alignment): Assembly {
  const t = plan.layout.thickness;
  const step = t + plan.layout.gap;
  let zMin = Infinity;
  let zMax = -Infinity;

  const strips = plan.strips.map((s, i) => {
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
      zMin = Math.min(zMin, f, b);
      zMax = Math.max(zMax, f, b);
    }
    return { index: i, x0: i * step, x1: i * step + t, zFront, zBack };
  });

  if (!isFinite(zMin)) {
    zMin = 0;
    zMax = 0;
  }
  return {
    ys: plan.ys,
    strips,
    bounds: {
      min: [0, 0, zMin],
      max: [plan.layout.finishedWidth, plan.layout.sheetLength, zMax],
    },
  };
}
