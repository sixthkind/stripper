import { useMemo, useState } from 'react';
import type { DesignParams, DimensionMode, ViewMode } from './core/params';
import { DEFAULT_PARAMS } from './core/params';
import { makeCurve, type CurveParams } from './core/curve';
import { solve } from './core/dimensions';
import { buildCuts } from './core/cuts';
import { fmt } from './core/units';
import { Controls } from './ui/Controls';
import { Scene3D } from './render/Scene3D';
import { Template2D } from './render/Template2D';
import { PrintLayout } from './print/PrintLayout';

type Setter = <K extends keyof DesignParams>(key: K, value: DesignParams[K]) => void;

export function App() {
  const [params, setParams] = useState<DesignParams>(DEFAULT_PARAMS);
  const [viewMode, setViewMode] = useState<ViewMode>('3d');
  const [zoom, setZoom] = useState(0); // 0 = fit
  const [resetKey, setResetKey] = useState(0);

  const set: Setter = (key, value) => {
    setParams((prev) => ({ ...prev, [key]: value } as DesignParams));
  };
  const setCurve = (patch: Partial<CurveParams>) => {
    setParams((prev) => ({ ...prev, curve: { ...prev.curve, ...patch } }));
  };

  /**
   * Carry the current design across when flipping dimension modes, otherwise
   * the other mode's dormant defaults would produce a completely different
   * piece. Finished mode reports the minimum sheet, so sheet-mode waste is
   * intentionally dropped.
   */
  const setMode = (mode: DimensionMode) => {
    setParams((prev) => {
      const cur = solve(prev);
      if (mode === 'finished') {
        return {
          ...prev,
          mode,
          finishedWidth: cur.finishedWidth,
          finishedDepth: cur.finishedDepth,
          finishedHeight: cur.finishedHeight,
          pinAmplitude: false,
        };
      }
      return {
        ...prev,
        mode,
        sheetWidth: cur.sheetWidth,
        sheetHeight: cur.sheetHeight,
        amplitude: cur.amplitude,
        pinAmplitude: false,
      };
    });
  };

  const solved = useMemo(() => solve(params), [params]);
  const curve = useMemo(() => makeCurve(params.curve), [params.curve]);
  const layout = useMemo(
    () => buildCuts(solved, curve, params.samples),
    [solved, curve, params.samples],
  );

  const show3D = viewMode === '3d' || viewMode === 'split';
  const show2D = viewMode === 'template' || viewMode === 'split';
  const issueCount = solved.errors.length + solved.warnings.length;

  return (
    <>
      <div className="app">
        <header className="topbar">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              ▤
            </span>
            <div>
              <h1>Strip Art Studio</h1>
              <p>Plywood strip patterns · 3D preview · 1:1 cutting templates</p>
            </div>
          </div>
          <div className="topbar-meta">
            <span className="badge">{solved.N} strips</span>
            <span className="badge">{solved.N + 1} cuts</span>
            <span className="badge">{fmt(solved.finishedDepth, params.units)} deep</span>
            <span className={`badge ${solved.errors.length ? 'badge--error' : ''}`}>
              {solved.errors.length
                ? `${solved.errors.length} issue${solved.errors.length > 1 ? 's' : ''}`
                : 'Ready'}
            </span>
          </div>
        </header>

        <div className="body">
          <Controls
            params={params}
            set={set}
            setCurve={setCurve}
            setMode={setMode}
            solved={solved}
            layout={layout}
            viewMode={viewMode}
            setViewMode={setViewMode}
            zoom={zoom}
            setZoom={setZoom}
            onResetView={() => setResetKey((k) => k + 1)}
            onResetParams={() => setParams({ ...DEFAULT_PARAMS, curve: { ...DEFAULT_PARAMS.curve } })}
          />

          <main className="stage">
            <div className={`viewport viewport--${viewMode}`}>
              {show3D && (
                <div className="pane pane--3d">
                  <Scene3D
                    layout={layout}
                    solved={solved}
                    params={params}
                    resetKey={resetKey}
                  />
                  <div className="pane-label">Assembled piece · drag to orbit, scroll to zoom</div>
                </div>
              )}
              {show2D && (
                <div className="pane pane--2d">
                  <Template2D layout={layout} solved={solved} params={params} zoom={zoom} />
                  <div className="pane-label pane-label--light">
                    Cut template · 1:1 · red lines are the cuts
                  </div>
                </div>
              )}
            </div>

            <div className="statusbar">
              <span>
                <strong>Finished</strong> {fmt(solved.finishedWidth, params.units)} ×{' '}
                {fmt(solved.finishedHeight, params.units)} ×{' '}
                {fmt(solved.finishedDepth, params.units)}
              </span>
              <span>
                <strong>Sheet</strong> {fmt(solved.sheetWidth, params.units)} ×{' '}
                {fmt(solved.sheetHeight, params.units)} × {fmt(params.thickness, params.units)}
              </span>
              <span>
                <strong>Step</strong> {fmt(solved.amplitude, params.units)}
              </span>
              <span>
                <strong>Wave</strong> {fmt(solved.waveDepth, params.units)}
              </span>
              <span>
                <strong>Waste</strong> {fmt(solved.waste, params.units)}
              </span>
              <span className={`status-issues ${solved.errors.length ? 'is-error' : ''}`}>
                {issueCount ? `${issueCount} note${issueCount > 1 ? 's' : ''} — see panel` : 'No issues'}
              </span>
            </div>
          </main>
        </div>
      </div>

      <PrintLayout layout={layout} solved={solved} params={params} />
    </>
  );
}
