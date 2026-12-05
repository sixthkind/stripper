import { useMemo, useState } from 'react';
import { useStore } from '../state/store';
import type { GridNest, GridPlan } from '../core/grid';
import { MIN_SLOT_MATERIAL } from '../core/gridValidate';
import type { Issue } from '../core/validate';
import type { PlateBox } from '../core/backplate';
import type { GridDesign } from '../core/types';
import { fmtLen, NumberField, Segmented, Select } from './fields';
import { Section } from './ParamsPanel';
import { PresetFields } from './PresetFields';
import { BackplatePanel, WOOD_OPTIONS, WoodSwatch } from './BackplatePanel';
import { heightmapThumb, loadHeightmap } from './loadImage';

const GRID_LABELS = {
  frequency: { label: 'Waves (vertical)', hint: 'Cycles from bottom to top' },
  phaseStep: { label: 'Diagonal drift', hint: 'Shifts the waves as they go across, making them run diagonally (cycles per ply thickness)' },
  cy: { label: 'Centre (vertical)', hint: '0 = bottom, 1 = top' },
};

export function GridPanel({ plan, nest, issues, plate }: { plan: GridPlan; nest: GridNest; issues: Issue[]; plate: PlateBox | null }) {
  const s = useStore();
  const d = s.design;
  const g = d.grid;
  const u = d.units;
  const up = (patch: Partial<GridDesign>) => s.updateGrid(patch);
  const [hmError, setHmError] = useState<string | null>(null);
  const hm = g.pattern.heightmap;
  const thumb = useMemo(() => (hm ? heightmapThumb(hm) : null), [hm]);
  const kind = g.pattern.kind === 'heightmap' ? 'heightmap' : 'preset';
  const sx = plan.width / plan.xs.length;
  const sy = plan.height / plan.ys.length;
  const slotMax = Math.max(MIN_SLOT_MATERIAL, g.baseDepth - MIN_SLOT_MATERIAL);

  return (
    <aside className="panel">
      <Section title="Size">
        <div className="row">
          <Segmented
            value={u}
            onChange={(units) => s.update({ units })}
            options={[
              { value: 'mm', label: 'mm' },
              { value: 'in', label: 'in' },
            ]}
          />
        </div>
        <NumberField label="Width" value={g.width} min={50} length units={u} onChange={(width) => up({ width })} />
        <NumberField label="Height" value={g.height} min={50} length units={u} onChange={(height) => up({ height })} />
        <NumberField
          label="Plywood thickness (measured)"
          value={g.thickness}
          min={1}
          step={0.1}
          length
          units={u}
          onChange={(thickness) => up({ thickness })}
          hint="Measure your actual sheet with calipers: ply is usually a little under its nominal size, and this sets the slot width."
        />
        <NumberField label="Horizontal ribs" value={g.rows} min={1} max={40} step={1} slider onChange={(rows) => up({ rows: Math.round(rows) })} />
        <NumberField label="Vertical ribs" value={g.cols} min={1} max={40} step={1} slider onChange={(cols) => up({ cols: Math.round(cols) })} />
        <dl className="derived">
          <dt>Rib spacing</dt>
          <dd>
            {fmtLen(sx, u)} across × {fmtLen(sy, u)} up
          </dd>
          <dt>Open cells</dt>
          <dd>
            {fmtLen(Math.max(0, sx - plan.thickness), u)} × {fmtLen(Math.max(0, sy - plan.thickness), u)}
          </dd>
          <dt>Depth</dt>
          <dd>
            {fmtLen(Math.min(...[...plan.rows, ...plan.cols].map((r) => r.minDepth)), u)} to {fmtLen(plan.bounds.max[2], u)}
          </dd>
        </dl>
      </Section>

      <Section title="Depth & joints">
        <NumberField label="Base depth" value={g.baseDepth} min={5} step={1} slider length units={u} onChange={(baseDepth) => up({ baseDepth })} hint="Shallowest point of the relief, measured from the wall" />
        <NumberField label="Relief" value={g.relief} min={0} max={Math.max(200, g.relief)} step={1} slider length units={u} onChange={(relief) => up({ relief })} hint="Extra depth where the pattern is highest" />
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
        <button onClick={() => up({ slotHeight: Math.round(g.baseDepth / 2) })} title="Half the base depth: equal material on both ribs at the shallowest crossing">
          Set slot height to half the base depth
        </button>
        <NumberField label="Slot clearance" value={g.clearance} min={0} max={2} step={0.05} length units={u} onChange={(clearance) => up({ clearance })} hint={`Slot width = thickness + clearance = ${fmtLen(plan.slotWidth, u)}`} />
        <Select
          label="Unbroken across the front"
          value={g.frontSet}
          onChange={(frontSet) => up({ frontSet })}
          options={[
            { value: 'rows', label: 'Horizontal ribs' },
            { value: 'cols', label: 'Vertical ribs' },
          ]}
        />
      </Section>

      <Section title="Pattern">
        <Segmented
          value={kind}
          onChange={(k) => s.updateGridPattern({ kind: k })}
          options={[
            { value: 'preset', label: 'Presets' },
            { value: 'heightmap', label: 'Image' },
          ]}
        />
        {kind === 'preset' ? (
          <PresetFields pattern={g.pattern} onPattern={s.updateGridPattern} onParams={s.updateGridParams} labels={GRID_LABELS} />
        ) : (
          <div className="heightmap">
            <p className="hint">Brightness sets the depth: white sticks out furthest. The image spans the full width, centred vertically.</p>
            <input
              type="file"
              accept="image/*"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  setHmError(null);
                  s.updateGridPattern({ heightmap: await loadHeightmap(f) });
                } catch (err) {
                  setHmError((err as Error).message);
                }
              }}
            />
            {hmError && <p className="err">{hmError}</p>}
            <div className="row">
              {hm && thumb ? <img className="thumb" src={thumb} alt={hm.name} /> : <span className="muted">Using a demo dome until you load an image.</span>}
              <label className="check">
                <input type="checkbox" checked={g.pattern.heightInvert} onChange={(e) => s.updateGridPattern({ heightInvert: e.target.checked })} />
                Invert
              </label>
              {hm && <button onClick={() => s.updateGridPattern({ heightmap: null })}>Clear</button>}
            </div>
          </div>
        )}
      </Section>

      <Section title="Sheet & cutting">
        <NumberField label="Sheet length (ribs run along this)" value={g.sheet.width} min={100} length units={u} onChange={(width) => up({ sheet: { ...g.sheet, width } })} />
        <NumberField label="Sheet width" value={g.sheet.height} min={50} length units={u} onChange={(height) => up({ sheet: { ...g.sheet, height } })} />
        <NumberField label="Saw kerf" value={g.kerf} min={0} step={0.1} length units={u} onChange={(kerf) => up({ kerf })} />
        <NumberField label="Min cut radius" value={g.minRadius} min={0} step={1} length units={u} onChange={(minRadius) => up({ minRadius })} hint="Tightest curve your saw can follow" />
        <dl className="derived">
          <dt>Blanks</dt>
          <dd>
            {plan.rows.length} × {fmtLen(plan.width, u)} × {fmtLen(nest.blankHeight.rows, u)}
            <br />
            {plan.cols.length} × {fmtLen(plan.height, u)} × {fmtLen(nest.blankHeight.cols, u)}
          </dd>
          <dt>Sheets</dt>
          <dd>{nest.sheets}</dd>
        </dl>
      </Section>

      <Section title="Wood">
        <div className="row">
          <Select label="Horizontal ribs" value={g.woodRows} onChange={(woodRows) => up({ woodRows })} options={WOOD_OPTIONS} />
          <WoodSwatch wood={g.woodRows} />
        </div>
        <div className="row">
          <Select label="Vertical ribs" value={g.woodCols} onChange={(woodCols) => up({ woodCols })} options={WOOD_OPTIONS} />
          <WoodSwatch wood={g.woodCols} />
        </div>
      </Section>

      <Section title="Backplate" open={d.backplate.enabled}>
        <BackplatePanel plate={plate} />
      </Section>

      <Section title={`Checks${issues.length ? ` (${issues.length})` : ''}`}>
        {issues.length === 0 ? (
          <p className="ok">No problems: every joint has enough material, the cells are open enough and every rib fits on the sheet.</p>
        ) : (
          <ul className="issues">
            {issues.map((i, n) => (
              <li
                key={n}
                className={i.severity}
                onMouseEnter={() => i.strip !== undefined && s.setHoverStrip(i.strip)}
                onMouseLeave={() => s.setHoverStrip(null)}
              >
                {i.message}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </aside>
  );
}
