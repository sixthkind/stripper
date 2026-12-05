import { PRESET_LABELS } from '../core/patterns/presets';
import type { PatternConfig, PresetName, PresetParams } from '../core/types';
import { NumberField, Select } from './fields';

export type ParamKey = Exclude<keyof PresetParams, 'taper'>;

export const PARAM_META: Record<ParamKey, { label: string; min: number; max: number; step: number; hint: string }> = {
  frequency: { label: 'Waves along strip', min: 0, max: 12, step: 0.1, hint: 'Cycles along the strip length' },
  phaseStep: { label: 'Phase shift per cut', min: -0.25, max: 0.25, step: 0.001, hint: 'How far the wave moves from one cut to the next (cycles). This creates the relief.' },
  across: { label: 'Waves across', min: 0, max: 8, step: 0.05, hint: 'Cycles across the width of the piece' },
  falloff: { label: 'Falloff', min: 0, max: 8, step: 0.1, hint: 'How quickly the ripple fades with distance' },
  cx: { label: 'Centre (across)', min: 0, max: 1, step: 0.01, hint: '0 = left, 1 = right' },
  cy: { label: 'Centre (along)', min: 0, max: 1, step: 0.01, hint: '0 = bottom, 1 = top' },
  seed: { label: 'Seed', min: 1, max: 999, step: 1, hint: 'Random seed' },
  octaves: { label: 'Detail (octaves)', min: 1, max: 6, step: 1, hint: 'Layers of finer noise added on top. 1 = smooth swells; more = more texture.' },
  roughness: { label: 'Roughness', min: 0.1, max: 0.9, step: 0.01, hint: 'How strong each finer layer is' },
  warp: { label: 'Flow / warp', min: 0, max: 4, step: 0.05, hint: 'Bends the noise into swirling, flowing ribbons' },
};

export const PRESET_PARAMS: Record<PresetName, ParamKey[]> = {
  wave: ['frequency', 'phaseStep'],
  standing: ['frequency', 'across', 'phaseStep'],
  ripple: ['frequency', 'phaseStep', 'falloff', 'cx', 'cy'],
  perlin: ['frequency', 'across', 'warp', 'octaves', 'roughness', 'phaseStep', 'seed'],
  flow: ['frequency', 'across', 'warp', 'octaves', 'roughness', 'phaseStep', 'seed'],
  noise: ['frequency', 'across', 'phaseStep', 'seed'],
  chirp: ['frequency', 'phaseStep'],
  diamond: ['frequency', 'phaseStep'],
};

interface Props {
  pattern: PatternConfig;
  onPattern: (patch: Partial<PatternConfig>) => void;
  onParams: (patch: Partial<PresetParams>) => void;
  /** Override a parameter's label and hint (e.g. the grid has no "strips"). */
  labels?: Partial<Record<ParamKey, { label: string; hint?: string }>>;
}

/** Preset picker plus its parameter sliders, random-seed button and side taper. */
export function PresetFields({ pattern, onPattern, onParams, labels }: Props) {
  return (
    <>
      <Select
        label="Preset"
        value={pattern.preset}
        onChange={(preset) => onPattern({ preset })}
        options={(Object.keys(PRESET_LABELS) as PresetName[]).map((value) => ({ value, label: PRESET_LABELS[value] }))}
      />
      {PRESET_PARAMS[pattern.preset].map((key) => {
        const m = { ...PARAM_META[key], ...labels?.[key] };
        return (
          <NumberField
            key={key}
            label={m.label}
            hint={m.hint}
            value={pattern.params[key]}
            min={m.min}
            max={m.max}
            step={m.step}
            slider
            onChange={(v) => onParams({ [key]: v } as Partial<PresetParams>)}
          />
        );
      })}
      {PRESET_PARAMS[pattern.preset].includes('seed') && (
        <button title="Generate a new random variation" onClick={() => onParams({ seed: 1 + Math.floor(Math.random() * 999) })}>
          🎲 New random pattern
        </button>
      )}
      <label className="check">
        <input type="checkbox" checked={pattern.params.taper} onChange={(e) => onParams({ taper: e.target.checked })} />
        Taper towards the sides
      </label>
    </>
  );
}
