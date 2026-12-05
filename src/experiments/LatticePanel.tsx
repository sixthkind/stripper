import type { ReactNode } from 'react';
import { useStore } from '../state/store';
import { TRI_SETS, type LatticeNest, type LatticePlan } from './lattice';
import { MIN_END_MATERIAL } from '../core/gridValidate';
import type { Issue } from '../core/validate';
import type { PlateBox } from '../core/backplate';
import type { LatticeDesign, PatternConfig, PresetParams, TriSet } from '../core/types';
import { fmtLen, NumberField, Segmented, Select } from '../ui/fields';
import { Section } from '../ui/ParamsPanel';
import { PatternSection } from '../ui/PatternSection';
import { BackplatePanel, WOOD_OPTIONS, WoodSwatch } from '../ui/BackplatePanel';

const WOOD_KEY: Record<TriSet, 'woodA' | 'woodB' | 'woodC'> = { a: 'woodA', b: 'woodB', c: 'woodC' };

export interface LatticePanelProps {
  g: LatticeDesign;
  plan: LatticePlan;
  nest: LatticeNest;
  issues: Issue[];
  plate: PlateBox | null;
  up: (patch: Partial<LatticeDesign>) => void;
  onPattern: (patch: Partial<PatternConfig>) => void;
  onParams: (patch: Partial<PresetParams>) => void;
  /** One line under the "unbroken across the front" select explaining the layers. */
  layerHint: string;
  /** The mode's own joint fields (bands, slot height…), shown before the clearance. */
  jointFields: ReactNode;
  /** Extra rows for the derived-values list in Size. */
  derived?: ReactNode;
  /** Text for the Checks section when there are no issues. */
  okText: string;
}

