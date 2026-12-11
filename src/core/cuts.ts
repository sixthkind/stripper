import { cutPattern, modelHeight } from './patterns/model';
import { resolveLayout } from './dimensions';
import { presetDisplacement, type PatternPoint } from './patterns/presets';
import { keyframeDisplacement } from './patterns/keyframes';
import { imageHeight, logoField, stripKeep, stripSpans, type WaveFn } from './patterns/logo';
import { nestPieces } from './pieceNest';
import { flatWeight, railThickness } from './flatRails';
import { assemble } from './assembly';
import type { Cut, CutPlan, Design, Strip } from './types';

/**
 * Build the full cutting plan: every cut curve on the sheet and the strips between them.
 *
 * Cuts are sequential: cut i is the back edge of strip i-1 and the front edge of strip i,
 * separated by the saw kerf. Displacement patterns move the cut centrelines; heightmaps
 * instead define each strip's width and the cuts are found by accumulating widths.
 */
export function buildCutPlan(d: Design): CutPlan {
  let plan = buildPlan(d, 0);
  // Flat rails mount to the wall, so their back must be level with the rearmost strip back.
  // Where the rails are too thin for that, bend the strips back over the rails by the shortfall
  // and rebuild. Bending only moves the flat bands, never the rearmost point, so one pass usually settles it.
  let offset = 0;
  for (let k = 0; k < 4; k++) {
    const short = railShortfall(d, plan);
    if (short <= 0.01) break;
    offset += short;
    plan = buildPlan(d, offset);
  }
  if (offset > 0) plan.railOffset = offset;
  return plan;
}

/** How far the flat rails' back face sits in front of the rearmost strip back (0 = flush or behind it). */
function railShortfall(d: Design, plan: CutPlan): number {
  const fw = flatWeight(d, plan.layout.sheetLength);
  if (!fw || plan.strips.some((s) => s.spans)) return 0;
  const asm = assemble(plan, d.alignment);
  const flat = plan.ys.map((y) => fw(y) >= 1);
  let rear = Infinity;
  let plane = Infinity;
  for (const s of asm.strips) {
    s.zBack.forEach((z, j) => {
      rear = Math.min(rear, z);
      if (flat[j]) plane = Math.min(plane, z);
    });
  }
  return isFinite(plane) ? plane - railThickness(d) - rear : 0;
}

/** The cut plan, with the flat rail bands pushed back by `offset` mm. */
function buildPlan(d: Design, offset: number): CutPlan {
  if (d.alignment === 'sheet') return buildSharedPlan(d, undefined, offset);
  // Flat back / front / centred: each strip needs a straight datum edge, so strips can't share
  // cuts. Cut every strip as its own blank. In sheet mode, use as many as fit across the sheet.
  let plan = separateStrips(d, buildSharedPlan(d), offset);
  // Cut-short strips are packed as pieces below, so the full-length blanks need not fit across the sheet.
  const cutShort = plan.strips.some((s) => s.spans);
  if (d.dimMode === 'sheet' && !cutShort) {
    for (let guard = 0; guard < 12 && plan.layout.requiredSheetWidth > plan.layout.sheetWidth + 1e-6 && plan.layout.stripCount > 1; guard++) {
      const n = plan.layout.stripCount;
      const avg = plan.layout.requiredSheetWidth / n;
      const next = Math.min(n - 1, Math.max(1, Math.floor(plan.layout.sheetWidth / avg)));
      plan = separateStrips(d, buildSharedPlan(d, next), offset);
    }
  }
  if (cutShort) {
    // Only the wood the logo needs: drop strips that miss it and pack the pieces tightly.
    const nest = nestPieces(plan, d.kerf, d.dimMode === 'sheet' ? plan.layout.sheetWidth : Infinity);
    plan.nest = nest;
    plan.layout.requiredSheetWidth = nest.width;
    if (d.dimMode === 'finished') plan.layout.sheetWidth = nest.width;
  }
  return plan;
}

