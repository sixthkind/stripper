import { DEFAULT_PRESET_PARAMS } from './patterns/presets';
import { defaultKeys } from './patterns/keyframes';
import type { Design, Paint } from './types';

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
  };
}

export function defaultDesign(): Design {
  return {
    units: 'mm',
    dimMode: 'sheet',
    sheet: { width: 1220, length: 600, thickness: 18 },
    finished: { width: 600, height: 600 },
    gap: 0,
    kerf: 2,
    pitch: 40,
    amplitude: 12,
    minStripWidth: 12,
    minRadius: 15,
    straightEdges: true,
    plies: 9,
    samples: 160,
    alignment: 'back',
    paint: defaultPaint(),
    pattern: {
      kind: 'preset',
      preset: 'wave',
      params: { ...DEFAULT_PRESET_PARAMS },
      keys: defaultKeys(),
      keySmooth: true,
      heightmap: null,
      heightInvert: false,
    },
  };
}
