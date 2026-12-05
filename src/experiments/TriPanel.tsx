import { useStore } from '../state/store';
import { layerLetters } from './lattice';
import type { TriNest, TriPlan } from './tri';
import { MIN_SLOT_MATERIAL } from '../core/gridValidate';
import type { Issue } from '../core/validate';
import type { PlateBox } from '../core/backplate';
import { fmtLen, NumberField } from '../ui/fields';
import { LatticePanel } from './LatticePanel';

export function TriPanel({ plan, nest, issues, plate }: { plan: TriPlan; nest: TriNest; issues: Issue[]; plate: PlateBox | null }) {
  const s = useStore();
  const u = s.design.units;
  const g = s.design.tri;
  const up = s.updateTri;
  const L = layerLetters(plan.layers);
  return (
    <LatticePanel
      g={g}
      plan={plan}
      nest={nest}
      issues={issues}
      plate={plate}
      up={up}
      onPattern={s.updateTriPattern}
      onParams={s.updateTriParams}
      layerHint={`Back to front at each joint: ${L.back} (back), ${L.middle} (middle), ${L.front} (front).`}
      okText="No problems: every joint band has enough material, the cells are open enough and every rib fits on the sheet."
      jointFields={
        <>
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
        </>
      }
    />
  );
}
