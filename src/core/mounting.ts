import type { Assembly } from './assembly';
import type { Design, SupportStock } from './types';
import { packBlanks, type BlankPlacement } from './grid';
import type { Issue } from './validate';
import { customRails, flatRailYs, flatRails, railThickness } from './flatRails';

export interface PartBox {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
}

/** A rail: its box plus the x range of every strip slot (the slots run through the full z depth; none on flat rails). */
export interface RailBox extends PartBox {
  slots: [number, number][];
}

/**
 * Where a flat rail meets the strip backs: `plane` is the rail's glue face (the rearmost strip
 * back over the rail), `spread` how far the strip backs over it differ (0 = all flat on one
 * plane) and `behind` how far any strip back reaches behind that face elsewhere.
 */
export interface FlatRailFit {
  y0: number;
  y1: number;
  plane: number;
  spread: number;
  behind: number;
}

/** One groove in a support, in support-local coordinates (s from the support's left end, z up from its back edge). */
export interface Groove {
  strip: number;
  /** Left and right walls along s. */
  l: number;
  r: number;
  /** Floor height: where the strip's back rests. */
  floor: number;
  /** Tooth height above the floor on the lower side: how far the strip sits in the groove. */
  depth: number;
}

/**
 * A profiled support: a cross piece on edge across all strips at height y. Its back edge is
 * straight (it mounts flat); its front edge follows the strip backs, with a groove per strip.
 */
export interface Support {
  key: number;
  /** Thickness along the strips (the stock's thickness), mm. */
  thickness: number;
  /** Solid wood below the deepest groove floor, mm. */
  web: number;
  /** Centre line of the support across the piece (assembly y). */
  y: number;
  /** Assembly x of the left end and z of the straight back edge. */
  x0: number;
  zBack: number;
  length: number;
  /** Tallest point of the outline above the back edge: the blank height. */
  height: number;
  /** Closed outline: s along x from the left end, z up from the back edge. */
  outline: [number, number][];
  grooves: Groove[];
}

/** Narrowest bar that can be ripped and handled. */
export const MIN_BAR = 3;
/** Shortest spacer bar segment worth cutting, mm. */
const MIN_BAR_LENGTH = 20;
/** Teeth stop this far behind the strip fronts so they never show. */
const TOOTH_HIDE = 2;
/** A groove shallower than this barely holds a strip sideways, mm. */
export const MIN_GROOVE = 3;
/** Thinnest solid wood worth leaving below the deepest groove, mm. */
export const MIN_WEB = 6;

export interface StockInfo {
  kind: SupportStock;
  /** Support thickness along the strips, mm. */
  thickness: number;
  /** Area the supports are nested on: width along a support, height across. A plank is one shelf. */
  sheet: { width: number; height: number };
  /** Short description for notes and messages (ASCII). */
  name: string;
}

/** What the supports are cut from. A separate sheet is turned so its long side runs along the supports. */
export function supportStock(d: Design): StockInfo {
  const s = d.mounting.supports;
  const mm = (v: number) => v.toFixed(0);
  if (s.stock === 'board') {
    const b = s.board;
    return {
      kind: 'board',
      thickness: b.thickness,
      sheet: { width: Math.max(b.width, b.length), height: Math.min(b.width, b.length) },
      name: `a separate ${mm(b.width)} x ${mm(b.length)} x ${mm(b.thickness)} mm sheet`,
    };
  }
  if (s.stock === 'plank') {
    const p = s.plank;
    return {
      kind: 'plank',
      thickness: p.thickness,
      sheet: { width: p.length, height: p.width },
      name: `a ${mm(p.thickness)} x ${mm(p.width)} mm plank, ${mm(p.length)} mm long`,
    };
  }
  return { kind: 'sheet', thickness: d.sheet.thickness, sheet: { width: d.sheet.width, height: d.sheet.length }, name: 'the strips\' sheet' };
}

