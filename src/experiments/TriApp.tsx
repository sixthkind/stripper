import { useCallback, useMemo } from 'react';
import { useStore } from '../state/store';
import { buildTriPlan, nestTri } from './tri';
import { validateTri } from './triValidate';
import { plateBox } from '../core/backplate';
import { buildTriTemplate } from './triTemplate';
import { TriPanel } from './TriPanel';
import { TriArtwork3D } from './TriArtwork3D';
import { plateNoteFor, RibAppShell } from '../ui/RibAppShell';
import { woodName } from '../ui/GridApp';

/** The tri-grid builder: three rib sets at 60°, all crossing at every joint. */
export function TriApp() {
  const design = useStore((s) => s.design);
  const hover = useStore((s) => s.hoverStrip);
  const setHover = useStore((s) => s.setHoverStrip);
  const g = design.tri;

  const plan = useMemo(() => buildTriPlan(g), [g]);
  const nest = useMemo(() => nestTri(plan, g), [plan, g]);
  const plate = useMemo(() => (design.backplate.enabled ? plateBox(design.backplate, plan) : null), [design.backplate, plan]);
  const issues = useMemo(() => validateTri(g, plan, nest), [g, plan, nest]);
  const plateNote = useMemo(() => plateNoteFor(plate, design.backplate, woodName), [plate, design.backplate]);
  const template = useCallback(
    (fills: boolean) => buildTriTemplate(g, plan, nest, design.units, { fills, plate: plateNote }),
    [g, plan, nest, design.units, plateNote],
  );
  const woods = useMemo(() => ({ a: g.woodA, b: g.woodB, c: g.woodC }), [g.woodA, g.woodB, g.woodC]);

  return (
    <RibAppShell
      name="Tri-grid"
      experimental
      issues={issues}
      panel={<TriPanel plan={plan} nest={nest} plate={plate} />}
      okText="No problems: every joint band has enough material, the cells are open enough and every rib fits on the sheet."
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
