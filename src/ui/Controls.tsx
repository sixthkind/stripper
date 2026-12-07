import { useEffect, useState, type ReactNode } from 'react';
import type { DesignParams, DimensionMode, PageSize, ViewMode } from '../core/params';
import type { CurveParams, CurvePreset } from '../core/curve';
import { CURVE_PRESETS } from '../core/curve';
import type { SolvedDesign } from '../core/dimensions';
import type { CutLayout } from '../core/cuts';
import { fromMM, toMM, unitLabel, fmt, formatNumber } from '../core/units';
import { clamp } from '../core/util';
import { buildTemplateSVG, downloadSVG, templateFilename } from '../core/template';

type Setter = <K extends keyof DesignParams>(key: K, value: DesignParams[K]) => void;

interface Props {
  params: DesignParams;
  set: Setter;
  setCurve: (patch: Partial<CurveParams>) => void;
  setMode: (v: DimensionMode) => void;
  solved: SolvedDesign;
  layout: CutLayout;
  viewMode: ViewMode;
  setViewMode: (v: ViewMode) => void;
  zoom: number;
  setZoom: (v: number) => void;
  onResetView: () => void;
  onResetParams: () => void;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="section">
      <h2 className="section-title">{title}</h2>
      {children}
    </section>
  );
}

