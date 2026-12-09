import type { ReactNode } from 'react';
import { useStore } from '../state/store';
import { stackGroups, type LinesNest, type LinesPlan } from './lines';
import { MIN_END_MATERIAL, MIN_SLOT_MATERIAL } from '../core/gridValidate';
import type { PlateBox } from '../core/backplate';
import type { LineModeKey, LineRibDesign } from '../core/types';
import { fmtLen, NumberField, Select } from '../ui/fields';
import { Section, TabbedPanel } from '../ui/Section';
import { PatternSection } from '../ui/PatternSection';
import { BackplatePanel, WOOD_OPTIONS, WoodSwatch } from '../ui/BackplatePanel';

export interface LinesPanelProps<G extends LineRibDesign> {
  mode: LineModeKey;
  g: G;
  plan: LinesPlan;
  nest: LinesNest;
  plate: PlateBox | null;
  /** A label per set for the wood and front-set fields, e.g. "A (across)". */
  setLabels: string[];
  /** The mode's own layout fields, shown in Size after the thickness. */
  layout: ReactNode;
  /** Stacking-order fields (the front set, or line order), shown in Shape. */
  order?: ReactNode;
  /** Extra rows for the derived-values list in Size. */
  derived?: ReactNode;
}

/** Settings panel for the line experiments. Each mode adds its layout fields. */
export function LinesPanel<G extends LineRibDesign>({ mode, g, plan, nest, plate, setLabels, layout, order, derived }: LinesPanelProps<G>) {
  const s = useStore();
  const u = s.design.units;
  const up = (patch: Partial<LineRibDesign>) => s.updateLineMode(mode, patch as Partial<G>);
  const minDepth = plan.ribs.length ? Math.min(...plan.ribs.map((r) => r.minDepth)) : 0;
  const groups = stackGroups(plan);
  const stacked = groups.filter((gr) => gr.members.length > 1);
  const used = plan.bySet.map((ribs, set) => ({ ribs, set })).filter((x) => x.ribs.length);
  const widest = Math.max(0, ...plan.ribs.flatMap((r) => r.slots.map((sl) => sl.width)));
  const slotMax = Math.max(MIN_SLOT_MATERIAL, g.baseDepth - MIN_SLOT_MATERIAL);

  return (
    <TabbedPanel>
      <Section title="Size">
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
          hint="Measure your actual sheet with calipers. Each slot is this × cot(angle / 2) wide, so the shallower the crossing, the wider the slot."
        />
        {layout}
        <NumberField
          label="Overhang past end joints"
          value={g.overhang}
          min={0}
          step={1}
          length
          units={u}
          onChange={(overhang) => up({ overhang })}
          hint={`Joints stay this far inside every edge, and every rib runs this far past its end joints. At least ${fmtLen(widest / 2 + MIN_END_MATERIAL, u)} for the widest slot.`}
        />
        <dl className="derived">
          <dt>Ribs</dt>
          <dd>{used.map((x) => `${x.ribs.length} ${plan.setNames[x.set]}`).join(' + ') || '0'}</dd>
          <dt>Joints</dt>
          <dd>{plan.joints}</dd>
          <dt>Depth</dt>
          <dd>
            {fmtLen(minDepth, u)} to {fmtLen(plan.bounds.max[2], u)}
          </dd>
          <dt>Gang-cut stacks</dt>
          <dd>
            {stacked.length} ({stacked.reduce((n, gr) => n + gr.members.length, 0)} ribs); {groups.length - stacked.length} ribs cut one at a time
          </dd>
          {derived}
        </dl>

        <h3 className="panel-heading">Cutting</h3>
        <NumberField label="Sheet length (ribs run along this)" value={g.sheet.width} min={100} length units={u} onChange={(width) => up({ sheet: { ...g.sheet, width } })} />
        <NumberField label="Sheet width" value={g.sheet.height} min={50} length units={u} onChange={(height) => up({ sheet: { ...g.sheet, height } })} />
        <NumberField label="Saw kerf" value={g.kerf} min={0} step={0.1} length units={u} onChange={(kerf) => up({ kerf })} hint="Material removed by each cut" />
        <NumberField label="Min cut radius" value={g.minRadius} min={0} step={1} length units={u} onChange={(minRadius) => up({ minRadius })} hint="Tightest curve your saw can follow" />
        <NumberField
          label="Slot clearance"
          value={g.clearance}
          min={0}
          max={2}
          step={0.05}
          length
          units={u}
          onChange={(clearance) => up({ clearance })}
          hint={`Slot width = thickness × cot(angle / 2) + clearance: ${fmtLen(g.thickness + g.clearance, u)} at 90°, ${fmtLen(Math.sqrt(3) * g.thickness + g.clearance, u)} at 60°, ${fmtLen((1 + Math.SQRT2) * g.thickness + g.clearance, u)} at 45°`}
        />
        <dl className="derived">
          <dt>Blank heights</dt>
          <dd>{used.map((x) => `${plan.setNames[x.set]} ${fmtLen(nest.blankHeight[x.set], u)}`).join(', ')}</dd>
          <dt>Sheets</dt>
          <dd>{nest.sheets}</dd>
        </dl>
      </Section>

      <Section title="Shape">
        <NumberField label="Base depth" value={g.baseDepth} min={10} step={1} slider length units={u} onChange={(baseDepth) => up({ baseDepth })} hint="Shallowest point of the relief, measured from the wall" />
        <NumberField label="Relief" value={g.relief} min={0} max={Math.max(200, g.relief)} step={1} slider length units={u} onChange={(relief) => up({ relief })} hint="Extra depth where the pattern is highest" />
        <NumberField
          label="Slot height"
          value={g.slotHeight}
          min={1}
          max={Math.max(g.slotHeight, g.baseDepth)}
          step={0.5}
          slider
          length
          units={u}
          onChange={(slotHeight) => up({ slotHeight })}
          hint={`Every slot bottom sits this far above the back. Keep it between ${fmtLen(MIN_SLOT_MATERIAL, u)} and ${fmtLen(slotMax, u)}.`}
        />
        <button onClick={() => up({ slotHeight: Math.round(g.baseDepth / 2) })} title="Half the base depth: equal material on both ribs at the shallowest joint">
          Set slot height to half the base depth
        </button>
        {order}
        <p className="hint">Where two ribs cross, the one that goes in later is slotted from the back and the other from the front, so the ribs drop in from the front one after another.</p>
      </Section>

      <Section title="Pattern">
        <PatternSection
          pattern={g.pattern}
          onPattern={(p) => s.updateLineModePattern(mode, p)}
          onParams={(p) => s.updateLineModeParams(mode, p)}
          piece={{ width: g.width, height: g.height }}
          context={{ swing: g.relief, minRadius: g.minRadius }}
        />
      </Section>

      <Section title="Finish">
        {setLabels.map((label, set) => {
          const wood = g.woods[set] ?? 'birch';
          return (
            <div className="row" key={set}>
              <Select label={label} value={wood} onChange={(w) => up({ woods: setLabels.map((_, k) => (k === set ? w : (g.woods[k] ?? 'birch'))) })} options={WOOD_OPTIONS} />
              <WoodSwatch wood={wood} />
            </div>
          );
        })}
      </Section>

      <Section title="Mounts">
        <BackplatePanel plate={plate} />
      </Section>
    </TabbedPanel>
  );
}

/** "Unbroken across the front" select for modes whose sets stack in a cycle. */
export function FrontSetField({ value, labels, onChange }: { value: number; labels: string[]; onChange: (v: number) => void }) {
  return (
    <Select
      label="Unbroken across the front"
      value={String(value)}
      onChange={(v) => onChange(Number(v))}
      options={labels.map((label, k) => ({ value: String(k), label }))}
    />
  );
}
