import { ModelInput } from './ModelInput';
import { useMemo, useState, type ReactNode } from 'react';
import type { ImageMode, ImageSettings, PatternConfig, PresetParams } from '../core/types';
import { imageHeight, type ReliefContext } from '../core/patterns/logo';
import { NumberField, Segmented, Select } from './fields';
import { Group, Sub } from './Section';
import { PresetFields } from './PresetFields';
import { fieldThumb, heightmapThumb, loadHeightmap } from './loadImage';

/** Preset labels that make sense on a wall-sized field rather than a stack of strips. */
export const FIELD_LABELS = {
  frequency: { label: 'Waves (vertical)', hint: 'Cycles from bottom to top' },
  phaseStep: { label: 'Diagonal drift', hint: 'Shifts the waves as they go across, making them run diagonally (cycles per ply thickness)' },
  cy: { label: 'Centre (vertical)', hint: '0 = bottom, 1 = top' },
};

const MODE_HINT: Record<ImageMode, string> = {
  logo: 'High-contrast logo: black and white only. The logo rises from the background on the edge curve you choose.',
  shape: 'The piece is cut to the logo: strips are cut to length at its edge and the rest is waste.',
  outline: 'Separates the logo from the surround with a gap, so it reads as an outline.',
  grayscale: 'Brightness sets the depth directly: white sticks out furthest.',
};

/**
 * Image picker for a heightmap pattern: load, how it is read (logo / shape / outline / grayscale),
 * placement, edge curve and waves. `strips` enables the modes that cut the strips short.
 * `piece` is the finished piece, for the placement preview. `children` go under the picker.
 */
