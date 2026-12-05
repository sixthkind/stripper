import type { CutPlan, Design } from './types';
import type { AssembledStrip, Assembly } from './assembly';
import { blockCount } from './weave';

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
  if (d.weave.enabled) {
    const n = blockCount(d.weave, plan.ys.length);
    const blockLen = layout.sheetLength / n;
    if (blockLen < 20) {
      push({
        severity: 'warning',
        message: `Basketweave blocks are only ${fmt(blockLen)} mm long, which is small to cut and glue safely. Use fewer blocks.`,
      });
    }
    if (n > 1 && d.kerf > 0) {
      push({
        severity: 'info',
        message: `The ${n - 1} crosscuts remove ${((n - 1) * d.kerf).toFixed(1)} mm in total, so the finished piece is that much shorter than shown.`,
      });
    }
    if (d.alignment === 'sheet' && d.restOnBack) {
      push({ severity: 'info', message: 'Rest on back is off while basketweave is on.' });
    }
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
  if (d.alignment !== 'sheet' || !d.restOnBack || d.weave.enabled) return issues;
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
