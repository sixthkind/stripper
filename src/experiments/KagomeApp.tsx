import { useMemo } from 'react';
import { useStore } from '../state/store';
import { buildKagomePlan } from './kagome';
import { LineModeApp } from './LineModeApp';
import { FrontSetField } from './LinesPanel';
import { MIN_SLOT_MATERIAL } from '../core/gridValidate';
import { fmtLen, NumberField, Select } from '../ui/fields';
import type { KagomeDesign } from '../core/types';

/** Kagome slider: the three 60° sets slid from tri-grid (0) to hex (0.5). */
export function KagomeApp() {
  const g = useStore((s) => s.design.kagome);
  const u = useStore((s) => s.design.units);
  const update = useStore((s) => s.updateLineMode);
  const up = (patch: Partial<KagomeDesign>) => update('kagome', patch);
  const plan = useMemo(() => buildKagomePlan(g), [g]);
  const labels = g.orientation === 'horizontal' ? ['A (across)', 'B (rising 60°)', 'C (falling 60°)'] : ['A (up)', 'B (leaning left)', 'C (leaning right)'];
  const slot = Math.sqrt(3) * g.thickness + g.clearance;
  // The short gap between crossings, 2·pitch·shift, must hold a slot plus some wood.
  const minShift = (slot + MIN_SLOT_MATERIAL) / (2 * Math.max(1, g.pitch));

  return (
    <LineModeApp
      mode="kagome"
      name="Kagome slider"
      g={g}
      plan={plan}
      setsText={`three sets at 60 deg, shift ${g.shift.toFixed(2)}`}
      setLabels={labels}
      layout={
        <>
          <NumberField
            label="Joint spacing"
            value={g.pitch}
            min={30}
            max={Math.max(300, g.pitch)}
            step={1}
            slider
            length
            units={u}
            onChange={(pitch) => up({ pitch })}
            hint="The hexagon side at shift 0.5. Ribs of a set are √3 × this apart."
          />
          <NumberField
            label="Shift"
            value={g.shift}
            min={0}
            max={0.5}
            step={0.01}
            slider
            onChange={(shift) => up({ shift })}
            hint={`0 is Tri-grid (all three ribs meet, so half-laps can't work), 0.5 is Hex. The small triangles need a shift of at least ${minShift.toFixed(2)} to leave ${fmtLen(MIN_SLOT_MATERIAL, u)} between slots.`}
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
        </>
      }
      order={<FrontSetField value={g.frontSet} labels={labels} onChange={(frontSet) => up({ frontSet })} />}
      derived={
        <>
          <dt>Triangles</dt>
          <dd>
            sides {fmtLen(2 * g.pitch * g.shift, u)} and {fmtLen(2 * g.pitch * (1 - g.shift), u)}
          </dd>
        </>
      }
    />
  );
}
