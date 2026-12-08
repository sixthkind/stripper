import type { Assembly, AssembledStrip } from '../core/assembly';
import { plateBox, type PlateBox } from '../core/backplate';
import { paintAt, sideColours } from '../core/paint';
import { isRocking } from '../core/validate';
import type { CutPlan, Design } from '../core/types';
import type { CoverContent } from './pdfTiled';
import type { Prim, PrimClass, TemplateDrawing } from './template';

const r2 = (v: number) => Math.round(v * 100) / 100;

export interface MountingOptions {
  /** Draw as seen from the back of the board (for drilling screw holes from behind). */
  mirrored: boolean;
  /** Filled strip footprints (screen only). */
  fills: boolean;
}

export interface MountPoint {
  strip: number;
  /** Board coordinates, from the board's bottom-left corner as seen from the FRONT. */
  x: number;
  y: number;
}

/** The board used for mounting: the backplate, or the piece plus a small border if none is set. */
export function mountingBoard(d: Design, asm: Assembly): { box: PlateBox; isPlate: boolean } {
  if (d.backplate.enabled) return { box: plateBox(d.backplate, asm), isPlate: true };
  return { box: plateBox({ ...d.backplate, margin: 20 }, asm), isPlate: false };
}

function footprint(s: AssembledStrip): [number, number] {
  const ys = [...s.yBack, ...s.yFront];
  return [Math.min(...ys), Math.max(...ys)];
}

/** Screws closer than this to a strip end would split it or miss; keep them inboard. */
export const END_INSET = 15;

/**
 * Where each strip should be glued and screwed: its two contact points when resting on its
 * back, otherwise at ¼ and ¾ of its length (where the full back edge touches the board).
 * Points are kept at least END_INSET from the strip's ends: a screw there still pulls an
 * end-corner contact down onto the board.
 */
export function mountPoints(asm: Assembly, box: PlateBox): MountPoint[] {
  const out: MountPoint[] = [];
  for (const s of asm.strips) {
    const cx = (s.x0 + s.x1) / 2 - box.x0;
    let ys: number[];
    if (s.contacts) {
      ys = s.contacts[1] - s.contacts[0] < 1 ? [(s.contacts[0] + s.contacts[1]) / 2] : [...s.contacts];
    } else {
      const [lo, hi] = footprint(s);
      ys = [lo + (hi - lo) * 0.25, lo + (hi - lo) * 0.75];
    }
    const [lo, hi] = footprint(s);
    const inset = Math.min(END_INSET, (hi - lo) / 4);
    for (const y of ys) out.push({ strip: s.index, x: cx, y: Math.min(hi - inset, Math.max(lo + inset, y)) - box.y0 });
  }
  return out;
}

/**
 * A 1:1 template for the mounting board: board outline, each strip's footprint, glue + screw
 * crosshairs at the contact points, shim heights for strips that rock, and the gap width.
 * Tape it to the board front to place strips, or print the mirrored version and tape it to
 * the back to drill screw holes from behind.
 */
