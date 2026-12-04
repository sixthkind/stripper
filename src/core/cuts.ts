import { resolveLayout } from './dimensions';
import { presetDisplacement } from './patterns/presets';
import { keyframeDisplacement } from './patterns/keyframes';
import { demoHeightmap, sampleHeightmap } from './patterns/heightmap';
import type { Cut, CutPlan, Design, Strip } from './types';

/**
 * Build the full cutting plan: every cut curve on the sheet and the strips between them.
 *
 * Cuts are sequential: cut i is the back edge of strip i-1 and the front edge of strip i,
 * separated by the saw kerf. Displacement patterns move the cut centrelines; heightmaps
 * instead define each strip's width and the cuts are found by accumulating widths.
 */
export function buildCutPlan(d: Design): CutPlan {
  const layout = { ...resolveLayout(d) };
  const n = layout.stripCount;
  const L = layout.sheetLength;
  const M = Math.max(8, Math.round(d.samples));
  const k = d.kerf;
  const p = d.pitch;
  const A = d.amplitude;
  const ys = Array.from({ length: M }, (_, j) => (j / (M - 1)) * L);
  const vs = ys.map((y) => (L > 0 ? y / L : 0));

  const cuts: Cut[] = [];
  const strips: Strip[] = [];
  const nominalFront: number[] = [];

  if (d.pattern.kind === 'heightmap') {
    const hm = d.pattern.heightmap ?? demoHeightmap();
    const sign = d.pattern.heightInvert ? -1 : 1;
    let front = ys.map(() => 0);
    cuts.push({ x: front.slice(), kerf: 0 });
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? i / (n - 1) : 0.5;
      const back = front.map((f, j) => {
        const h = sampleHeightmap(hm, u, vs[j]);
        return f + p + sign * A * (2 * h - 1);
      });
      strips.push({ index: i, front, back });
      nominalFront.push(i * (p + k));
      cuts.push({ x: back.map((b) => b + k / 2), kerf: k });
      front = back.map((b) => b + k);
    }
    const lastCut = cuts[cuts.length - 1];
    const required = Math.max(...lastCut.x) + k / 2;
    layout.requiredSheetWidth = required;
    if (d.dimMode === 'finished') layout.sheetWidth = required;
  } else {
    const m = layout.margin;
    const ctx = { n, aspect: L > 0 ? layout.finishedWidth / L : 1 };
    const disp = (i: number, v: number): number => {
      if (d.pattern.kind === 'keyframes') {
        return keyframeDisplacement(d.pattern.keys, n > 0 ? i / n : 0, v, d.pattern.keySmooth);
      }
      return presetDisplacement(d.pattern.preset, d.pattern.params, i, v, ctx);
    };
    const straightEnd = n * p + (n - 1) * k;
    for (let i = 0; i <= n; i++) {
      const isEdge = d.straightEdges && (i === 0 || i === n);
      if (isEdge) {
        const x = i === 0 ? 0 : straightEnd;
        cuts.push({ x: ys.map(() => x), kerf: 0 });
      } else {
        const base = m + i * (p + k) - k / 2;
        cuts.push({ x: vs.map((v) => base + A * disp(i, v)), kerf: k });
      }
    }
    for (let i = 0; i < n; i++) {
      const a = cuts[i];
      const b = cuts[i + 1];
      strips.push({
        index: i,
        front: a.x.map((x) => x + a.kerf / 2),
        back: b.x.map((x) => x - b.kerf / 2),
      });
      nominalFront.push(m + i * (p + k));
    }
  }

  return { layout, ys, cuts, strips, nominalFront };
}

/** Strip width at each sample (back − front). */
export function stripWidths(s: Strip): number[] {
  return s.front.map((f, j) => s.back[j] - f);
}