/**
 * How the strips are held. 'screw': glued and screwed straight onto a board from behind (the
 * board template with drill points). 'rails' / 'supports': the strips sit in slotted rails or
 * profiled supports, which are fixed instead, so no drill points are needed. Spacer bars are
 * separate and go with any method.
 */
export type MountingMethod = 'screw' | 'rails' | 'supports';

export function mountingMethod(m: Design['mounting']): MountingMethod {
  return m.supports.enabled ? 'supports' : m.rails.enabled ? 'rails' : 'screw';
}

/** The mounting patch that selects `method` (rails and supports are exclusive). */
export function withMountingMethod(m: Design['mounting'], method: MountingMethod): Design['mounting'] {
  return {
    ...m,
    rails: { ...m.rails, enabled: method === 'rails' },
    supports: { ...m.supports, enabled: method === 'supports' },
  };
}

/** Which mounting drawings apply: the board's drill template and/or the parts cutting sheet. */
export function mountingSheets(d: Design): { board: boolean; parts: boolean } {
  const m = d.mounting;
  return { board: mountingMethod(m) === 'screw', parts: m.spacers || m.rails.enabled || m.supports.enabled };
}

/** Height of the back band (bars and rails), mm. */
export function bandHeight(d: Design): number {
  return Math.max(1, Math.round(d.mounting.layers)) * d.sheet.thickness;
}

/** Shape / outline images cut strips into pieces, so full-length bars, rails and supports don't apply. */
export const hasSpans = (asm: Assembly) => asm.strips.some((s) => s.spans);

/** Rear-most point of the strips: the plane the back band sits on. */
const plane = (asm: Assembly) => asm.bounds.min[2];

/** Shallowest relief over the piece: how tall the back band may be before it shows from the front. */
export function reliefFloor(asm: Assembly): number {
  let m = Infinity;
  for (const s of asm.strips) for (const z of s.zFront) m = Math.min(m, z);
  return isFinite(m) ? m - plane(asm) : 0;
}

/** Min of a sampled curve z(y) over [a, b], including the interpolated values at a and b. */
function minOver(ys: number[], zs: number[], a: number, b: number): number {
  let m = Infinity;
  const at = (y: number) => {
    for (let j = 1; j < ys.length; j++) {
      const y0 = ys[j - 1];
      const y1 = ys[j];
      if ((y - y0) * (y - y1) <= 0 && y1 !== y0) return zs[j - 1] + ((zs[j] - zs[j - 1]) * (y - y0)) / (y1 - y0);
    }
    return Infinity;
  };
  m = Math.min(at(a), at(b));
  for (let j = 0; j < ys.length; j++) if (ys[j] >= a && ys[j] <= b) m = Math.min(m, zs[j]);
  return m;
}

/** Centre lines of the two supports: `inset` in from the bottom and top of the piece. */
function supportYs(asm: Assembly, d: Design): number[] {
  const s = d.mounting.supports;
  if (!s.enabled || !asm.strips.length || hasSpans(asm)) return [];
  return [asm.bounds.min[1] + s.inset, asm.bounds.max[1] - s.inset];
}

