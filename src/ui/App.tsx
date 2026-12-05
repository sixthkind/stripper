import { useCallback, useMemo, useRef, useState } from 'react';
import { useStore, type View } from '../state/store';
import { buildCutPlan } from '../core/cuts';
import { assemble } from '../core/assembly';
import { validate, validateAssembly } from '../core/validate';
import { plateBox } from '../core/backplate';
import { WOODS } from '../core/wood';
import { buildTemplate } from '../export/template';
import { buildAlignmentGuide, guideCover } from '../export/alignment';
import { buildMountingTemplate, mountingCover } from '../export/mounting';
import { PdfPreview } from './PdfPreview';
import { downloadBlob, templateToSvg } from '../export/svg';
import { buildTiledPdf, type PageOrientation, type PaperSize } from '../export/pdfTiled';
import { parseDesign, serializeDesign } from '../export/project';
import { ParamsPanel } from './ParamsPanel';
import { Model3D } from './Model3D';
import { TemplateView } from './TemplateView';
import { TopbarMenu } from './TopbarMenu';
import { Segmented } from './fields';
import demoProject from '../../demo/demo.json';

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
  const [preview, setPreview] = useState<'template' | 'guide' | 'mounting' | null>(null);
  const [mirrored, setMirrored] = useState(false);
  const [orientation, setOrientation] = useState<PageOrientation>('auto');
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
    (p: PaperSize, or: PageOrientation) =>
      buildTiledPdf(
        buildTemplate(design, plan, { fills: false, kerfLines, plate: plateNote }),
        { paper: p, margin: 10, overlap: 10, orientation: or },
        'Strip art cutting template',
      ),
    [design, plan, kerfLines, plateNote],
  );
  const buildGuidePdf = useCallback(
    (p: PaperSize, or: PageOrientation) =>
      buildTiledPdf(
        buildAlignmentGuide(design, plan, assembly, { fills: false, compact: true }),
        { paper: p, margin: 10, overlap: 10, orientation: or },
        'Strip alignment guide',
        guideCover(design, plan, assembly),
      ),
    [design, plan, assembly],
  );
  const screenMounting = useMemo(
    () => (view === 'mounting' ? buildMountingTemplate(design, plan, assembly, { mirrored, fills: true }) : null),
    [view, design, plan, assembly, mirrored],
  );
  const buildMountingPdf = useCallback(
    (p: PaperSize, or: PageOrientation) =>
      buildTiledPdf(
        buildMountingTemplate(design, plan, assembly, { mirrored, fills: false }),
        { paper: p, margin: 10, overlap: 10, orientation: or },
        mirrored ? 'Mounting template (back of board)' : 'Mounting template',
        mountingCover(design, assembly, mirrored),
      ),
    [design, plan, assembly, mirrored],
  );
  const exportMountingSvg = () => {
    const m = buildMountingTemplate(design, plan, assembly, { mirrored, fills: false });
    downloadBlob(
      new Blob([templateToSvg(m, { trueScale: true })], { type: 'image/svg+xml' }),
      mirrored ? 'strip-mounting-back.svg' : 'strip-mounting.svg',
    );
  };
  const mirrorToggle = (
    <Segmented<'front' | 'back'>
      value={mirrored ? 'back' : 'front'}
      onChange={(v) => setMirrored(v === 'back')}
      options={[
        { value: 'front', label: 'Board front' },
        { value: 'back', label: 'Board back (drill)' },
      ]}
    />
  );
  const closePreview = useCallback(() => setPreview(null), []);
  const exportGuideSvg = () => {
    const g = buildAlignmentGuide(design, plan, assembly, { fills: false });
    downloadBlob(new Blob([templateToSvg(g, { trueScale: true })], { type: 'image/svg+xml' }), 'strip-alignment-guide.svg');
  };
  const saveProject = () =>
    downloadBlob(new Blob([serializeDesign(design)], { type: 'application/json' }), 'strip-art.json');
  const loadDemo = () => {
    if (!confirm('Load the demo project? This will replace your current design.')) return;
    setDesign(parseDesign(JSON.stringify(demoProject)));
  };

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
            { value: 'guide', label: 'Alignment' },
            { value: 'mounting', label: 'Mounting' },
          ]}
        />
        <span className={errors ? 'badge error' : warnings ? 'badge warning' : 'badge ok'}>
          {errors ? `${errors} error${errors > 1 ? 's' : ''}` : warnings ? `${warnings} warning${warnings > 1 ? 's' : ''}` : 'All Good'}
        </span>
        <div className="spacer" />
        <TopbarMenu label="Export">
          <button onClick={() => setPreview('template')} title="Preview the 1:1 cutting template tiled across printer pages">
            Template PDF
          </button>
          <button onClick={exportSvg} title="True-scale SVG for laser / CNC / large-format printing">
            Template SVG
          </button>
          <button onClick={() => setPreview('guide')} title="Preview the alignment guide: 1:1 outlines of each strip's ends plus offsets">
            Alignment PDF
          </button>
          <button onClick={exportGuideSvg} title="Alignment guide as a true-scale SVG">
            Alignment SVG
          </button>
          <button onClick={() => setPreview('mounting')} title="Preview the 1:1 board template: strip footprints and glue + screw points">
            Mounting PDF
          </button>
          <button onClick={exportMountingSvg} title="Mounting template as a true-scale SVG">
            Mounting SVG
          </button>
        </TopbarMenu>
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
          <TemplateView
            drawing={screenTemplate}
            hoverStrip={hoverStrip}
            onHover={setHoverStrip}
            extra={
              <label className="check">
                <input type="checkbox" checked={kerfLines} onChange={(e) => setKerfLines(e.target.checked)} /> Kerf lines
              </label>
            }
          />
        )}
        {view === 'guide' && screenGuide && (
          <TemplateView
            drawing={screenGuide}
            hoverStrip={hoverStrip}
            onHover={setHoverStrip}
            caption={`Glue guide: ${assembly.strips.length} strip ends, ${(assembly.bounds.max[2] - assembly.bounds.min[2]).toFixed(0)} mm deep`}
          />
        )}
        {view === 'mounting' && screenMounting && (
          <div className="stack">
            <div className="hud">{mirrorToggle}</div>
            <TemplateView
              drawing={screenMounting}
              hoverStrip={hoverStrip}
              onHover={setHoverStrip}
              caption={`Mounting board ${screenMounting.width.toFixed(0)} × ${screenMounting.height.toFixed(0)} mm${design.backplate.enabled ? '' : ' (no backplate set)'}`}
            />
          </div>
        )}
      </main>
      {preview && (
        <PdfPreview
          title={preview === 'template' ? 'Cutting template' : preview === 'guide' ? 'Glue guide' : 'Mounting template'}
          build={preview === 'template' ? buildTemplatePdf : preview === 'guide' ? buildGuidePdf : buildMountingPdf}
          extra={preview === 'mounting' ? mirrorToggle : undefined}
          filename={(p) =>
            preview === 'template'
              ? `strip-template-${p}.pdf`
              : preview === 'guide'
                ? `strip-alignment-guide-${p}.pdf`
                : `strip-mounting${mirrored ? '-back' : ''}-${p}.pdf`
          }
          paper={paper}
          onPaper={setPaper}
          orientation={orientation}
          onOrientation={setOrientation}
          onClose={closePreview}
        />
      )}
    </div>
  );
}