/**
 * Re-lay the strips of a shared-cut plan as individual blanks. Each keeps its width profile
 * (so the relief is identical) but is placed with a straight datum edge: the back edge for
 * 'back', the front edge for 'front', or the centreline for 'center'.
 */
function separateStrips(d: Design, base: CutPlan, offset = 0): CutPlan {
  const k = d.kerf;
  // Flat rails: the back is bent back by `offset` over the rails; the datum edge stays straight.
  const fw = flatWeight(d, base.layout.sheetLength, offset);
  const bend = base.ys.map((y) => (fw && offset > 0 ? fw(y) * offset : 0));
  const cuts: Cut[] = [];
  const strips: Strip[] = [];
  const nominalFront: number[] = [];
  let o = k; // left edge of the current blank
  for (const s of base.strips) {
    // Centred strips are assembled on their width's centre line, so they widen both ways.
    const w = s.back.map((b, j) => b - s.front[j] + (d.alignment === 'center' ? 2 : 1) * bend[j]);
    const wm = Math.max(...w);
    let front: number[];
    let back: number[];
    if (d.alignment === 'back') {
      back = w.map(() => o + wm);
      front = w.map((v) => o + wm - v);
    } else if (d.alignment === 'front') {
      front = w.map(() => o);
      back = w.map((v) => o + v);
    } else {
      const c = o + wm / 2;
      front = w.map((v) => c - v / 2);
      back = w.map((v) => c + v / 2);
    }
    strips.push({ index: s.index, front, back, ...(s.spans ? { spans: s.spans } : {}) });
    nominalFront.push(o);
    cuts.push({ x: front.map((x) => x - k / 2), kerf: k });
    cuts.push({ x: back.map((x) => x + k / 2), kerf: k });
    o += wm + 2 * k;
  }
  const required = o - k;
  const layout = { ...base.layout, requiredSheetWidth: required };
  if (d.dimMode === 'finished') layout.sheetWidth = required;
  return { layout, ys: base.ys, cuts, strips, nominalFront };
}

