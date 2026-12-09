import { useCallback, useMemo, type ReactNode } from 'react';
import { useStore } from '../state/store';
import { nestLines, type LinesPlan } from './lines';
import { validateLines, type PushIssue } from './linesValidate';
import { buildLinesTemplate } from './linesTemplate';
import { LinesPanel } from './LinesPanel';
import { LineArtwork3D } from './LineArtwork3D';
import { plateBox } from '../core/backplate';
import type { LineModeKey, LineRibDesign } from '../core/types';
import { plateNoteFor, RibAppShell } from '../ui/RibAppShell';
import { woodName } from '../ui/GridApp';

export interface LineModeAppProps<G extends LineRibDesign> {
  mode: LineModeKey;
  /** e.g. "Octagon": header, PDF title and file names. */
  name: string;
  g: G;
  plan: LinesPlan;
  /** The mode's own checks, run before the common ones. */
  checks?: (push: PushIssue) => void;
  /** What the sets are, for the template header (ASCII). */
  setsText: string;
  setLabels: string[];
  layout: ReactNode;
  order?: ReactNode;
  derived?: ReactNode;
}

/** Everything a line experiment shares: nesting, checks, template, 3D and panel. */
export function LineModeApp<G extends LineRibDesign>({ mode, name, g, plan, checks, setsText, setLabels, layout, order, derived }: LineModeAppProps<G>) {
  const design = useStore((s) => s.design);
  const hover = useStore((s) => s.hoverStrip);
  const setHover = useStore((s) => s.setHoverStrip);

  const nest = useMemo(() => nestLines(plan, g), [plan, g]);
  const plate = useMemo(() => (design.backplate.enabled ? plateBox(design.backplate, plan) : null), [design.backplate, plan]);
  const issues = useMemo(() => validateLines(g, plan, nest, checks), [g, plan, nest, checks]);
  const plateNote = useMemo(() => plateNoteFor(plate, design.backplate, woodName), [plate, design.backplate]);
  const template = useCallback(
    (fills: boolean) => buildLinesTemplate(g, plan, nest, design.units, { fills, plate: plateNote, title: name, sets: setsText }),
    [g, plan, nest, design.units, plateNote, name, setsText],
  );

  return (
    <RibAppShell
      name={name}
      experimental
      issues={issues}
      panel={<LinesPanel mode={mode} g={g} plan={plan} nest={nest} plate={plate} setLabels={setLabels} layout={layout} order={order} derived={derived} />}
      okText="No problems: every joint has enough material, no ribs collide and every rib fits on the sheet."
      bounds={plan.bounds}
      plate={plate}
      artwork={(interactive) => (
        <LineArtwork3D
          plan={plan}
          woods={g.woods}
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
