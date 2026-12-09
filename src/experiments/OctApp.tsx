import { useMemo } from 'react';
import { useStore } from '../state/store';
import { buildOctPlan } from './oct';
import { LineModeApp } from './LineModeApp';
import { FrontSetField } from './LinesPanel';
import { fmtLen, NumberField, Select } from '../ui/fields';
import type { OctDesign } from '../core/types';

const LABELS = ['A (across)', 'B (up)', 'C (falling 45°)', 'D (rising 45°)'];

/** Octagon: four rib sets at 45°, crossing two at a time. */
export function OctApp() {
  const g = useStore((s) => s.design.oct);
  const u = useStore((s) => s.design.units);
  const update = useStore((s) => s.updateLineMode);
  const up = (patch: Partial<OctDesign>) => update('oct', patch);
  const plan = useMemo(() => buildOctPlan(g), [g]);
  const rosette = g.layout === 'rosette';

  return (
    <LineModeApp
      mode="oct"
      name="Octagon"
      g={g}
      plan={plan}
      setsText="A across, B up, C and D at 45 deg"
      setLabels={LABELS}
      layout={
        <>
          <Select
            label="Layout"
            value={g.layout}
            onChange={(layout) => up({ layout })}
            options={[
              { value: 'rosette', label: 'Rosette: a regular octagon in the middle' },
              { value: 'repeat', label: 'Repeating: every set gang-cut' },
            ]}
          />
          <p className="hint">
            {rosette
              ? 'A square grid and the same grid turned 45°. The middle is a regular octagon; further out the two grids drift apart, so most ribs get their own slot layout.'
              : 'A square grid with diagonals every two spacings, offset so only two ribs cross at a time. It repeats, so each set is cut as one stack.'}
          </p>
          <NumberField
            label={rosette ? 'Grid spacing (octagon across flats)' : 'Grid spacing'}
            value={g.spacing}
            min={60}
            max={Math.max(500, g.spacing)}
            step={1}
            slider
            length
            units={u}
            onChange={(spacing) => up({ spacing })}
            hint={rosette ? 'Crossings come closest about 0.12 × this apart, so keep it above about 20 × the thickness.' : undefined}
          />
        </>
      }
      order={<FrontSetField value={g.frontSet} labels={LABELS} onChange={(frontSet) => up({ frontSet })} />}
      derived={
        rosette ? (
          <>
            <dt>Centre octagon</dt>
            <dd>{fmtLen(Math.max(0, g.spacing - g.thickness), u)} across flats (inside)</dd>
          </>
        ) : undefined
      }
    />
  );
}
