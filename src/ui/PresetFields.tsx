import { EXPERIMENTAL_PRESETS, PRESET_COUNT, PRESET_LABELS } from '../core/patterns/presets';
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
  count: { label: 'Count', min: 1, max: 12, step: 1, hint: 'How many' },
  taperStart: { label: 'Taper starts at', min: 0.02, max: 0.5, step: 0.01, hint: 'How far in from each side the taper begins, as a fraction of the width: 0.5 = from the centre, smaller = only near the sides' },
  taperStrength: { label: 'Taper strength', min: 0, max: 1, step: 0.01, hint: '0 = no taper, 1 = the pattern fades to flat at the sides' },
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
  dunes: ['frequency', 'across', 'warp', 'octaves', 'roughness', 'phaseStep', 'seed'],
  ridges: ['frequency', 'across', 'warp', 'octaves', 'roughness', 'phaseStep', 'seed'],
  terraces: ['count', 'frequency', 'across', 'warp', 'octaves', 'roughness', 'phaseStep', 'seed'],
  pebbles: ['frequency', 'roughness', 'phaseStep', 'seed'],
  spiral: ['across', 'frequency', 'falloff', 'cx', 'cy', 'phaseStep'],
  interference: ['frequency', 'across', 'falloff', 'cx', 'cy', 'phaseStep'],
  raindrops: ['count', 'frequency', 'falloff', 'phaseStep', 'seed'],
  chevron: ['count', 'across', 'frequency', 'phaseStep'],
};

type LabelPatch = Partial<Record<ParamKey, { label: string; hint?: string }>>;

/** Labels for parameters a preset uses in its own way. These win over mode labels. */
const PRESET_LABEL_PATCH: Partial<Record<PresetName, LabelPatch>> = {
  dunes: {
    frequency: { label: 'Dune crests', hint: 'Crests along the length' },
    across: { label: 'Crest wander', hint: 'How often the crest lines bend across the piece' },
    warp: { label: 'Wind strength', hint: 'Bends the crests and steepens the slip face' },
  },
  ridges: {
    frequency: { label: 'Ridges along', hint: 'Mountain ridges along the length' },
    across: { label: 'Ridges across', hint: 'Mountain ridges across the width' },
    octaves: { label: 'Detail (octaves)', hint: 'Layers of smaller ridges (up to 3; finer ones are too tight to saw)' },
  },
  terraces: {
    count: { label: 'Levels', hint: 'Number of flat contour levels' },
    octaves: { label: 'Detail (octaves)', hint: 'Up to 2 layers, so the contour lines stay smooth enough to saw' },
    roughness: { label: 'Roughness', hint: 'How wiggly the contour lines are' },
  },
  pebbles: {
    frequency: { label: 'Pebble size', hint: 'Higher = smaller, more numerous pebbles' },
    roughness: { label: 'Irregularity', hint: '0 = a neat grid of domes, higher = scattered stones' },
    phaseStep: { label: 'Shear per cut', hint: 'Slants the pebble field' },
  },
  spiral: {
    across: { label: 'Arms', hint: 'Number of spiral arms (whole numbers)' },
    frequency: { label: 'Tightness', hint: 'Turns from the centre to the edge' },
    phaseStep: { label: 'Skew per cut', hint: 'Shifts the rings a little from one cut to the next' },
  },
  interference: {
    frequency: { label: 'Rings', hint: 'Ring density around each source' },
    across: { label: 'Source spacing', hint: 'Distance between the two sources (1 = half the width)' },
    cx: { label: 'Centre (across)', hint: 'Midpoint between the two sources' },
  },
  raindrops: {
    count: { label: 'Drops', hint: 'Number of raindrops' },
    frequency: { label: 'Rings', hint: 'Ring density around each drop' },
  },
  chevron: {
    count: { label: 'Chevrons across', hint: 'Number of V shapes across the width' },
    across: { label: 'V depth', hint: 'How far the V bends (2 = one full wave)' },
    frequency: { label: 'Waves along strip', hint: 'Bands along the length' },
  },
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
        onChange={(preset) => {
          onPattern({ preset });
          const count = PRESET_COUNT[preset];
          if (count !== undefined) onParams({ count });
        }}
        options={(Object.keys(PRESET_LABELS) as PresetName[]).map((value) => ({
          value,
          label: PRESET_LABELS[value],
          group: EXPERIMENTAL_PRESETS.includes(value) ? 'Experiments' : undefined,
        }))}
      />
      {PRESET_PARAMS[pattern.preset].map((key) => {
        const m = { ...PARAM_META[key], ...labels?.[key], ...PRESET_LABEL_PATCH[pattern.preset]?.[key] };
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
      {pattern.params.taper &&
        (['taperStart', 'taperStrength'] as const).map((key) => (
          <NumberField
            key={key}
            label={PARAM_META[key].label}
            hint={PARAM_META[key].hint}
            value={pattern.params[key]}
            min={PARAM_META[key].min}
            max={PARAM_META[key].max}
            step={PARAM_META[key].step}
            slider
            onChange={(v) => onParams({ [key]: v })}
          />
        ))}
    </>
  );
}
