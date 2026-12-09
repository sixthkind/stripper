import { useCallback, useMemo } from 'react';
import { useStore } from '../state/store';
import { buildContourPlan, nestContour } from './contour';
import { validateContour } from './contourValidate';
import { buildContourTemplate } from './contourTemplate';
import { ContourArtwork3D } from './ContourArtwork3D';
import { plateBox } from '../core/backplate';
import type { ContourDesign } from '../core/types';
import { RibAppShell } from '../ui/RibAppShell';
import { fmtLen, NumberField, Select } from '../ui/fields';
import { Section, TabbedPanel } from '../ui/Section';
import { PatternSection } from '../ui/PatternSection';
import { BackplatePanel, WOOD_OPTIONS, WoodSwatch } from '../ui/BackplatePanel';

/** Contour layers: a topographic stack of ply layers cut along the relief's contours. */
export function ContourApp() {
  const design = useStore((s) => s.design);
  const hover = useStore((s) => s.hoverStrip);
  const setHover = useStore((s) => s.setHoverStrip);
  const s = useStore();
  const g = design.contour;
  const u = design.units;
  const up = (patch: Partial<ContourDesign>) => s.updatePiece('contour', patch);

  const plan = useMemo(() => buildContourPlan(g), [g]);
  const nest = useMemo(() => nestContour(plan, g), [plan, g]);
  const plate = useMemo(() => (design.backplate.enabled ? plateBox(design.backplate, plan) : null), [design.backplate, plan]);
  const issues = useMemo(() => validateContour(g, plan, nest), [g, plan, nest]);
  const template = useCallback((fills: boolean) => buildContourTemplate(g, plan, nest, design.units, { fills }), [g, plan, nest, design.units]);
  const woods = useMemo(() => [g.woodA, g.woodB] as [typeof g.woodA, typeof g.woodB], [g.woodA, g.woodB]);

  const panel = (
    <TabbedPanel>
      <Section title="Size">
        <NumberField label="Width" value={g.width} min={100} length units={u} onChange={(width) => up({ width })} />
        <NumberField label="Height" value={g.height} min={100} length units={u} onChange={(height) => up({ height })} />
        <NumberField
          label="Plywood thickness (measured)"
          value={g.thickness}
          min={3}
          step={0.1}
          length
          units={u}
          onChange={(thickness) => up({ thickness })}
          hint="Each layer is one sheet thick, so this is the height of every step."
        />
        <dl className="derived">
          <dt>Layers</dt>
          <dd>{plan.layers} on the backboard</dd>
          <dt>Pieces</dt>
          <dd>{plan.pieces.length}</dd>
          <dt>Depth</dt>
          <dd>{fmtLen(plan.bounds.max[2], u)}</dd>
        </dl>
        <h3 className="panel-heading">Cutting</h3>
        <NumberField label="Sheet length" value={g.sheet.width} min={100} length units={u} onChange={(width) => up({ sheet: { ...g.sheet, width } })} />
        <NumberField label="Sheet width" value={g.sheet.height} min={100} length units={u} onChange={(height) => up({ sheet: { ...g.sheet, height } })} />
        <NumberField label="Saw kerf" value={g.kerf} min={0} step={0.1} length units={u} onChange={(kerf) => up({ kerf })} hint="Space left between nested pieces" />
        <NumberField label="Min cut radius" value={g.minRadius} min={0} step={1} length units={u} onChange={(minRadius) => up({ minRadius })} hint="Tightest curve your saw can follow" />
        <NumberField
          label="Narrowest part"
          value={g.minFeature}
          min={0}
          step={1}
          length
          units={u}
          onChange={(minFeature) => up({ minFeature })}
          hint="Necks and slivers thinner than this are flagged; pieces and cut-outs smaller than this square are left out."
        />
        <dl className="derived">
          <dt>Sheets</dt>
          <dd>{nest.sheets}</dd>
        </dl>
      </Section>

      <Section title="Shape">
        <NumberField
          label="Relief"
          value={g.relief}
          min={0}
          max={Math.max(200, g.relief)}
          step={1}
          slider
          length
          units={u}
          onChange={(relief) => up({ relief })}
          hint="Height of the highest point above the backboard. It is rounded to whole layers: a layer covers everything at least half a ply up."
        />
      </Section>

      <Section title="Pattern">
        <PatternSection
          pattern={g.pattern}
          onPattern={(p) => s.updatePiecePattern('contour', p)}
          onParams={(p) => s.updatePieceParams('contour', p)}
          piece={{ width: g.width, height: g.height }}
          context={{ swing: g.relief, minRadius: g.minRadius }}
        />
      </Section>

      <Section title="Finish">
        <div className="row">
          <Select label={g.alternate ? 'Even layers (L0, L2, ...)' : 'Wood'} value={g.woodA} onChange={(woodA) => up({ woodA })} options={WOOD_OPTIONS} />
          <WoodSwatch wood={g.woodA} />
        </div>
        <label className="check">
          <input type="checkbox" checked={g.alternate} onChange={(e) => up({ alternate: e.target.checked })} />
          Alternate two woods, layer by layer
        </label>
        {g.alternate && (
          <div className="row">
            <Select label="Odd layers (L1, L3, ...)" value={g.woodB} onChange={(woodB) => up({ woodB })} options={WOOD_OPTIONS} />
            <WoodSwatch wood={g.woodB} />
          </div>
        )}
      </Section>

      <Section title="Mounts">
        <BackplatePanel plate={plate} />
      </Section>
    </TabbedPanel>
  );

  return (
    <RibAppShell
      name="Contour layers"
      experimental
      issues={issues}
      panel={panel}
      okText="No problems: no narrow parts, every curve is within the saw's radius and every piece fits on the sheet."
      bounds={plan.bounds}
      plate={plate}
      artwork={(interactive) => (
        <ContourArtwork3D
          plan={plan}
          woods={woods}
          alternate={g.alternate}
          backplate={design.backplate}
          plate={plate}
          hover={interactive ? hover : null}
          onHover={interactive ? setHover : undefined}
        />
      )}
      template={template}
      caption={`${nest.sheets} sheet${nest.sheets === 1 ? '' : 's'} · ${plan.layers} layers · ${plan.pieces.length} pieces`}
    />
  );
}
