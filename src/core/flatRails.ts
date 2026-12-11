import { autoRamp } from './patterns/logo';
import type { Design } from './types';

/**
 * Flat rails: plain flat bars glued across the strip backs near the top and bottom. For glue
 * to work every strip back must be flat and on one plane over each rail, so the cut pattern
 * is flattened there (to its neutral, undisplaced level) and eased back in on either side.
 * Kept apart from mounting.ts because cuts.ts needs it (mounting → grid → cuts).
 */
export const flatRails = (d: Design): boolean => d.mounting.rails.enabled && d.mounting.rails.style === 'flat';

/** Flat rail strip beyond each rail edge, so the rail never lands on the start of the ease. */
const FLAT_MARGIN = 5;

/** Centre lines of the two flat rails along the strips (sheet y = assembly y), bottom then top. */
export function flatRailYs(d: Design, length: number): [number, number] {
  const i = d.mounting.rails.inset;
  return [i, length - i];
}

/** Length over which the pattern eases from flat (bent back by `offset`) to full strength: what the saw radius allows. */
export function flatEase(d: Design, offset = 0): number {
  return autoRamp({ swing: 2 * d.amplitude + offset, minRadius: d.minRadius });
}

/**
 * How flat the pattern must be at sheet height y (1 = flat, 0 = untouched), or null when no
 * flattening applies. Flat back alignment already gives every strip a straight, coplanar back,
 * so the pattern is left alone there.
 */
export function flatWeight(d: Design, length: number, offset = 0): ((y: number) => number) | null {
  if (!flatRails(d) || d.alignment === 'back') return null;
  const half = d.mounting.rails.width / 2 + FLAT_MARGIN;
  const ease = flatEase(d, offset);
  const ys = flatRailYs(d, length);
  return (y) => {
    const dist = Math.min(...ys.map((c) => Math.abs(y - c))) - half;
    if (dist <= 0) return 1;
    if (dist >= ease) return 0;
    const t = 1 - dist / ease;
    return t * t * (3 - 2 * t);
  };
}

/** Flat rails cut from their own stock at a set thickness, rather than laminated from strip-sheet plies. */
export const customRails = (d: Design): boolean => flatRails(d) && d.mounting.rails.thicknessBy === 'custom';

/** Flat rail thickness, mm: the set thickness, or the back band's plies. */
export function railThickness(d: Design): number {
  if (customRails(d)) return Math.max(1, d.mounting.rails.thickness);
  return Math.max(1, Math.round(d.mounting.layers)) * d.sheet.thickness;
}

/** Strips can't be tilted onto their own resting points when they are glued flat onto rails. */
export function restsOnBack(d: Design): boolean {
  return d.alignment === 'sheet' && d.restOnBack && !flatRails(d);
}
