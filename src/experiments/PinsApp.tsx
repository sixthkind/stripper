import { useCallback, useMemo } from 'react';
import { useStore } from '../state/store';
import { buildPinsPlan } from './pins';
import { MAX_SLENDER, validatePins } from './pinsValidate';
import { buildPinsTemplate } from './pinsTemplate';
import { PinsArtwork3D } from './PinsArtwork3D';
import { plateBox } from '../core/backplate';
import type { PinsDesign } from '../core/types';
import { RibAppShell } from '../ui/RibAppShell';
import { fmtLen, NumberField, Select } from '../ui/fields';
import { Section, TabbedPanel } from '../ui/Section';
import { PatternSection } from '../ui/PatternSection';
import { BackplatePanel, WOOD_OPTIONS, WoodSwatch } from '../ui/BackplatePanel';

/** Pin-art: square ply pins cut to a few lengths and glued end-on to a board. */
export function PinsApp() {
  const design = useStore((s) => s.design);
  const s = useStore();
  const g = design.pins;
  const u = design.units;
  const up = (patch: Partial<PinsDesign>) => s.updatePiece('pins', patch);

  const plan = useMemo(() => buildPinsPlan(g), [g]);
  const plate = useMemo(() => (design.backplate.enabled ? plateBox(design.backplate, plan) : null), [design.backplate, plan]);
  const issues = useMemo(() => validatePins(g, plan), [g, plan]);
  const template = useCallback((fills: boolean) => buildPinsTemplate(g, plan, design.units, { fills }), [g, plan, design.units]);

  const panel = (
    <TabbedPanel>
      <Section title="Size">
        <NumberField label="Width" value={g.width} min={100} length units={u} onChange={(width) => up({ width })} />
        <NumberField label="Height" value={g.height} min={100} length units={u} onChange={(height) => up({ height })} />
        <NumberField label="Plywood thickness (measured)" value={g.thickness} min={3} step={0.1} length units={u} onChange={(thickness) => up({ thickness })} />
        <NumberField
          label="Plies per pin"
          value={g.plies}
          min={1}
          max={4}
          step={1}
          slider
          onChange={(plies) => up({ plies: Math.round(plies) })}
          hint={`Strips this many thicknesses wide, glued this many together, make a ${fmtLen(plan.pinWidth, u)} square pin.`}
        />
        <NumberField label="Gap between pins" value={g.gap} min={0} max={30} step={0.5} slider length units={u} onChange={(gap) => up({ gap })} />
        <Select
          label="Layout"
          value={g.layout}
          onChange={(layout) => up({ layout })}
          options={[
            { value: 'square', label: 'Square grid' },
            { value: 'brick', label: 'Brick (rows offset by half)' },
          ]}
        />
        <dl className="derived">
          <dt>Pins</dt>
          <dd>{plan.pins.length}</dd>
          <dt>Depth</dt>
          <dd>{fmtLen(plan.bounds.max[2], u)} with the backboard</dd>
        </dl>
        <h3 className="panel-heading">Cutting</h3>
        <NumberField label="Sheet length" value={g.sheet.width} min={100} length units={u} onChange={(width) => up({ sheet: { ...g.sheet, width } })} />
        <NumberField label="Sheet width" value={g.sheet.height} min={100} length units={u} onChange={(height) => up({ sheet: { ...g.sheet, height } })} />
        <NumberField label="Saw kerf" value={g.kerf} min={0} step={0.1} length units={u} onChange={(kerf) => up({ kerf })} />
        <dl className="derived">
          <dt>Strips</dt>
          <dd>
            {plan.strips} ({plan.stripsPerSheet} per sheet)
          </dd>
          <dt>Sheets</dt>
          <dd>{Number.isFinite(plan.sheets) ? plan.sheets : '-'} + backboard</dd>
        </dl>
      </Section>

      <Section title="Shape">
        <NumberField label="Shortest pin" value={g.baseDepth} min={5} step={1} slider max={Math.max(200, g.baseDepth)} length units={u} onChange={(baseDepth) => up({ baseDepth })} />
        <NumberField
          label="Relief"
          value={g.relief}
          min={0}
          max={Math.max(300, g.relief)}
          step={1}
          slider
          length
          units={u}
          onChange={(relief) => up({ relief })}
          hint={`Longest pin = shortest + this. Keep the longest under ${MAX_SLENDER} × the pin width (${fmtLen(MAX_SLENDER * plan.pinWidth, u)}).`}
        />
        <NumberField
          label="Lengths (stop-block settings)"
          value={g.levels}
          min={2}
          max={26}
          step={1}
          slider
          onChange={(levels) => up({ levels: Math.round(levels) })}
          hint={`Each pin takes the nearest of these lengths, ${fmtLen(plan.lengths.length > 1 ? plan.lengths[1] - plan.lengths[0] : 0, u)} apart.`}
        />
        <dl className="derived">
          <dt>Cut list</dt>
          <dd>{plan.lengths.map((L, i) => (plan.counts[i] ? `${plan.letters[i]} ${fmtLen(L, u)} × ${plan.counts[i]}` : null)).filter(Boolean).join(', ')}</dd>
        </dl>
      </Section>

      <Section title="Pattern">
        <PatternSection
          pattern={g.pattern}
          onPattern={(p) => s.updatePiecePattern('pins', p)}
          onParams={(p) => s.updatePieceParams('pins', p)}
          piece={{ width: g.width, height: g.height }}
          context={{ swing: g.relief, minRadius: g.minRadius }}
        />
      </Section>

      <Section title="Finish">
        <div className="row">
          <Select label="Pins" value={g.wood} onChange={(wood) => up({ wood })} options={WOOD_OPTIONS} />
          <WoodSwatch wood={g.wood} />
        </div>
        <div className="row">
          <Select label="Backboard" value={g.boardWood} onChange={(boardWood) => up({ boardWood })} options={WOOD_OPTIONS} />
          <WoodSwatch wood={g.boardWood} />
        </div>
      </Section>

      <Section title="Mounts">
        <BackplatePanel plate={plate} />
      </Section>
    </TabbedPanel>
  );

  return (
    <RibAppShell
      name="Pin-art"
      experimental
      issues={issues}
      panel={panel}
      okText="No problems: the pins are sturdy and every length is worth a stop-block setting."
      bounds={plan.bounds}
      plate={plate}
      artwork={() => <PinsArtwork3D plan={plan} wood={g.wood} boardWood={g.boardWood} backplate={design.backplate} plate={plate} />}
      template={template}
      caption={`${plan.pins.length} pins · ${plan.lengths.length} lengths · ${plan.strips} strips`}
    />
  );
}
