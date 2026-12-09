import { useCallback, useMemo, useState } from 'react';
import { useStore } from '../state/store';
import { buildHalftonePlan } from './halftone';
import { MIN_FLOOR, validateHalftone } from './halftoneValidate';
import { buildHalftoneTemplate } from './halftoneTemplate';
import { HalftoneArtwork3D } from './HalftoneArtwork3D';
import { plateBox } from '../core/backplate';
import type { HalftoneDesign } from '../core/types';
import { RibAppShell } from '../ui/RibAppShell';
import { fmtLen, NumberField, Select } from '../ui/fields';
import { Section, TabbedPanel } from '../ui/Section';
import { PatternSection } from '../ui/PatternSection';
import { BackplatePanel, WOOD_OPTIONS, WoodSwatch } from '../ui/BackplatePanel';

/** Read "10, 15, 20" as bit sizes; anything else is ignored. */
function parseBits(text: string): number[] {
  return text
    .split(/[\s,;]+/)
    .map(Number)
    .filter((v) => Number.isFinite(v) && v > 0);
}

/** Halftone drill panel: hole size or depth follows the pattern. */
export function HalftoneApp() {
  const design = useStore((s) => s.design);
  const s = useStore();
  const g = design.halftone;
  const u = design.units;
  const up = (patch: Partial<HalftoneDesign>) => s.updatePiece('halftone', patch);
  const [bitsText, setBitsText] = useState(g.bits.join(', '));

  const plan = useMemo(() => buildHalftonePlan(g), [g]);
  const plate = useMemo(() => (design.backplate.enabled ? plateBox(design.backplate, plan) : null), [design.backplate, plan]);
  const issues = useMemo(() => validateHalftone(g, plan), [g, plan]);
  const template = useCallback((fills: boolean) => buildHalftoneTemplate(g, plan, design.units, { fills }), [g, plan, design.units]);

  const panel = (
    <TabbedPanel>
      <Section title="Size">
        <NumberField label="Width" value={g.width} min={100} length units={u} onChange={(width) => up({ width })} />
        <NumberField label="Height" value={g.height} min={100} length units={u} onChange={(height) => up({ height })} />
        <NumberField label="Panel thickness (measured)" value={g.thickness} min={3} step={0.1} length units={u} onChange={(thickness) => up({ thickness })} />
        <NumberField label="Hole spacing" value={g.pitch} min={10} max={Math.max(150, g.pitch)} step={1} slider length units={u} onChange={(pitch) => up({ pitch })} hint="Centre to centre, between neighbouring holes" />
        <Select
          label="Grid"
          value={g.layout}
          onChange={(layout) => up({ layout })}
          options={[
            { value: 'hex', label: 'Hexagonal (classic halftone)' },
            { value: 'square', label: 'Square' },
          ]}
        />
        <NumberField label="Edge margin" value={g.margin} min={0} step={1} length units={u} onChange={(margin) => up({ margin })} hint="No hole comes closer than this to the edge" />
        <dl className="derived">
          <dt>Holes</dt>
          <dd>{plan.holes.length}</dd>
          <dt>Largest hole</dt>
          <dd>{fmtLen(plan.maxDiameter, u)}</dd>
        </dl>
      </Section>

      <Section title="Shape">
        <Select
          label="The pattern sets"
          value={g.mode}
          onChange={(mode) => up({ mode })}
          options={[
            { value: 'size', label: 'Hole size (through holes)' },
            { value: 'depth', label: 'Hole depth (one bit, blind holes)' },
          ]}
        />
        {g.mode === 'size' ? (
          <label className="field">
            <span className="field-label">Your bits (mm)</span>
            <input
              value={bitsText}
              onChange={(e) => {
                setBitsText(e.target.value);
                const bits = parseBits(e.target.value);
                if (bits.length) up({ bits });
              }}
              onBlur={() => setBitsText(g.bits.join(', '))}
            />
          </label>
        ) : (
          <>
            <NumberField label="Bit" value={g.depthBit} min={3} step={1} length units={u} onChange={(depthBit) => up({ depthBit })} />
            <NumberField
              label="Deepest hole"
              value={g.maxDepth}
              min={1}
              max={Math.max(1, g.thickness)}
              step={0.5}
              slider
              length
              units={u}
              onChange={(maxDepth) => up({ maxDepth })}
              hint={`Leave at least ${fmtLen(MIN_FLOOR, u)} under the holes: at most ${fmtLen(g.thickness - MIN_FLOOR, u)}.`}
            />
            <NumberField label="Depth-stop settings" value={g.depthSteps} min={1} max={10} step={1} slider onChange={(depthSteps) => up({ depthSteps: Math.round(depthSteps) })} />
          </>
        )}
        <NumberField label="Wood between holes" value={g.minWeb} min={1} max={20} step={0.5} length units={u} onChange={(minWeb) => up({ minWeb })} hint="Bits wider than spacing minus this are not used" />
        <dl className="derived">
          <dt>{g.mode === 'size' ? 'Bits' : 'Depths'}</dt>
          <dd>{plan.levels.map((v, i) => `${plan.letters[i]} ${fmtLen(v, u)} × ${plan.counts[i]}`).join(', ') || '-'}</dd>
        </dl>
      </Section>

      <Section title="Pattern">
        <p className="hint">Where the pattern is high the holes are big (or deep).</p>
        <PatternSection
          pattern={g.pattern}
          onPattern={(p) => s.updatePiecePattern('halftone', p)}
          onParams={(p) => s.updatePieceParams('halftone', p)}
          piece={{ width: g.width, height: g.height }}
          context={{ swing: 60, minRadius: g.minRadius }}
        />
      </Section>

      <Section title="Finish">
        <div className="row">
          <Select label="Panel" value={g.wood} onChange={(wood) => up({ wood })} options={WOOD_OPTIONS} />
          <WoodSwatch wood={g.wood} />
        </div>
        <p className="hint">For through holes, turn on the backplate in Mounts and make it dark, so the holes read as dots.</p>
      </Section>

      <Section title="Mounts">
        <BackplatePanel plate={plate} />
      </Section>
    </TabbedPanel>
  );

  return (
    <RibAppShell
      name="Halftone panel"
      experimental
      issues={issues}
      panel={panel}
      okText="No problems: every bit fits the spacing and every hole keeps its wood."
      bounds={plan.bounds}
      plate={plate}
      artwork={() => <HalftoneArtwork3D plan={plan} wood={g.wood} backplate={design.backplate} plate={plate} />}
      template={template}
      caption={`${plan.holes.length} holes · ${plan.levels.filter((_, i) => plan.counts[i]).length} ${g.mode === 'size' ? 'bits' : 'depths'}`}
    />
  );
}