export function buildMountingTemplate(
  d: Design,
  plan: CutPlan,
  asm: Assembly,
  opts: MountingOptions,
): TemplateDrawing {
  const prims: Prim[] = [];
  const { box, isPlate } = mountingBoard(d, asm);
  const W = box.x1 - box.x0;
  const H = box.y1 - box.y0;
  const t = plan.layout.thickness;
  const n = asm.strips.length;
  const unit = d.units === 'in' ? 25.4 : 1;
  const f = (mm: number) => (mm / unit).toFixed(d.units === 'in' ? 3 : 1);
  const painted = d.paint.mode !== 'natural';

  // Board → drawing: x from the left edge (mirrored: from the right), y down from the top edge.
  const X = (x: number) => r2(opts.mirrored ? box.x1 - x : x - box.x0);
  const Y = (y: number) => r2(box.y1 - y);
  const text = (x: number, y: number, size: number, s: string, anchor: 'start' | 'middle' | 'end' = 'start', cls: 'note' | 'label' = 'note') =>
    prims.push({ k: 'text', cls, x: r2(x), y: r2(y), size, text: s, anchor });
  const line = (pts: [number, number][], cls: PrimClass = 'mark') => prims.push({ k: 'poly', cls, pts });
  const rect = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [
    [X(x0), Y(y0)],
    [X(x1), Y(y0)],
    [X(x1), Y(y1)],
    [X(x0), Y(y1)],
  ];

  // Heading above the board.
  text(0, -9, 5.5, opts.mirrored ? 'BACK OF BOARD: drill through at each crosshair' : 'FRONT OF BOARD: strips go here', 'start', 'label');
  text(W, -9, 3.5, 'TOP', 'end');

  // Board outline.
  prims.push({ k: 'poly', cls: 'sheet', closed: true, pts: [[0, 0], [r2(W), 0], [r2(W), r2(H)], [0, r2(H)]] });

  // Strip footprints.
  const label = Math.max(2, Math.min(4, t * 0.3));
  const r = Math.max(1.5, Math.min(4, t * 0.3));
  for (const s of asm.strips) {
    const [lo, hi] = footprint(s);
    const pts = rect(s.x0, lo, s.x1, hi);
    if (opts.fills) {
      const sides = d.paint.target === 'sides' ? sideColours(d.paint) : null;
      const fill = painted ? (sides ? sides[0] : paintAt(d.paint, s.index, n, 0.5)) ?? undefined : undefined;
      prims.push({ k: 'poly', cls: 'strip', closed: true, pts, strip: s.index, fill });
    }
    prims.push({ k: 'poly', cls: 'mark', closed: true, pts });
    const cx = (X(s.x0) + X(s.x1)) / 2;
    // Numbers just outside each end of the footprint.
    text(cx, Y(hi) - 1.5, label, String(s.index + 1), 'middle', 'label');
    text(cx, Y(lo) + label + 1.5, label, String(s.index + 1), 'middle', 'label');

    // Shim heights for strips that would rock, beyond the numbers.
    if (isRocking(s, asm)) {
      const last = s.zBack.length - 1;
      text(cx, Y(lo) + label + 5.5, 2.6, `shim ${f(s.zBack[0])}`, 'middle');
      text(cx, Y(hi) - label - 3, 2.6, `shim ${f(s.zBack[last])}`, 'middle');
    }
  }

  // Glue + screw crosshairs.
  for (const p of mountPoints(asm, box)) {
    const cx = X(p.x + box.x0);
    const cy = Y(p.y + box.y0);
    line([[r2(cx - r * 1.6), cy], [r2(cx + r * 1.6), cy]], 'cut');
    line([[cx, r2(cy - r * 1.6)], [cx, r2(cy + r * 1.6)]], 'cut');
    const circle: [number, number][] = [];
    for (let k = 0; k < 20; k++) {
      const a = (k / 20) * Math.PI * 2;
      circle.push([r2(cx + Math.cos(a) * r), r2(cy + Math.sin(a) * r)]);
    }
    prims.push({ k: 'poly', cls: 'cut', closed: true, pts: circle });
  }

  // Gap gauge between the first two strips.
  const g = plan.layout.gap;
  if (g > 0 && n > 1) {
    const a = asm.strips[0];
    const b = asm.strips[1];
    const yy = Y(footprint(a)[0]) + label + 10.5;
    const xa = X(a.x1);
    const xb = X(b.x0);
    line([[xa, yy - 2], [xa, yy + 2]]);
    line([[xb, yy - 2], [xb, yy + 2]]);
    line([[xa, yy], [xb, yy]]);
    text(Math.max(xa, xb) + 2, yy + 1.2, 3, `gap ${f(g)} ${d.units}`);
  }

  // Notes under the board.
  let y = H + 8;
  const noteWidth = Math.max(W, 200);
  const note = (s: string, size = 3.8) => {
    // Wrap to the drawing width (≈0.5 em per character for Helvetica).
    const maxChars = Math.max(30, Math.floor(noteWidth / (size * 0.5)));
    const words = s.split(' ');
    let cur = '';
    for (const w of words) {
      if (cur && (cur + ' ' + w).length > maxChars) {
        text(0, y, size, cur);
        y += size + 1.2;
        cur = w;
      } else cur = cur ? cur + ' ' + w : w;
    }
    if (cur) text(0, y, size, cur);
    y += size + 2;
  };
  note(
    `Board ${f(W)} × ${f(H)}${isPlate ? ` × ${f(d.backplate.thickness)}` : ''} ${d.units}` +
      (isPlate ? '' : ' (no backplate set: outline shows the piece plus a 20 mm border)') +
      `. ${n} strips. Red crosshairs: glue + screw points.`,
    4.2,
  );
  if (opts.mirrored) {
    note('Tape this to the BACK of the board (TOP to the top). Drill + countersink a clearance hole at each crosshair, then screw into the strip’s back edge (pilot ~2 mm).');
  } else {
    note('Tape this to the FRONT of the board. Mark each footprint and crosshair, then remove. Keep paint/finish off the crosshair spots (glue needs bare wood).');
  }
  note(`Fix strips in number order with ${d.mounting.spacers ? 'spacer bars' : 'spacer blocks'} in the gaps. PVA (or thickened epoxy to fill small gaps under the curve) at each crosshair, screw from behind as the clamp.`);
  if (asm.strips.some((s) => isRocking(s, asm))) note('“shim” values: glue a block of that height under the strip end so it can’t rock.');

  // 50 mm scale check.
  y += 3;
  line([[0, y], [50, y]]);
  line([[0, y - 1.5], [0, y + 1.5]]);
  line([[50, y - 1.5], [50, y + 1.5]]);
  text(52, y + 1.3, 3.5, '50 mm');

  return {
    prims,
    width: W,
    height: H,
    view: { x: -8, y: -15, w: Math.max(W, 200) + 16, h: y + 6 + 15 },
  };
}