/** The profiled supports, each shaped to the strip backs across its own thickness. */
export function buildSupports(asm: Assembly, d: Design): Support[] {
  const cfg = d.mounting.supports;
  const stock = supportStock(d);
  const t = stock.thickness;
  const strips = asm.strips;
  const n = strips.length;
  return supportYs(asm, d).map((yc, key) => {
    const a = yc - t / 2;
    const b = yc + t / 2;
    const floors = strips.map((s) => minOver(s.yBack, s.zBack, a, b));
    const fronts = strips.map((s) => minOver(s.yFront, s.zFront, a, b));
    const x0 = strips[0].x0 - cfg.overhang;
    const x1 = strips[n - 1].x1 + cfg.overhang;

    // Groove walls: clearance split each side, but never past the middle of a gap.
    const l = strips.map((s, i) => Math.max(s.x0 - cfg.clearance / 2, i ? (strips[i - 1].x1 + s.x0) / 2 : -Infinity));
    const r = strips.map((s, i) => Math.min(s.x1 + cfg.clearance / 2, i < n - 1 ? (s.x1 + strips[i + 1].x0) / 2 : Infinity));
    // Tooth tops: T[0] left of strip 0, T[i] between strips i-1 and i, T[n] right of the last.
    const T: number[] = [];
    for (let i = 0; i <= n; i++) {
      const sides = [i - 1, i].filter((k) => k >= 0 && k < n);
      const floor = Math.max(...sides.map((k) => floors[k]));
      const hide = Math.min(...sides.map((k) => fronts[k])) - TOOTH_HIDE;
      const hasTooth = i === 0 || i === n || l[i] - r[i - 1] > 0.01;
      T.push(hasTooth ? Math.max(floor, Math.min(floor + cfg.grooveDepth, hide)) : floor);
    }
    // On a plank the profile uses the plank's full width: the factory edge is the straight back.
    const lowest = Math.min(...floors);
    const web = stock.kind === 'plank' ? stock.sheet.height - (Math.max(...T) - lowest) : cfg.web;
    const zBack = lowest - web;

    const local = (x: number, z: number): [number, number] => [x - x0, z - zBack];
    const pts: [number, number][] = [local(x0, zBack), local(x1, zBack), local(x1, T[n])];
    for (let i = n - 1; i >= 0; i--) {
      pts.push(local(r[i], T[i + 1]), local(r[i], floors[i]), local(l[i], floors[i]), local(l[i], T[i]));
    }
    pts.push(local(x0, T[0]));
    const outline = pts.filter((p, i) => {
      const q = pts[(i + pts.length - 1) % pts.length];
      return Math.abs(p[0] - q[0]) > 1e-9 || Math.abs(p[1] - q[1]) > 1e-9;
    });

    const grooves: Groove[] = strips.map((s, i) => ({
      strip: s.index,
      l: l[i] - x0,
      r: r[i] - x0,
      floor: floors[i] - zBack,
      depth: Math.min(T[i], T[i + 1]) - floors[i],
    }));
    const height = Math.max(...outline.map((p) => p[1]));
    return { key, thickness: t, web, y: yc, x0, zBack, length: x1 - x0, height, outline, grooves };
  });
}

/**
 * One bar per gap between neighbouring strips, from the back plane up to the band height.
 * Where a support crosses the gap the bar is cut short, so it becomes two or three pieces.
 */
export function spacerBoxes(asm: Assembly, d: Design): PartBox[] {
  if (!d.mounting.spacers || hasSpans(asm)) return [];
  const z0 = plane(asm);
  const t = supportStock(d).thickness;
  const c = d.mounting.supports.clearance;
  const blocked = [
    ...supportYs(asm, d).map((y) => [y - t / 2 - c, y + t / 2 + c] as [number, number]),
    // Flat rails cross the gaps behind the strips; the bars stop short of them.
    ...flatRailFit(asm, d).map((f) => [f.y0 - c, f.y1 + c] as [number, number]),
  ].sort((p, q) => p[0] - q[0]);
  const spans: [number, number][] = [];
  let y = asm.bounds.min[1];
  for (const [a, b] of blocked) {
    if (a > y) spans.push([y, a]);
    y = Math.max(y, b);
  }
  if (asm.bounds.max[1] > y) spans.push([y, asm.bounds.max[1]]);

  const out: PartBox[] = [];
  for (let i = 0; i + 1 < asm.strips.length; i++) {
    const x0 = asm.strips[i].x1;
    const x1 = asm.strips[i + 1].x0;
    if (x1 - x0 < 0.01) continue;
    for (const [y0, y1] of spans) {
      if (y1 - y0 >= MIN_BAR_LENGTH) out.push({ x0, x1, y0, y1, z0, z1: z0 + bandHeight(d) });
    }
  }
  return out;
}

