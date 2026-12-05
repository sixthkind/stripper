import { useStore } from '../state/store';
import { layerLetters } from './lattice';
import type { HexNest, HexPlan } from './hex';
import { MIN_SLOT_MATERIAL } from '../core/gridValidate';
import type { Issue } from '../core/validate';
import type { PlateBox } from '../core/backplate';
import { fmtLen, NumberField } from '../ui/fields';
import { LatticePanel } from './LatticePanel';

export function HexPanel({ plan, nest, issues, plate }: { plan: HexPlan; nest: HexNest; issues: Issue[]; plate: PlateBox | null }) {
  const s = useStore();
  const u = s.design.units;
  const g = s.design.hex;
  const up = s.updateHex;
  const L = layerLetters(plan.layers);
  const slotMax = Math.max(MIN_SLOT_MATERIAL, g.baseDepth - MIN_SLOT_MATERIAL);
  return (
    <LatticePanel
      g={g}
      plan={plan}
      nest={nest}
      issues={issues}
      plate={plate}
      up={up}
      onPattern={s.updateHexPattern}
      onParams={s.updateHexParams}
      layerHint={`Layers, back to front: ${L.back}, ${L.middle}, ${L.front}. Where two ribs cross, the one further forward is slotted from the back and the other from the front.`}
      okText="No problems: every joint has enough material, the cells are open enough and every rib fits on the sheet."
      derived={
        <>
          <dt>Hexagon opening</dt>
          <dd>{fmtLen(Math.max(0, Math.sqrt(3) * plan.pitch - plan.thickness), u)} across flats</dd>
        </>
      }
      jointFields={
        <>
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
            hint={`Every slot bottom sits this far above the back, so each set can be clamped together and gang-cut. Keep it between ${fmtLen(MIN_SLOT_MATERIAL, u)} and ${fmtLen(slotMax, u)}.`}
          />
          <button onClick={() => up({ slotHeight: Math.round(g.baseDepth / 2) })} title="Half the base depth: equal material on both ribs at the shallowest joint">
            Set slot height to half the base depth
          </button>
        </>
      }
    />
  );
}
