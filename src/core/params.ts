import type { Unit } from './units';
import { DEFAULT_CURVE, type CurveParams } from './curve';

export type DimensionMode = 'sheet' | 'finished';
export type ViewMode = '3d' | 'template' | 'split';
export type PageSize = 'a4' | 'letter';

export interface DesignParams {
  mode: DimensionMode;
  /** display / input units; internal values are always mm */
  units: Unit;

  /** plywood thickness T (mm) */
  thickness: number;
  /** amplitude A (mm): the step between successive cut curves */
  amplitude: number;
  /** wave depth as a fraction of the cut band on the sheet (0..0.45) */
  waveDepthRatio: number;

  // sheet-first inputs
  sheetWidth: number;
  sheetHeight: number;

  // finished-first inputs
  finishedWidth: number;
  finishedDepth: number;
  finishedHeight: number;
  /** in finished mode: hold amplitude as an input and derive finished height */
  pinAmplitude: boolean;

  curve: CurveParams;

  /** polyline samples per cut line */
  samples: number;
  /** saw kerf (mm) */
  kerf: number;
  showKerf: boolean;

  /** gap between assembled strips (mm), 0 = fully glued */
  explode: number;
  showEdges: boolean;
  showBounds: boolean;
  alternateColors: boolean;

  showStripNumbers: boolean;
  showDimensions: boolean;

  tilePrint: boolean;
  pageSize: PageSize;
}

const IN = 25.4;

export const DEFAULT_PARAMS: DesignParams = {
  mode: 'sheet',
  units: 'in',

  thickness: 0.5 * IN,
  amplitude: 1 * IN,
  waveDepthRatio: 0.1,

  sheetWidth: 24 * IN,
  sheetHeight: 18 * IN,

  finishedWidth: 24 * IN,
  finishedDepth: 7 * IN,
  finishedHeight: 4.5 * IN, // A + 2w for the sheet defaults above
  pinAmplitude: false,

  curve: { ...DEFAULT_CURVE },

  samples: 220,
  kerf: 0.125 * IN,
  showKerf: false,

  explode: 0,
  showEdges: true,
  showBounds: false,
  alternateColors: true,

  showStripNumbers: true,
  showDimensions: true,

  tilePrint: false,
  pageSize: 'letter',
};
