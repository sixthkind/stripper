import { useStore } from '../state/store';
import type { Assembly } from '../core/assembly';
import { bandHeight, buildMountingParts, buildSupports, mountingMethod, reliefFloor, withMountingMethod, type MountingMethod } from '../core/mounting';
import type { Design, RailStyle, SupportStock } from '../core/types';
import { flatEase, railThickness } from '../core/flatRails';
import { fmtLen, NumberField, Segmented, Select } from './fields';
import { Group, Sub } from './Section';

/** Common planks by nominal name, with their actual dressed sizes (mm). */
const PLANKS = [
  { value: '1x2', label: '1x2 (19 × 38 mm)', thickness: 19, width: 38 },
  { value: '1x3', label: '1x3 (19 × 64 mm)', thickness: 19, width: 64 },
  { value: '1x4', label: '1x4 (19 × 89 mm)', thickness: 19, width: 89 },
  { value: '1x6', label: '1x6 (19 × 140 mm)', thickness: 19, width: 140 },
  { value: '2x4', label: '2x4 (38 × 89 mm)', thickness: 38, width: 89 },
] as const;

const METHOD_HINT: Record<MountingMethod, string> = {
  screw: 'Glue each strip to a board and screw it from behind. The Mounting view shows the board with its drill points.',
  rails: 'Rails across the top and bottom hold the strips; fix the rails to the wall or board. No drill points in the strips.',
  supports: 'Two cross pieces on edge follow the strip backs, with a groove for each strip. Suits curved backs. No drill points in the strips.',
};

