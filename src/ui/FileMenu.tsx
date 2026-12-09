import { useRef } from 'react';
import { useStore } from '../state/store';
import { parseDesign, serializeDesign } from '../export/project';
import { downloadBlob } from '../export/svg';
import { TopbarMenu } from './TopbarMenu';
import { Segmented } from './fields';
import type { DesignMode } from '../core/types';
import { EXPERIMENTS } from '../experiments';
import demoProject from '../../demo/demo.json';

const SAVE_NAMES: Record<DesignMode, string> = {
  strips: 'strip-art.json',
  grid: 'grid-art.json',
  tri: 'tri-grid-art.json',
  hex: 'hex-art.json',
  oct: 'octagon-art.json',
  skew: 'skew-grid-art.json',
  penrose: 'penrose-art.json',
  lines: 'line-art.json',
  kagome: 'kagome-art.json',
  contour: 'contour-art.json',
  pins: 'pin-art.json',
  halftone: 'halftone-art.json',
  slats: 'slat-art.json',
};

/** File menu (save / open / demo / reset), shared by all design modes. */
export function FileMenu() {
  const design = useStore((s) => s.design);
  const setDesign = useStore((s) => s.setDesign);
  const reset = useStore((s) => s.reset);
  const fileRef = useRef<HTMLInputElement>(null);
  const saveProject = () => downloadBlob(new Blob([serializeDesign(design)], { type: 'application/json' }), SAVE_NAMES[design.mode]);
  const loadDemo = () => {
    if (!confirm('Load the demo project? This will replace your current design.')) return;
    setDesign(parseDesign(JSON.stringify(demoProject)));
  };
  return (
    <>
      <TopbarMenu label="File">
        <button onClick={saveProject}>Save</button>
        <button onClick={() => fileRef.current?.click()}>Open</button>
        <button onClick={loadDemo} title="Load the demo project">Demo</button>
        <button onClick={() => confirm('Reset to the default design?') && reset()}>Reset</button>
      </TopbarMenu>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try {
            setDesign(parseDesign(await f.text()));
          } catch (err) {
            alert(`Could not open project: ${(err as Error).message}`);
          }
        }}
      />
    </>
  );
}

/** Switch between the main designs (Strips, Grid); experiments are in their own menu. */
export function ModeSwitch() {
  const mode = useStore((s) => s.design.mode);
  const update = useStore((s) => s.update);
  const experiment = EXPERIMENTS.find((e) => e.mode === mode);
  return (
    <>
      <Segmented<DesignMode>
        value={mode}
        onChange={(m) => update({ mode: m })}
        options={[
          { value: 'strips', label: 'Strips' },
          { value: 'grid', label: 'Grid' },
        ]}
      />
      <TopbarMenu label={experiment ? `Experiments: ${experiment.label}` : 'Experiments'} active={!!experiment}>
        {EXPERIMENTS.map((e) => (
          <button key={e.mode} className={e.mode === mode ? 'active' : ''} onClick={() => update({ mode: e.mode })}>
            {e.label}
          </button>
        ))}
      </TopbarMenu>
    </>
  );
}

/** mm / in display units, for every mode. */
export function UnitsSwitch() {
  const units = useStore((s) => s.design.units);
  const update = useStore((s) => s.update);
  return (
    <Segmented
      value={units}
      onChange={(u) => update({ units: u })}
      options={[
        { value: 'mm', label: 'mm' },
        { value: 'in', label: 'in' },
      ]}
    />
  );
}
