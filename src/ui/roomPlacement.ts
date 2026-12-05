import type { Assembly } from '../core/assembly';
import type { PlateBox } from '../core/backplate';

/** Gap between the artwork's rear surface and the wall, mm. The back wall front is z = 0. */
export const WALL_GAP_MM = 2;

export interface ArtworkPlacement {
  /** Translation applied to the group holding the artwork in assembly coordinates. */
  position: [number, number, number];
  /** Full width of the piece (backplate extents when present), mm. */
  width: number;
  /** Full height of the piece (backplate extents when present), mm. */
  height: number;
}

/**
 * Place the finished piece in room coordinates: x across the wall, y up from the floor,
 * z out from the back wall (front surface at z = 0). The piece is centred horizontally on
 * x = 0 and vertically on `artCenterY`, with its rear-most surface 2 mm in front of the wall.
 * Real scale: no scaling is applied, the group is only translated.
 */
export function getArtworkPlacement(assembly: Pick<Assembly, 'bounds'>, plate: PlateBox | null, artCenterY: number): ArtworkPlacement {
  const { min, max } = assembly.bounds;
  const x0 = plate ? plate.x0 : min[0];
  const x1 = plate ? plate.x1 : max[0];
  const y0 = plate ? plate.y0 : min[1];
  const y1 = plate ? plate.y1 : max[1];
  const rearZ = plate ? plate.z0 : min[2];

  const width = x1 - x0;
  const height = y1 - y0;
  return {
    position: [-(x0 + x1) / 2, artCenterY - (y0 + y1) / 2, WALL_GAP_MM - rearZ],
    width,
    height,
  };
}
