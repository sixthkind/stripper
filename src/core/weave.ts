import type { Alignment, Weave, WeavePattern } from './types';
import type { AssembledStrip, Assembly, WeaveBlock } from './assembly';

/** Clamp the requested block count to what the sampling supports. */
export function blockCount(weave: Weave, samples: number): number {
  return Math.max(1, Math.min(samples - 1, Math.round(weave.blocks) || 1));
}

/**
 * Sample indices of the block boundaries: n + 1 values from 0 to M − 1. Boundaries snap to
 * samples, and samples are evenly spaced, so reversing a block's arrays mirrors it exactly.
 */
export function blockBounds(M: number, n: number): number[] {
  const out: number[] = [];
  for (let k = 0; k <= n; k++) out.push(Math.round((k * (M - 1)) / n));
  return out;
}

/** Whether block b of strip i is flipped. */
export function isFlipped(i: number, b: number, pattern: WeavePattern): boolean {
  switch (pattern) {
    case 'rows':
      return b % 2 === 1;
    case 'columns':
      return i % 2 === 1;
    case 'checker':
    default:
      return (i + b) % 2 === 1;
  }
}

/**
 * Basketweave: split every assembled strip into crosscut blocks and flip alternate ones.
 *  - 'end': the block turns end for end, so its depth profile is mirrored along its length.
 *  - 'face': the block turns over front to back. With 'Follow cut pattern' alignment the
 *    relief inverts about the block's mid-plane; the other alignments re-align the block,
 *    so its depth is unchanged (only which cut edge faces front changes).
 * Each strip keeps its full-length arrays, overwritten with the woven profile, so exports
 * that read strip ends or the back still see the finished shape. Expects untilted strips.
 */
export function applyWeave(asm: Assembly, weave: Weave, alignment: Alignment): Assembly {
  if (!weave.enabled) return asm;
  const M = asm.ys.length;
  const n = blockCount(weave, M);
  const bounds = blockBounds(M, n);
  const endFlip = weave.flip === 'end' || weave.flip === 'both';
  const faceFlip = (weave.flip === 'face' || weave.flip === 'both') && alignment === 'sheet';
  let zMin = Infinity;
  let zMax = -Infinity;

  const strips = asm.strips.map((s): AssembledStrip => {
    const zFront = s.zFront.slice();
    const zBack = s.zBack.slice();
    const blocks: WeaveBlock[] = [];
    for (let b = 0; b < n; b++) {
      const j0 = bounds[b];
      const j1 = bounds[b + 1];
      const flipped = isFlipped(s.index, b, weave.pattern);
      let zf = s.zFront.slice(j0, j1 + 1);
      let zb = s.zBack.slice(j0, j1 + 1);
      if (flipped && endFlip) {
        zf.reverse();
        zb.reverse();
      }
      if (flipped && faceFlip) {
        let c = 0;
        for (let k = 0; k < zf.length; k++) c += (zf[k] + zb[k]) / 2;
        c /= zf.length;
        [zf, zb] = [zb.map((z) => 2 * c - z), zf.map((z) => 2 * c - z)];
      }
      for (let k = 0; k < zf.length; k++) {
        zFront[j0 + k] = zf[k];
        zBack[j0 + k] = zb[k];
        zMin = Math.min(zMin, zf[k], zb[k]);
        zMax = Math.max(zMax, zf[k], zb[k]);
      }
      blocks.push({
        index: b,
        j0,
        j1,
        flipped,
        yFront: s.yFront.slice(j0, j1 + 1),
        zFront: zf,
        yBack: s.yBack.slice(j0, j1 + 1),
        zBack: zb,
      });
    }
    return { ...s, zFront, zBack, blocks };
  });

  if (!isFinite(zMin)) return asm;
  return {
    ...asm,
    strips,
    bounds: {
      min: [asm.bounds.min[0], asm.bounds.min[1], zMin],
      max: [asm.bounds.max[0], asm.bounds.max[1], zMax],
    },
  };
}