function buildSharedPlan(d: Design, count?: number, offset = 0): CutPlan {
  const layout = { ...resolveLayout(d, count) };
  const n = layout.stripCount;
  const L = layout.sheetLength;
  const M = Math.max(8, Math.round(d.samples));
  const k = d.kerf;
  const p = d.pitch;
  const A = d.amplitude;
  const ys = Array.from({ length: M }, (_, j) => (j / (M - 1)) * L);
  const vs = ys.map((y) => (L > 0 ? y / L : 0));
  const at = patternMapping(layout);
  // Flat rails: 1 where the pattern is flattened to its neutral level, easing to 0.
  const fw = flatWeight(d, L, offset);
  const keep = ys.map((y) => (fw ? 1 - fw(y) : 1));
  // Shared cuts: move both edges of every strip back by `offset` over the rails (cuts sit further along x).
  const bend = keep.map((v) => (1 - v) * offset);

  const cuts: Cut[] = [];
  const strips: Strip[] = [];
  const nominalFront: number[] = [];

  if (d.pattern.kind === 'heightmap' || d.pattern.kind === 'model') {
    // The image is laid on the finished piece (fit / fill / stretch / custom) and read as a
    // relief field in piece mm; each strip samples it at its centre line.
    const W = layout.finishedWidth;
    const t = layout.thickness;
    const step = t + layout.gap;
    const rctx = { swing: 2 * A, minRadius: d.minRadius };
    const model = d.pattern.kind === 'model';
    const hAt = model ? modelHeight(d.pattern, W, L, rctx) : imageHeight(d.pattern, W, L, presetWaves(d.pattern, W, L, t), rctx);
    // Models cut to their silhouette exactly like a logo in Shape mode.
    const cutPat = cutPattern(d.pattern);
    const field = cutPat.image.mode === 'grayscale' || (model && d.pattern.model.mode !== 'shape') ? null : logoField(cutPat, W, L);
    let front = ys.map(() => 0);
    cuts.push({ x: front.slice(), kerf: 0 });
    for (let i = 0; i < n; i++) {
      const xc = i * step + t / 2;
      // The first front is the factory edge, so strip 0 widens to bend its back; the rest follow.
      const back = front.map((f, j) => f + p + A * keep[j] * (2 * hAt(xc, ys[j]) - 1) + (i === 0 ? bend[j] : 0));
      const strip: Strip = { index: i, front, back };
      const kept = field ? stripKeep(cutPat, field, i * step, i * step + t) : null;
      if (kept) strip.spans = stripSpans(kept, ys, 2 * t, k).spans;
      strips.push(strip);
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
    const ctx = {
      n: layout.patternWidth / layout.thickness,
      aspect: L > 0 ? layout.patternWidth / L : 1,
    };
    const disp = (pt: PatternPoint, v: number): number => {
      if (d.pattern.kind === 'keyframes') {
        return keyframeDisplacement(d.pattern.keys, pt.u, v, d.pattern.keySmooth);
      }
      return presetDisplacement(d.pattern.preset, d.pattern.params, pt, v, ctx);
    };
    const straightEnd = n * p + (n - 1) * k;
    for (let i = 0; i <= n; i++) {
      const isEdge = d.straightEdges && (i === 0 || i === n);
      if (isEdge) {
        // The far factory edge stays straight; it moves out by the whole offset so the last strip's back stays on the rail plane.
        const x = i === 0 ? 0 : straightEnd + offset;
        cuts.push({ x: ys.map(() => x), kerf: 0 });
      } else {
        const base = m + i * (p + k) - k / 2;
        const pt = at(i, 0);
        cuts.push({ x: vs.map((v, j) => base + A * keep[j] * disp(pt, v) + bend[j]), kerf: k });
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
    // Bending back over the rails moves the cuts up to `offset` further across the sheet.
    if (offset > 0) {
      layout.requiredSheetWidth += offset;
      if (d.dimMode === 'finished') layout.sheetWidth = Math.max(layout.sheetWidth, layout.requiredSheetWidth);
    }
  }

  return { layout, ys, cuts, strips, nominalFront };
}

/** Pattern-preset waves as a field over the piece, for the image waves 'preset' source. */
export function presetWaves(p: Design['pattern'], W: number, H: number, t: number): WaveFn | undefined {
  if (!p.image.waves.enabled || p.image.waves.source !== 'preset') return undefined;
  const ctx = { n: W / t, aspect: W / Math.max(1, H) };
  return (x, y) => presetDisplacement(p.preset, p.params, { s: x / t, u: x / W }, y / H, ctx);
}

/**
 * Map a position in the assembled piece to pattern coordinates.
 * Cut i forms the front face of strip i, which sits at x = i·(t + gap). The pattern is laid
 * out over `patternWidth` (independent of the gap) and centred on the piece, so gaps
 * show the pattern at each strip's true position instead of stretching it.
 * @param frac 0 = the strip's leading face, 0.5 = its centre.
 */
export function patternMapping(layout: CutPlan['layout']): (i: number, frac: number) => PatternPoint {
  const t = layout.thickness;
  const pitch = t + layout.gap;
  const offset = (layout.finishedWidth - layout.patternWidth) / 2;
  // The taper runs over the whole piece, outer cut to outer cut, even where gaps put u past 0..1.
  const span = layout.stripCount * pitch;
  return (i, frac) => {
    const x = i * pitch + frac * t - offset;
    return { s: x / t, u: layout.patternWidth > 0 ? x / layout.patternWidth : 0, edge: span > 0 ? (i * pitch + frac * t) / span : 0 };
  };
}

/** Strip width at each sample (back − front). */
export function stripWidths(s: Strip): number[] {
  return s.front.map((f, j) => s.back[j] - f);
}
