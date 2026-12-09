import { useMemo } from 'react';
import { useStore } from '../state/store';
import { buildSkewPlan } from './skew';
import { LineModeApp } from './LineModeApp';
import { FrontSetField } from './LinesPanel';
import { fmtLen, NumberField, Select } from '../ui/fields';
import type { SkewDesign } from '../core/types';

/** Skew grid: two rib sets at an adjustable angle, with optional ramped spacing. */
export function SkewApp() {
  const g = useStore((s) => s.design.skew);
  const u = useStore((s) => s.design.units);
  const update = useStore((s) => s.updateLineMode);
  const up = (patch: Partial<SkewDesign>) => update('skew', patch);
  const plan = useMemo(() => buildSkewPlan(g), [g]);
  const labels = g.orientation === 'vertical' ? ['A (up)', `B (${g.angle}° from A)`] : ['A (across)', `B (${g.angle}° from A)`];
  const slot = g.thickness / Math.tan((Math.max(10, Math.min(90, g.angle)) * Math.PI) / 360) + g.clearance;
  const ramped = g.rampA !== 0 || g.rampB !== 0;

  return (
    <LineModeApp
      mode="skew"
      name="Skew grid"
      g={g}
      plan={plan}
      setsText={`A ${g.orientation === 'vertical' ? 'up' : 'across'}, B at ${g.angle} deg to A`}
      setLabels={labels}
      layout={
        <>
          <NumberField
            label="Angle between the sets (°)"
            value={g.angle}
            min={30}
            max={90}
            step={1}
            slider
            onChange={(angle) => up({ angle })}
            hint="90° is a square grid. Shallower angles make longer diamonds and wider slots."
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
          <NumberField label="A spacing" value={g.spacingA} min={30} max={Math.max(300, g.spacingA)} step={1} slider length units={u} onChange={(spacingA) => up({ spacingA })} hint="Square to the ribs" />
          <NumberField label="B spacing" value={g.spacingB} min={30} max={Math.max(300, g.spacingB)} step={1} slider length units={u} onChange={(spacingB) => up({ spacingB })} />
          <NumberField
            label="A spacing ramp"
            value={g.rampA}
            min={-0.6}
            max={0.6}
            step={0.05}
            slider
            onChange={(rampA) => up({ rampA })}
            hint="0 = even. Otherwise the spacing changes across the piece, by up to this fraction, for a perspective or moiré look."
          />
          <NumberField label="B spacing ramp" value={g.rampB} min={-0.6} max={0.6} step={0.05} slider onChange={(rampB) => up({ rampB })} />
          {ramped && (
            <Select
              label="Ramp shape"
              value={g.rampShape}
              onChange={(rampShape) => up({ rampShape })}
              options={[
                { value: 'ramp', label: 'Steady: from one side to the other' },
                { value: 'bulge', label: 'Bulge: widest (or narrowest) in the middle' },
              ]}
            />
          )}
        </>
      }
      order={<FrontSetField value={g.frontSet} labels={labels} onChange={(frontSet) => up({ frontSet })} />}
      derived={
        <>
          <dt>Slot width</dt>
          <dd>{fmtLen(slot, u)}</dd>
        </>
      }
    />
  );
}
