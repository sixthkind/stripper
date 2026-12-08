import type { Assembly } from '../core/assembly';
import type { CutPlan, Design } from '../core/types';
import { paintAt, sideColours } from '../core/paint';
import type { Prim, PrimClass, TemplateDrawing } from './template';
import type { CoverContent } from './pdfTiled';

const r2 = (v: number) => Math.round(v * 100) / 100;

const ALIGN_LABEL: Record<Design['alignment'], string> = {
  back: 'flat back',
  front: 'flat front',
  center: 'centred',
  sheet: 'follow cut pattern',
};

export interface EndOffsets {
  /** Distance from the datum (straight edge behind the piece) to the strip's back corner. */
  back: number;
  /** Distance from the datum to the strip's front corner. */
  front: number;
}

/**
 * Per-strip end positions measured from one shared datum: a straight line just behind the
 * rear-most point of the whole piece. Index 0 = bottom end, 1 = top end.
 */
export function endOffsets(asm: Assembly): { datum: number; ends: [EndOffsets, EndOffsets][] } {
  const datum = asm.bounds.min[2];
  const last = asm.ys.length - 1;
  const ends = asm.strips.map((s) => {
    const at = (j: number): EndOffsets => ({ back: s.zBack[j] - datum, front: s.zFront[j] - datum });
    return [at(0), at(last)] as [EndOffsets, EndOffsets];
  });
  return { datum, ends };
}

/** Text and offset table for the guide PDF's cover page. */
export function guideCover(d: Design, plan: CutPlan, asm: Assembly): CoverContent {
  const unit = d.units === 'in' ? 25.4 : 1;
  const f = (mm: number) => (mm / unit).toFixed(d.units === 'in' ? 3 : 1);
  const t = plan.layout.thickness;
  const { ends } = endOffsets(asm);
  const resting = asm.strips.some((s) => s.contacts);
  const maxTilt = Math.max(0, ...asm.strips.map((s) => Math.abs(s.tilt ?? 0))) * (180 / Math.PI);
  return {
    testSquare: 50,
    map: true,
    lines: [
      `Depth alignment: ${ALIGN_LABEL[d.alignment]}. ${asm.strips.length} strips × ${f(t)} ${d.units}${plan.layout.gap > 0 ? ` with ${f(plan.layout.gap)} ${d.units} gaps` : ''}.`,
      'The outlines show the true size of each strip\u2019s end seen from above, with the FRONT towards you.',
      'BOTTOM END: tape it to the bench and stand each strip on its outline while gluing. TOP END: check from above, or fix it to a board on top as a second guide.',
      resting
        ? 'Strips rest on their backs: the heavy line is the mounting board. Each strip touches it at two contact points (table: distance along the strip from its bottom end), with its weight balanced between them. Glue or fix it there. Strips are tilted up to ' +
          maxTilt.toFixed(1) +
          '\u00b0 to sit this way. Bottom/Top give how far each end\u2019s back corner sits off the board.'
        : 'Or butt a straight edge against the heavy line and measure to each strip\u2019s back corner using the table below.',
    ],
    table: {
      title: resting
        ? `Back-corner height off the board at each end, and contact points along each strip (${d.units})`
        : `Distance from the straight edge to each strip's back corner (${d.units})`,
      headers: resting ? ['Strip', 'Bottom', 'Top', 'Contact A', 'Contact B'] : ['Strip', 'Bottom', 'Top'],
      rows: ends.map(([b, tp], i) => {
        const row = [String(i + 1), f(b.back), f(tp.back)];
        const s = asm.strips[i];
        if (resting && s.contactsAlong) {
          // Measured along the strip from its bottom end, so they can be marked before mounting.
          row.push(f(s.contactsAlong[0]), f(s.contactsAlong[1]));
        }
        return row;
      }),
    },
  };
}

/**
 * A 1:1 glue-up guide: true-size outlines of every strip's bottom and top end in assembly
 * order, a straight-edge datum, a depth ruler and a table of offsets. Stand the strips on
 * the bottom outline (or measure from the straight edge) to get the depth alignment right.
 */
