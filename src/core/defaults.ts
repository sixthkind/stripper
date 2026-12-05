import { DEFAULT_PRESET_PARAMS } from './patterns/presets';
import { defaultKeys } from './patterns/keyframes';
import type { Backplate, Design, Paint } from './types';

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

export function defaultDesign(): Design {
  return {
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