/** Flat rails: how each one sits against the strip backs (see FlatRailFit). */
export function flatRailFit(asm: Assembly, d: Design): FlatRailFit[] {
  if (!flatRails(d) || !asm.strips.length || hasSpans(asm)) return [];
  const w = d.mounting.rails.width;
  const lo = asm.bounds.min[1];
  const hi = asm.bounds.max[1];
  const rear = Math.min(...asm.strips.flatMap((s) => s.zBack));
  return flatRailYs(d, hi - lo).map((c) => {
    const y0 = lo + c - w / 2;
    const y1 = lo + c + w / 2;
    let min = Infinity;
    let max = -Infinity;
    for (const s of asm.strips) {
      // Lowest and highest back over the rail: the rail touches the lowest, glue fills the rest.
      const bs = s.yBack.map((y, j) => (y >= y0 && y <= y1 ? s.zBack[j] : NaN)).filter((z) => !isNaN(z));
      bs.push(minOver(s.yBack, s.zBack, y0, y0), minOver(s.yBack, s.zBack, y1, y1));
      min = Math.min(min, ...bs);
      max = Math.max(max, ...bs);
    }
    return { y0, y1, plane: min, spread: max - min, behind: Math.max(0, min - rear) };
  });
}

/**
 * Comb rails sit past the strip ends and overlap them by the slot depth. Flat rails are plain
 * bars across the strip backs, `railThickness` thick, glued on behind the flattened bands.
 */
export function railBoxes(asm: Assembly, d: Design): RailBox[] {
  const r = d.mounting.rails;
  if (!r.enabled || !asm.strips.length || hasSpans(asm)) return [];
  if (r.style === 'flat') {
    const x0 = asm.strips[0].x0 - r.overhang;
    const x1 = asm.strips[asm.strips.length - 1].x1 + r.overhang;
    return flatRailFit(asm, d).map((f) => ({ x0, x1, y0: f.y0, y1: f.y1, z0: f.plane - railThickness(d), z1: f.plane, slots: [] }));
  }
  const z0 = plane(asm);
  const z1 = z0 + bandHeight(d);
  const x0 = asm.strips[0].x0 - r.overhang;
  const x1 = asm.strips[asm.strips.length - 1].x1 + r.overhang;
  const slots = asm.strips.map((s) => [s.x0 - r.clearance / 2, s.x1 + r.clearance / 2] as [number, number]);
  const lo = asm.bounds.min[1];
  const hi = asm.bounds.max[1];
  return [
    { x0, x1, y0: lo - (r.width - r.slotDepth), y1: lo + r.slotDepth, z0, z1, slots },
    { x0, x1, y0: hi - r.slotDepth, y1: hi + (r.width - r.slotDepth), z0, z1, slots },
  ];
}

/** Bounds of the piece including rails and supports (camera fit, room placement, backplate). */
export function mountingBounds(asm: Assembly, d: Design): Assembly['bounds'] {
  const b = asm.bounds;
  const min: [number, number, number] = [...b.min];
  const max: [number, number, number] = [...b.max];
  for (const r of railBoxes(asm, d)) {
    min[0] = Math.min(min[0], r.x0);
    max[0] = Math.max(max[0], r.x1);
    min[1] = Math.min(min[1], r.y0);
    max[1] = Math.max(max[1], r.y1);
    min[2] = Math.min(min[2], r.z0);
  }
  for (const s of buildSupports(asm, d)) {
    min[0] = Math.min(min[0], s.x0);
    max[0] = Math.max(max[0], s.x0 + s.length);
    min[2] = Math.min(min[2], s.zBack);
  }
  return { min, max };
}

/**
 * Fraction of each gap's length where both neighbouring strips overlap the band. Strip backs
 * that wave above the back plane leave less glue face, so 1 is full contact and 0 is none.
 */
export function glueCoverage(asm: Assembly, d: Design): number[] {
  const z0 = plane(asm);
  const h = bandHeight(d);
  const overlap = (zf: number, zb: number) => Math.max(0, Math.min(z0 + h, zf) - Math.max(z0, zb)) / h;
  const out: number[] = [];
  for (let i = 0; i + 1 < asm.strips.length; i++) {
    const a = asm.strips[i];
    const b = asm.strips[i + 1];
    let sum = 0;
    const n = Math.min(a.zFront.length, b.zFront.length);
    for (let j = 0; j < n; j++) sum += Math.min(overlap(a.zFront[j], a.zBack[j]), overlap(b.zFront[j], b.zBack[j]));
    out.push(n ? sum / n : 0);
  }
  return out;
}

