import type { DesignParams } from './params';
import { fmt } from './units';
import { clamp } from './util';

/** Minimum physical strip width left after the kerf, in mm. */
export const MIN_STRIP_WIDTH = 3;
/** Guard against pathological meshes / SVGs. */
export const MAX_STRIPS = 240;
/** Wave depth is a fraction of the sheet's cut-band height; half is the hard ceiling. */
export const MAX_WAVE_RATIO = 0.45;

export interface SolvedDesign {
  /** number of strips */
  N: number;
  /** amplitude / cut-curve step actually used (mm) */
  amplitude: number;
  /** wave depth w = half the peak-to-peak of the cut curves (mm) */
  waveDepth: number;
  /** effective (possibly clamped) wave-depth ratio */
  waveDepthRatio: number;
  /** maximum usable wave-depth ratio for the current inputs */
  maxWaveRatio: number;

  sheetWidth: number;
  sheetHeight: number;

  /** vertical extent of the N+1 cut lines on the flat sheet: N*A + 2w */
  patternHeight: number;
  /** height of the assembled piece: A + 2w (one strip, not the whole stack) */
  finishedHeight: number;
  finishedWidth: number;
  /** achieved depth = N * T (quantised by plywood thickness) */
  finishedDepth: number;
  /** depth the user asked for in finished mode */
  requestedDepth: number;

  /** unused sheet height, split evenly between top and bottom */
  waste: number;
  /** strip width that survives the saw kerf (mm) */
  stripWidthAfterKerf: number;
  /** distance between successive wave crests (mm) */
  wavelength: number;

  errors: string[];
  warnings: string[];
}

/**
 * Wave depth is a fraction r of the *cut band* on the flat sheet:
 *
 *     H_cut = N*A + 2*w     with     w = r*H_cut
 *  => H_cut = N*A / (1 - 2r)   and   w = r*H_cut
 *
 * On the sheet the N strips are stacked vertically (each one A above the last),
 * so the sheet's height is H_cut (plus waste). After the 90 degree rotation
 * every strip is translated back down by its own index, so all N strips sit at
 * the SAME height. The assembled piece is therefore only one strip tall:
 *
 *     H_f = A + 2w               (not N*A + 2w)
 *     D_f = N*T                  (sheet height folds into depth)
 *     W_f = W_s
 *
 * Inverting for finished-first mode:
 *
 *     A = H_f*(1 - 2r) / (1 + 2r*(N - 1))
 *     H_cut = N*A / (1 - 2r)
 *
 * so sheet-first and finished-first remain exactly reversible.
 */