export function HeightmapInput({
  pattern,
  onPattern,
  onParams,
  strips = false,
  piece,
  context,
  children,
}: {
  pattern: PatternConfig;
  onPattern: (patch: Partial<PatternConfig>) => void;
  onParams?: (patch: Partial<PresetParams>) => void;
  strips?: boolean;
  piece?: { width: number; height: number };
  /** Relief swing and saw radius, which size the automatic rise width. */
  context?: ReliefContext;
  children?: ReactNode;
}) {
  const [error, setError] = useState<string | null>(null);
  const hm = pattern.heightmap;
  const im = pattern.image;
  const set = (patch: Partial<ImageSettings>) => onPattern({ image: { ...im, ...patch } });
  const gray = im.mode === 'grayscale';
  const thumb = useMemo(() => (hm ? heightmapThumb(hm, gray ? null : { threshold: im.threshold, invert: pattern.heightInvert }) : null), [hm, gray, im.threshold, pattern.heightInvert]);
  const preview = useMemo(() => {
    if (!piece) return null;
    const f = imageHeight(pattern, piece.width, piece.height, undefined, context);
    return fieldThumb(f, piece.width, piece.height);
  }, [pattern, piece, context]);
  const cuts = im.mode === 'shape' || (im.mode === 'outline' && im.outline.style === 'through');
  const modes: { value: ImageMode; label: string }[] = strips
    ? [
        { value: 'logo', label: 'Logo' },
        { value: 'shape', label: 'Shape' },
        { value: 'outline', label: 'Outline' },
        { value: 'grayscale', label: 'Gray' },
      ]
    : [
        { value: 'logo', label: 'Logo' },
        { value: 'outline', label: 'Outline' },
        { value: 'grayscale', label: 'Gray' },
      ];
  const mode = !strips && im.mode === 'shape' ? 'logo' : im.mode;
  const pickMode = (m: ImageMode) => {
    // An outline reads best with the logo flush with the surround; other modes start raised.
    set({ mode: m, logoHeight: m === 'outline' ? 0 : im.mode === 'outline' ? 1 : im.logoHeight, outline: { ...im.outline, style: strips ? im.outline.style : 'groove' } });
  };
  const wv = im.waves;
  const setWaves = (patch: Partial<ImageSettings['waves']>) => set({ waves: { ...wv, ...patch } });

  return (
    <div className="heightmap">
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
      <div className="row">
        {hm && thumb ? <img className="thumb" src={thumb} alt={hm.name} title={gray ? hm.name : 'Black = logo, white = background'} /> : <span className="muted">Using a demo dome until you load an image.</span>}
        {preview && <img className="thumb" src={preview} alt="Relief preview" title="Relief on the piece: white = highest" />}
      </div>
      <div className="row">
        {hm && <button onClick={() => onPattern({ heightmap: null })}>Clear</button>}
      </div>

      <Segmented value={mode} onChange={pickMode} options={modes} />
      <p className="hint">{MODE_HINT[mode]}</p>

      {!gray && (
        <>
          <label className="check" title="Which colour is the logo is picked from the image border; tick this to swap.">
            <input type="checkbox" checked={pattern.heightInvert} onChange={(e) => onPattern({ heightInvert: e.target.checked })} />
            Swap logo and background
          </label>
          <label className="check">
            <input type="checkbox" checked={im.threshold < 0} onChange={(e) => set({ threshold: e.target.checked ? -1 : 0.5 })} />
            Automatic black / white cut-off
          </label>
          {im.threshold >= 0 && <NumberField label="Cut-off" value={im.threshold} min={0.02} max={0.98} step={0.02} slider onChange={(threshold) => set({ threshold })} hint="Brightness below this is dark" />}
        </>
      )}
      {gray && (
        <label className="check">
          <input type="checkbox" checked={pattern.heightInvert} onChange={(e) => onPattern({ heightInvert: e.target.checked })} />
          Invert
        </label>
      )}

      <h3 className="panel-heading">Placement</h3>
      <Segmented
        value={im.fit}
        onChange={(fit) => set({ fit })}
        options={[
          { value: 'fit', label: 'Fit' },
          { value: 'fill', label: 'Fill' },
          { value: 'stretch', label: 'Stretch' },
          { value: 'custom', label: 'Custom' },
        ]}
      />
      <p className="hint">
        {im.fit === 'fit' && 'The whole image sits inside the piece, proportions kept.'}
        {im.fit === 'fill' && 'The image covers the piece, proportions kept; the overflow is cropped.'}
        {im.fit === 'stretch' && 'The image is stretched to the piece, ignoring its proportions.'}
        {im.fit === 'custom' && 'Size and position the image yourself.'}
      </p>
      {im.fit === 'custom' && (
        <>
          <NumberField label="Scale" value={im.scale} min={0.05} max={3} step={0.05} slider onChange={(scale) => set({ scale })} hint="1 = the Fit size" />
          <NumberField label="Position X" value={im.x} min={-0.5} max={0.5} step={0.01} slider onChange={(x) => set({ x })} hint="Fraction of the piece width, + moves right" />
          <NumberField label="Position Y" value={im.y} min={-0.5} max={0.5} step={0.01} slider onChange={(y) => set({ y })} hint="Fraction of the piece height, + moves up" />
        </>
      )}

      {!gray && (
        <>
          <h3 className="panel-heading">Edge curve</h3>
          <Select
            label="Profile"
            value={im.curve}
            onChange={(curve) => set({ curve })}
            options={[
              { value: 'smooth', label: 'Smooth (S-curve)' },
              { value: 'linear', label: 'Straight slope' },
              { value: 'round', label: 'Rounded (bullnose)' },
              { value: 'cove', label: 'Cove (concave)' },
            ]}
          />
          <label className="check" title="Picks the narrowest rise your saw's minimum radius can follow, so every ridge comes out smooth.">
            <input type="checkbox" checked={im.ramp <= 0} onChange={(e) => set({ ramp: e.target.checked ? 0 : 60 })} />
            Automatic rise width (smooth for the saw)
          </label>
          {im.ramp > 0 && <NumberField label="Rise width" value={im.ramp} min={5} max={300} step={1} slider length onChange={(ramp) => set({ ramp })} hint="How far the surface takes to climb from the background to the logo. The same for every ridge. Narrow rises need tighter saw curves." />}
          <Select
            label="Rise sits"
            value={im.rampAt}
            onChange={(rampAt) => set({ rampAt })}
            options={[
              { value: 'centre', label: 'Centred on the edge' },
              { value: 'inside', label: 'Inside the logo' },
              { value: 'outside', label: 'Outside the logo' },
            ]}
          />
          <NumberField label="Logo height" value={im.logoHeight} min={0} max={1} step={0.05} slider onChange={(logoHeight) => set({ logoHeight })} hint="Fraction of the full relief. 0 = flush with the background." />
          <NumberField label="Pillow" value={im.dome} min={0} max={1} step={0.05} slider onChange={(dome) => set({ dome })} hint="Rounds the top of the logo towards its middle" />
        </>
      )}

      {mode === 'outline' && (
        <>
          <h3 className="panel-heading">Outline</h3>
          {strips && (
            <Segmented
              value={im.outline.style}
              onChange={(style) => set({ outline: { ...im.outline, style } })}
              options={[
                { value: 'through', label: 'Through gap' },
                { value: 'groove', label: 'Groove' },
              ]}
            />
          )}
          <p className="hint">
            {im.outline.style === 'through' || !strips
              ? !strips
                ? 'A narrow channel runs round the logo.'
                : 'Strips are cut apart around the logo; the logo and surround mount on a backplate.'
              : 'A narrow channel runs round the logo; the strips stay whole.'}
          </p>
          <NumberField label="Gap width" value={im.outline.gap} min={1} max={60} step={0.5} slider length onChange={(gap) => set({ outline: { ...im.outline, gap } })} />
        </>
      )}
      {strips && cuts && (
        <>
          <Select
            label="Edge"
            value={im.edge}
            onChange={(edge) => set({ edge })}
            options={[
              { value: 'stepped', label: 'Stepped (cut strips to length)' },
              { value: 'trim', label: 'Trimmed (cut after glue-up)' },
            ]}
          />
          {im.edge === 'trim' ? (
            <NumberField label="Trim allowance" value={im.trimAllowance} min={0} max={30} step={1} length onChange={(trimAllowance) => set({ trimAllowance })} hint="Extra strip length left past the outline, to be cut away" />
          ) : (
            <p className="hint">Each strip is cut square at the outline, so the edge steps one ply at a time.</p>
          )}
        </>
      )}

      {!gray && (
        <Sub title="Waves around the logo">
          <label className="check">
            <input type="checkbox" checked={wv.enabled} onChange={(e) => setWaves({ enabled: e.target.checked })} />
            Add waves
          </label>
          {wv.enabled && (
            <Group>
              <Select
                label="Waves"
                value={wv.source}
                onChange={(source) => setWaves({ source })}
                options={[
                  { value: 'contour', label: 'Ripples echoing the logo' },
                  { value: 'preset', label: 'Pattern preset' },
                ]}
              />
              {wv.source === 'preset' && onParams && <PresetFields pattern={pattern} onPattern={onPattern} onParams={onParams} labels={FIELD_LABELS} />}
              <Select
                label="Where"
                value={wv.region}
                onChange={(region) => setWaves({ region })}
                options={[
                  { value: 'outside', label: 'Around the logo' },
                  { value: 'inside', label: 'Inside the logo' },
                  { value: 'both', label: 'Both' },
                ]}
              />
              <NumberField label="Strength" value={wv.amount} min={0} max={1} step={0.05} slider onChange={(amount) => setWaves({ amount })} hint="Fraction of the full relief" />
              <NumberField label="Calm margin" value={wv.clear} min={0} max={200} step={1} slider length onChange={(clear) => setWaves({ clear })} hint="Flat band kept clear right next to the logo edge" />
              <NumberField label="Fade distance" value={wv.falloff} min={0} max={800} step={5} slider length onChange={(falloff) => setWaves({ falloff })} hint="How far the waves reach before dying away, like the ripple falloff. 0 = they never fade." />
              {wv.source === 'contour' && <NumberField label="Wavelength" value={wv.wavelength} min={5} max={400} step={1} slider length onChange={(wavelength) => setWaves({ wavelength })} />}
            </Group>
          )}
        </Sub>
      )}
      {children}
    </div>
  );
}

/** Relief pattern for the rib modes: a preset or an image heightmap. */
export function PatternSection({
  pattern,
  onPattern,
  onParams,
  piece,
  context,
}: {
  pattern: PatternConfig;
  onPattern: (patch: Partial<PatternConfig>) => void;
  onParams: (patch: Partial<PresetParams>) => void;
  piece?: { width: number; height: number };
  context?: ReliefContext;
}) {
  const kind = pattern.kind === 'heightmap' || pattern.kind === 'model' ? pattern.kind : 'preset';
  return (
    <>
      <Segmented
        value={kind}
        onChange={(k) => onPattern({ kind: k })}
        options={[
          { value: 'preset', label: 'Presets' },
          { value: 'heightmap', label: 'Image' },
          { value: 'model', label: '3D model' },
        ]}
      />
      {kind === 'preset' ? (
        <PresetFields pattern={pattern} onPattern={onPattern} onParams={onParams} labels={FIELD_LABELS} />
      ) : kind === 'model' ? (
        <ModelInput pattern={pattern} onPattern={onPattern} piece={piece} context={context} />
      ) : (
        <HeightmapInput pattern={pattern} onPattern={onPattern} onParams={onParams} piece={piece} context={context} />
      )}
    </>
  );
}
