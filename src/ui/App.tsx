import { useCallback, useMemo, useRef, useState } from 'react';
import { useStore, type View } from '../state/store';
import { buildCutPlan } from '../core/cuts';
import { assemble } from '../core/assembly';
import { validate, validateAssembly } from '../core/validate';
import { plateBox } from '../core/backplate';
import { WOODS } from '../core/wood';
import { buildTemplate } from '../export/template';
import { buildAlignmentGuide, guideCover } from '../export/alignment';
import { PdfPreview } from './PdfPreview';
import { downloadBlob, templateToSvg } from '../export/svg';
import { buildTiledPdf, type PaperSize } from '../export/pdfTiled';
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
  const [preview, setPreview] = useState<'template' | 'guide' | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const plan = useMemo(() => buildCutPlan(design), [design]);
  const assembly = useMemo(
    () => assemble(plan, design.alignment, { restOnBack: design.restOnBack }),
    [plan, design.alignment, design.restOnBack],
  );
  const plate = useMemo(
    () => (design.backplate.enabled ? plateBox(design.backplate, assembly) : null),
    [design.backplate, assembly],
  );
  const issues = useMemo(
    () => [...validate(design, plan), ...validateAssembly(design, assembly)],
    [design, plan, assembly],
  );
  const plateNote = useMemo(() => {
    if (!plate) return undefined;
    const bp = design.backplate;
    return {
      w: plate.x1 - plate.x0,
      h: plate.y1 - plate.y0,
      t: bp.thickness,
      surface: bp.surface === 'wood' ? WOODS[bp.wood].label.replace(/ \(.*\)/, '').toLowerCase() : 'painted',
    };
  }, [plate, design.backplate]);
  const screenTemplate = useMemo(
    () => buildTemplate(design, plan, { fills: true, kerfLines, plate: plateNote }),
    [design, plan, kerfLines, plateNote],
  );
  const screenGuide = useMemo(
    () => (view === 'guide' ? buildAlignmentGuide(design, plan, assembly, { fills: true }) : null),
    [view, design, plan, assembly],
  );

  const exportSvg = () => {
    const t = buildTemplate(design, plan, { fills: false, kerfLines, plate: plateNote });
    downloadBlob(new Blob([templateToSvg(t, { trueScale: true })], { type: 'image/svg+xml' }), 'strip-template.svg');
  };
  const buildTemplatePdf = useCallback(
    (p: PaperSize) =>
      buildTiledPdf(buildTemplate(design, plan, { fills: false, kerfLines, plate: plateNote }), { paper: p, margin: 10, overlap: 10 }, 'Strip art cutting template'),
    [design, plan, kerfLines, plateNote],
  );
  const buildGuidePdf = useCallback(
    (p: PaperSize) =>
      buildTiledPdf(
        buildAlignmentGuide(design, plan, assembly, { fills: false, compact: true }),
        { paper: p, margin: 10, overlap: 10 },
        'Strip alignment guide',
        guideCover(design, plan, assembly),
      ),
    [design, plan, assembly],
  );
  const closePreview = useCallback(() => setPreview(null), []);
  const exportGuideSvg = () => {
    const g = buildAlignmentGuide(design, plan, assembly, { fills: false });
    downloadBlob(new Blob([templateToSvg(g, { trueScale: true })], { type: 'image/svg+xml' }), 'strip-alignment-guide.svg');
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
        <button onClick={() => setPreview('template')} title="Preview the 1:1 cutting template tiled across printer pages">
          Template PDF…
        </button>
        <button onClick={() => setPreview('guide')} title="Preview the glue guide: 1:1 outlines of each strip's ends plus offsets">
          Guide PDF…
        </button>
        <button onClick={exportGuideSvg} title="Alignment guide as a true-scale SVG">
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
      <ParamsPanel plan={plan} issues={issues} plate={plate} />
      <main className={`views ${view}`}>
        {(view === '3d' || view === 'split') && (
          <Model3D
            assembly={assembly}
            plies={design.plies}
            paint={design.paint}
            backplate={design.backplate}
            plate={plate}
            hoverStrip={hoverStrip} onHover={setHoverStrip} />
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
      {preview && (
        <PdfPreview
          title={preview === 'template' ? 'Cutting template' : 'Glue guide'}
          build={preview === 'template' ? buildTemplatePdf : buildGuidePdf}
          filename={(p) => (preview === 'template' ? `strip-template-${p}.pdf` : `strip-alignment-guide-${p}.pdf`)}
          paper={paper}
          onPaper={setPaper}
          onClose={closePreview}
        />
      )}
    </div>
  );
}