/** Settings panel for the 60° rib modes. Each mode adds only its joint fields. */
export function LatticePanel({ g, plan, nest, issues, plate, up, onPattern, onParams, layerHint, jointFields, derived, okText }: LatticePanelProps) {
  const s = useStore();
  const d = s.design;
  const u = d.units;
  const dirLabel = (set: TriSet) =>
    g.orientation === 'horizontal'
      ? { a: 'A (across)', b: 'B (rising 60°)', c: 'C (falling 60°)' }[set]
      : { a: 'A (up)', b: 'B (leaning left)', c: 'C (leaning right)' }[set];
  const opening = 2 * ((plan.pitch * Math.sqrt(3)) / 6 - plan.thickness / 2);
  const minDepth = plan.ribs.length ? Math.min(...plan.ribs.map((r) => r.minDepth)) : 0;

  return (
    <aside className="panel">
      <Section title="Size">
        <div className="row">
          <Segmented
            value={u}
            onChange={(units) => s.update({ units })}
            options={[
              { value: 'mm', label: 'mm' },
              { value: 'in', label: 'in' },
            ]}
          />
        </div>
        <NumberField label="Width" value={g.width} min={100} length units={u} onChange={(width) => up({ width })} />
        <NumberField label="Height" value={g.height} min={100} length units={u} onChange={(height) => up({ height })} />
        <NumberField
          label="Plywood thickness (measured)"
          value={g.thickness}
          min={1}
          step={0.1}
          length
          units={u}
          onChange={(thickness) => up({ thickness })}
          hint="Measure your actual sheet with calipers. The slots are √3 × this wide because the ribs cross at 60°."
        />
        <NumberField
          label="Joint spacing"
          value={g.pitch}
          min={30}
          max={Math.max(400, g.pitch)}
          step={1}
          slider
          length
          units={u}
          onChange={(pitch) => up({ pitch })}
          hint="Distance between joints along every rib, which is the side of each triangle"
        />
        <Select
          label="Set A runs"
          value={g.orientation}
          onChange={(orientation) => up({ orientation })}
          options={[
            { value: 'horizontal', label: 'Horizontally' },
            { value: 'vertical', label: 'Vertically' },
          ]}
        />
        <NumberField
          label="Overhang past end joints"
          value={g.overhang}
          min={0}
          step={1}
          length
          units={u}
          onChange={(overhang) => up({ overhang })}
          hint={`The same on every rib, so slot centres are at the same distances from the end of every rib. Between ${fmtLen(plan.slotWidth / 2 + MIN_END_MATERIAL, u)} and ${fmtLen(plan.pitch - plan.slotWidth, u)}.`}
        />
        <dl className="derived">
          <dt>Ribs</dt>
          <dd>{TRI_SETS.map((x) => `${plan.bySet[x].length} ${x.toUpperCase()}`).join(' + ')}</dd>
          <dt>Joints</dt>
          <dd>{plan.joints}</dd>
          <dt>Triangle opening</dt>
          <dd>{fmtLen(Math.max(0, opening), u)} across</dd>
          <dt>Depth</dt>
          <dd>
            {fmtLen(minDepth, u)} to {fmtLen(plan.bounds.max[2], u)}
          </dd>
        {derived}
        </dl>
      </Section>

      <Section title="Depth & joints">
        <NumberField label="Base depth" value={g.baseDepth} min={10} step={1} slider length units={u} onChange={(baseDepth) => up({ baseDepth })} hint="Shallowest point of the relief, measured from the wall" />
        <NumberField label="Relief" value={g.relief} min={0} max={Math.max(200, g.relief)} step={1} slider length units={u} onChange={(relief) => up({ relief })} hint="Extra depth where the pattern is highest" />
        <Select
          label="Unbroken across the front"
          value={g.frontSet}
          onChange={(frontSet) => up({ frontSet })}
          options={TRI_SETS.map((x) => ({ value: x, label: dirLabel(x) }))}
        />
        <p className="hint">{layerHint}</p>
        {jointFields}
        <NumberField label="Slot clearance" value={g.clearance} min={0} max={2} step={0.05} length units={u} onChange={(clearance) => up({ clearance })} hint={`Slot width = √3 × thickness + clearance = ${fmtLen(plan.slotWidth, u)}`} />
      </Section>

      <Section title="Pattern">
        <PatternSection pattern={g.pattern} onPattern={onPattern} onParams={onParams} />
      </Section>

      <Section title="Sheet & cutting">
        <NumberField label="Sheet length (ribs run along this)" value={g.sheet.width} min={100} length units={u} onChange={(width) => up({ sheet: { ...g.sheet, width } })} />
        <NumberField label="Sheet width" value={g.sheet.height} min={50} length units={u} onChange={(height) => up({ sheet: { ...g.sheet, height } })} />
        <NumberField label="Saw kerf" value={g.kerf} min={0} step={0.1} length units={u} onChange={(kerf) => up({ kerf })} />
        <NumberField label="Min cut radius" value={g.minRadius} min={0} step={1} length units={u} onChange={(minRadius) => up({ minRadius })} hint="Tightest curve your saw can follow" />
        <dl className="derived">
          <dt>Blank heights</dt>
          <dd>{TRI_SETS.map((x) => `${x.toUpperCase()} ${fmtLen(nest.blankHeight[x], u)}`).join(', ')}</dd>
          <dt>Sheets</dt>
          <dd>{nest.sheets}</dd>
        </dl>
      </Section>

      <Section title="Wood">
        {TRI_SETS.map((x) => (
          <div className="row" key={x}>
            <Select label={dirLabel(x)} value={g[WOOD_KEY[x]]} onChange={(w) => up({ [WOOD_KEY[x]]: w })} options={WOOD_OPTIONS} />
            <WoodSwatch wood={g[WOOD_KEY[x]]} />
          </div>
        ))}
      </Section>

      <Section title="Backplate" open={d.backplate.enabled}>
        <BackplatePanel plate={plate} />
      </Section>

      <Section title={`Checks${issues.length ? ` (${issues.length})` : ''}`}>
        {issues.length === 0 ? (
          <p className="ok">{okText}</p>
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
