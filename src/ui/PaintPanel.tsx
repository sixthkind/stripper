import type { ReactNode } from 'react';
import { useStore } from '../state/store';
import { gradientAt, PALETTES } from '../core/paint';
import type { GradientDirection, Paint, PaintFinish, PaintMode, PaintTarget } from '../core/types';
import { NumberField, Segmented, Select } from './fields';
import { WOOD_OPTIONS, WoodSwatch } from './BackplatePanel';
import { Sub } from './Section';
import type { WoodType } from '../core/wood';

const MODES: { value: PaintMode; label: string; hint: string }[] = [
  { value: 'natural', label: 'Natural wood', hint: 'Unfinished plywood' },
  { value: 'solid', label: 'Solid colour', hint: 'Every strip the same colour' },
  { value: 'alternate', label: 'Two-colour alternate', hint: 'Two colours swap from strip to strip' },
  { value: 'gradient', label: 'Gradient', hint: 'Blend smoothly or in steps between colour stops' },
  { value: 'palette', label: 'Palette repeat', hint: 'Cycle through a list of colours in order' },
  { value: 'random', label: 'Random from palette', hint: 'Each strip picks a colour from the palette (no two neighbours alike)' },
  { value: 'bySet', label: 'One colour per rib set', hint: 'The first set of ribs gets the first colour, the second set the second' },
  { value: 'sides', label: 'Different colour each side', hint: 'One colour on every left face and another on every right face' },
];

/** How many colour slots each mode uses: [min, max]. */
const SLOTS: Record<PaintMode, [number, number]> = {
  natural: [0, 0],
  solid: [1, 1],
  alternate: [2, 2],
  gradient: [2, 8],
  palette: [2, 12],
  random: [2, 12],
  bySet: [2, 2],
  sides: [3, 3],
};

const FILL = ['#1f3b57', '#e8b04a', '#c8553d', '#f2ece0'];
/** Pad a colour list up to `min` entries without repeating what's already there. */
function pad(colors: string[], min: number): string[] {
  const out = [...colors];
  for (let i = 0; out.length < min; i++) out.push(FILL[(colors.length + i) % FILL.length]);
  return out;
}

function Preview({ paint }: { paint: Paint }) {
  const cols = paint.colors;
  if (paint.mode === 'gradient') {
    const stops = Array.from({ length: 11 }, (_, i) => `${gradientAt(cols, i / 10)} ${i * 10}%`).join(', ');
    return <div className="paint-preview" style={{ background: `linear-gradient(90deg, ${stops})` }} />;
  }
  return null;
}

interface PaintPanelProps {
  /** Strips (or ribs) in the piece: caps the band and step sliders. */
  stripCount: number;
  /** Paint another part of the design (the grid's ribs) instead of the strips. */
  grid?: { paint: Paint; update: (patch: Partial<Paint>) => void; setNames: [string, string] };
  /** Wood pickers shown above the paint scheme (the rib modes pick a wood per set). */
  woodFields?: ReactNode;
}

