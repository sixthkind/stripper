import { useMemo } from 'react';
import { useStore } from '../state/store';
import { buildPenrosePlan, PHI, widestPenrose } from './penrose';
import { LineModeApp } from './LineModeApp';
import { FrontSetField } from './LinesPanel';
import { fmtLen, NumberField } from '../ui/fields';
import type { PenroseDesign } from '../core/types';

/** Penrose (Ammann bars): five rib sets at 36° steps with golden-ratio spacing. */
export function PenroseApp() {
  const g = useStore((s) => s.design.penrose);
  const u = useStore((s) => s.design.units);
  const update = useStore((s) => s.updateLineMode);
  const up = (patch: Partial<PenroseDesign>) => update('penrose', patch);
  const plan = useMemo(() => buildPenrosePlan(g), [g]);
  const labels = [0, 1, 2, 3, 4].map((k) => `${'ABCDE'[k]} (${(((g.rotation + 90 + k * 72) % 180) + 180) % 180}°)`);

  return (
    <LineModeApp
      mode="penrose"
      name="Penrose"
      g={g}
      plan={plan}
      setsText="five sets at 36 deg steps, Fibonacci spacing"
      setLabels={labels}
      layout={
        <>
          <NumberField
            label="Short gap"
            value={g.spacing}
            min={40}
            max={Math.max(400, g.spacing)}
            step={1}
            slider
            length
            units={u}
            onChange={(spacing) => up({ spacing })}
            hint={`Ribs in a set are this or ${fmtLen(PHI * g.spacing, u)} (golden ratio) apart, in a sequence that never repeats. Crossings at 36° need slots ${fmtLen(g.thickness / Math.tan(Math.PI / 10) + g.clearance, u)} wide, so keep this above about 12 × the thickness.`}
          />
          <NumberField label="Sequence phase" value={g.phase} min={0} max={1} step={0.01} slider onChange={(phase) => up({ phase })} hint="Where the long/short sequence starts" />
          <NumberField label="Offset from centre" value={g.offset} min={0} max={1} step={0.01} slider onChange={(offset) => up({ offset })} hint="Fraction of the short gap. 0 puts a rib of every set through the centre, where all five would meet." />
          <button
            onClick={() => {
              const best = widestPenrose(g);
              up({ phase: best.phase, offset: best.offset });
            }}
            title="Try phases and offsets and keep the one with the most wood between neighbouring slots"
          >
            Find the widest joints
          </button>
          <NumberField label="Rotation (°)" value={g.rotation} min={0} max={72} step={1} slider onChange={(rotation) => up({ rotation })} hint="Turns the whole pattern; 72° brings it back round" />
        </>
      }
      order={<FrontSetField value={g.frontSet} labels={labels} onChange={(frontSet) => up({ frontSet })} />}
      derived={
        <>
          <dt>Gaps</dt>
          <dd>
            {fmtLen(g.spacing, u)} and {fmtLen(PHI * g.spacing, u)}
          </dd>
        </>
      }
    />
  );
}
