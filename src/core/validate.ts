import { autoRamp, logoField, usesSpans } from './patterns/logo';
import { cutPattern, modelSmoothing } from './patterns/model';
import type { CutPlan, Design } from './types';
import { restsOnBack } from './flatRails';
import type { AssembledStrip, Assembly } from './assembly';

export type Severity = 'error' | 'warning' | 'info';

export interface Issue {
  severity: Severity;
  message: string;
  /** Strip (or cut) index the issue refers to, if any. */
  strip?: number;
  /** y range affected, mm. */
  yRange?: [number, number];
}

const MAX_ISSUES = 40;

/** Group consecutive flagged sample indices into [start, end] y ranges. */
function ranges(flags: boolean[], ys: number[]): [number, number][] {
  const out: [number, number][] = [];
  let start = -1;
  for (let j = 0; j <= flags.length; j++) {
    if (j < flags.length && flags[j]) {
      if (start < 0) start = j;
    } else if (start >= 0) {
      out.push([ys[start], ys[j - 1]]);
      start = -1;
    }
  }
  return out;
}

const fmt = (v: number) => v.toFixed(0);

/** Radius of curvature of a cut x(y) at each sample (Infinity where straight). */
export function curvatureRadii(x: number[], ys: number[]): number[] {
  const r: number[] = new Array(x.length).fill(Infinity);
  for (let j = 1; j < x.length - 1; j++) {
    const h1 = ys[j] - ys[j - 1];
    const h2 = ys[j + 1] - ys[j];
    if (h1 <= 0 || h2 <= 0) continue;
    const d1 = (x[j + 1] - x[j - 1]) / (h1 + h2);
    const d2 = (2 * ((x[j + 1] - x[j]) / h2 - (x[j] - x[j - 1]) / h1)) / (h1 + h2);
    if (Math.abs(d2) < 1e-12) continue;
    r[j] = Math.pow(1 + d1 * d1, 1.5) / Math.abs(d2);
  }
  return r;
}

export function validate(d: Design, plan: CutPlan): Issue[] {
  const issues: Issue[] = [];
  const { ys, strips, cuts, layout } = plan;
  const push = (i: Issue) => {
    if (issues.length < MAX_ISSUES) issues.push(i);
  };

  // Image problems come first: they decide whether the piece can be held together at all.
  validateImage(d, plan).forEach(push);

  // Strip widths.
  for (const s of strips) {
    const w = s.front.map((f, j) => s.back[j] - f);
    for (const [a, b] of ranges(w.map((v) => v <= 0), ys)) {
      push({
        severity: 'error',
        strip: s.index,
        yRange: [a, b],
        message: `Strip ${s.index + 1}: cuts cross (zero width) at y ${fmt(a)}–${fmt(b)} mm. Reduce amplitude or increase pitch.`,
      });
    }
    for (const [a, b] of ranges(w.map((v) => v > 0 && v < d.minStripWidth), ys)) {
      const minW = Math.min(...w.filter((v) => v > 0));
      push({
        severity: 'warning',
        strip: s.index,
        yRange: [a, b],
        message: `Strip ${s.index + 1}: narrower than ${d.minStripWidth} mm (min ${minW.toFixed(1)} mm) at y ${fmt(a)}–${fmt(b)} mm.`,
      });
    }
  }

  // Cut curvature.
  cuts.forEach((c, i) => {
    if (c.kerf === 0) return; // factory edge
    const r = curvatureRadii(c.x, ys);
    for (const [a, b] of ranges(r.map((v) => v < d.minRadius), ys)) {
      push({
        severity: 'warning',
        strip: i,
        yRange: [a, b],
        message: `Cut ${i}: bends tighter than ${d.minRadius} mm radius at y ${fmt(a)}–${fmt(b)} mm.`,
      });
    }
  });

  // Sheet size.
  if (d.dimMode === 'sheet' && layout.requiredSheetWidth > layout.sheetWidth + 1e-6) {
    push({
      severity: 'error',
      message: `Design needs a ${fmt(layout.requiredSheetWidth)} mm wide sheet but the sheet is ${fmt(layout.sheetWidth)} mm.`,
    });
  }
  if (d.pitch <= 0 || d.sheet.thickness <= 0) {
    push({ severity: 'error', message: 'Pitch and thickness must be positive.' });
  }
  if (d.dimMode === 'finished') {
    const diff = layout.finishedWidth - d.finished.width;
    if (Math.abs(diff) > 0.5) {
      push({
        severity: 'info',
        message: `Finished width rounded to ${layout.stripCount} strips × ${d.sheet.thickness} mm = ${layout.finishedWidth.toFixed(1)} mm.`,
      });
    }
  }
  return issues;
}

/** Minimum contact-point spacing before a resting strip counts as rocking. */
export function minContactSpan(asm: Assembly): number {
  const L = asm.ys[asm.ys.length - 1] - asm.ys[0];
  return Math.max(30, 0.25 * L);
}

/**
 * A strip resting on its back rocks when its two contact points are close together
 * (it balances on a single bump). Returns false for strips that aren't resting.
 */
export function isRocking(s: AssembledStrip, asm: Assembly): boolean {
  if (!s.contactsAlong) return false;
  return s.contactsAlong[1] - s.contactsAlong[0] < minContactSpan(asm);
}

/**
 * Checks on the assembled piece. With "rest on back", a strip whose two contact points are
 * close together balances on a single bump and will rock on a flat board.
 */
