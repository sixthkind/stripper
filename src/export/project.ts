import { defaultDesign } from '../core/defaults';
import type { Design } from '../core/types';
import { migratePaint } from '../core/paint';

const VERSION = 1;

export function serializeDesign(d: Design): string {
  return JSON.stringify({ app: 'stripart', version: VERSION, design: d }, null, 2);
}

/** Parse a saved project, filling any fields missing from older files with defaults. */
export function parseDesign(text: string): Design {
  const raw = JSON.parse(text);
  const src = raw && typeof raw === 'object' && 'design' in raw ? raw.design : raw;
  if (!src || typeof src !== 'object') throw new Error('Not a strip art project file');
  const base = defaultDesign();
  // `weave` (basketweave) was removed; drop it from older files.
  const { weave: _weave, ...rest } = src;
  return {
    ...base,
    ...rest,
    sheet: { ...base.sheet, ...(src.sheet ?? {}) },
    finished: { ...base.finished, ...(src.finished ?? {}) },
    paint: { ...base.paint, ...migratePaint(src.paint ?? {}) },
    backplate: { ...base.backplate, ...(src.backplate ?? {}) },
    mounting: {
      ...base.mounting,
      ...(src.mounting ?? {}),
      rails: { ...base.mounting.rails, ...(src.mounting?.rails ?? {}) },
      supports: {
        ...base.mounting.supports,
        ...(src.mounting?.supports ?? {}),
        board: { ...base.mounting.supports.board, ...(src.mounting?.supports?.board ?? {}) },
        plank: { ...base.mounting.supports.plank, ...(src.mounting?.supports?.plank ?? {}) },
      },
    },
    grid: {
      ...base.grid,
      ...(src.grid ?? {}),
      sheet: { ...base.grid.sheet, ...(src.grid?.sheet ?? {}) },
      paint: { ...base.grid.paint, ...migratePaint(src.grid?.paint ?? {}) },
      pattern: {
        ...base.grid.pattern,
        ...(src.grid?.pattern ?? {}),
        params: { ...base.grid.pattern.params, ...(src.grid?.pattern?.params ?? {}) },
      },
    },
    tri: {
      ...base.tri,
      ...(src.tri ?? {}),
      sheet: { ...base.tri.sheet, ...(src.tri?.sheet ?? {}) },
      pattern: {
        ...base.tri.pattern,
        ...(src.tri?.pattern ?? {}),
        params: { ...base.tri.pattern.params, ...(src.tri?.pattern?.params ?? {}) },
      },
    },
    hex: {
      ...base.hex,
      ...(src.hex ?? {}),
      sheet: { ...base.hex.sheet, ...(src.hex?.sheet ?? {}) },
      pattern: {
        ...base.hex.pattern,
        ...(src.hex?.pattern ?? {}),
        params: { ...base.hex.pattern.params, ...(src.hex?.pattern?.params ?? {}) },
      },
    },
    pattern: {
      ...base.pattern,
      ...(src.pattern ?? {}),
      params: { ...base.pattern.params, ...(src.pattern?.params ?? {}) },
    },
  };
}
