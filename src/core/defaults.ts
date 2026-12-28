import { DEFAULT_PRESET_PARAMS } from './patterns/presets';
import { defaultKeys } from './patterns/keyframes';
import type { ImageSettings, ModelSettings, Backplate, ContourDesign, Design, Mounting, GridDesign, GridShelf, HalftoneDesign, HexDesign, KagomeDesign, PieceDesign, PinsDesign, SlatsDesign, LineRibDesign, LinesDesign, OctDesign, Paint, PatternConfig, PenroseDesign, SkewDesign, TriDesign } from './types';

export function defaultBackplate(): Backplate {
  return {
    enabled: false,
    thickness: 12,
    margin: 40,
    surface: 'wood',
    wood: 'walnut',
    color: '#2f3a40',
    finish: 'satin',
  };
}

export function defaultMounting(): Mounting {
  return {
    layers: 1,
    spacers: true,
    rails: { enabled: false, style: 'comb', inset: 40, thicknessBy: 'plies', thickness: 19, width: 30, slotDepth: 12, clearance: 0.5, overhang: 15 },
    supports: {
      enabled: false,
      inset: 60,
      grooveDepth: 10,
      web: 25,
      clearance: 0.5,
      overhang: 15,
      stock: 'sheet',
      board: { width: 2440, length: 1220, thickness: 18 },
      // A 1x3: 3/4 in x 2-1/2 in actual, 8 ft long.
      plank: { width: 64, thickness: 19, length: 2440 },
    },
  };
}

export function defaultModel(): ModelSettings {
  return {
    mode: 'relief',
    yaw: 0,
    pitch: 0,
    roll: 0,
    fit: 'fit',
    scale: 0.9,
    x: 0,
    y: 0,
    depth: 1,
    lift: 0.25,
    flatten: 0.3,
    smooth: 0,
    edge: 'stepped',
    trimAllowance: 5,
  };
}

export function defaultImage(): ImageSettings {
  return {
    mode: 'logo',
    threshold: -1,
    fit: 'fit',
    scale: 1,
    x: 0,
    y: 0,
    curve: 'smooth',
    ramp: 0,
    rampAt: 'centre',
    dome: 0,
    logoHeight: 1,
    outline: { style: 'through', gap: 6 },
    edge: 'stepped',
    trimAllowance: 5,
    waves: { enabled: false, source: 'contour', amount: 0.35, falloff: 150, clear: 10, wavelength: 60, region: 'outside' },
  };
}

export function defaultPaint(): Paint {
  return {
    mode: 'natural',
    colors: ['#1f3b57', '#e8b04a', '#c8553d'],
    target: 'front',
    direction: 'across',
    steps: 0,
    band: 1,
    seed: 1,
    stain: false,
    finish: 'satin',
    wood: 'birch',
  };
}

export function defaultGrid(): GridDesign {
  return {
    sizeBy: 'finished',
    fromSheet: { sheets: 1, spacingX: 90, spacingY: 90, fit: 'aspect', aspect: 1, side: 800 },
    width: 800,
    height: 800,
    thickness: 12,
    rows: 9,
    cols: 9,
    baseDepth: 40,
    relief: 80,
    slotHeight: 20,
    clearance: 0.3,
    diagonal: false,
    paint: { ...defaultPaint(), target: 'all' },
    frontSet: 'rows',
    sheet: { width: 2440, height: 1220 },
    kerf: 2,
    minRadius: 15,
    samples: 120,
    pattern: {
      kind: 'preset',
      preset: 'ripple',
      params: { ...DEFAULT_PRESET_PARAMS, frequency: 1.5, phaseStep: 0, falloff: 1 },
      keys: defaultKeys(),
      keySmooth: true,
      heightmap: null,
      heightInvert: false,
      image: defaultImage(),
      depthmap: null,
      model: defaultModel(),
    },
    woodRows: 'birch',
    woodCols: 'birch',
    shelves: [],
    shelvesOn: true,
  };
}

/** A new 2 × 2-cell shelf at the bottom-left, as deep as the deepest relief. */
export function defaultShelf(g: Pick<GridDesign, 'baseDepth' | 'relief'>): GridShelf {
  return { col: 0, row: 0, w: 2, h: 2, flat: true, depth: Math.round(g.baseDepth + g.relief) };
}

export function defaultTri(): TriDesign {
  return {
    width: 900,
    height: 800,
    thickness: 12,
    pitch: 120,
    orientation: 'horizontal',
    overhang: 30,
    baseDepth: 60,
    relief: 70,
    band1: 20,
    band2: 40,
    clearance: 0.3,
    frontSet: 'a',
    sheet: { width: 2440, height: 1220 },
    kerf: 2,
    minRadius: 15,
    samples: 120,
    pattern: {
      kind: 'preset',
      preset: 'ripple',
      params: { ...DEFAULT_PRESET_PARAMS, frequency: 1.5, phaseStep: 0, falloff: 1 },
      keys: defaultKeys(),
      keySmooth: true,
      heightmap: null,
      heightInvert: false,
      image: defaultImage(),
      depthmap: null,
      model: defaultModel(),
    },
    woodA: 'birch',
    woodB: 'birch',
    woodC: 'birch',
  };
}

export function defaultHex(): HexDesign {
  return {
    width: 900,
    height: 800,
    thickness: 12,
    pitch: 80,
    orientation: 'horizontal',
    overhang: 30,
    baseDepth: 60,
    relief: 70,
    slotHeight: 30,
    clearance: 0.3,
    frontSet: 'a',
    sheet: { width: 2440, height: 1220 },
    kerf: 2,
    minRadius: 15,
    samples: 120,
    pattern: {
      kind: 'preset',
      preset: 'ripple',
      params: { ...DEFAULT_PRESET_PARAMS, frequency: 1.5, phaseStep: 0, falloff: 1 },
      keys: defaultKeys(),
      keySmooth: true,
      heightmap: null,
      heightInvert: false,
      image: defaultImage(),
      depthmap: null,
      model: defaultModel(),
    },
    woodA: 'birch',
    woodB: 'birch',
    woodC: 'birch',
  };
}

