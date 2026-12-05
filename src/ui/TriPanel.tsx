import { useStore } from '../state/store';
import { TRI_SETS, type TriNest, type TriPlan } from '../core/tri';
import { MIN_END_MATERIAL, MIN_SLOT_MATERIAL } from '../core/gridValidate';
import type { Issue } from '../core/validate';
import type { PlateBox } from '../core/backplate';
import type { TriDesign, TriSet } from '../core/types';
import { fmtLen, NumberField, Segmented, Select } from './fields';
import { Section } from './ParamsPanel';
import { PatternSection } from './PatternSection';
import { BackplatePanel, WOOD_OPTIONS, WoodSwatch } from './BackplatePanel';

const WOOD_KEY: Record<TriSet, 'woodA' | 'woodB' | 'woodC'> = { a: 'woodA', b: 'woodB', c: 'woodC' };

export function TriPanel({ plan, nest, issues, plate }: { plan: TriPlan; nest: TriNest; issues: Issue[]; plate: PlateBox | null }) {
  const s = useStore();
  const d = s.design;
  const g = d.tri;
  const u = d.units;
  const up = (patch: Partial<TriDesign>) => s.updateTri(patch);
  const dirLabel = (set: TriSet) =>
    g.orientation === 'horizontal'
      ? { a: 'A (across)', b: 'B (rising 60°)', c: 'C (falling 60°)' }[set]
      : { a: 'A (up)', b: 'B (leaning left)', c: 'C (leaning right)' }[set];
  const layerSet = (layer: 'back' | 'middle' | 'front') => TRI_SETS.find((x) => plan.layers[x] === layer)!.toUpperCase();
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
          hint="Distance between joints along every rib: the side of each triangle"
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
          <dt>Cell opening</dt>
          <dd>{fmtLen(Math.max(0, opening), u)} across</dd>
          <dt>Depth</dt>
          <dd>
            {fmtLen(minDepth, u)} to {fmtLen(plan.bounds.max[2], u)}
          </dd>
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
        <p className="hint">
          Back to front at each joint: {layerSet('back')} (back), {layerSet('middle')} (middle), {layerSet('front')} (front).
        </p>
        <NumberField
          label="Back band top"
          value={g.band1}
          min={1}
          max={Math.max(g.band1, g.baseDepth)}
          step={0.5}
          slider
          length
          units={u}
          onChange={(band1) => up({ band1 })}
          hint={`The back set is solid from the wall up to here at every joint (at least ${fmtLen(MIN_SLOT_MATERIAL, u)}).`}
        />
        <NumberField
          label="Middle band top"
          value={g.band2}
          min={1}
          max={Math.max(g.band2, g.baseDepth)}
          step={0.5}
          slider
          length
          units={u}
          onChange={(band2) => up({ band2 })}
          hint="The middle set is solid between the two band tops, and the front set from here to the front."
        />
        <button
          onClick={() => up({ band1: Math.round(g.baseDepth / 3), band2: Math.round((2 * g.baseDepth) / 3) })}
          title="Equal material for all three sets at the shallowest joint"
        >
          Split the base depth into thirds
        </button>
        <NumberField label="Slot clearance" value={g.clearance} min={0} max={2} step={0.05} length units={u} onChange={(clearance) => up({ clearance })} hint={`Slot width = √3 × thickness + clearance = ${fmtLen(plan.slotWidth, u)}`} />
      </Section>

      <Section title="Pattern">
        <PatternSection pattern={g.pattern} onPattern={s.updateTriPattern} onParams={s.updateTriParams} />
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
          <p className="ok">No problems: every joint band has enough material, the cells are open enough and every rib fits on the sheet.</p>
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