export function validateAssembly(d: Design, asm: Assembly): Issue[] {
  const issues: Issue[] = [];
  if (!restsOnBack(d)) return issues;
  for (const s of asm.strips) {
    if (!s.contactsAlong || !isRocking(s, asm)) continue;
    const [a, b] = s.contactsAlong;
    const last = s.zBack.length - 1;
    issues.push({
      severity: 'warning',
      strip: s.index,
      yRange: [a, b],
      message:
        `Strip ${s.index + 1} balances on one bump (contacts ${a.toFixed(0)}–${b.toFixed(0)} mm, only ${(b - a).toFixed(0)} mm apart), so it will rock on a flat board. ` +
        `Shim its ends (bottom ${s.zBack[0].toFixed(1)} mm, top ${s.zBack[last].toFixed(1)} mm off the board) or fix it at the contact.`,
    });
    if (issues.length >= MAX_ISSUES) break;
  }
  return issues;
}

/** Checks for logo images: how the cut pieces are held, and settings the saw can't follow. */
export function validateImage(d: Design, plan: CutPlan): Issue[] {
  const model = d.pattern.kind === 'model';
  // A model is checked through its silhouette, read as a logo.
  const p = cutPattern(d.pattern);
  if (p.kind !== 'heightmap' || p.image.mode === 'grayscale') return [];
  const im = p.image;
  const out: Issue[] = [];
  const { layout } = plan;
  const field = logoField(p, layout.finishedWidth, layout.sheetLength);
  const spans = usesSpans(p);
  const through = im.mode === 'outline' && im.outline.style === 'through';

  if (model) {
    if (!d.pattern.depthmap) out.push({ severity: 'info', message: 'No 3D model loaded yet: showing a demo torus. Load an STL, OBJ, PLY or glTF file.' });
    if (field.components === 0) out.push({ severity: 'warning', message: 'The model is off the piece. Check its placement.' });
  } else {
    if (!p.heightmap) out.push({ severity: 'info', message: 'No image loaded yet: showing a demo dome. Load a high-contrast logo.' });
    if (field.components === 0) out.push({ severity: 'warning', message: 'No logo found in the image. Adjust the threshold, or use Invert if the logo is the light part.' });
  }

  if (spans || through) {
    const pieces = plan.strips.reduce((n, s) => n + (s.spans ? s.spans.length : 1), 0);
    const nest = plan.nest;
    out.push({
      severity: 'info',
      message: nest
        ? `${pieces} pieces from ${plan.strips.filter((s) => s.spans?.length).length} of ${plan.strips.length} strips, packed into ${nest.width.toFixed(0)} × ${nest.length.toFixed(0)} mm of sheet${im.edge === 'trim' ? ' (trimmed to the outline after gluing)' : ''}.`
        : `${pieces} separate strip pieces to cut${im.edge === 'trim' ? ' (trimmed to the outline after gluing)' : ' (each cut square at its ends)'}.`,
    });
    if (nest?.overflow.length) {
      out.push({ severity: 'error', message: `${nest.overflow.length} piece${nest.overflow.length > 1 ? 's do' : ' does'} not fit on the ${plan.layout.sheetWidth.toFixed(0)} × ${plan.layout.sheetLength.toFixed(0)} mm sheet. Use a bigger sheet or a smaller logo.` });
    }
    if (!nest && spans) {
      out.push({ severity: 'info', message: 'Pieces share cuts under "Follow cut pattern", so the whole sheet is used. Choose Flat back (or front / centred) to cut and pack only the pieces you need.' });
    }
    if ((through || field.components > 1) && !d.backplate.enabled) {
      out.push({
        severity: 'error',
        message: through
          ? 'A through-gap outline leaves the logo as a loose island: turn on the backplate (Mounts) to hold it, or use a groove outline.'
          : `The ${model ? 'model silhouette' : 'logo'} has ${field.components} separate parts, so the cut strips fall into separate pieces: turn on the backplate (Mounts) to hold them.`,
      });
    }
    if (through && im.edge === 'stepped' && im.outline.gap < d.kerf) {
      out.push({ severity: 'error', message: `Outline gap ${im.outline.gap} mm is narrower than the saw kerf (${d.kerf} mm).` });
    }
    const m = d.mounting;
    if (m.spacers || m.rails.enabled || m.supports.enabled) {
      out.push({ severity: 'warning', message: 'Spacer bars, rails and supports assume full-length strips and are left out for shape / outline cuts. Mount the pieces on a backplate.' });
    }
  }
  if ((im.mode === 'shape' || through) && im.edge === 'trim') {
    out.push({ severity: 'info', message: `Trim edge: glue up on the Outline sheet, then trace and cut it. The relief is up to ${(d.pitch + d.amplitude).toFixed(0)} mm deep, so check your saw's cutting depth.` });
  }
  const need = autoRamp({ swing: 2 * d.amplitude, minRadius: d.minRadius });
  if (model) {
    const auto = modelSmoothing({ smooth: 0 }, { swing: 2 * d.amplitude, minRadius: d.minRadius });
    const sm = d.pattern.model.smooth;
    if (sm > 0 && sm < auto * 0.8) {
      out.push({ severity: 'warning', message: `Smoothing ${sm} mm keeps detail your saw can't follow (about ${Math.ceil(auto)} mm for a ${d.minRadius} mm radius). Raise it, or switch back to automatic.` });
    }
  } else if (im.ramp > 0 && im.ramp < need * 0.8) {
    out.push({ severity: 'warning', message: `Rise width ${im.ramp} mm is steeper than your saw can follow (about ${need} mm for a ${d.minRadius} mm radius). Widen it, or switch back to automatic.` });
  }
  return out;
}