/** The default relief for the experiments: a gentle centred ripple. */
function reliefPattern(): PatternConfig {
  return {
    kind: 'preset',
    preset: 'ripple',
    params: { ...DEFAULT_PRESET_PARAMS, frequency: 1.5, phaseStep: 0, falloff: 1 },
    keys: defaultKeys(),
    keySmooth: true,
    heightmap: null,
    heightInvert: false,
    image: defaultImage(),
    depthmap: null,
    model: defaultModel(),
  };
}

/** Settings shared by the line experiments; `sets` woods, all birch. */
function lineBase(sets: number, size: { width: number; height: number }): LineRibDesign {
  return {
    ...size,
    thickness: 12,
    overhang: 30,
    baseDepth: 60,
    relief: 70,
    slotHeight: 30,
    clearance: 0.3,
    sheet: { width: 2440, height: 1220 },
    kerf: 2,
    minRadius: 15,
    samples: 120,
    pattern: reliefPattern(),
    woods: Array.from({ length: sets }, () => 'birch' as const),
  };
}

export function defaultOct(): OctDesign {
  return { ...lineBase(4, { width: 1000, height: 1000 }), layout: 'rosette', spacing: 250, frontSet: 0 };
}

export function defaultSkew(): SkewDesign {
  return {
    ...lineBase(2, { width: 900, height: 800 }),
    angle: 60,
    orientation: 'horizontal',
    spacingA: 110,
    spacingB: 110,
    rampA: 0,
    rampB: 0,
    rampShape: 'ramp',
    frontSet: 0,
  };
}

export function defaultPenrose(): PenroseDesign {
  return { ...lineBase(5, { width: 1000, height: 1000 }), spacing: 150, phase: 0.417, offset: 0.583, rotation: 18, frontSet: 0 };
}

export function defaultLines(): LinesDesign {
  return {
    ...lineBase(1, { width: 900, height: 900 }),
    kind: 'star',
    count: 7,
    step: 2,
    radius: 400,
    rotation: 90,
    extend: false,
    custom: '150 300 750 300\n150 600 750 600\n300 150 300 750\n600 150 600 750\n120 220 680 780',
    order: 'list',
  };
}

export function defaultKagome(): KagomeDesign {
  return { ...lineBase(3, { width: 900, height: 800 }), pitch: 80, shift: 0.3, orientation: 'horizontal', frontSet: 0 };
}

function pieceBase(size: { width: number; height: number }, thickness: number, relief: number): PieceDesign {
  return { ...size, thickness, relief, sheet: { width: 2440, height: 1220 }, kerf: 2, minRadius: 15, pattern: reliefPattern() };
}

export function defaultContour(): ContourDesign {
  const base = pieceBase({ width: 900, height: 800 }, 12, 72);
  // A broader ripple: the default 1.5 leaves a small hole at the centre, tighter than a jigsaw turns.
  base.pattern.params = { ...base.pattern.params, frequency: 1 };
  return { ...base, minFeature: 20, alternate: true, woodA: 'birch', woodB: 'walnut' };
}

export function defaultPins(): PinsDesign {
  return { ...pieceBase({ width: 900, height: 800 }, 18, 120), plies: 2, gap: 3, layout: 'square', baseDepth: 30, levels: 8, wood: 'birch', boardWood: 'walnut' };
}

export function defaultHalftone(): HalftoneDesign {
  return {
    ...pieceBase({ width: 900, height: 800 }, 12, 0),
    pitch: 40,
    layout: 'hex',
    mode: 'size',
    bits: [10, 15, 20, 25, 30, 35],
    depthBit: 30,
    depthSteps: 4,
    maxDepth: 8,
    minWeb: 4,
    margin: 30,
    wood: 'birch',
  };
}

export function defaultSlats(): SlatsDesign {
  return {
    ...pieceBase({ width: 900, height: 800 }, 12, 70),
    slatWidth: 60,
    pitch: 76,
    mapping: 'shade',
    maxAngle: 60,
    light: 45,
    railDepth: 80,
    dowel: 8,
    wood: 'birch',
  };
}

export function defaultDesign(): Design {
  return {
    mode: 'strips',
    grid: defaultGrid(),
    tri: defaultTri(),
    hex: defaultHex(),
    oct: defaultOct(),
    skew: defaultSkew(),
    penrose: defaultPenrose(),
    lines: defaultLines(),
    kagome: defaultKagome(),
    contour: defaultContour(),
    pins: defaultPins(),
    halftone: defaultHalftone(),
    slats: defaultSlats(),
    units: 'mm',
    dimMode: 'sheet',
    sheet: { width: 1220, length: 600, thickness: 18 },
    finished: { width: 600, height: 600 },
    gap: 15,
    kerf: 2,
    pitch: 40,
    amplitude: 12,
    minStripWidth: 12,
    minRadius: 15,
    straightEdges: false,
    plies: 9,
    samples: 160,
    alignment: 'sheet',
    restOnBack: true,
    backplate: defaultBackplate(),
    mounting: defaultMounting(),
    paint: defaultPaint(),
    pattern: {
      kind: 'preset',
      preset: 'wave',
      params: { ...DEFAULT_PRESET_PARAMS },
      keys: defaultKeys(),
      keySmooth: true,
      heightmap: null,
      heightInvert: false,
      image: defaultImage(),
      depthmap: null,
      model: defaultModel(),
    },
  };
}
