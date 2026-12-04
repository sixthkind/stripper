/** Wood species for rendering strips and the backplate. Colours are sRGB hex. */
export type WoodType = 'birch' | 'maple' | 'pine' | 'oak' | 'cherry' | 'walnut' | 'wenge';

export interface WoodLook {
  label: string;
  /** Face-veneer tones, varied per strip so neighbours read as separate pieces. */
  face: string[];
  /** Alternating ply colours seen on cut edges. */
  plies: [string, string];
  /** Grain streak colour (r, g, b) and strength multiplier. */
  grain: [number, number, number, number];
}

export const WOODS: Record<WoodType, WoodLook> = {
  maple: {
    label: 'Maple (lightest)',
    face: ['#efe0c4', '#ebdbbb', '#f2e5cc', '#e8d7b5'],
    plies: ['#f0e2c6', '#d9c29a'],
    grain: [150, 115, 75, 0.7],
  },
  birch: {
    label: 'Birch ply (light)',
    face: ['#d8b986', '#cfae7a', '#dcc090', '#d3b37f'],
    plies: ['#e6cc9a', '#c99d62'],
    grain: [120, 80, 40, 1],
  },
  pine: {
    label: 'Pine (warm yellow)',
    face: ['#e6c48a', '#dfba7a', '#ebcc96', '#dbb574'],
    plies: ['#ecd09c', '#cfa76a'],
    grain: [160, 95, 30, 1.6],
  },
  oak: {
    label: 'Oak (medium)',
    face: ['#c49c6c', '#bd9463', '#caa476', '#b88f5d'],
    plies: ['#d8b88c', '#b48c5a'],
    grain: [85, 55, 25, 1.4],
  },
  cherry: {
    label: 'Cherry (reddish)',
    face: ['#b5714b', '#ac6944', '#bc7a53', '#a46240'],
    plies: ['#d4a982', '#a0694a'],
    grain: [80, 35, 20, 1.1],
  },
  walnut: {
    label: 'Walnut (dark)',
    face: ['#6b4a33', '#634430', '#73513a', '#5d3f2b'],
    plies: ['#8a6446', '#5a3c28'],
    grain: [30, 18, 8, 1.3],
  },
  wenge: {
    label: 'Wenge (darkest)',
    face: ['#3f2d22', '#3a291f', '#453226', '#36261c'],
    plies: ['#5a4233', '#2f2119'],
    grain: [15, 10, 6, 1.5],
  },
};

export const WOOD_ORDER: WoodType[] = ['maple', 'birch', 'pine', 'oak', 'cherry', 'walnut', 'wenge'];
