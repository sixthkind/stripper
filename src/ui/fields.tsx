import { useEffect, useState } from 'react';
import type { Units } from '../core/types';

const MM_PER_IN = 25.4;

interface NumberFieldProps {
  label: string;
  /** Value in mm when `length` is set, otherwise a plain number. */
  value: number;
  onChange: (v: number) => void;
  units?: Units;
  length?: boolean;
  min?: number;
  max?: number;
  step?: number;
  slider?: boolean;
  hint?: string;
}

/** Numeric input (+ optional slider). Length values are stored in mm and shown in the chosen units. */
export function NumberField({ label, value, onChange, units = 'mm', length, min, max, step, slider, hint }: NumberFieldProps) {
  const k = length && units === 'in' ? MM_PER_IN : 1;
  const shown = value / k;
  const dp = length && units === 'in' ? 3 : step && step < 1 ? String(step).split('.')[1]?.length ?? 2 : 0;
  const fmt = (v: number) => String(Number(v.toFixed(dp)));
  const [text, setText] = useState(fmt(shown));
  useEffect(() => setText(fmt(shown)), [shown, dp]); // eslint-disable-line react-hooks/exhaustive-deps

  const commit = (s: string) => {
    const v = parseFloat(s);
    if (!isFinite(v)) return;
    let mm = v * k;
    if (min !== undefined) mm = Math.max(min, mm);
    if (max !== undefined && !slider) mm = Math.min(max, mm);
    onChange(mm);
  };
  const sStep = (step ?? 1) / (length && units === 'in' ? 1 : 1);

  return (
    <label className="field" title={hint}>
      <span className="field-label">
        {label}
        {length && <em>{units}</em>}
      </span>
      <span className="field-inputs">
        {slider && (
          <input
            type="range"
            min={(min ?? 0) / k}
            max={(max ?? 100) / k}
            step={length && units === 'in' ? sStep / MM_PER_IN : sStep}
            value={shown}
            onChange={(e) => onChange(parseFloat(e.target.value) * k)}
          />
        )}
        <input
          type="number"
          value={text}
          step={length && units === 'in' ? 0.0625 : step}
          onChange={(e) => {
            setText(e.target.value);
            commit(e.target.value);
          }}
          onBlur={() => setText(fmt(shown))}
        />
      </span>
    </label>
  );
}

export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  /** Options with a `group` are listed under that heading, after the ungrouped ones. */
  options: { value: T; label: string; group?: string }[];
  onChange: (v: T) => void;
}) {
  const opt = (o: { value: T; label: string }) => (
    <option key={o.value} value={o.value}>
      {o.label}
    </option>
  );
  const groups = [...new Set(options.flatMap((o) => (o.group ? [o.group] : [])))];
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.filter((o) => !o.group).map(opt)}
        {groups.map((g) => (
          <optgroup key={g} label={g}>
            {options.filter((o) => o.group === g).map(opt)}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="segmented">
      {options.map((o) => (
        <button key={o.value} className={o.value === value ? 'active' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function fmtLen(mm: number, units: Units): string {
  return units === 'in' ? `${(mm / MM_PER_IN).toFixed(2)} in` : `${mm.toFixed(0)} mm`;
}
