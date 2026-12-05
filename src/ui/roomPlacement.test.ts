import { describe, expect, it } from 'vitest';
import type { Assembly } from '../core/assembly';
import type { PlateBox } from '../core/backplate';
import { getArtworkPlacement, WALL_GAP_MM } from './roomPlacement';

function assemblyFixture(): Assembly {
  return {
    ys: [0, 200],
    strips: [],
    bounds: { min: [-10, 20, -5], max: [110, 220, 35] },
  };
}

describe('getArtworkPlacement', () => {
  it('centres the assembly bounds and sets the rear surface against the wall', () => {
    const assembly = assemblyFixture();
    const placement = getArtworkPlacement(assembly, null, 1400);

    expect(placement.width).toBe(120);
    expect(placement.height).toBe(200);

    const xCentre = (assembly.bounds.min[0] + assembly.bounds.max[0]) / 2;
    const yCentre = (assembly.bounds.min[1] + assembly.bounds.max[1]) / 2;
    expect(xCentre + placement.position[0]).toBeCloseTo(0);
    expect(yCentre + placement.position[1]).toBeCloseTo(1400);
    expect(assembly.bounds.min[2] + placement.position[2]).toBeCloseTo(WALL_GAP_MM);
  });

  it('uses the backplate extents and rear face when a plate is present', () => {
    const assembly = assemblyFixture();
    const plate: PlateBox = { x0: -25, x1: 125, y0: 10, y1: 230, z0: -13, z1: -5 };
    const placement = getArtworkPlacement(assembly, plate, 1400);

    expect(placement.width).toBe(150);
    expect(placement.height).toBe(220);

    expect((plate.x0 + plate.x1) / 2 + placement.position[0]).toBeCloseTo(0);
    expect((plate.y0 + plate.y1) / 2 + placement.position[1]).toBeCloseTo(1400);
    expect(plate.z0 + placement.position[2]).toBeCloseTo(WALL_GAP_MM);
  });
});
