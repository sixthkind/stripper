import { useMemo, useState, type ReactNode } from 'react';
import type { PatternConfig, PresetParams } from '../core/types';
import { Segmented } from './fields';
import { PresetFields } from './PresetFields';
import { heightmapThumb, loadHeightmap } from './loadImage';

/** Preset labels that make sense on a wall-sized field rather than a stack of strips. */
export const FIELD_LABELS = {
  frequency: { label: 'Waves (vertical)', hint: 'Cycles from bottom to top' },
  phaseStep: { label: 'Diagonal drift', hint: 'Shifts the waves as they go across, making them run diagonally (cycles per ply thickness)' },
  cy: { label: 'Centre (vertical)', hint: '0 = bottom, 1 = top' },
};

/** Image picker for a heightmap pattern: load, thumbnail, invert, clear. `children` go under the picker. */
export function HeightmapInput({
  pattern,
  onPattern,
  hint,
  children,
}: {
  pattern: PatternConfig;
  onPattern: (patch: Partial<PatternConfig>) => void;
  /** One line under the picker; longer detail goes in its tooltip. */
  hint: { text: string; title?: string };
  children?: ReactNode;
}) {
  const [error, setError] = useState<string | null>(null);
  const hm = pattern.heightmap;
  const thumb = useMemo(() => (hm ? heightmapThumb(hm) : null), [hm]);
  return (
    <div className="heightmap">
      <p className="hint" title={hint.title}>
        {hint.text}
      </p>
      <input
        type="file"
        accept="image/*"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          try {
            setError(null);
            onPattern({ heightmap: await loadHeightmap(f) });
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      />
      {error && <p className="err">{error}</p>}
      {children}
      <div className="row">
        {hm && thumb ? <img className="thumb" src={thumb} alt={hm.name} /> : <span className="muted">Using a demo dome until you load an image.</span>}
        <label className="check">
          <input type="checkbox" checked={pattern.heightInvert} onChange={(e) => onPattern({ heightInvert: e.target.checked })} />
          Invert
        </label>
        {hm && <button onClick={() => onPattern({ heightmap: null })}>Clear</button>}
      </div>
    </div>
  );
}

/** Relief pattern for the rib modes: a preset or an image heightmap. */
export function PatternSection({
  pattern,
  onPattern,
  onParams,
}: {
  pattern: PatternConfig;
  onPattern: (patch: Partial<PatternConfig>) => void;
  onParams: (patch: Partial<PresetParams>) => void;
}) {
  const kind = pattern.kind === 'heightmap' ? 'heightmap' : 'preset';
  return (
    <>
      <Segmented
        value={kind}
        onChange={(k) => onPattern({ kind: k })}
        options={[
          { value: 'preset', label: 'Presets' },
          { value: 'heightmap', label: 'Image' },
        ]}
      />
      {kind === 'preset' ? (
        <PresetFields pattern={pattern} onPattern={onPattern} onParams={onParams} labels={FIELD_LABELS} />
      ) : (
        <HeightmapInput
          pattern={pattern}
          onPattern={onPattern}
          hint={{ text: 'Brightness sets the depth: white sticks out furthest.', title: 'The image spans the full width, centred vertically.' }}
        />
      )}
    </>
  );
}