/** Cover page for the mounting PDF: method and a table of point positions measured on the board. */
export function mountingCover(d: Design, asm: Assembly, mirrored: boolean): CoverContent {
  const { box, isPlate } = mountingBoard(d, asm);
  const unit = d.units === 'in' ? 25.4 : 1;
  const f = (mm: number) => (mm / unit).toFixed(d.units === 'in' ? 3 : 1);
  const W = box.x1 - box.x0;
  const pts = mountPoints(asm, box);
  const byStrip = new Map<number, MountPoint[]>();
  for (const p of pts) byStrip.set(p.strip, [...(byStrip.get(p.strip) ?? []), p]);
  const rows = asm.strips.map((s) => {
    const ps = byStrip.get(s.index) ?? [];
    const x = ps[0] ? (mirrored ? W - ps[0].x : ps[0].x) : 0;
    const row = [String(s.index + 1), f(x), ps[0] ? f(ps[0].y) : '–', ps[1] ? f(ps[1].y) : '–'];
    row.push(isRocking(s, asm) ? `${f(s.zBack[0])}/${f(s.zBack[s.zBack.length - 1])}` : '');
    return row;
  });
  return {
    testSquare: 50,
    map: true,
    lines: [
      mirrored
        ? 'Mirrored: these pages show the BACK of the board. Tape them to the back (TOP to the top) and drill + countersink at each crosshair.'
        : 'These pages show the FRONT of the board. Tape them on, mark each strip footprint and crosshair, then remove.',
      `Method: work in number order with ${d.mounting.spacers ? 'spacer bars' : 'spacer blocks'} in the gaps. Glue (PVA on bare wood, or thickened epoxy to fill small gaps under the curve) at each crosshair, and drive a short screw from behind into the strip’s back edge (pilot ~2 mm). The screw is the clamp while the glue cures.`,
      isPlate ? '' : 'No backplate is set in the design, so the board outline is the piece plus a 20 mm border.',
    ].filter(Boolean),
    table: {
      title: `Glue + screw points, measured on the board from its ${mirrored ? 'bottom-right' : 'bottom-left'} corner (${d.units})`,
      headers: ['Strip', 'Across', 'Up (A)', 'Up (B)', 'Shim b/t'],
      rows,
    },
  };
}
