import { useMemo } from 'react';
import { useStore } from '../state/store';
import { buildFreePlan, freeSegments } from './free';
import { LineModeApp } from './LineModeApp';
import { NumberField, Select } from '../ui/fields';
import type { LinesDesign } from '../core/types';
import type { PushIssue } from './linesValidate';

const HINTS: Record<LinesDesign['kind'], string> = {
  star: 'Chords joining every k-th of n points on a circle. The two chords at each point cross there. Sharp points (k near n/2) make shallow crossings and wide slots.',
  iris: 'Lines tangent to a circle, run to the edges. No three meet at a point. Above about 10 lines, neighbours cross at under 36°.',
  stitch: 'String-art curve stitching in the bottom-left corner: lines tangent to a parabola. Neighbours cross at shallow angles, so slots get very wide; 3 or 4 lines at most.',
  custom: 'One segment per line: x1 y1 x2 y2 in mm from the bottom-left corner. Joints stay within each segment; ribs run one overhang past their end joints.',
};

/** Free lines: any straight ribs plus a stacking order. */
export function FreeApp() {
  const g = useStore((s) => s.design.lines);
  const u = useStore((s) => s.design.units);
  const update = useStore((s) => s.updateLineMode);
  const up = (patch: Partial<LinesDesign>) => update('lines', patch);
  const plan = useMemo(() => buildFreePlan(g), [g]);
  const bad = useMemo(() => freeSegments(g).bad, [g]);
  const checks = useMemo(
    () =>
      bad.length
        ? (push: PushIssue) =>
            push({ severity: 'warning', message: `Line${bad.length === 1 ? '' : 's'} ${bad.join(', ')} of the custom list could not be read: write four numbers, x1 y1 x2 y2.` })
        : undefined,
    [bad],
  );
  const circle = g.kind === 'star' || g.kind === 'iris';

  return (
    <LineModeApp
      mode="lines"
      name="Free lines"
      g={g}
      plan={plan}
      checks={checks}
      setsText={g.kind === 'star' ? `star {${g.count}/${g.step}}` : g.kind === 'iris' ? `iris of ${g.count} lines` : g.kind === 'stitch' ? `${g.count} stitched lines` : 'custom lines'}
      setLabels={['Ribs']}
      layout={
        <>
          <Select
            label="Lines"
            value={g.kind}
            onChange={(kind) => up({ kind })}
            options={[
              { value: 'star', label: 'Star polygon {n/k}' },
              { value: 'iris', label: 'Iris (tangents to a circle)' },
              { value: 'stitch', label: 'String-art stitching' },
              { value: 'custom', label: 'Custom list' },
            ]}
          />
          <p className="hint">{HINTS[g.kind]}</p>
          {g.kind !== 'custom' && (
            <NumberField label={g.kind === 'star' ? 'Points (n)' : 'Lines'} value={g.count} min={2} max={24} step={1} slider onChange={(count) => up({ count: Math.round(count) })} />
          )}
          {g.kind === 'star' && <NumberField label="Step (k)" value={g.step} min={1} max={Math.max(1, Math.floor(g.count / 2))} step={1} slider onChange={(step) => up({ step: Math.round(step) })} />}
          {circle && (
            <>
              <NumberField label="Circle radius" value={g.radius} min={20} max={Math.max(g.radius, Math.max(g.width, g.height))} step={1} slider length units={u} onChange={(radius) => up({ radius })} />
              <NumberField label="Rotation (°)" value={g.rotation} min={0} max={360} step={1} slider onChange={(rotation) => up({ rotation })} />
            </>
          )}
          {g.kind === 'star' && (
            <label className="check" title="Run the chords on to the edges of the piece, crossing everything in their way">
              <input type="checkbox" checked={g.extend} onChange={(e) => up({ extend: e.target.checked })} />
              Run lines to the edges
            </label>
          )}
          {g.kind === 'custom' && (
            <label className="field">
              <span className="field-label">Segments</span>
              <textarea rows={8} spellCheck={false} value={g.custom} onChange={(e) => up({ custom: e.target.value })} style={{ width: '100%', fontFamily: 'monospace' }} />
            </label>
          )}
        </>
      }
      order={
        <Select
          label="Stacking order"
          value={g.order}
          onChange={(order) => up({ order })}
          options={[
            { value: 'list', label: 'In order: L1 at the back' },
            { value: 'reverse', label: 'Reversed: L1 at the front' },
          ]}
        />
      }
    />
  );
}
