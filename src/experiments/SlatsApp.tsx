import { useCallback, useMemo } from 'react';
import { useStore } from '../state/store';
import { buildSlatsPlan } from './slats';
import { validateSlats } from './slatsValidate';
import { buildSlatsTemplate } from './slatsTemplate';
import { SlatsArtwork3D } from './SlatsArtwork3D';
import { plateBox } from '../core/backplate';
import type { SlatsDesign } from '../core/types';
import { RibAppShell } from '../ui/RibAppShell';
import { fmtLen, NumberField, Select } from '../ui/fields';
import { Section, TabbedPanel } from '../ui/Section';
import { PatternSection } from '../ui/PatternSection';
import { BackplatePanel, WOOD_OPTIONS, WoodSwatch } from '../ui/BackplatePanel';

/** Angled slats: identical full-height slats on pivots, each fixed at its own angle. */
export function SlatsApp() {
  const design = useStore((s) => s.design);
  const hover = useStore((s) => s.hoverStrip);
  const setHover = useStore((s) => s.setHoverStrip);
  const s = useStore();
  const g = design.slats;
  const u = design.units;
  const up = (patch: Partial<SlatsDesign>) => s.updatePiece('slats', patch);

  const plan = useMemo(() => buildSlatsPlan(g), [g]);
  const plate = useMemo(() => (design.backplate.enabled ? plateBox(design.backplate, plan) : null), [design.backplate, plan]);
  const issues = useMemo(() => validateSlats(g, plan), [g, plan]);
  const template = useCallback((fills: boolean) => buildSlatsTemplate(g, plan, design.units, { fills }), [g, plan, design.units]);

  const panel = (
    <TabbedPanel>
      <Section title="Size">
        <NumberField label="Width" value={g.width} min={100} length units={u} onChange={(width) => up({ width })} />
        <NumberField label="Height" value={g.height} min={100} length units={u} onChange={(height) => up({ height })} />
        <NumberField label="Plywood thickness (measured)" value={g.thickness} min={3} step={0.1} length units={u} onChange={(thickness) => up({ thickness })} />
        <NumberField label="Slat width" value={g.slatWidth} min={10} max={Math.max(200, g.slatWidth)} step={1} slider length units={u} onChange={(slatWidth) => up({ slatWidth })} />
        <NumberField
          label="Slat spacing"
          value={g.pitch}
          min={10}
          max={Math.max(250, g.pitch)}
          step={1}
          slider
          length
          units={u}
          onChange={(pitch) => up({ pitch })}
          hint={`Pivot to pivot. At least slat width + thickness (${fmtLen(g.slatWidth + g.thickness, u)}) and slats can never touch.`}
        />
        <NumberField label="Rail depth" value={g.railDepth} min={10} step={1} length units={u} onChange={(railDepth) => up({ railDepth })} hint="How far the rails stand out from the wall; the pivots are halfway" />
        <NumberField label="Dowel" value={g.dowel} min={3} max={20} step={0.5} length units={u} onChange={(dowel) => up({ dowel })} />
        <dl className="derived">
          <dt>Slats</dt>
          <dd>
            {plan.slats.length} × {fmtLen(plan.slatLength, u)}
          </dd>
          <dt>Depth</dt>
          <dd>{fmtLen(plan.bounds.max[2], u)}</dd>
        </dl>
        <h3 className="panel-heading">Cutting</h3>
        <NumberField label="Sheet length" value={g.sheet.width} min={100} length units={u} onChange={(width) => up({ sheet: { ...g.sheet, width } })} />
        <NumberField label="Sheet width" value={g.sheet.height} min={100} length units={u} onChange={(height) => up({ sheet: { ...g.sheet, height } })} />
        <NumberField label="Saw kerf" value={g.kerf} min={0} step={0.1} length units={u} onChange={(kerf) => up({ kerf })} />
      </Section>

      <Section title="Shape">
        <Select
          label="Slat angles"
          value={g.mapping}
          onChange={(mapping) => up({ mapping })}
          options={[
            { value: 'relief', label: 'Follow the relief (slope)' },
            { value: 'shade', label: 'Shade: brighter = facing the light' },
          ]}
        />
        {g.mapping === 'relief' ? (
          <NumberField label="Relief" value={g.relief} min={0} max={Math.max(300, g.relief)} step={1} slider length units={u} onChange={(relief) => up({ relief })} hint="Each slat takes the slope of this relief across its column" />
        ) : (
          <NumberField label="Light from the left (°)" value={g.light} min={0} max={80} step={1} slider onChange={(light) => up({ light })} hint="How far round from straight on the main light is" />
        )}
        <NumberField label="Steepest angle (°)" value={g.maxAngle} min={5} max={80} step={1} slider onChange={(maxAngle) => up({ maxAngle })} />
        <p className="hint">One angle per slat, so the picture changes across the piece only: the pattern is averaged down each slat.</p>
      </Section>

      <Section title="Pattern">
        <PatternSection
          pattern={g.pattern}
          onPattern={(p) => s.updatePiecePattern('slats', p)}
          onParams={(p) => s.updatePieceParams('slats', p)}
          piece={{ width: g.width, height: g.height }}
          context={{ swing: g.relief, minRadius: g.minRadius }}
        />
      </Section>

      <Section title="Finish">
        <div className="row">
          <Select label="Slats and rails" value={g.wood} onChange={(wood) => up({ wood })} options={WOOD_OPTIONS} />
          <WoodSwatch wood={g.wood} />
        </div>
      </Section>

      <Section title="Mounts">
        <BackplatePanel plate={plate} />
      </Section>
    </TabbedPanel>
  );

  return (
    <RibAppShell
      name="Angled slats"
      experimental
      issues={issues}
      panel={panel}
      okText="No problems: no slats touch, none hits the wall and everything fits on the sheet."
      bounds={plan.bounds}
      plate={plate}
      artwork={(interactive) => (
        <SlatsArtwork3D plan={plan} wood={g.wood} backplate={design.backplate} plate={plate} hover={interactive ? hover : null} onHover={interactive ? setHover : undefined} />
      )}
      template={template}
      caption={`${plan.slats.length} slats · ${Math.min(...plan.slats.map((x) => x.angle), 0).toFixed(0)}° to ${Math.max(...plan.slats.map((x) => x.angle), 0).toFixed(0)}°`}
    />
  );
}
