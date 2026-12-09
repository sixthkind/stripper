import { DEFAULT_PRESET_PARAMS } from './patterns/presets';
import { defaultKeys } from './patterns/keyframes';
import type { ImageSettings, ModelSettings, Backplate, Design, Mounting, GridDesign, GridShelf, HexDesign, Paint, TriDesign } from './types';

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
    rails: { enabled: false, width: 30, slotDepth: 12, clearance: 0.5, overhang: 15 },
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

export function defaultDesign(): Design {
  return {
    mode: 'strips',
    grid: defaultGrid(),
    tri: defaultTri(),
    hex: defaultHex(),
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
