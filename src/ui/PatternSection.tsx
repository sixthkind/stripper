import { useMemo, useState } from 'react';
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
  const [hmError, setHmError] = useState<string | null>(null);
  const hm = pattern.heightmap;
  const thumb = useMemo(() => (hm ? heightmapThumb(hm) : null), [hm]);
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
        <div className="heightmap">
          <p className="hint">Brightness sets the depth: white sticks out furthest. The image spans the full width, centred vertically.</p>
          <input
            type="file"
            accept="image/*"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                setHmError(null);
                onPattern({ heightmap: await loadHeightmap(f) });
              } catch (err) {
                setHmError((err as Error).message);
              }
            }}
          />
          {hmError && <p className="err">{hmError}</p>}
          <div className="row">
            {hm && thumb ? <img className="thumb" src={thumb} alt={hm.name} /> : <span className="muted">Using a demo dome until you load an image.</span>}
            <label className="check">
              <input type="checkbox" checked={pattern.heightInvert} onChange={(e) => onPattern({ heightInvert: e.target.checked })} />
              Invert
            </label>
            {hm && <button onClick={() => onPattern({ heightmap: null })}>Clear</button>}
          </div>
        </div>
      )}
    </>
  );
}