export function buildAlignmentGuide(
  d: Design,
  plan: CutPlan,
  asm: Assembly,
  opts: { fills: boolean; /** Outlines only: no title, notes or table (they go on the PDF cover). */ compact?: boolean },
): TemplateDrawing {
  const prims: Prim[] = [];
  const W = plan.layout.finishedWidth;
  const t = plan.layout.thickness;
  const n = asm.strips.length;
  const depth = Math.max(1, asm.bounds.max[2] - asm.bounds.min[2]);
  const { ends } = endOffsets(asm);
  const unit = d.units === 'in' ? 25.4 : 1;
  const f = (mm: number) => (mm / unit).toFixed(d.units === 'in' ? 3 : 1);
  const painted = d.paint.mode !== 'natural';

  const text = (x: number, y: number, size: number, s: string, anchor: 'start' | 'middle' | 'end' = 'start', cls: 'note' | 'label' = 'note') =>
    prims.push({ k: 'text', cls, x: r2(x), y: r2(y), size, text: s, anchor });
  const line = (pts: [number, number][], cls: PrimClass = 'mark') =>
    prims.push({ k: 'poly', cls, pts: pts.map(([x, y]) => [r2(x), r2(y)] as [number, number]) });

  let y = 0;
  if (!opts.compact) {
  text(0, y, 7, `Strip alignment guide (${ALIGN_LABEL[d.alignment]})`, 'start', 'label');
  y += 8;
  text(0, y, 4, `${n} strips × ${f(t)} ${d.units}${plan.layout.gap > 0 ? `, ${f(plan.layout.gap)} ${d.units} gaps` : ''}. Print at 100% and check the 50 mm bar. Outlines show the true size of each strip's end as seen from above, with the FRONT towards you.`);
  y += 5.5;
  text(0, y, 4, 'Bottom end: tape to the bench and stand each strip on its outline while gluing. Or butt a straight edge on the heavy line and measure to each strip’s back corner using the table.');
  y += 5.5;
  text(0, y, 4, 'Top end: use it to check from above, or fix it to a board laid on top as a second guide.');

  // 50 mm scale check.
  y += 6;
  line([[0, y], [50, y]]);
  line([[0, y - 1.5], [0, y + 1.5]]);
  line([[50, y - 1.5], [50, y + 1.5]]);
  text(52, y + 1.4, 4, '50 mm');
  } else {
    y = -8; // first datum line lands at y = 0
  }

  const sections: { y: number; h: number }[] = [];
  const footprint = (endIdx: 0 | 1, title: string) => {
    let top: number; // datum line
    if (opts.compact) {
      // Tight band: title sits on the datum line so each band is only ~depth + 12 mm tall.
      top = y + 8;
      text(0, top - 1.5, 4.5, title, 'start', 'label');
    } else {
      y += 14;
      text(0, y, 5.5, title, 'start', 'label');
      y += 4;
      text(-3, y + 4, 3.5, 'BACK', 'end');
      top = y + 6;
    }
    const yOf = (off: number) => top + off;

    // Straight-edge datum (heavy line) with a small overhang either side.
    line([[-12, top], [W + 12, top]], 'sheet');
    text(W + 12, top - 1.5, 3.5, 'straight edge', 'end');

    // Depth ruler on the left: 1 mm ticks, longer every 5/10 mm.
    const rx = -6;
    line([[rx, top], [rx, yOf(depth)]]);
    for (let mm = 0; mm <= depth + 1e-6; mm += 1) {
      const len = mm % 10 === 0 ? 3 : mm % 5 === 0 ? 2 : 1;
      line([[rx - len, yOf(mm)], [rx, yOf(mm)]]);
      if (mm % 10 === 0 && mm > 0) text(rx - 3.5, yOf(mm) + 1.2, 3, String(mm), 'end');
    }

    // Strip end outlines.
    asm.strips.forEach((s, i) => {
      const e = ends[i][endIdx];
      const y0 = yOf(e.back);
      const y1 = yOf(e.front);
      const rect: [number, number][] = [
        [s.x0, y0],
        [s.x1, y0],
        [s.x1, y1],
        [s.x0, y1],
      ];
      if (opts.fills) {
        const v = endIdx === 0 ? 0 : 1;
        const sides = d.paint.target === 'sides' ? sideColours(d.paint) : null;
        const fill = painted ? (sides ? sides[0] : paintAt(d.paint, i, n, v)) ?? undefined : undefined;
        prims.push({ k: 'poly', cls: 'strip', closed: true, pts: rect.map(([x, yy]) => [r2(x), r2(yy)] as [number, number]), strip: i, fill });
      }
      prims.push({ k: 'poly', cls: 'cut', closed: true, pts: rect.map(([x, yy]) => [r2(x), r2(yy)] as [number, number]) });
      // Thin tick from the datum down to the back corner makes offsets easy to read.
      line([[(s.x0 + s.x1) / 2, top], [(s.x0 + s.x1) / 2, y0]], 'reg');
      const size = Math.max(2, Math.min(4.5, t * 0.32));
      const cy = (y0 + y1) / 2;
      text((s.x0 + s.x1) / 2, cy + size * 0.35, size, String(i + 1), 'middle', 'label');
    });
    y = yOf(depth) + (opts.compact ? 4 : 5);
    text(W / 2, y, 3.5, 'FRONT (towards you)', 'middle');
    sections.push({ y: top - 6, h: y + 2 - (top - 6) });
  };

  footprint(0, 'BOTTOM END: stand strips here');
  footprint(1, 'TOP END: check from above');

  if (opts.compact) {
    return {
      prims,
      width: W,
      height: depth,
      view: { x: -22, y: -8, w: W + 12 + 22 + 4, h: y + 2 + 8 },
      sections,
    };
  }

  // Offset table.
  y += 12;
  text(0, y, 5, `Distance from the straight edge to the back corner of each strip (${d.units})`, 'start', 'label');
  y += 7;
  const rows = 20;
  const colW = 50;
  const cols = Math.ceil(n / rows);
  for (let c = 0; c < cols; c++) {
    const x = c * colW;
    text(x, y, 3.5, 'Strip', 'start');
    text(x + 22, y, 3.5, 'Bottom', 'end');
    text(x + 40, y, 3.5, 'Top', 'end');
    for (let r = 0; r < rows; r++) {
      const i = c * rows + r;
      if (i >= n) break;
      const yy = y + 5 + r * 4.5;
      text(x, yy, 3.5, String(i + 1));
      text(x + 22, yy, 3.5, f(ends[i][0].back), 'end');
      text(x + 40, yy, 3.5, f(ends[i][1].back), 'end');
    }
  }
  const bottom = y + 5 + Math.min(rows, n) * 4.5;
  const width = Math.max(W + 12, cols * colW, 200);

  return {
    prims,
    width: W,
    height: depth,
    view: { x: -22, y: -10, w: width + 22 + 8, h: bottom + 10 + 8 },
  };
}
