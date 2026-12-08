import { useStore } from '../state/store';
import { WOOD_ORDER, WOODS, type WoodType } from '../core/wood';
import type { PlateBox } from '../core/backplate';
import type { PaintFinish } from '../core/types';
import { fmtLen, NumberField, Segmented, Select } from './fields';
import { Group } from './Section';

export const WOOD_OPTIONS = WOOD_ORDER.map((w) => ({ value: w, label: WOODS[w].label }));

export function WoodSwatch({ wood }: { wood: WoodType }) {
  const [a, b] = WOODS[wood].plies;
  return (
    <span
      className="wood-swatch"
      style={{ background: `linear-gradient(90deg, ${WOODS[wood].face[0]} 0 60%, ${a} 60% 75%, ${b} 75% 90%, ${a} 90%)` }}
      title={WOODS[wood].label}
    />
  );
}

export function BackplatePanel({ plate }: { plate: PlateBox | null }) {
  const bp = useStore((s) => s.design.backplate);
  const units = useStore((s) => s.design.units);
  const update = useStore((s) => s.update);
  const set = (patch: Partial<typeof bp>) => update({ backplate: { ...bp, ...patch } });

  return (
    <>
      <label className="check">
        <input type="checkbox" checked={bp.enabled} onChange={(e) => set({ enabled: e.target.checked })} />
        Mount on a backplate
      </label>
      {bp.enabled && (
        <Group>
          <NumberField label="Board thickness" value={bp.thickness} min={1} max={40} step={0.5} slider length units={units} onChange={(thickness) => set({ thickness })} />
          <NumberField label="Border around piece" value={bp.margin} min={0} max={200} step={1} slider length units={units} onChange={(margin) => set({ margin })} />
          <Segmented
            value={bp.surface}
            onChange={(surface) => set({ surface })}
            options={[
              { value: 'wood', label: 'Wood' },
              { value: 'paint', label: 'Painted' },
            ]}
          />
          {bp.surface === 'wood' ? (
            <div className="row">
              <Select<WoodType> label="Wood" value={bp.wood} onChange={(wood) => set({ wood })} options={WOOD_OPTIONS} />
              <WoodSwatch wood={bp.wood} />
            </div>
          ) : (
            <div className="row">
              <label className="field">
                <span className="field-label">Colour</span>
                <span className="swatch-edit">
                  <input type="color" value={bp.color} onChange={(e) => set({ color: e.target.value })} />
                </span>
              </label>
              <Segmented<PaintFinish>
                value={bp.finish}
                onChange={(finish) => set({ finish })}
                options={[
                  { value: 'matte', label: 'Matte' },
                  { value: 'satin', label: 'Satin' },
                  { value: 'gloss', label: 'Gloss' },
                ]}
              />
            </div>
          )}
          {plate && (
            <dl className="derived">
              <dt>Board to cut</dt>
              <dd>
                {fmtLen(plate.x1 - plate.x0, units)} × {fmtLen(plate.y1 - plate.y0, units)} × {fmtLen(bp.thickness, units)}
              </dd>
            </dl>
          )}
        </Group>
      )}
    </>
  );
}
