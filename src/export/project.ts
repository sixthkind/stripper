import { defaultDesign, defaultShelf } from '../core/defaults';
import type { Design, LineRibDesign, PatternConfig, PieceDesign } from '../core/types';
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
      rails: {
        ...base.mounting.rails,
        ...(src.mounting?.rails ?? {}),
        // Rails and supports are now one choice; older files with both keep the supports.
        ...(src.mounting?.supports?.enabled ? { enabled: false } : {}),
      },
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
      fromSheet: { ...base.grid.fromSheet, ...(src.grid?.fromSheet ?? {}) },
      paint: { ...base.grid.paint, ...migratePaint(src.grid?.paint ?? {}) },
      pattern: mergePattern(base.grid.pattern, src.grid?.pattern),
      shelves: Array.isArray(src.grid?.shelves) ? src.grid.shelves.map((sh: object) => ({ ...defaultShelf(base.grid), ...sh })) : base.grid.shelves,
    },
    tri: {
      ...base.tri,
      ...(src.tri ?? {}),
      sheet: { ...base.tri.sheet, ...(src.tri?.sheet ?? {}) },
      pattern: mergePattern(base.tri.pattern, src.tri?.pattern),
    },
    hex: {
      ...base.hex,
      ...(src.hex ?? {}),
      sheet: { ...base.hex.sheet, ...(src.hex?.sheet ?? {}) },
      pattern: mergePattern(base.hex.pattern, src.hex?.pattern),
    },
    oct: mergeLineMode(base.oct, src.oct),
    skew: mergeLineMode(base.skew, src.skew),
    penrose: mergeLineMode(base.penrose, src.penrose),
    lines: mergeLineMode(base.lines, src.lines),
    kagome: mergeLineMode(base.kagome, src.kagome),
    contour: mergePiece(base.contour, src.contour),
    pins: mergePiece(base.pins, src.pins),
    halftone: mergePiece(base.halftone, src.halftone),
    slats: mergePiece(base.slats, src.slats),
    pattern: mergePattern(base.pattern, src.pattern),
  };
}

/** Fill a saved piece experiment from defaults; arrays (e.g. drill bits) are kept whole when valid. */
function mergePiece<T extends PieceDesign>(base: T, src: Partial<T> | undefined): T {
  const s = (src ?? {}) as Partial<T>;
  const out = { ...base, ...s, sheet: { ...base.sheet, ...(s.sheet ?? {}) }, pattern: mergePattern(base.pattern, s.pattern) };
  for (const k of Object.keys(base) as (keyof T)[]) {
    if (Array.isArray(base[k]) && !(Array.isArray(out[k]) && (out[k] as unknown[]).every((v) => typeof v === 'number'))) out[k] = base[k];
  }
  return out;
}

/** Fill a saved line experiment from defaults; `woods` keeps one entry per set. */
function mergeLineMode<T extends LineRibDesign>(base: T, src: Partial<T> | undefined): T {
  const s = (src ?? {}) as Partial<T>;
  const woods = Array.isArray(s.woods) ? base.woods.map((w, i) => s.woods![i] ?? w) : base.woods;
  return { ...base, ...s, sheet: { ...base.sheet, ...(s.sheet ?? {}) }, pattern: mergePattern(base.pattern, s.pattern), woods };
}

/**
 * Fill a saved pattern from defaults. Files from before logo support have no `image`; an
 * image pattern in them was read as grayscale, so keep that.
 */
function mergePattern(base: PatternConfig, src: Partial<PatternConfig> | undefined): PatternConfig {
  const s = (src ?? {}) as Partial<PatternConfig>;
  const img: Partial<PatternConfig['image']> = s.image ?? (s.kind === 'heightmap' ? { mode: 'grayscale' } : {});
  return {
    ...base,
    ...s,
    params: { ...base.params, ...(s.params ?? {}) },
    image: {
      ...base.image,
      ...img,
      outline: { ...base.image.outline, ...(img.outline ?? {}) },
      waves: { ...base.image.waves, ...(img.waves ?? {}) },
    },
    depthmap: s.depthmap ?? null,
    model: { ...base.model, ...(s.model ?? {}) },
  };
}
