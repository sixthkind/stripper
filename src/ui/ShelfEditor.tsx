import { useRef, useState, type PointerEvent } from 'react';
import type { GridPlan } from '../core/grid';
import { defaultShelf } from '../core/defaults';
import type { GridDesign, GridShelf, Units } from '../core/types';
import { fmtLen, NumberField } from './fields';
import { Group } from './Section';

interface Props {
  g: GridDesign;
  plan: GridPlan;
  units: Units;
  onChange: (shelves: GridShelf[]) => void;
}

type Cell = [number, number];

/**
 * Shelf openings: a map of the grid's cells (drag across cells to open a shelf, click one to
 * select it) and the selected shelf's fields.
 */
export function ShelfEditor({ g, plan, units: u, onChange }: Props) {
  const [sel, setSel] = useState(0);
  const [drag, setDrag] = useState<{ from: Cell; to: Cell } | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const shelves = g.shelves;
  const { xs, ys, width: W, height: H, thickness: t } = plan;
  const cx = xs.length - 1;
  const cy = ys.length - 1;

  if (plan.diagonal) return <p className="hint">Shelves need a grid that isn't rotated: the ribs under an opening would slope.</p>;
  if (cx < 1 || cy < 1) return <p className="hint">Shelves need at least two ribs each way.</p>;

  const current = sel < shelves.length ? sel : shelves.length - 1;
  const shelf = current >= 0 ? shelves[current] : null;
  const opening = plan.openings.find((o) => o.shelf === current);
  const setShelf = (patch: Partial<GridShelf>) => onChange(shelves.map((s, i) => (i === current ? { ...s, ...patch } : s)));
  const Y = (y: number) => H - y;

  /** The cell under the pointer, clamped to the grid. */
  const cellAt = (e: PointerEvent): Cell => {
    const r = svg.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    const y = H - ((e.clientY - r.top) / r.height) * H;
    const find = (v: number, at: number[], n: number) => Math.min(n - 1, Math.max(0, at.findIndex((_, i) => i === at.length - 1 || v < at[i + 1])));
    return [find(x, xs, cx), find(y, ys, cy)];
  };
  const hit = ([c, r]: Cell) => shelves.findIndex((s) => c >= s.col && c < s.col + s.w && r >= s.row && r < s.row + s.h);
  const rect = (a: Cell, b: Cell) => ({ col: Math.min(a[0], b[0]), row: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]) + 1, h: Math.abs(a[1] - b[1]) + 1 });

  const down = (e: PointerEvent<SVGSVGElement>) => {
    const c = cellAt(e);
    const i = hit(c);
    if (i >= 0) return setSel(i);
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ from: c, to: c });
  };
  const move = (e: PointerEvent) => drag && setDrag({ ...drag, to: cellAt(e) });
  const up = () => {
    if (!drag) return;
    onChange([...shelves, { ...defaultShelf(g), ...rect(drag.from, drag.to) }]);
    setSel(shelves.length);
    setDrag(null);
  };

  /** Outer faces of the ribs around cells col..col+w-1, row..row+h-1 (clamped to the grid). */
  const box = (s: { col: number; row: number; w: number; h: number }) => {
    const c0 = Math.max(0, Math.min(cx, s.col));
    const r0 = Math.max(0, Math.min(cy, s.row));
    const c1 = Math.max(0, Math.min(cx, s.col + s.w));
    const r1 = Math.max(0, Math.min(cy, s.row + s.h));
    return { x: xs[c0] - t / 2, y: Y(ys[r1]) - t / 2, w: xs[c1] - xs[c0] + t, h: ys[r1] - ys[r0] + t };
  };
  const preview = drag ? box(rect(drag.from, drag.to)) : null;
  const font = Math.min(W, H) * 0.06;

  return (
    <>
      <svg
        ref={svg}
        className="shelf-map"
        viewBox={`${-t} ${-t} ${W + 2 * t} ${H + 2 * t}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => setDrag(null)}
      >
        <rect x={0} y={0} width={W} height={H} className="shelf-map-piece" />
        {xs.map((x, i) => (
          <line key={`x${i}`} x1={x} x2={x} y1={0} y2={H} className="shelf-map-rib" strokeWidth={t} />
        ))}
        {ys.map((y, i) => (
          <line key={`y${i}`} x1={0} x2={W} y1={Y(y)} y2={Y(y)} className="shelf-map-rib" strokeWidth={t} />
        ))}
        {shelves.map((s, i) => {
          const b = box(s);
          const ok = plan.openings.some((o) => o.shelf === i);
          return (
            <g key={i} className={`shelf-map-shelf${i === current ? ' active' : ''}${ok ? '' : ' bad'}`}>
              <rect {...{ x: b.x, y: b.y, width: b.w, height: b.h }} />
              <text x={b.x + b.w / 2} y={b.y + b.h / 2 + font * 0.35} fontSize={font} textAnchor="middle">
                {i + 1}
              </text>
            </g>
          );
        })}
        {preview && <rect x={preview.x} y={preview.y} width={preview.w} height={preview.h} className="shelf-map-preview" />}
      </svg>
      <p className="hint">Drag across cells to open a shelf. Click a shelf to edit it. The rib under the opening is the shelf.</p>

      {shelf && (
        <>
          <div className="row shelf-tabs">
            {shelves.map((_, i) => (
              <button key={i} className={i === current ? 'active' : ''} onClick={() => setSel(i)}>
                Shelf {i + 1}
              </button>
            ))}
          </div>
          <div className="row">
            <NumberField label="From cell (left)" value={shelf.col + 1} min={1} max={cx} step={1} onChange={(v) => setShelf({ col: Math.round(v) - 1 })} />
            <NumberField label="From cell (bottom)" value={shelf.row + 1} min={1} max={cy} step={1} onChange={(v) => setShelf({ row: Math.round(v) - 1 })} />
          </div>
          <div className="row">
            <NumberField label="Cells wide" value={shelf.w} min={1} max={cx} step={1} onChange={(v) => setShelf({ w: Math.round(v) })} />
            <NumberField label="Cells high" value={shelf.h} min={1} max={cy} step={1} onChange={(v) => setShelf({ h: Math.round(v) })} />
          </div>
          <label className="check" title="Level the relief around the opening so the shelf, its walls and its top have a straight front edge">
            <input type="checkbox" checked={shelf.flat} onChange={(e) => setShelf({ flat: e.target.checked })} />
            Flat shelf
          </label>
          {shelf.flat && (
            <Group>
              <NumberField
                label="Shelf depth"
                value={shelf.depth}
                min={10}
                max={Math.max(250, shelf.depth)}
                step={1}
                slider
                length
                units={u}
                onChange={(depth) => setShelf({ depth })}
                hint="From the wall to the front edge. The relief eases to this depth over about one cell around the opening."
              />
            </Group>
          )}
          {opening && (
            <dl className="derived">
              <dt>Inside</dt>
              <dd>
                {fmtLen(opening.x1 - opening.x0, u)} wide × {fmtLen(opening.y1 - opening.y0, u)} high
              </dd>
            </dl>
          )}
          <button onClick={() => onChange(shelves.filter((_, i) => i !== current))}>Remove shelf {current + 1}</button>
        </>
      )}
    </>
  );
}
