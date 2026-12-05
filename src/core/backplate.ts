import type { Assembly } from './assembly';
import type { Backplate } from './types';

export interface PlateBox {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** Back face of the plate. */
  z0: number;
  /** Front face of the plate, where the piece's back rests. */
  z1: number;
}

/** The backplate sits directly behind the piece's rear-most point, with an even border. */
export function plateBox(bp: Backplate, asm: Pick<Assembly, 'bounds'>): PlateBox {
  const { min, max } = asm.bounds;
  const m = Math.max(0, bp.margin);
  return {
    x0: min[0] - m,
    x1: max[0] + m,
    y0: min[1] - m,
    y1: max[1] + m,
    z0: min[2] - Math.max(0.1, bp.thickness),
    z1: min[2],
  };
}
