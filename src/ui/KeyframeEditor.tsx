import { useRef, useState } from 'react';
import { evalKeyCurve, newKeyId } from '../core/patterns/keyframes';
import type { KeyCurve, KeyPoint } from '../core/types';

interface Props {
  keys: KeyCurve[];
  smooth: boolean;
  stripCount: number;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onChange: (keys: KeyCurve[]) => void;
  onSmooth: (s: boolean) => void;
}

const VW = 1000;
const VH = 500;
const toX = (v: number) => v * VW;
const toY = (d: number) => VH / 2 - d * (VH / 2.4);
const fromX = (x: number) => Math.min(1, Math.max(0, x / VW));
const fromY = (y: number) => Math.min(1, Math.max(-1, (VH / 2 - y) / (VH / 2.4)));

function pathFor(points: KeyPoint[]): string {
  const n = 120;
  let d = '';
  for (let i = 0; i <= n; i++) {
    const v = i / n;
    d += `${i ? 'L' : 'M'}${toX(v).toFixed(1)},${toY(evalKeyCurve(points, v)).toFixed(1)}`;
  }
  return d;
}

/**
 * Edit hand-drawn control curves. Each key curve sits at a position across the cut stack;
 * cuts between keys are interpolated. Drag points, double-click to add, right-click to delete.
 */
export function KeyframeEditor({ keys, smooth, stripCount, selected, onSelect, onChange, onSmooth }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const sorted = [...keys].sort((a, b) => a.u - b.u);
  const current = keys.find((k) => k.id === selected) ?? sorted[0];

  const toLocal = (e: React.PointerEvent | React.MouseEvent) => {
    const r = svgRef.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * VW, ((e.clientY - r.top) / r.height) * VH] as const;
  };
  const setPoints = (points: KeyPoint[]) =>
    onChange(keys.map((k) => (k.id === current.id ? { ...k, points } : k)));

  if (!current) {
    return (
      <button
        onClick={() => onChange([{ id: newKeyId(), u: 0.5, points: [{ v: 0, d: 0 }, { v: 1, d: 0 }] }])}
      >
        Add key curve
      </button>
    );
  }

  return (
    <div className="keyed">
      <div className="key-tabs">
        {sorted.map((k) => (
          <button
            key={k.id}
            className={k.id === current.id ? 'active' : ''}
            onClick={() => onSelect(k.id)}
            title="Select key curve"
          >
            Cut {Math.round(k.u * stripCount)}
          </button>
        ))}
        <button
          title="Add a key curve"
          onClick={() => {
            const id = newKeyId();
            onChange([...keys, { id, u: 0.5, points: current.points.map((p) => ({ ...p })) }]);
            onSelect(id);
          }}
        >
          +
        </button>
      </div>
      <svg
        ref={svgRef}
        className="key-canvas"
        viewBox={`0 0 ${VW} ${VH}`}
        onDoubleClick={(e) => {
          const [x, y] = toLocal(e);
          setPoints([...current.points, { v: fromX(x), d: fromY(y) }].sort((a, b) => a.v - b.v));
        }}
        onPointerMove={(e) => {
          if (drag === null) return;
          const [x, y] = toLocal(e);
          const pts = current.points.map((p, i) => (i === drag ? { v: fromX(x), d: fromY(y) } : p));
          setPoints(pts);
        }}
        onPointerUp={() => setDrag(null)}
        onPointerLeave={() => setDrag(null)}
      >
        <line x1={0} x2={VW} y1={toY(0)} y2={toY(0)} className="axis" />
        <line x1={0} x2={VW} y1={toY(1)} y2={toY(1)} className="limit" />
        <line x1={0} x2={VW} y1={toY(-1)} y2={toY(-1)} className="limit" />
        {sorted
          .filter((k) => k.id !== current.id)
          .map((k) => (
            <path key={k.id} d={pathFor(k.points)} className="ghost" />
          ))}
        <path d={pathFor(current.points)} className="curve" />
        {current.points.map((p, i) => (
          <circle
            key={i}
            cx={toX(p.v)}
            cy={toY(p.d)}
            r={14}
            className={drag === i ? 'pt active' : 'pt'}
            onPointerDown={(e) => {
              e.stopPropagation();
              (e.target as Element).setPointerCapture?.(e.pointerId);
              setDrag(i);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              if (current.points.length > 2) setPoints(current.points.filter((_, j) => j !== i));
            }}
          />
        ))}
      </svg>
      <div className="row small muted">
        <span>bottom</span>
        <span>← along the strip →</span>
        <span>top</span>
      </div>
      <label>
        Position across stack: cut {Math.round(current.u * stripCount)} of {stripCount}
        <input
          type="range"
          min={0}
          max={1}
          step={0.001}
          value={current.u}
          onChange={(e) => onChange(keys.map((k) => (k.id === current.id ? { ...k, u: +e.target.value } : k)))}
        />
      </label>
      <div className="row">
        <label className="check">
          <input type="checkbox" checked={smooth} onChange={(e) => onSmooth(e.target.checked)} /> Smooth blend
        </label>
        <button
          disabled={keys.length <= 1}
          onClick={() => {
            const rest = keys.filter((k) => k.id !== current.id);
            onChange(rest);
            onSelect(rest[0]?.id ?? null);
          }}
        >
          Delete key
        </button>
      </div>
      <p className="hint">Drag points · double-click to add · right-click a point to remove</p>
    </div>
  );
}