export function PaintPanel({ stripCount, grid, woodFields }: PaintPanelProps) {
  const stripPaint = useStore((s) => s.design.paint);
  const gap = useStore((s) => s.design.gap);
  const stripUpdate = useStore((s) => s.updatePaint);
  const paint = grid ? grid.paint : stripPaint;
  const update = grid ? grid.update : stripUpdate;
  const noun = grid ? 'rib' : 'strip';
  const mode = paint.mode;
  const [minSlots, maxSlots] = SLOTS[mode];

  // Make sure the mode has enough colours to work with.
  const colors = pad(paint.colors, minSlots);
  const shown = colors.slice(0, maxSlots);
  const setColor = (i: number, hex: string) => {
    const next = [...colors];
    next[i] = hex;
    update({ colors: next });
  };
  const sides = mode === 'sides';
  const colorNames = [...(grid ? ['Face A', 'Face B'] : ['Left face', 'Right face']), grid ? 'Cut edges' : 'Front edges'];

  return (
    <>
      {woodFields}
      <Select
        label="Paint scheme"
        value={mode}
        onChange={(m) =>
          update({
            mode: m,
            colors: pad(paint.colors, SLOTS[m][0]),
            // The sides scheme has nothing to paint on the front edges alone.
            ...(m === 'sides' && paint.target === 'front' ? { target: 'sides' as const } : {}),
          })
        }
        options={MODES.filter((m) => grid || m.value !== 'bySet').map((m) => ({ value: m.value, label: m.label }))}
      />
      <p className="hint">{grid && sides ? 'One colour on face A of every rib and another on face B' : (MODES.find((m) => m.value === mode)?.hint ?? '').replace(/strip/g, noun)}</p>
      {!grid && (mode === 'natural' || paint.stain) && (
        <div className="row">
          <Select<WoodType>
            label={mode === 'natural' ? 'Wood' : 'Wood under the stain'}
            value={paint.wood}
            onChange={(wood) => update({ wood })}
            options={WOOD_OPTIONS}
          />
          <WoodSwatch wood={paint.wood} />
        </div>
      )}

      {sides && (
        <div className="row">
          {colors.slice(0, paint.target === 'all' ? 3 : 2).map((c, i) => (
            <label key={i} className="field">
              <span className="field-label">{colorNames[i]}</span>
              <input type="color" value={c} onChange={(e) => setColor(i, e.target.value)} title={c} />
            </label>
          ))}
        </div>
      )}
      {sides && !grid && gap === 0 && (
        <p className="hint" title="Side faces are glued together unless you add a gap between strips.">
          With no gap between strips, the side faces only show at the outer edges.
        </p>
      )}

      {mode !== 'natural' && (
        <>
          {!sides && <div className="swatches">
            {shown.map((c, i) => (
              <span key={i} className="swatch-edit">
                <input type="color" value={c} onChange={(e) => setColor(i, e.target.value)} title={mode === 'bySet' && grid ? `${grid.setNames[i]}: ${c}` : c} />
                {shown.length > minSlots && (
                  <button className="x" title="Remove colour" onClick={() => update({ colors: colors.filter((_, j) => j !== i) })}>
                    ×
                  </button>
                )}
              </span>
            ))}
            {shown.length < maxSlots && (
              <button title="Add colour" onClick={() => update({ colors: [...shown, shown[shown.length - 1] ?? '#ffffff'] })}>
                +
              </button>
            )}
            {shown.length > 1 && (
              <button title="Reverse colour order" onClick={() => update({ colors: [...shown].reverse() })}>
                ⇄
              </button>
            )}
          </div>}
          {mode === 'bySet' && grid && (
            <p className="hint">
              {grid.setNames[0]}: first colour. {grid.setNames[1]}: second.
            </p>
          )}
          <Preview paint={{ ...paint, colors: shown }} />

          {maxSlots > 2 && !sides && (
            <Select
              label="Start from palette"
              value=""
              onChange={(name) => name && update({ colors: [...PALETTES[name]] })}
              options={[{ value: '', label: 'Choose…' }, ...Object.keys(PALETTES).map((k) => ({ value: k, label: k }))]}
            />
          )}

          {mode === 'gradient' && (
            <>
              <Select<GradientDirection>
                label="Direction"
                value={paint.direction}
                onChange={(direction) => update({ direction })}
                options={[
                  { value: 'across', label: `Across ${noun}s (one shade per ${noun})` },
                  { value: 'along', label: grid ? 'Up the piece (bottom → top)' : 'Along strips (bottom → top)' },
                  { value: 'diagonal', label: 'Diagonal' },
                ]}
              />
              <NumberField
                label="Steps (0 = smooth)"
                value={paint.steps}
                min={0}
                max={Math.max(12, Math.min(stripCount, 30))}
                step={1}
                slider
                onChange={(v) => update({ steps: Math.round(v) })}
                hint="Quantise the gradient into a few distinct colours, so you only need to mix that many batches of paint"
              />
            </>
          )}

          {(mode === 'alternate' || mode === 'palette' || mode === 'random') && (
            <NumberField
              label={`${grid ? 'Ribs' : 'Strips'} per colour band`}
              value={paint.band}
              min={1}
              max={Math.max(2, Math.min(12, stripCount))}
              step={1}
              slider
              onChange={(v) => update({ band: Math.max(1, Math.round(v)) })}
            />
          )}

          {mode === 'random' && (
            <button onClick={() => update({ seed: 1 + Math.floor(Math.random() * 9999) })}>🎲 Shuffle colours</button>
          )}

          <Sub title="Surfaces" open={paint.target !== 'front'}>
            <Select<PaintTarget>
              label="Paint which surfaces"
              value={sides && paint.target === 'front' ? 'sides' : paint.target}
              onChange={(target) => update({ target })}
              options={
                sides
                  ? [
                      { value: 'sides', label: grid ? 'Rib faces only' : 'Side faces only' },
                      { value: 'all', label: grid ? 'Rib faces and cut edges (third colour)' : 'Side faces and front edges (third colour)' },
                    ]
                  : grid
                    ? [
                        { value: 'front', label: 'Cut edges (relief and rib edges)' },
                        { value: 'sides', label: 'Rib faces (seen through the cells)' },
                        { value: 'all', label: 'Whole rib' },
                      ]
                    : [
                        { value: 'front', label: 'Front edges (the visible relief)' },
                        { value: 'sides', label: 'Side faces (show through gaps / at angles)' },
                        { value: 'all', label: 'Whole strip' },
                      ]
              }
            />
            {!grid && !sides && paint.target === 'sides' && gap === 0 && (
              <p className="hint" title="Side faces are glued together unless you add a gap between strips.">With no gap between strips, this only shows at the outer edges.</p>
            )}
          </Sub>
          <div className="row">
            <Segmented<PaintFinish>
              value={paint.finish}
              onChange={(finish) => update({ finish })}
              options={[
                { value: 'matte', label: 'Matte' },
                { value: 'satin', label: 'Satin' },
                { value: 'gloss', label: 'Gloss' },
              ]}
            />
            <label className="check" title="Translucent: plywood layers and grain show through the colour">
              <input type="checkbox" checked={paint.stain} onChange={(e) => update({ stain: e.target.checked })} /> Stain
            </label>
          </div>
        </>
      )}
    </>
  );
}
