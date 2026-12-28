import { useStore } from '../state/store';
import type { GridNest, GridPlan } from '../core/grid';
import { MIN_SLOT_MATERIAL } from '../core/gridValidate';
import type { PlateBox } from '../core/backplate';
import type { GridSizing } from '../core/gridSize';
import type { GridDesign, GridFromSheet } from '../core/types';
import { fmtLen, NumberField, Segmented, Select } from './fields';
import { Section, TabbedPanel } from './Section';
import { PaintPanel } from './PaintPanel';
import { PatternSection } from './PatternSection';
import { ShelfEditor } from './ShelfEditor';
import { BackplatePanel, WOOD_OPTIONS, WoodSwatch } from './BackplatePanel';

/** `resolved` is the grid as built: with 'From sheet' its size and rib counts are worked out from the sheets. */
export function GridPanel({ resolved, sizing, plan, nest, plate }: { resolved: GridDesign; sizing: GridSizing | null; plan: GridPlan; nest: GridNest; plate: PlateBox | null }) {
  const s = useStore();
  const d = s.design;
  const g = d.grid;
  const u = d.units;
  const up = (patch: Partial<GridDesign>) => s.updateGrid(patch);
  const fs = g.fromSheet;
  const upSheet = (patch: Partial<GridFromSheet>) => up({ fromSheet: { ...fs, ...patch } });
  const bySheet = g.sizeBy === 'sheet';
  const sheetFields = (
    <>
      <NumberField label="Sheet length (ribs run along this)" value={g.sheet.width} min={100} length units={u} onChange={(width) => up({ sheet: { ...g.sheet, width } })} />
      <NumberField label="Sheet width" value={g.sheet.height} min={50} length units={u} onChange={(height) => up({ sheet: { ...g.sheet, height } })} />
    </>
  );
  const sx = plan.spacing.x;
  const sy = plan.spacing.y;
  const diag = plan.diagonal;
  const longest = (ribs: GridPlan['rows']) => Math.max(0, ...ribs.map((r) => r.offset + r.length));
  const slotMax = Math.max(MIN_SLOT_MATERIAL, g.baseDepth - MIN_SLOT_MATERIAL);
  const setNames: [string, string] = diag ? ['Rising ribs', 'Falling ribs'] : ['Horizontal ribs', 'Vertical ribs'];

  return (
    <TabbedPanel>
      <Section title="Size">
        <Segmented
          value={g.sizeBy}
          onChange={(sizeBy) => up({ sizeBy })}
          options={[
            { value: 'sheet', label: 'From sheet' },
            { value: 'finished', label: 'From finished piece' },
          ]}
        />
        {bySheet ? (
          <>
            {sheetFields}
            <NumberField
              label="Number of sheets"
              value={fs.sheets}
              min={1}
              max={10}
              step={1}
              slider
              onChange={(sheets) => upSheet({ sheets: Math.max(1, Math.round(sheets)) })}
              hint="More sheets make a bigger grid, until the longest ribs reach the sheet length"
            />
            <Select
              label="Shape"
              value={fs.fit}
              onChange={(fit) => upSheet({ fit })}
              options={[
                { value: 'aspect', label: 'Keep proportions' },
                { value: 'height', label: 'Fixed height, widest that fits' },
                { value: 'width', label: 'Fixed width, tallest that fits' },
              ]}
            />
            {fs.fit === 'aspect' ? (
              <NumberField label="Width ÷ height" value={fs.aspect} min={0.1} max={10} step={0.05} onChange={(aspect) => upSheet({ aspect })} hint="1 = square, 1.5 = 3:2 landscape, 0.5 = twice as tall as wide" />
            ) : (
              <NumberField
                label={fs.fit === 'height' ? 'Height' : 'Width'}
                value={fs.side}
                min={50}
                length
                units={u}
                onChange={(side) => upSheet({ side })}
                hint="Rib count on this side is rounded to the nearest whole spacing"
              />
            )}
            <NumberField label={diag ? 'Falling rib spacing' : 'Rib spacing across'} value={fs.spacingX} min={20} max={400} step={1} slider length units={u} onChange={(spacingX) => upSheet({ spacingX })} hint="Centre to centre; stays fixed as the grid grows, so a bigger grid gets more ribs" />
            <NumberField label={diag ? 'Rising rib spacing' : 'Rib spacing up'} value={fs.spacingY} min={20} max={400} step={1} slider length units={u} onChange={(spacingY) => upSheet({ spacingY })} />
          </>
        ) : (
          <>
            <NumberField label="Width" value={g.width} min={50} length units={u} onChange={(width) => up({ width })} />
            <NumberField label="Height" value={g.height} min={50} length units={u} onChange={(height) => up({ height })} />
          </>
        )}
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
        <label className="check" title="Turn both sets of ribs 45° inside the same rectangle: the ribs get shorter toward the corners">
          <input type="checkbox" checked={g.diagonal} onChange={(e) => up({ diagonal: e.target.checked })} />
          Rotate grid 45°
        </label>
        {!bySheet && (
          <>
            <NumberField label={diag ? 'Rising ribs (/)' : 'Horizontal ribs'} value={g.rows} min={1} max={40} step={1} slider onChange={(rows) => up({ rows: Math.round(rows) })} hint={diag ? 'Spaced across the diagonal; corner ribs too short to hold are left out' : undefined} />
            <NumberField label={diag ? 'Falling ribs (\\)' : 'Vertical ribs'} value={g.cols} min={1} max={40} step={1} slider onChange={(cols) => up({ cols: Math.round(cols) })} />
          </>
        )}
        <dl className="derived">
          {sizing && (
            <>
              <dt>Finished size</dt>
              <dd>
                {fmtLen(resolved.width, u)} × {fmtLen(resolved.height, u)}
              </dd>
              <dt>Ribs</dt>
              <dd>
                {plan.ys.length} {diag ? 'rising' : 'horizontal'} × {plan.xs.length} {diag ? 'falling' : 'vertical'}
              </dd>
              <dt>Sheets used</dt>
              <dd>
                {sizing.sheetsUsed} of {sizing.sheetsAvailable}
              </dd>
              <dt>Size limited by</dt>
              <dd>{!sizing.fits ? 'Nothing fits (see Checks)' : sizing.limit === 'ribLength' ? 'Sheet length: more sheets will not help' : 'Number of sheets'}</dd>
            </>
          )}
          <dt>Rib spacing</dt>
          <dd>
            {diag ? `${fmtLen(sy, u)} rising × ${fmtLen(sx, u)} falling` : `${fmtLen(sx, u)} across × ${fmtLen(sy, u)} up`}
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

        {sizing && (
          <button
            onClick={() => up({ sizeBy: 'finished', width: resolved.width, height: resolved.height, rows: resolved.rows, cols: resolved.cols })}
            title="Switch to From finished piece with this size and these rib counts, to fine-tune them"
          >
            Use as finished size
          </button>
        )}

        <h3 className="panel-heading">Cutting</h3>
        {!bySheet && sheetFields}
        <NumberField label="Saw kerf" value={g.kerf} min={0} step={0.1} length units={u} onChange={(kerf) => up({ kerf })} hint="Material removed by each cut" />
        <NumberField label="Min cut radius" value={g.minRadius} min={0} step={1} length units={u} onChange={(minRadius) => up({ minRadius })} hint="Tightest curve your saw can follow" />
        <NumberField label="Slot clearance" value={g.clearance} min={0} max={2} step={0.05} length units={u} onChange={(clearance) => up({ clearance })} hint={`Slot width = thickness + clearance = ${fmtLen(plan.slotWidth, u)}`} />
        <dl className="derived">
          <dt>Blanks</dt>
          <dd>
            {plan.ys.length} × {diag ? 'up to ' : ''}{fmtLen(longest(plan.rows), u)} × {fmtLen(nest.blankHeight.rows, u)}
            <br />
            {plan.xs.length} × {diag ? 'up to ' : ''}{fmtLen(longest(plan.cols), u)} × {fmtLen(nest.blankHeight.cols, u)}
          </dd>
          <dt>Sheets</dt>
          <dd>{nest.sheets}</dd>
        </dl>
      </Section>

      <Section title="Shape">
        <NumberField label="Base depth" value={g.baseDepth} min={5} step={1} slider length units={u} onChange={(baseDepth) => up({ baseDepth })} hint="Shallowest point of the relief, measured from the wall" />
        <NumberField label="Relief" value={g.relief} min={0} max={Math.max(200, g.relief)} step={1} slider length units={u} onChange={(relief) => up({ relief })} hint="Extra depth where the pattern is highest" />
        <Select
          label="Unbroken across the front"
          value={g.frontSet}
          onChange={(frontSet) => up({ frontSet })}
          options={[
            { value: 'rows', label: setNames[0] },
            { value: 'cols', label: setNames[1] },
          ]}
        />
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

        <h3 className="panel-heading">Shelves</h3>
        <label className="check" title="Turn every shelf off or on at once; turned-off shelves are kept">
          <input type="checkbox" checked={g.shelvesOn} onChange={(e) => up({ shelvesOn: e.target.checked })} />
          Shelves on{g.shelves.length ? ` (${g.shelves.length})` : ''}
        </label>
        {g.shelvesOn ? (
          <ShelfEditor g={resolved} plan={plan} units={u} onChange={(shelves) => up({ shelves })} />
        ) : (
          <p className="hint">{g.shelves.length ? `${g.shelves.length} shelf${g.shelves.length === 1 ? ' is' : 'ves are'} kept but left out of the grid. Turn shelves on to bring ${g.shelves.length === 1 ? 'it' : 'them'} back.` : 'Turn shelves on to open cells up into shelves.'}</p>
        )}
      </Section>

      <Section title="Pattern">
        <PatternSection pattern={g.pattern} onPattern={s.updateGridPattern} onParams={s.updateGridParams} piece={{ width: resolved.width, height: resolved.height }} context={{ swing: g.relief, minRadius: g.minRadius }} />
      </Section>

      <Section title="Finish">
        <PaintPanel
          stripCount={Math.max(plan.rows.length, plan.cols.length)}
          grid={{ paint: g.paint, update: s.updateGridPaint, setNames }}
          woodFields={
            <>
              <div className="row">
                <Select label={`Wood: ${setNames[0].toLowerCase()}`} value={g.woodRows} onChange={(woodRows) => up({ woodRows })} options={WOOD_OPTIONS} />
                <WoodSwatch wood={g.woodRows} />
              </div>
              <div className="row">
                <Select label={`Wood: ${setNames[1].toLowerCase()}`} value={g.woodCols} onChange={(woodCols) => up({ woodCols })} options={WOOD_OPTIONS} />
                <WoodSwatch wood={g.woodCols} />
              </div>
            </>
          }
        />
      </Section>

      <Section title="Mounts">
        <BackplatePanel plate={plate} />
      </Section>
    </TabbedPanel>
  );
}
