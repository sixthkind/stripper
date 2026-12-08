import { useCallback, useMemo } from 'react';
import { useStore } from '../state/store';
import { buildHexPlan, nestHex } from './hex';
import { validateHex } from './hexValidate';
import { plateBox } from '../core/backplate';
import { buildHexTemplate } from './hexTemplate';
import { HexPanel } from './HexPanel';
import { TriArtwork3D } from './TriArtwork3D';
import { plateNoteFor, RibAppShell } from '../ui/RibAppShell';
import { woodName } from '../ui/GridApp';

/** The hex builder: three rib sets at 60° that cross two at a time, leaving hexagons and triangles. */
export function HexApp() {
  const design = useStore((s) => s.design);
  const hover = useStore((s) => s.hoverStrip);
  const setHover = useStore((s) => s.setHoverStrip);
  const g = design.hex;

  const plan = useMemo(() => buildHexPlan(g), [g]);
  const nest = useMemo(() => nestHex(plan, g), [plan, g]);
  const plate = useMemo(() => (design.backplate.enabled ? plateBox(design.backplate, plan) : null), [design.backplate, plan]);
  const issues = useMemo(() => validateHex(g, plan, nest), [g, plan, nest]);
  const plateNote = useMemo(() => plateNoteFor(plate, design.backplate, woodName), [plate, design.backplate]);
  const template = useCallback(
    (fills: boolean) => buildHexTemplate(g, plan, nest, design.units, { fills, plate: plateNote }),
    [g, plan, nest, design.units, plateNote],
  );
  const woods = useMemo(() => ({ a: g.woodA, b: g.woodB, c: g.woodC }), [g.woodA, g.woodB, g.woodC]);

  return (
    <RibAppShell
      name="Hex"
      experimental
      issues={issues}
      panel={<HexPanel plan={plan} nest={nest} plate={plate} />}
      okText="No problems: every joint has enough material, the cells are open enough and every rib fits on the sheet."
      bounds={plan.bounds}
      plate={plate}
      artwork={(interactive) => (
        <TriArtwork3D
          plan={plan}
          woods={woods}
          backplate={design.backplate}
          plate={plate}
          hoverRib={interactive ? hover : null}
          onHover={interactive ? setHover : undefined}
        />
      )}
      template={template}
      caption={`${nest.sheets} sheet${nest.sheets === 1 ? '' : 's'} · ${plan.ribs.length} ribs · ${plan.joints} joints`}
    />
  );
}