function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="segmented">
      {options.map((o) => (
        <button
          type="button"
          key={o.value}
          className={o.value === value ? 'active' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function LengthInput({
  label,
  valueMM,
  units,
  onChange,
  min = 0,
  max = Infinity,
  disabled = false,
  hint,
}: {
  label: string;
  valueMM: number;
  units: 'mm' | 'in';
  onChange: (mm: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
  hint?: string;
}) {
  const [text, setText] = useState(() => formatNumber(fromMM(valueMM, units), units));
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) setText(formatNumber(fromMM(valueMM, units), units));
  }, [valueMM, units, editing]);

  return (
    <label className={`field ${disabled ? 'field--disabled' : ''}`}>
      <span className="field-label">{label}</span>
      <span className="field-input-wrap">
        <input
          type="number"
          value={text}
          step={units === 'in' ? 0.125 : 1}
          disabled={disabled}
          onFocus={() => setEditing(true)}
          onChange={(e) => {
            const raw = e.target.value;
            setText(raw);
            const v = parseFloat(raw);
            if (Number.isFinite(v)) onChange(clamp(toMM(v, units), min, max));
          }}
          onBlur={() => setEditing(false)}
        />
        <span className="unit-suffix">{unitLabel(units)}</span>
      </span>
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
  disabled = false,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (v: number) => void;
  disabled?: boolean;
}) {
  return (
    <label className={`field ${disabled ? 'field--disabled' : ''}`}>
      <span className="field-label">
        {label}
        <span className="field-value">{display}</span>
      </span>
      <input
        type="range"
        min={min}
        max={Math.max(min, max)}
        step={step}
        value={clamp(value, min, Math.max(min, max))}
        disabled={disabled}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </label>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

function ReadoutItem({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={`readout-item ${wide ? 'readout-item--wide' : ''}`}>
      <span className="readout-label">{label}</span>
      <span className="readout-value">{value}</span>
    </div>
  );
}

export function Controls({
  params: p,
  set,
  setCurve,
  setMode,
  solved: s,
  layout,
  viewMode,
  setViewMode,
  zoom,
  setZoom,
  onResetView,
  onResetParams,
}: Props) {
  const u = p.units;
  const minAmplitude = p.kerf + 3;
  const isSheet = p.mode === 'sheet';
  const ampEditable = isSheet || p.pinAmplitude;
  const showHarmonics = p.curve.preset === 'harmonic' || p.curve.preset === 'complex';

  const handleDownload = () =>
    downloadSVG(buildTemplateSVG(layout, s, p), templateFilename(p, s));

  return (
    <aside className="sidebar">
      <div className="sidebar-inner">
        <Section title="View">
          <Segmented<ViewMode>
            options={[
              { value: '3d', label: '3D model' },
              { value: 'template', label: 'Template' },
              { value: 'split', label: 'Split' },
            ]}
            value={viewMode}
            onChange={setViewMode}
          />
          <div className="button-row">
            <button type="button" className="btn" onClick={onResetView}>
              Reset view
            </button>
            {viewMode !== '3d' && (
              <Segmented<string>
                options={[
                  { value: '0', label: 'Fit' },
                  { value: '0.5', label: '½×' },
                  { value: '1', label: '1×' },
                  { value: '2', label: '2×' },
                  { value: '4', label: '4×' },
                ]}
                value={String(zoom)}
                onChange={(v) => setZoom(parseFloat(v))}
              />
            )}
          </div>
        </Section>

        <Section title="Results">
          <div className="readout-grid">
            <ReadoutItem label="Strips (N)" value={String(s.N)} />
            <ReadoutItem label="Cut lines" value={String(s.N + 1)} />
            <ReadoutItem label="Amplitude / step" value={fmt(s.amplitude, u)} />
            <ReadoutItem label="Wave depth (½ p-p)" value={fmt(s.waveDepth, u)} />
            <ReadoutItem
              wide
              label="Finished W × H × D"
              value={`${fmt(s.finishedWidth, u)} × ${fmt(s.finishedHeight, u)} × ${fmt(s.finishedDepth, u)}`}
            />
            <ReadoutItem
              label="Plywood sheet W × H"
              value={`${fmt(s.sheetWidth, u)} × ${fmt(s.sheetHeight, u)}`}
            />
            <ReadoutItem label="Cut band on sheet" value={fmt(s.patternHeight, u)} />
            <ReadoutItem label="Waste (top + bottom)" value={fmt(s.waste, u)} />
            <ReadoutItem label="Strip after kerf" value={fmt(s.stripWidthAfterKerf, u)} />
            <ReadoutItem label="Wavelength" value={fmt(s.wavelength, u)} />
          </div>

          {s.errors.map((e, i) => (
            <p className="note note--error" key={`e${i}`}>
              ✕ {e}
            </p>
          ))}
          {s.warnings.map((wrn, i) => (
            <p className="note note--warn" key={`w${i}`}>
              ⚠ {wrn}
            </p>
          ))}
        </Section>

        <Section title="Dimensions">
          <Segmented<DimensionMode>
            options={[
              { value: 'sheet', label: 'From plywood sheet' },
              { value: 'finished', label: 'From finished size' },
            ]}
            value={p.mode}
            onChange={setMode}
          />
          <div className="segmented segmented--small">
            <span className="segmented-label">Units</span>
            <Segmented<'mm' | 'in'>
              options={[
                { value: 'in', label: 'in' },
                { value: 'mm', label: 'mm' },
              ]}
              value={u}
              onChange={(v) => set('units', v)}
            />
          </div>

          {isSheet ? (
            <>
              <LengthInput
                label="Sheet width"
                valueMM={p.sheetWidth}
                units={u}
                min={10}
                onChange={(v) => set('sheetWidth', v)}
              />
              <LengthInput
                label="Sheet height"
                valueMM={p.sheetHeight}
                units={u}
                min={10}
                onChange={(v) => set('sheetHeight', v)}
              />
            </>
          ) : (
            <>
              <LengthInput
                label="Finished width"
                valueMM={p.finishedWidth}
                units={u}
                min={10}
                onChange={(v) => set('finishedWidth', v)}
              />
              <LengthInput
                label="Finished depth"
                valueMM={p.finishedDepth}
                units={u}
                min={p.thickness * 2}
                onChange={(v) => set('finishedDepth', v)}
                hint={`Quantised to whole strips: ${fmt(s.finishedDepth, u)} achievable`}
              />
              <LengthInput
                label="Finished height"
                valueMM={s.finishedHeight}
                units={u}
                min={10}
                disabled={p.pinAmplitude}
                onChange={(v) => set('finishedHeight', v)}
                hint={
                  p.pinAmplitude
                    ? 'Derived from the pinned amplitude'
                    : 'Height = amplitude + 2 × wave depth'
                }
              />
              <Toggle
                label="Pin amplitude (derive height instead)"
                checked={p.pinAmplitude}
                onChange={(v) => set('pinAmplitude', v)}
              />
              <p className="section-note">
                All {s.N} strips sit at the same height, so the sheet&apos;s height folds into
                depth. You need a plywood sheet of {fmt(s.sheetWidth, u)} ×{' '}
                {fmt(s.sheetHeight, u)}.
              </p>
            </>
          )}

          <LengthInput
            label="Plywood thickness (T)"
            valueMM={p.thickness}
            units={u}
            min={0.5}
            onChange={(v) => set('thickness', v)}
            hint="Sets the finished depth: depth = strips × T"
          />
        </Section>

        <Section title="Amplitude &amp; wave">
          <LengthInput
            label="Amplitude (strip step)"
            valueMM={s.amplitude}
            units={u}
            min={minAmplitude}
            disabled={!ampEditable}
            onChange={(v) => set('amplitude', v)}
            hint={
              ampEditable
                ? `A length: the step between cut curves and the height of one standing strip. Minimum ${fmt(minAmplitude, u)} (kerf + 3 mm).`
                : 'Derived from the finished size — pin it above to edit'
            }
          />
          <Slider
            label="Wave depth"
            value={p.waveDepthRatio * 100}
            min={0}
            max={s.maxWaveRatio * 100}
            step={0.1}
            display={`${fmt(s.waveDepth, u)}  (${(s.waveDepthRatio * 100).toFixed(1)}%)`}
            onChange={(v) => set('waveDepthRatio', v / 100)}
          />
          <p className="section-note">
            Wave depth is half the peak-to-peak of the cut curves; the slider is a fraction of
            the cut band on the plywood. Strips are pure vertical translations of one curve, so
            they nest exactly on the sheet. When assembled each strip is translated back down,
            so they all lie on one wavy surface — the finished height is amplitude + 2 × wave
            depth, not the sheet height.
          </p>
        </Section>

        <Section title="Pattern">
          <label className="field">
            <span className="field-label">Curve preset</span>
            <select
              value={p.curve.preset}
              onChange={(e) => setCurve({ preset: e.target.value as CurvePreset })}
            >
              {CURVE_PRESETS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <Slider
            label="Frequency (waves across width)"
            value={p.curve.frequency}
            min={0.25}
            max={6}
            step={0.25}
            display={p.curve.frequency.toFixed(2)}
            onChange={(v) => setCurve({ frequency: v })}
          />
          <Slider
            label="Phase"
            value={p.curve.phase}
            min={0}
            max={1}
            step={0.05}
            display={p.curve.phase.toFixed(2)}
            onChange={(v) => setCurve({ phase: v })}
          />
          {showHarmonics && (
            <>
              <Slider
                label="Harmonics"
                value={p.curve.harmonics}
                min={1}
                max={6}
                step={1}
                display={String(p.curve.harmonics)}
                onChange={(v) => setCurve({ harmonics: v })}
              />
              <Slider
                label="Harmonic mix"
                value={p.curve.mix}
                min={0}
                max={1}
                step={0.05}
                display={p.curve.mix.toFixed(2)}
                onChange={(v) => setCurve({ mix: v })}
              />
            </>
          )}
          <Slider
            label="Curve samples"
            value={p.samples}
            min={60}
            max={400}
            step={20}
            display={String(p.samples)}
            onChange={(v) => set('samples', v)}
          />
        </Section>

        <Section title="3D display">
          <Slider
            label="Exploded view (gap)"
            value={p.explode}
            min={0}
            max={Math.max(1, p.thickness * 2)}
            step={0.5}
            display={fmt(p.explode, u)}
            onChange={(v) => set('explode', v)}
          />
          <Toggle label="Cut-edge outlines" checked={p.showEdges} onChange={(v) => set('showEdges', v)} />
          <Toggle label="Alternate wood tones" checked={p.alternateColors} onChange={(v) => set('alternateColors', v)} />
          <Toggle label="Bounding box" checked={p.showBounds} onChange={(v) => set('showBounds', v)} />
        </Section>

        <Section title="Template">
          <LengthInput
            label="Saw kerf"
            valueMM={p.kerf}
            units={u}
            min={0}
            onChange={(v) => set('kerf', v)}
          />
          <Toggle label="Show kerf allowance" checked={p.showKerf} onChange={(v) => set('showKerf', v)} />
          <Toggle label="Strip numbers" checked={p.showStripNumbers} onChange={(v) => set('showStripNumbers', v)} />
          <Toggle label="Dimensions & title block" checked={p.showDimensions} onChange={(v) => set('showDimensions', v)} />

          <div className="divider" />

          <Toggle label="Tile across standard pages" checked={p.tilePrint} onChange={(v) => set('tilePrint', v)} />
          {p.tilePrint && (
            <Segmented<PageSize>
              options={[
                { value: 'letter', label: 'US Letter' },
                { value: 'a4', label: 'A4' },
              ]}
              value={p.pageSize}
              onChange={(v) => set('pageSize', v)}
            />
          )}

          <div className="button-row button-row--stack">
            <button type="button" className="btn btn--primary" onClick={handleDownload}>
              Download 1:1 SVG
            </button>
            <button type="button" className="btn" onClick={() => window.print()}>
              Print / Save as PDF
            </button>
          </div>
          <p className="section-note">
            The SVG uses millimetre units, so one user unit equals one physical millimetre.
            Printing at 100% (no “fit to page”) gives a true-size template. Use the scale bar to
            verify.
          </p>
        </Section>

        <div className="button-row">
          <button type="button" className="btn btn--ghost" onClick={onResetParams}>
            Reset all parameters
          </button>
        </div>
      </div>
    </aside>
  );
}
