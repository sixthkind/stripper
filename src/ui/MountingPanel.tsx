import { useStore } from '../state/store';
import type { Assembly } from '../core/assembly';
import { bandHeight, buildMountingParts, buildSupports, reliefFloor } from '../core/mounting';
import type { Design, SupportStock } from '../core/types';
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

/** How the strips are held at their spacing: spacer bars in the gaps and/or comb rails at the ends. */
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

  return (
    <>
      <label className="check">
        <input type="checkbox" checked={m.spacers} onChange={(e) => set({ spacers: e.target.checked })} />
        Spacer bars in the gaps
      </label>
      {m.spacers && <Group>{bandField}</Group>}
      <label className="check">
        <input type="checkbox" checked={m.rails.enabled} onChange={(e) => setRails({ enabled: e.target.checked })} />
        Slotted rails at the top and bottom
      </label>
      {m.rails.enabled && (
        <Group>
          {!m.spacers && bandField}
          {d.alignment !== 'back' && <p className="hint">Rails suit Flat back alignment. For curved backs, use profiled supports.</p>}
          <NumberField label="Rail width" value={m.rails.width} min={10} max={100} step={1} slider length units={units} onChange={(width) => setRails({ width })} />
          <NumberField label="Slot depth" value={m.rails.slotDepth} min={3} max={60} step={1} slider length units={units} onChange={(slotDepth) => setRails({ slotDepth })} />
          <Sub title="Fit & overhang">
            <NumberField label="Slot clearance" value={m.rails.clearance} min={0} max={3} step={0.1} length units={units} onChange={(clearance) => setRails({ clearance })} />
            <NumberField label="Rail overhang" value={m.rails.overhang} min={0} max={100} step={1} slider length units={units} onChange={(overhang) => setRails({ overhang })} />
          </Sub>
        </Group>
      )}
      <label className="check">
        <input type="checkbox" checked={m.supports.enabled} onChange={(e) => setSupports({ enabled: e.target.checked })} />
        Profiled supports (follow the strip backs)
      </label>
      {m.supports.enabled && (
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