/** How the strips are held: screwed to a board, in slotted rails or on profiled supports, plus optional spacer bars. */
export function MountingPanel({ assembly }: { assembly: Assembly }) {
  const d = useStore((s) => s.design);
  const update = useStore((s) => s.update);
  const m = d.mounting;
  const units = d.units;
  const set = (patch: Partial<Design['mounting']>) => update({ mounting: { ...m, ...patch } });
  const setRails = (patch: Partial<Design['mounting']['rails']>) => set({ rails: { ...m.rails, ...patch } });
  const setSupports = (patch: Partial<Design['mounting']['supports']>) => set({ supports: { ...m.supports, ...patch } });
  const on = m.spacers || m.rails.enabled || m.supports.enabled;
  const floor = reliefFloor(assembly);
  const maxLayers = Math.max(1, Math.floor(floor / d.sheet.thickness));
  const mp = on ? buildMountingParts(d, assembly) : null;
  const sups = m.supports.enabled ? buildSupports(assembly, d) : [];
  const bandField = (
    <NumberField label="Plies in the back band" value={m.layers} min={1} max={Math.max(maxLayers, m.layers)} step={1} slider onChange={(layers) => set({ layers: Math.max(1, Math.round(layers)) })} hint={`Band is ${fmtLen(bandHeight(d), units)} tall; the relief allows ${maxLayers} ply. Shared by the spacer bars and rails.`} />
  );
  const plankPreset = PLANKS.find((p) => p.thickness === m.supports.plank.thickness && p.width === m.supports.plank.width)?.value ?? 'custom';

  const method = mountingMethod(m);

  return (
    <>
      <span className="field-label">How the strips are held</span>
      <Segmented<MountingMethod>
        value={method}
        onChange={(v) => update({ mounting: withMountingMethod(m, v) })}
        options={[
          { value: 'screw', label: 'Screw to board' },
          { value: 'rails', label: 'Rails' },
          { value: 'supports', label: 'Supports' },
        ]}
      />
      <p className="hint">{METHOD_HINT[method]}</p>
      {method === 'screw' &&
        (d.alignment === 'sheet' ? (
          <label className="check" title="Tilts each strip into the pose it settles in when laid back-down on a flat board, so every strip touches the board at two points. The drill points sit at those contacts. Same setting as Shape > Rest on back.">
            <input type="checkbox" checked={d.restOnBack} onChange={(e) => update({ restOnBack: e.target.checked })} />
            Rest on back (drill at the contact points)
          </label>
        ) : (
          <p className="hint">{d.alignment === 'back' ? 'The flat backs sit on the board; drill points are at ¼ and ¾ of each strip.' : 'The backs are not flat, so the strips need shims under them. Flat back alignment suits board mounting best.'}</p>
        ))}
      {method === 'screw' && d.alignment === 'sheet' && !d.restOnBack && (
        <p className="hint">Without Rest on back the strip backs follow the cut pattern and most strips rock on the board; the template then marks shims.</p>
      )}
      {method === 'rails' && (
        <Group>
          <Segmented<RailStyle>
            value={m.rails.style}
            onChange={(style) => setRails({ style })}
            options={[
              { value: 'comb', label: 'Slotted (comb)' },
              { value: 'flat', label: 'Flat' },
            ]}
          />
          {m.rails.style === 'comb' ? (
            <>
              <p className="hint">The strip ends sit in a slot each, in rails past the top and bottom ends.</p>
              {!m.spacers && bandField}
              {d.alignment !== 'back' && <p className="hint">Slotted rails suit Flat back alignment. For curved backs, use flat rails or profiled supports.</p>}
            </>
          ) : (
            <>
              <p className="hint">
                {d.alignment === 'back'
                  ? 'Plain flat bars glued across the strip backs. With Flat back alignment every back is already straight, so the pattern is unchanged.'
                  : `Plain flat bars glued across the strip backs and fixed to the wall. The pattern goes flat over each rail (easing back in over at least ${fmtLen(flatEase(d), units)}) so every strip back touches it for gluing, and bends back if needed so the rails sit flush with the deepest point of the back.`}
              </p>
              <span className="field-label">Rail thickness</span>
              <Segmented<'plies' | 'custom'>
                value={m.rails.thicknessBy}
                onChange={(thicknessBy) => setRails({ thicknessBy })}
                options={[
                  { value: 'plies', label: 'Plies of the sheet' },
                  { value: 'custom', label: 'Set thickness' },
                ]}
              />
              {m.rails.thicknessBy === 'custom' ? (
                <NumberField label="Rail thickness" value={m.rails.thickness} min={3} max={100} step={0.5} slider length units={units} onChange={(thickness) => setRails({ thickness })} hint="Cut from your own board or plank of this thickness, not from the strip sheet" />
              ) : m.spacers ? (
                <p className="hint">Rail is {fmtLen(railThickness(d), units)} thick: the plies in the back band, set under the spacer bars.</p>
              ) : (
                <NumberField label="Plies per rail" value={m.layers} min={1} max={6} step={1} slider onChange={(layers) => set({ layers: Math.max(1, Math.round(layers)) })} hint={`Rail is ${fmtLen(bandHeight(d), units)} thick. Shared with the spacer bars.`} />
              )}
              <NumberField label="Rail distance from ends" value={m.rails.inset} min={10} max={300} step={1} slider length units={units} onChange={(inset) => setRails({ inset })} hint="From each strip end to the rail's centre line" />
            </>
          )}
          <NumberField label="Rail width" value={m.rails.width} min={10} max={100} step={1} slider length units={units} onChange={(width) => setRails({ width })} />
          {m.rails.style === 'comb' && (
            <NumberField label="Slot depth" value={m.rails.slotDepth} min={3} max={60} step={1} slider length units={units} onChange={(slotDepth) => setRails({ slotDepth })} />
          )}
          <Sub title="Fit & overhang">
            {m.rails.style === 'comb' && (
              <NumberField label="Slot clearance" value={m.rails.clearance} min={0} max={3} step={0.1} length units={units} onChange={(clearance) => setRails({ clearance })} />
            )}
            <NumberField label="Rail overhang" value={m.rails.overhang} min={0} max={100} step={1} slider length units={units} onChange={(overhang) => setRails({ overhang })} />
          </Sub>
        </Group>
      )}
      {method === 'supports' && (
        <Group>
          <NumberField label="Support distance from ends" value={m.supports.inset} min={10} max={300} step={1} slider length units={units} onChange={(inset) => setSupports({ inset })} />
          <NumberField label="Groove depth" value={m.supports.grooveDepth} min={2} max={40} step={1} slider length units={units} onChange={(grooveDepth) => setSupports({ grooveDepth })} hint="Teeth stop short of the strip fronts, so they never show" />
          <span className="field-label">Cut supports from</span>
          <Segmented<SupportStock>
            value={m.supports.stock}
            onChange={(stock) => setSupports({ stock })}
            options={[
              { value: 'sheet', label: 'Strip sheet' },
              { value: 'board', label: 'Other sheet' },
              { value: 'plank', label: 'Plank' },
            ]}
          />
          {m.supports.stock === 'board' && (
            <>
              <NumberField label="Sheet width" value={m.supports.board.width} min={100} max={3000} step={1} length units={units} onChange={(width) => setSupports({ board: { ...m.supports.board, width } })} />
              <NumberField label="Sheet length" value={m.supports.board.length} min={100} max={3000} step={1} length units={units} onChange={(length) => setSupports({ board: { ...m.supports.board, length } })} />
              <NumberField label="Sheet thickness" value={m.supports.board.thickness} min={3} max={50} step={0.5} length units={units} onChange={(thickness) => setSupports({ board: { ...m.supports.board, thickness } })} />
            </>
          )}
          {m.supports.stock === 'plank' && (
            <>
              <Select<string>
                label="Plank"
                value={plankPreset}
                onChange={(v) => {
                  const p = PLANKS.find((x) => x.value === v);
                  if (p) setSupports({ plank: { ...m.supports.plank, thickness: p.thickness, width: p.width } });
                }}
                options={[...PLANKS.map((p) => ({ value: p.value as string, label: p.label })), { value: 'custom', label: 'Custom size' }]}
              />
              <NumberField label="Plank width (actual)" value={m.supports.plank.width} min={20} max={300} step={1} length units={units} onChange={(width) => setSupports({ plank: { ...m.supports.plank, width } })} />
              <NumberField label="Plank thickness (actual)" value={m.supports.plank.thickness} min={6} max={60} step={0.5} length units={units} onChange={(thickness) => setSupports({ plank: { ...m.supports.plank, thickness } })} />
              <NumberField label="Plank length" value={m.supports.plank.length} min={200} max={5000} step={1} length units={units} onChange={(length) => setSupports({ plank: { ...m.supports.plank, length } })} />
            </>
          )}
          {m.supports.stock === 'plank' ? (
            sups.length > 0 && (
              <p className="hint" title="The profile fills the plank's width; the factory edge is the straight back.">
                Wood below the deepest groove: {fmtLen(Math.min(...sups.map((x) => x.web)), units)}.
              </p>
            )
          ) : (
            <NumberField label="Wood below the deepest groove" value={m.supports.web} min={8} max={80} step={1} slider length units={units} onChange={(web) => setSupports({ web })} />
          )}
          <Sub title="Fit & overhang">
            <NumberField label="Groove clearance" value={m.supports.clearance} min={0} max={3} step={0.1} length units={units} onChange={(clearance) => setSupports({ clearance })} />
            <NumberField label="Support overhang" value={m.supports.overhang} min={0} max={100} step={1} slider length units={units} onChange={(overhang) => setSupports({ overhang })} />
          </Sub>
        </Group>
      )}
      <label className="check">
        <input type="checkbox" checked={m.spacers} onChange={(e) => set({ spacers: e.target.checked })} />
        Spacer bars in the gaps
      </label>
      {m.spacers && <Group>{bandField}</Group>}
      {mp && (
        <dl className="derived">
          {mp.barWidth && (
            <>
              <dt>Spacer bars</dt>
              <dd>
                {mp.bars} × {fmtLen(mp.barWidth, units)} wide ({mp.barLengths.map((b) => `${b.count} × ${fmtLen(b.length, units)}`).join(', ')})
              </dd>
            </>
          )}
          {mp.railSize && (
            <>
              <dt>Rails</dt>
              <dd>
                {mp.rails} × {fmtLen(mp.railSize[0], units)} × {fmtLen(mp.railSize[1], units)}
                {m.rails.style === 'flat' && ` × ${fmtLen(railThickness(d), units)}`}
              </dd>
            </>
          )}
          {mp.supportSizes.length > 0 && (
            <>
              <dt>Supports</dt>
              <dd>{mp.supportSizes.map(([l, h]) => `${fmtLen(l, units)} × ${fmtLen(h, units)}`).join(', ')}</dd>
            </>
          )}
          {mp.supportNest && (
            <>
              <dt>{mp.supportNest.stock.kind === 'plank' ? 'Planks for supports' : 'Sheets for supports'}</dt>
              <dd>{mp.supportNest.overflow.length ? "won't fit" : mp.supportNest.sheets}</dd>
            </>
          )}
          {(mp.placements.length > 0 || mp.overflow.length > 0) && (
            <>
              <dt>Strip sheets for parts</dt>
              <dd>{mp.sheets}</dd>
            </>
          )}
        </dl>
      )}
    </>
  );
}