export interface MountingPart {
  key: number;
  kind: 'bar' | 'rail' | 'support';
  label: string;
  /** Blank length along the sheet, mm. */
  length: number;
  /** Blank width across the sheet, mm. */
  width: number;
  /** Closed outline: s along the length, z up from the lower edge. */
  outline: [number, number][];
  /** Supports only: the grooves, for strip numbers on the template. */
  grooves?: Groove[];
}

export interface MountingParts {
  parts: MountingPart[];
  bars: number;
  rails: number;
  supports: number;
  /** Bar width and the count of each bar length (rounded to 0.5 mm). */
  barWidth: number | null;
  barLengths: { length: number; count: number }[];
  railSize: [number, number] | null;
  /** Custom-thickness flat rails: their stock thickness (they are not nested on the strip sheet); null otherwise. */
  railStock: number | null;
  /** Length and blank height of each support. */
  supportSizes: [number, number][];
  /** Pieces nested on the strips' sheet (bars, rails, and supports when they share it). */
  placements: BlankPlacement<MountingPart>[];
  sheets: number;
  overflow: MountingPart[];
  /** Supports nested on their own stock (a separate sheet or planks); null when they share the strips' sheet. */
  supportNest: { stock: StockInfo; placements: BlankPlacement<MountingPart>[]; sheets: number; overflow: MountingPart[] } | null;
}

/** Rail blank with a slot cut down from its inner (top) edge for every strip. */
function railOutline(length: number, width: number, slotDepth: number, slots: [number, number][], shift: number): [number, number][] {
  const pts: [number, number][] = [[0, 0], [length, 0], [length, width]];
  for (const [a, b] of [...slots].reverse()) {
    pts.push([b + shift, width], [b + shift, width - slotDepth], [a + shift, width - slotDepth], [a + shift, width]);
  }
  pts.push([0, width]);
  return pts;
}

/** The bars, rails and supports as sheet pieces, nested onto plywood. Each layer is a separate piece. */
export function buildMountingParts(d: Design, asm: Assembly): MountingParts {
  const layers = Math.max(1, Math.round(d.mounting.layers));
  const parts: MountingPart[] = [];
  let key = 0;

  const bars = spacerBoxes(asm, d);
  const barWidth = bars.length ? bars[0].x1 - bars[0].x0 : null;
  const lengthCounts = new Map<number, number>();
  bars.forEach((b, n) => {
    const length = b.y1 - b.y0;
    const width = b.x1 - b.x0;
    const outline: [number, number][] = [[0, 0], [length, 0], [length, width], [0, width]];
    const r = Math.round(length * 2) / 2;
    lengthCounts.set(r, (lengthCounts.get(r) ?? 0) + layers);
    for (let k = 0; k < layers; k++) parts.push({ key: key++, kind: 'bar', label: `B${n * layers + k + 1}`, length, width, outline });
  });
  const barLengths = [...lengthCounts].map(([length, count]) => ({ length, count })).sort((p, q) => q.length - p.length);

  const rails = railBoxes(asm, d);
  const railPlies = customRails(d) ? 1 : layers;
  let railSize: [number, number] | null = null;
  if (rails.length) {
    const r = d.mounting.rails;
    const length = rails[0].x1 - rails[0].x0;
    railSize = [length, r.width];
    const outline: [number, number][] =
      r.style === 'flat' ? [[0, 0], [length, 0], [length, r.width], [0, r.width]] : railOutline(length, r.width, r.slotDepth, rails[0].slots, -rails[0].x0);
    // Custom-thickness rails are one piece each from their own stock; otherwise one per ply.
    for (let n = 0; n < rails.length * railPlies; n++) {
      parts.push({ key: key++, kind: 'rail', label: `R${n + 1}`, length, width: r.width, outline });
    }
  }

  const supports = buildSupports(asm, d);
  for (const s of supports) {
    parts.push({
      key: key++,
      kind: 'support',
      label: s.key === 0 ? 'S1 BOTTOM' : 'S2 TOP',
      length: s.length,
      width: s.height,
      outline: s.outline,
      grooves: s.grooves,
    });
  }

  // Bars and rails share one rip width per kind; each support is its own height.
  const stock = supportStock(d);
  const own = stock.kind !== 'sheet';
  const supportParts = parts.filter((p) => p.kind === 'support');
  const supportGroups = supportParts.map((p) => ({ h: stock.kind === 'plank' ? stock.sheet.height : Math.ceil(p.width + 3), ribs: [p] }));
  const groups = [
    { h: barWidth ?? 0, ribs: parts.filter((p) => p.kind === 'bar') },
    { h: railSize ? railSize[1] : 0, ribs: customRails(d) ? [] : parts.filter((p) => p.kind === 'rail') },
    ...(own ? [] : supportGroups),
  ].filter((g) => g.ribs.length);
  const packed = packBlanks(groups, { width: d.sheet.width, height: d.sheet.length }, d.kerf);
  const supportNest = own && supportParts.length ? { stock, ...packBlanks(supportGroups, stock.sheet, d.kerf) } : null;

  return {
    parts,
    bars: bars.length * layers,
    rails: rails.length * railPlies,
    railStock: rails.length && customRails(d) ? railThickness(d) : null,
    supports: supports.length,
    barWidth,
    barLengths,
    railSize,
    supportSizes: supports.map((s) => [s.length, s.height]),
    ...packed,
    supportNest,
  };
}