export function solve(p: DesignParams): SolvedDesign {
  const errors: string[] = [];
  const warnings: string[] = [];
  const T = p.thickness;
  const minA = p.kerf + MIN_STRIP_WIDTH;

  let ratio = clamp(p.waveDepthRatio, 0, MAX_WAVE_RATIO);

  let N: number;
  let A: number;
  let w: number;
  let H_cut: number;
  let H_s: number;
  let W_s: number;
  let W_f: number;
  let D_f: number;
  let requestedDepth: number;
  let maxWaveRatio: number;

  if (p.mode === 'sheet') {
    W_s = p.sheetWidth;
    H_s = p.sheetHeight;
    W_f = W_s;
    A = p.amplitude;

    // Keep at least two strips inside the sheet.
    maxWaveRatio = clamp((1 - (2 * A) / Math.max(H_s, 1e-6)) / 2, 0, MAX_WAVE_RATIO);
    ratio = Math.min(ratio, maxWaveRatio);

    N = clamp(Math.floor((H_s * (1 - 2 * ratio)) / Math.max(A, 1e-6)), 2, MAX_STRIPS);
    H_cut = (N * A) / (1 - 2 * ratio);
    w = ratio * H_cut;
    D_f = N * T;
    requestedDepth = D_f;
  } else {
    W_f = p.finishedWidth;
    W_s = W_f;
    requestedDepth = p.finishedDepth;

    N = clamp(Math.round(requestedDepth / Math.max(T, 1e-6)), 2, MAX_STRIPS);
    D_f = N * T;

    if (p.pinAmplitude) {
      A = p.amplitude;
      maxWaveRatio = MAX_WAVE_RATIO;
      ratio = Math.min(ratio, maxWaveRatio);
      H_cut = (N * A) / (1 - 2 * ratio);
      w = ratio * H_cut;
    } else {
      const H_f = Math.max(p.finishedHeight, 1e-6);
      // Keep the derived amplitude cuttable: A = H_f*(1-2r)/(1+2r*(N-1)) >= minA
      maxWaveRatio = clamp(
        Math.min(
          MAX_WAVE_RATIO,
          (H_f - minA) / (2 * (H_f + minA * (N - 1))),
        ),
        0,
        MAX_WAVE_RATIO,
      );
      ratio = Math.min(ratio, maxWaveRatio);
      A = (H_f * (1 - 2 * ratio)) / (1 + 2 * ratio * (N - 1));
      H_cut = (N * A) / (1 - 2 * ratio);
      w = ratio * H_cut;
    }
    H_s = H_cut; // minimum sheet: no waste
  }

  const finishedHeight = A + 2 * w;
  const waste = Math.max(0, H_s - H_cut);
  const stripWidthAfterKerf = A - p.kerf;
  const wavelength = W_s / Math.max(p.curve.frequency, 0.01);

  // ---- validation ----------------------------------------------------
  if (T <= 0) errors.push('Plywood thickness must be greater than zero.');
  if (A <= 0) errors.push('Amplitude must be greater than zero.');
  else if (A < minA) {
    errors.push(
      `Amplitude ${fmt(A, p.units)} is below the cuttable minimum of ` +
        `${fmt(p.kerf, p.units)} kerf + ${MIN_STRIP_WIDTH} mm.`,
    );
  }
  if (W_s <= 0 || H_s <= 0) errors.push('Sheet dimensions must be positive.');
  if (H_cut > H_s + 1e-6) {
    errors.push('The pattern does not fit the sheet height — reduce amplitude or wave depth.');
  }
  if (finishedHeight <= 0 || H_cut <= 0) {
    errors.push('The assembled piece has no height — check amplitude and wave depth.');
  }
  if (N < 2) errors.push('At least two strips are required.');

  if (stripWidthAfterKerf <= 0) {
    errors.push('Kerf is wider than the amplitude — no material would remain.');
  } else if (stripWidthAfterKerf < MIN_STRIP_WIDTH) {
    warnings.push('Strips will be thin after the kerf; use a larger amplitude or thinner blade.');
  }
  if (N >= MAX_STRIPS) {
    warnings.push(`Strip count was capped at ${MAX_STRIPS} for performance.`);
  }
  if (wavelength < 4 * A) {
    warnings.push('Wave is tight relative to the strip width; strips get thin on steep sections.');
  }
  if (p.mode === 'finished' && Math.abs(D_f - requestedDepth) > 1e-6) {
    warnings.push(
      `Depth is quantised by plywood thickness: ${fmt(D_f, p.units)} achievable ` +
        `(requested ${fmt(requestedDepth, p.units)}).`,
    );
  }
  if (ratio < p.waveDepthRatio - 1e-9) {
    warnings.push('Wave depth was reduced to keep the design valid.');
  }

  return {
    N,
    amplitude: A,
    waveDepth: w,
    waveDepthRatio: ratio,
    maxWaveRatio,
    sheetWidth: W_s,
    sheetHeight: H_s,
    patternHeight: H_cut,
    finishedHeight,
    finishedWidth: W_f,
    finishedDepth: D_f,
    requestedDepth,
    waste,
    stripWidthAfterKerf,
    wavelength,
    errors,
    warnings,
  };
}
