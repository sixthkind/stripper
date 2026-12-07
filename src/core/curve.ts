/**
 * The generating curve g(x) in [-1, 1]. Every cut line is a pure vertical
 * translation of this curve by one amplitude step, so cut lines can never
 * cross and strip i's top cut is exactly strip i+1's bottom cut.
 */
export type CurvePreset = 'sine' | 'triangle' | 'harmonic' | 'complex' | 'flat';

export interface CurveParams {
  preset: CurvePreset;
  /** cycles across the sheet width */
  frequency: number;
  /** fraction of a cycle, 0..1 */
  phase: number;
  /** number of harmonics for the harmonic / complex presets */
  harmonics: number;
  /** strength of the extra harmonics, 0..1 */
  mix: number;
}

/** t in [0, 1] -> value in [-1, 1] */
export type CurveFn = (t: number) => number;

export const DEFAULT_CURVE: CurveParams = {
  preset: 'sine',
  frequency: 1.5,
  phase: 0,
  harmonics: 3,
  mix: 0.45,
};

export const CURVE_PRESETS: { value: CurvePreset; label: string }[] = [
  { value: 'sine', label: 'Sine' },
  { value: 'triangle', label: 'Triangle' },
  { value: 'harmonic', label: 'Harmonic' },
  { value: 'complex', label: 'Complex' },
  { value: 'flat', label: 'Flat (test)' },
];

export function makeCurve(p: CurveParams): CurveFn {
  const raw = (t: number): number => {
    const th = 2 * Math.PI * (p.frequency * t + p.phase);
    switch (p.preset) {
      case 'flat':
        return 0;
      case 'triangle':
        return (2 / Math.PI) * Math.asin(Math.sin(th));
      case 'harmonic': {
        let s = 0;
        for (let k = 1; k <= Math.max(1, Math.round(p.harmonics)); k++) {
          s += (Math.pow(p.mix, k - 1) / k) * Math.sin(k * th);
        }
        return s;
      }
      case 'complex':
        return (
          Math.sin(th) +
          p.mix * Math.sin(2.7 * th + 1.3) +
          0.5 * p.mix * Math.sin(5.3 * th + 0.4)
        );
      case 'sine':
      default:
        return Math.sin(th);
    }
  };

  // Normalise so the requested wave depth is exactly the peak deviation.
  let peak = 0;
  const STEPS = 1024;
  for (let i = 0; i <= STEPS; i++) peak = Math.max(peak, Math.abs(raw(i / STEPS)));
  const norm = peak > 1e-9 ? 1 / peak : 0;

  return (t: number) => raw(t) * norm;
}
