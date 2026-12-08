import { useEffect, useMemo, useState } from 'react';
import type { ModelSettings, PatternConfig } from '../core/types';
import { modelHeight, patternDepth } from '../core/patterns/model';
import type { ReliefContext } from '../core/patterns/logo';
import { NumberField, Segmented, Select } from './fields';
import { Sub } from './Section';
import { fieldThumb } from './loadImage';
import { MODEL_ACCEPT, depthThumb, hasMesh, loadModel, rerenderModel } from './loadModel';

const VIEWS: { label: string; yaw: number; pitch: number }[] = [
  { label: 'Front', yaw: 0, pitch: 0 },
  { label: 'Back', yaw: 180, pitch: 0 },
  { label: 'Left', yaw: 90, pitch: 0 },
  { label: 'Right', yaw: -90, pitch: 0 },
  { label: 'Top', yaw: 0, pitch: 90 },
  { label: 'Bottom', yaw: 0, pitch: -90 },
];

/**
 * 3D model picker: load a mesh, choose the view, place it on the piece and set how its depth
 * becomes relief. `strips` enables Shape (cut the piece to the silhouette).
 */
export function ModelInput({
  pattern,
  onPattern,
  strips = false,
  piece,
  context,
}: {
  pattern: PatternConfig;
  onPattern: (patch: Partial<PatternConfig>) => void;
  strips?: boolean;
  piece?: { width: number; height: number };
  context?: ReliefContext;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const m = pattern.model;
  const dm = pattern.depthmap;
  const set = (patch: Partial<ModelSettings>) => onPattern({ model: { ...m, ...patch } });

  // Re-render the loaded mesh when the view changes (debounced: big meshes take a moment).
  useEffect(() => {
    if (!dm || !hasMesh(dm.name)) return;
    const id = setTimeout(() => {
      try {
        const next = rerenderModel(dm.name, m);
        if (next) onPattern({ depthmap: next });
      } catch (err) {
        setError((err as Error).message);
      }
    }, 150);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m.yaw, m.pitch, m.roll]);

  const shown = useMemo(() => depthThumb(patternDepth(pattern)), [dm, m.yaw, m.pitch, m.roll]); // eslint-disable-line react-hooks/exhaustive-deps
  const preview = useMemo(() => {
    if (!piece) return null;
    const f = modelHeight(pattern, piece.width, piece.height, context);
    return fieldThumb(f, piece.width, piece.height);
  }, [pattern, piece, context]);
  const live = dm ? hasMesh(dm.name) : true;
  const mode = strips ? m.mode : 'relief';

  return (
    <div className="heightmap">
      <input
        type="file"
        accept={MODEL_ACCEPT}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          try {
            setError(null);
            setBusy(true);
            onPattern({ depthmap: await loadModel(f, m) });
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      />
      {busy && <p className="hint">Reading the model…</p>}
      {error && <p className="err">{error}</p>}
      <div className="row">
        <img className="thumb" src={shown} alt={dm?.name ?? 'Demo torus'} title="The model as seen from the chosen view: lighter = nearer" />
        {preview && <img className="thumb" src={preview} alt="Relief preview" title="Relief on the piece, smoothed for the saw: white = highest" />}
      </div>
      {!dm && <span className="muted">Using a demo torus until you load a model (STL, OBJ, PLY or glTF .glb).</span>}
      {dm && (
        <div className="row">
          <span className="muted">{dm.name}</span>
          <button onClick={() => onPattern({ depthmap: null })}>Clear</button>
        </div>
      )}

      {strips && (
        <>
          <Segmented
            value={mode}
            onChange={(v) => set({ mode: v })}
            options={[
              { value: 'relief', label: 'Relief' },
              { value: 'shape', label: 'Shape' },
            ]}
          />
          <p className="hint">
            {mode === 'relief'
              ? 'The model stands out of a flat background, like a carved medallion.'
              : 'The piece is cut to the model’s silhouette: strips are cut to length at its edge.'}
          </p>
        </>
      )}

      <h3 className="panel-heading">View</h3>
      {!live && <p className="hint">Load the file again to change the view (saved projects keep only the rendered depth).</p>}
      <Select
        label="Look from"
        value={VIEWS.find((v) => v.yaw === m.yaw && v.pitch === m.pitch)?.label ?? 'Custom'}
        onChange={(label) => {
          const v = VIEWS.find((x) => x.label === label);
          if (v) set({ yaw: v.yaw, pitch: v.pitch });
        }}
        options={[...VIEWS.map((v) => ({ value: v.label, label: v.label })), { value: 'Custom', label: 'Custom' }]}
      />
      <NumberField label="Turn" value={m.yaw} min={-180} max={180} step={5} slider onChange={(yaw) => set({ yaw })} hint="Degrees about the vertical axis" />
      <NumberField label="Tilt" value={m.pitch} min={-90} max={90} step={5} slider onChange={(pitch) => set({ pitch })} hint="Degrees towards or away from you" />
      <NumberField label="Spin" value={m.roll} min={-180} max={180} step={5} slider onChange={(roll) => set({ roll })} hint="Degrees in the picture plane" />

      <h3 className="panel-heading">Placement</h3>
      <Segmented
        value={m.fit}
        onChange={(fit) => set({ fit })}
        options={[
          { value: 'fit', label: 'Fit' },
          { value: 'fill', label: 'Fill' },
          { value: 'stretch', label: 'Stretch' },
          { value: 'custom', label: 'Custom' },
        ]}
      />
      {m.fit === 'custom' && (
        <>
          <NumberField label="Scale" value={m.scale} min={0.05} max={3} step={0.05} slider onChange={(scale) => set({ scale })} hint="1 = the Fit size" />
          <NumberField label="Position X" value={m.x} min={-0.5} max={0.5} step={0.01} slider onChange={(x) => set({ x })} hint="Fraction of the piece width, + moves right" />
          <NumberField label="Position Y" value={m.y} min={-0.5} max={0.5} step={0.01} slider onChange={(y) => set({ y })} hint="Fraction of the piece height, + moves up" />
        </>
      )}

      <h3 className="panel-heading">Depth</h3>
      <NumberField label="Model depth" value={m.depth} min={0.1} max={1} step={0.05} slider onChange={(depth) => set({ depth })} hint="Fraction of the full relief the model uses" />
      <NumberField label="Lift" value={m.lift} min={0} max={1} step={0.05} slider onChange={(lift) => set({ lift })} hint="How far the model's farthest part stands off the background" />
      <NumberField label="Flatten" value={m.flatten} min={0} max={1} step={0.05} slider onChange={(flatten) => set({ flatten })} hint="Squeezes a deep model into a shallow relief (bas-relief), keeping the near detail readable" />
      <label className="check" title="Smooths the model just enough that your saw's minimum radius can follow every cut.">
        <input type="checkbox" checked={m.smooth <= 0} onChange={(e) => set({ smooth: e.target.checked ? 0 : 20 })} />
        Automatic smoothing (smooth for the saw)
      </label>
      {m.smooth > 0 && <NumberField label="Smoothing" value={m.smooth} min={1} max={100} step={1} slider length onChange={(smooth) => set({ smooth })} hint="Detail smaller than about this is blurred away. Small values keep detail the saw may not follow." />}

      {strips && mode === 'shape' && (
        <Sub title="Edge">
          <Select
            label="Edge"
            value={m.edge}
            onChange={(edge) => set({ edge })}
            options={[
              { value: 'stepped', label: 'Stepped (cut strips to length)' },
              { value: 'trim', label: 'Trimmed (cut after glue-up)' },
            ]}
          />
          {m.edge === 'trim' && <NumberField label="Trim allowance" value={m.trimAllowance} min={0} max={30} step={1} length onChange={(trimAllowance) => set({ trimAllowance })} hint="Extra strip length left past the outline, to be cut away" />}
        </Sub>
      )}
    </div>
  );
}