/** Checks for the mounting: band height against the relief, glue contact, grooves, and parts that do not fit. */
export function validateMounting(d: Design, asm: Assembly): Issue[] {
  const m = d.mounting;
  if (!m.spacers && !m.rails.enabled && !m.supports.enabled) return [];
  const issues: Issue[] = [];
  const h = bandHeight(d);
  const floor = reliefFloor(asm);
  const f = (v: number) => v.toFixed(0);

  const comb = m.rails.enabled && m.rails.style !== 'flat';
  if ((m.spacers || comb) && h > floor) {
    issues.push({
      severity: 'error',
      message: `Back band is ${f(h)} mm tall (${m.layers} ply) but the relief is only ${f(floor)} mm at its shallowest, so the bars/rails would show past the strip fronts. Use fewer plies.`,
    });
  }
  if (m.spacers) {
    const gap = asm.strips.length > 1 ? asm.strips[1].x0 - asm.strips[0].x1 : 0;
    if (gap < 0.01) {
      issues.push({ severity: 'info', message: 'Spacer bars are on but the gap is 0, so the strips touch and there is nothing to space.' });
    } else {
      if (gap < MIN_BAR) {
        issues.push({ severity: 'warning', message: `Gap is ${gap.toFixed(1)} mm: spacer bars that thin are hard to rip and glue. Use at least ${MIN_BAR} mm.` });
      }
      const cov = glueCoverage(asm, d);
      const worst = cov.length ? Math.min(...cov) : 1;
      if (h <= floor && worst < 0.6) {
        issues.push({
          severity: 'warning',
          message: `Spacer bars touch both neighbours over only ${Math.round(worst * 100)}% of their length: the strip backs wave above the back plane. Add plies to the band, use Back alignment, or use profiled supports.`,
        });
      }
    }
  }
  if (flatRails(d)) {
    const r = m.rails;
    const span = asm.bounds.max[1] - asm.bounds.min[1];
    if (r.inset < r.width / 2 || r.inset > span / 2 - r.width / 2) {
      issues.push({ severity: 'error', message: `Flat rail inset ${f(r.inset)} mm puts a rail past the strip ends or on top of the other one. Use ${f(r.width / 2)} to ${f(span / 2 - r.width / 2)} mm.` });
    } else {
      flatRailFit(asm, d).forEach((fit, i) => {
        const where = i === 0 ? 'bottom' : 'top';
        if (fit.spread > 0.5) {
          issues.push({
            severity: 'warning',
            message: `The strip backs over the ${where} flat rail differ by ${fit.spread.toFixed(1)} mm, so some strips will not touch it. Use Flat back alignment or comb rails.`,
          });
        }
        if (fit.behind > railThickness(d) + 0.5) {
          issues.push({
            severity: 'warning',
            message: `Strip backs reach ${f(fit.behind)} mm behind the ${where} rail's glue face, more than the ${f(railThickness(d))} mm rail, so they would hit the wall and rock. Use thicker rails, lower the amplitude, or use Flat back alignment.`,
          });
        }
      });
    }
  }
  if (comb) {
    const r = m.rails;
    if (r.slotDepth >= r.width) {
      issues.push({ severity: 'error', message: 'Rail slots are as deep as the rail is wide, so the rail would fall apart. Make the rail wider or the slots shallower.' });
    } else if (r.slotDepth > r.width * 0.6) {
      issues.push({ severity: 'warning', message: `Rail slots are ${f((r.slotDepth / r.width) * 100)}% of the rail width, leaving a weak spine. Widen the rail or reduce the slot depth.` });
    }
  }
  if (m.supports.enabled) {
    const s = m.supports;
    const stock = supportStock(d);
    const t = stock.thickness;
    const span = asm.bounds.max[1] - asm.bounds.min[1];
    if (s.inset < t / 2 || s.inset > span / 2 - t / 2) {
      issues.push({ severity: 'error', message: `Support inset ${f(s.inset)} mm puts a support past the strip ends or on top of the other one. Use ${f(t / 2)} to ${f(span / 2 - t / 2)} mm.` });
    } else {
      const sups = buildSupports(asm, d);
      const thin = Math.min(...sups.map((x) => x.web));
      if (stock.kind === 'plank' && thin < MIN_WEB) {
        const need = Math.ceil(Math.max(...sups.map((x) => x.height - x.web)) + MIN_WEB);
        issues.push({
          severity: 'error',
          message: `The support profile needs a plank at least ${need} mm wide; this one is ${f(stock.sheet.height)} mm. Use a wider plank (e.g. a 1x4 or 1x6) or a smaller groove depth.`,
        });
      }
      for (const sup of sups) {
        const shallow = sup.grooves.filter((g) => g.depth < MIN_GROOVE);
        for (const g of shallow.slice(0, 10)) {
          issues.push({
            severity: 'warning',
            strip: g.strip,
            message: `Strip ${g.strip + 1}: its groove in the ${sup.key === 0 ? 'bottom' : 'top'} support is only ${g.depth.toFixed(1)} mm deep (the relief is too shallow there for a taller tooth), so it is barely held sideways.`,
          });
        }
      }
      if (comb && s.inset < m.rails.slotDepth + t / 2) {
        issues.push({ severity: 'error', message: 'Supports and rails overlap at the strip ends. Move the supports further in or make the rail slots shallower.' });
      }
    }
  }
  const nest = buildMountingParts(d, asm);
  if (nest.overflow.length) {
    const sup = nest.overflow.some((p) => p.kind === 'support');
    issues.push({
      severity: 'error',
      message:
        `${nest.overflow.length} mounting piece${nest.overflow.length > 1 ? 's do' : ' does'} not fit on the ${f(d.sheet.width)} × ${f(d.sheet.length)} mm strip sheet.` +
        (sup ? ' Cut the supports from a separate sheet or a plank (Mounting > Supports cut from).' : ''),
    });
  }
  const own = nest.supportNest;
  if (own && own.overflow.length) {
    const long = Math.max(...own.overflow.map((p) => p.length));
    issues.push({
      severity: 'error',
      message: `${own.overflow.length} support${own.overflow.length > 1 ? 's do' : ' does'} not fit on ${own.stock.name}: a support is ${f(long)} mm long. Use longer stock or a smaller overhang.`,
    });
  }
  return issues;
}
