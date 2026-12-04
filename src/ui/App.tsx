import { useMemo, useRef, useState } from 'react';
import { useStore, type View } from '../state/store';
import { buildCutPlan } from '../core/cuts';
import { assemble } from '../core/assembly';
import { validate } from '../core/validate';
import { buildTemplate } from '../export/template';
import { buildAlignmentGuide } from '../export/alignment';
import { downloadBlob, templateToSvg } from '../export/svg';
import { buildTiledPdf, planTiles, type PaperSize } from '../export/pdfTiled';
import { parseDesign, serializeDesign } from '../export/project';
import { ParamsPanel } from './ParamsPanel';
import { Model3D } from './Model3D';
import { TemplateView } from './TemplateView';
import { Segmented } from './fields';

export function App() {
  const design = useStore((s) => s.design);
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const hoverStrip = useStore((s) => s.hoverStrip);
  const setHoverStrip = useStore((s) => s.setHoverStrip);
  const setDesign = useStore((s) => s.setDesign);
  const reset = useStore((s) => s.reset);

  const [kerfLines, setKerfLines] = useState(false);
  const [paper, setPaper] = useState<PaperSize>('a4');
  const fileRef = useRef<HTMLInputElement>(null);

  const plan = useMemo(() => buildCutPlan(design), [design]);
  const assembly = useMemo(() => assemble(plan, design.alignment), [plan, design.alignment]);
  const issues = useMemo(() => validate(design, plan), [design, plan]);
  const screenTemplate = useMemo(() => buildTemplate(design, plan, { fills: true, kerfLines }), [design, plan, kerfLines]);
  const screenGuide = useMemo(
    () => (view === 'guide' ? buildAlignmentGuide(design, plan, assembly, { fills: true }) : null),
    [view, design, plan, assembly],
  );
  const pages = useMemo(() => {
    const g = planTiles(screenTemplate.view.w, screenTemplate.view.h, { paper, margin: 10, overlap: 10 });
    return g.cols * g.rows + 1;
  }, [screenTemplate, paper]);

  const exportSvg = () => {
    const t = buildTemplate(design, plan, { fills: false, kerfLines });
    downloadBlob(new Blob([templateToSvg(t, { trueScale: true })], { type: 'image/svg+xml' }), 'strip-template.svg');
  };
  const exportPdf = () => {
    const t = buildTemplate(design, plan, { fills: false, kerfLines });
    const doc = buildTiledPdf(t, { paper, margin: 10, overlap: 10 }, 'Strip art cutting template');
    downloadBlob(doc.output('blob'), `strip-template-${paper}.pdf`);
  };
  const exportGuide = (format: 'pdf' | 'svg') => {
    const g = buildAlignmentGuide(design, plan, assembly, { fills: false });
    if (format === 'svg') {
      downloadBlob(new Blob([templateToSvg(g, { trueScale: true })], { type: 'image/svg+xml' }), 'strip-alignment-guide.svg');
    } else {
      const doc = buildTiledPdf(g, { paper, margin: 10, overlap: 10 }, 'Strip alignment guide');
      downloadBlob(doc.output('blob'), `strip-alignment-guide-${paper}.pdf`);
    }
  };
  const saveProject = () =>
    downloadBlob(new Blob([serializeDesign(design)], { type: 'application/json' }), 'strip-art.json');

  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;

  return (
    <div className="app">
      <header className="topbar">
        <h1>Strip Art Designer</h1>
        <Segmented<View>
          value={view}
          onChange={setView}
          options={[
            { value: '3d', label: '3D model' },
            { value: 'template', label: 'Template' },
            { value: 'split', label: 'Split' },
            { value: 'guide', label: 'Glue guide' },
          ]}
        />
        <span className={errors ? 'badge error' : warnings ? 'badge warning' : 'badge ok'}>
          {errors ? `${errors} error${errors > 1 ? 's' : ''}` : warnings ? `${warnings} warning${warnings > 1 ? 's' : ''}` : 'Cuttable'}
        </span>
        <div className="spacer" />
        <label className="check">
          <input type="checkbox" checked={kerfLines} onChange={(e) => setKerfLines(e.target.checked)} /> Kerf lines
        </label>
        <button onClick={exportSvg} title="True-scale SVG for laser / CNC / large-format printing">
          Export SVG
        </button>
        <select value={paper} onChange={(e) => setPaper(e.target.value as PaperSize)} title="Paper size for tiled PDF">
          <option value="a4">A4</option>
          <option value="a3">A3</option>
          <option value="letter">Letter</option>
        </select>
        <button onClick={exportPdf} title="1:1 template tiled across printer pages">
          Export PDF ({pages} pages)
        </button>
        <button onClick={() => exportGuide('pdf')} title="1:1 outlines of each strip's ends plus offsets, for lining strips up while gluing">
          Guide PDF
        </button>
        <button onClick={() => exportGuide('svg')} title="Alignment guide as a true-scale SVG">
          Guide SVG
        </button>
        <button onClick={saveProject}>Save</button>
        <button onClick={() => fileRef.current?.click()}>Open</button>
        <button onClick={() => confirm('Reset to the default design?') && reset()}>Reset</button>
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
      </header>
      <ParamsPanel plan={plan} issues={issues} />
      <main className={`views ${view}`}>
        {(view === '3d' || view === 'split') && (
          <Model3D assembly={assembly} plies={design.plies} paint={design.paint} hoverStrip={hoverStrip} onHover={setHoverStrip} />
        )}
        {(view === 'template' || view === 'split') && (
          <TemplateView drawing={screenTemplate} hoverStrip={hoverStrip} onHover={setHoverStrip} />
        )}
        {view === 'guide' && screenGuide && (
          <TemplateView
            drawing={screenGuide}
            hoverStrip={hoverStrip}
            onHover={setHoverStrip}
            caption={`Glue guide: ${assembly.strips.length} strip ends, ${(assembly.bounds.max[2] - assembly.bounds.min[2]).toFixed(0)} mm deep`}
          />
        )}
      </main>
    </div>
  );
}
