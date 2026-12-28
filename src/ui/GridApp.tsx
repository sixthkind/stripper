import { useCallback, useMemo } from 'react';
import { useStore } from '../state/store';
import { buildGridPlan, nestGrid } from '../core/grid';
import { validateGrid } from '../core/gridValidate';
import { gridSizeIssues, resolveGridSize } from '../core/gridSize';
import { plateBox } from '../core/backplate';
import { WOODS, type WoodType } from '../core/wood';
import { buildGridTemplate } from '../export/gridTemplate';
import { GridPanel } from './GridPanel';
import { GridArtwork3D } from './GridArtwork3D';
import { plateNoteFor, RibAppShell } from './RibAppShell';

export const woodName = (w: string) => WOODS[w as WoodType].label.replace(/ \(.*\)/, '').toLowerCase();

/** The egg-crate grid builder: its own panel, views and exports. */
export function GridApp() {
  const design = useStore((s) => s.design);
  const hover = useStore((s) => s.hoverStrip);
  const setHover = useStore((s) => s.setHoverStrip);
  // 'From sheet' fills in the size and rib counts; everything below uses the resolved grid.
  const sized = useMemo(() => resolveGridSize(design.grid), [design.grid]);
  const g = sized.grid;

  const plan = useMemo(() => buildGridPlan(g), [g]);
  const nest = useMemo(() => nestGrid(plan, g), [plan, g]);
  const plate = useMemo(() => (design.backplate.enabled ? plateBox(design.backplate, plan) : null), [design.backplate, plan]);
  const issues = useMemo(() => [...gridSizeIssues(sized.sizing), ...validateGrid(g, plan, nest)], [sized.sizing, g, plan, nest]);
  const plateNote = useMemo(() => plateNoteFor(plate, design.backplate, woodName), [plate, design.backplate]);
  const template = useCallback(
    (fills: boolean) => buildGridTemplate(g, plan, nest, design.units, { fills, plate: plateNote }),
    [g, plan, nest, design.units, plateNote],
  );

  return (
    <RibAppShell
      name="Grid"
      issues={issues}
      panel={<GridPanel resolved={g} sizing={sized.sizing} plan={plan} nest={nest} plate={plate} />}
      okText="No problems: every joint has enough material, the cells are open enough and every rib fits on the sheet."
      bounds={plan.bounds}
      plate={plate}
      artwork={(interactive) => (
        <GridArtwork3D
          plan={plan}
          woodRows={g.woodRows}
          woodCols={g.woodCols}
          paint={g.paint}
          backplate={design.backplate}
          plate={plate}
          hoverRib={interactive ? hover : null}
          onHover={interactive ? setHover : undefined}
        />
      )}
      template={template}
      caption={`${nest.sheets} sheet${nest.sheets === 1 ? '' : 's'} · ${plan.rows.length + plan.cols.length} ribs`}
    />
  );
}
