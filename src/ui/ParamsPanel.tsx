import { useMemo, useState } from 'react';
import { useStore } from '../state/store';
import { PRESET_LABELS } from '../core/patterns/presets';
import type { CutPlan, PresetName, PresetParams } from '../core/types';
import type { Issue } from '../core/validate';
import { fmtLen, NumberField, Segmented, Select } from './fields';
import { KeyframeEditor } from './KeyframeEditor';
import { PaintPanel } from './PaintPanel';
import { BackplatePanel } from './BackplatePanel';
import type { PlateBox } from '../core/backplate';
import { heightmapThumb, loadHeightmap } from './loadImage';

type ParamKey = Exclude<keyof PresetParams, 'taper'>;

const PARAM_META: Record<ParamKey, { label: string; min: number; max: number; step: number; hint: string }> = {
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

const PRESET_PARAMS: Record<PresetName, ParamKey[]> = {
  wave: ['frequency', 'phaseStep'],
  standing: ['frequency', 'across', 'phaseStep'],
  ripple: ['frequency', 'phaseStep', 'falloff', 'cx', 'cy'],
  perlin: ['frequency', 'across', 'warp', 'octaves', 'roughness', 'phaseStep', 'seed'],
  flow: ['frequency', 'across', 'warp', 'octaves', 'roughness', 'phaseStep', 'seed'],
  noise: ['frequency', 'across', 'phaseStep', 'seed'],
  chirp: ['frequency', 'phaseStep'],
  diamond: ['frequency', 'phaseStep'],
};

function Section({ title, children, open = true }: { title: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details className="section" open={open}>
      <summary>{title}</summary>
      <div className="section-body">{children}</div>
    </details>
  );
}

export function ParamsPanel({ plan, issues, plate }: { plan: CutPlan; issues: Issue[]; plate: PlateBox | null }) {
  const s = useStore();
  const d = s.design;
  const u = d.units;
  const L = plan.layout;
  const [hmError, setHmError] = useState<string | null>(null);
  const hm = d.pattern.heightmap;
  const thumb = useMemo(() => (hm ? heightmapThumb(hm) : null), [hm]);

  return (
    <aside className="panel">
      <Section title="Dimensions">
        <div className="row">
          <Segmented
            value={d.dimMode}
            onChange={(dimMode) => s.update({ dimMode })}
            options={[
              { value: 'sheet', label: 'From sheet' },
              { value: 'finished', label: 'From finished piece' },
            ]}
          />
          <Segmented
            value={u}
            onChange={(units) => s.update({ units })}
            options={[
              { value: 'mm', label: 'mm' },
              { value: 'in', label: 'in' },
            ]}
          />
        </div>
        {d.dimMode === 'sheet' ? (
          <>
            <NumberField label="Sheet width (across strips)" value={d.sheet.width} min={1} length units={u} onChange={(width) => s.updateSheet({ width })} />
            <NumberField label="Sheet length (strip length)" value={d.sheet.length} min={1} length units={u} onChange={(length) => s.updateSheet({ length })} />
          </>
        ) : (
          <>
            <NumberField label="Finished width" value={d.finished.width} min={1} length units={u} onChange={(width) => s.updateFinished({ width })} />
            <NumberField label="Finished height" value={d.finished.height} min={1} length units={u} onChange={(height) => s.updateFinished({ height })} />
          </>
        )}
        <NumberField label="Plywood thickness" value={d.sheet.thickness} min={0.5} step={0.5} length units={u} onChange={(thickness) => s.updateSheet({ thickness })} />
        <NumberField label="Saw kerf" value={d.kerf} min={0} step={0.1} length units={u} onChange={(kerf) => s.update({ kerf })} hint="Material removed by each cut" />

        <dl className="derived">
          <dt>Strips</dt>
          <dd>{L.stripCount}</dd>
          <dt>Finished size</dt>
          <dd>
            {fmtLen(L.finishedWidth, u)} × {fmtLen(L.finishedHeight, u)}
          </dd>
          <dt>{d.dimMode === 'finished' ? 'Sheet needed' : 'Sheet used'}</dt>
          <dd>
            {fmtLen(L.requiredSheetWidth, u)} × {fmtLen(L.sheetLength, u)}
          </dd>
          {d.dimMode === 'sheet' && (
            <>
              <dt>Offcut</dt>
              <dd>{fmtLen(Math.max(0, L.sheetWidth - L.requiredSheetWidth), u)}</dd>
            </>
          )}
        </dl>
      </Section>

      <Section title="Strips & relief">
        <NumberField label="Strip width / depth (mean)" value={d.pitch} min={2} max={200} step={0.5} slider length units={u} onChange={(pitch) => s.update({ pitch })} hint="Average strip width on the sheet, which becomes the average depth of the finished piece" />
        <NumberField label="Amplitude" value={d.amplitude} min={0} max={Math.max(10, d.pitch)} step={0.5} slider length units={u} onChange={(amplitude) => s.update({ amplitude })} hint="How far each cut swings from straight. Larger = deeper relief." />
        <NumberField
          label="Gap between strips"
          value={d.gap}
          min={0}
          max={Math.max(10, d.sheet.thickness * 3)}
          step={0.5}
          slider
          length
          units={u}
          onChange={(gap) => s.update({ gap })}
          hint="Space between strips in the finished piece (use spacers). The pattern stays in place; gaps just leave out slices of it."
        />
        <Select
          label="Depth alignment"
          value={d.alignment}
          onChange={(alignment) => s.update({ alignment })}
          options={[
            { value: 'back', label: 'Flat back (wall mount)' },
            { value: 'front', label: 'Flat front' },
            { value: 'center', label: 'Centred' },
            { value: 'sheet', label: 'Follow cut pattern' },
          ]}
        />
        {d.alignment === 'sheet' && (
          <label className="check" title="Tilt each strip slightly into the pose it settles in when laid back-down on a flat board: two contact points with its weight balanced between them. The whole back then sits on one plane, ready to mount on a board.">
            <input type="checkbox" checked={d.restOnBack} onChange={(e) => s.update({ restOnBack: e.target.checked })} />
            Rest on back (flat for board mounting)
          </label>
        )}
        <label className="check">
          <input type="checkbox" checked={d.straightEdges} onChange={(e) => s.update({ straightEdges: e.target.checked })} />
          Keep outer sheet edges straight
        </label>
        <details className="sub">
          <summary>Limits & rendering</summary>
          <NumberField label="Min strip width" value={d.minStripWidth} min={0} step={0.5} length units={u} onChange={(minStripWidth) => s.update({ minStripWidth })} />
          <NumberField label="Min cut radius" value={d.minRadius} min={0} step={1} length units={u} onChange={(minRadius) => s.update({ minRadius })} hint="Tightest curve your saw can follow" />
          <NumberField label="Plies (render)" value={d.plies} min={1} max={25} step={1} onChange={(plies) => s.update({ plies: Math.round(plies) })} />
          <NumberField label="Curve samples" value={d.samples} min={16} max={600} step={1} onChange={(samples) => s.update({ samples: Math.round(samples) })} />
        </details>
      </Section>

      <Section title="Pattern">
        <Segmented
          value={d.pattern.kind}
          onChange={(kind) => s.updatePattern({ kind })}
          options={[
            { value: 'preset', label: 'Presets' },
            { value: 'keyframes', label: 'Hand-drawn' },
            { value: 'heightmap', label: 'Image' },
          ]}
        />
        {d.pattern.kind === 'preset' && (
          <>
            <Select
              label="Preset"
              value={d.pattern.preset}
              onChange={(preset) => s.updatePattern({ preset })}
              options={(Object.keys(PRESET_LABELS) as PresetName[]).map((value) => ({ value, label: PRESET_LABELS[value] }))}
            />
            {PRESET_PARAMS[d.pattern.preset].map((key) => {
              const m = PARAM_META[key];
              return (
                <NumberField
                  key={key}
                  label={m.label}
                  hint={m.hint}
                  value={d.pattern.params[key]}
                  min={m.min}
                  max={m.max}
                  step={m.step}
                  slider
                  onChange={(v) => s.updateParams({ [key]: v } as Partial<PresetParams>)}
                />
              );
            })}
            {PRESET_PARAMS[d.pattern.preset].includes('seed') && (
              <button
                title="Generate a new random variation"
                onClick={() => s.updateParams({ seed: 1 + Math.floor(Math.random() * 999) })}
              >
                🎲 New random pattern
              </button>
            )}
            <label className="check">
              <input type="checkbox" checked={d.pattern.params.taper} onChange={(e) => s.updateParams({ taper: e.target.checked })} />
              Taper towards the sides
            </label>
          </>
        )}
        {d.pattern.kind === 'keyframes' && (
          <KeyframeEditor
            keys={d.pattern.keys}
            smooth={d.pattern.keySmooth}
            stripCount={L.stripCount}
            selected={s.selectedKey}
            onSelect={s.setSelectedKey}
            onChange={(keys) => s.updatePattern({ keys })}
            onSmooth={(keySmooth) => s.updatePattern({ keySmooth })}
          />
        )}
        {d.pattern.kind === 'heightmap' && (
          <div className="heightmap">
            <p className="hint">
              Brightness sets each strip's width, so the front relief follows the image. Use “Flat back” alignment to see it as
              intended. Amplitude sets how much deeper white is than mid-grey.
            </p>
            <input
              type="file"
              accept="image/*"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  setHmError(null);
                  s.updatePattern({ heightmap: await loadHeightmap(f) });
                } catch (err) {
                  setHmError((err as Error).message);
                }
              }}
            />
            {hmError && <p className="err">{hmError}</p>}
            {hm && (() => {
              const imgH = L.finishedWidth * (hm.h / Math.max(1, hm.w));
              const fit =
                Math.abs(imgH - L.finishedHeight) < 1
                  ? 'fits the piece exactly'
                  : imgH < L.finishedHeight
                    ? 'centred; its top and bottom edge rows continue to the strip ends'
                    : 'centred; top and bottom are cropped';
              return (
                <p className="hint">
                  Image spans the full width at its own proportions: {fmtLen(L.finishedWidth, u)} × {fmtLen(imgH, u)} on a{' '}
                  {fmtLen(L.finishedWidth, u)} × {fmtLen(L.finishedHeight, u)} piece ({fit}).
                </p>
              );
            })()}
            <div className="row">
              {hm && thumb ? (
                <img className="thumb" src={thumb} alt={hm.name} />
              ) : (
                <span className="muted">Using a demo dome until you load an image.</span>
              )}
              <label className="check">
                <input type="checkbox" checked={d.pattern.heightInvert} onChange={(e) => s.updatePattern({ heightInvert: e.target.checked })} />
                Invert
              </label>
              {d.pattern.heightmap && <button onClick={() => s.updatePattern({ heightmap: null })}>Clear</button>}
            </div>
          </div>
        )}
      </Section>

      <Section title="Wood & paint" open={d.paint.mode !== 'natural'}>
        <PaintPanel stripCount={L.stripCount} />
      </Section>

      <Section title="Backplate" open={d.backplate.enabled}>
        <BackplatePanel plate={plate} />
      </Section>

      <Section title={`Checks${issues.length ? ` (${issues.length})` : ''}`}>
        {issues.length === 0 ? (
          <p className="ok">No problems: every strip is wide enough and every cut is within the saw's radius.</p>
        ) : (
          <ul className="issues">
            {issues.map((i, n) => (
              <li
                key={n}
                className={i.severity}
                onMouseEnter={() => i.strip !== undefined && s.setHoverStrip(i.strip)}
                onMouseLeave={() => s.setHoverStrip(null)}
              >
                {i.message}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </aside>
  );
}
