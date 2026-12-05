import { useCallback, useMemo, useState } from 'react';
import { useStore, type View } from '../state/store';
import { buildGridPlan, nestGrid } from '../core/grid';
import { validateGrid } from '../core/gridValidate';
import { plateBox } from '../core/backplate';
import { WOODS } from '../core/wood';
import { buildGridTemplate } from '../export/gridTemplate';
import { downloadBlob, templateToSvg } from '../export/svg';
import { buildTiledPdf, type PageOrientation, type PaperSize } from '../export/pdfTiled';
import { GridPanel } from './GridPanel';
import { Model3D } from './Model3D';
import { RoomPreview } from './RoomPreview';
import { GridArtwork3D } from './GridArtwork3D';
import { TemplateView } from './TemplateView';
import { TopbarMenu } from './TopbarMenu';
import { PdfPreview } from './PdfPreview';
import { FileMenu, ModeSwitch } from './FileMenu';
import { Segmented } from './fields';

type GridView = '3d' | 'template' | 'room';

/** The egg-crate grid builder: its own panel, views and exports. */
export function GridApp() {
  const design = useStore((s) => s.design);
  const storeView = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const hover = useStore((s) => s.hoverStrip);
  const setHover = useStore((s) => s.setHoverStrip);
  const view: GridView = storeView === 'template' || storeView === 'room' ? storeView : '3d';
  const g = design.grid;

  const [paper, setPaper] = useState<PaperSize>('a4');
  const [orientation, setOrientation] = useState<PageOrientation>('auto');
  const [preview, setPreview] = useState(false);

  const plan = useMemo(() => buildGridPlan(g), [g]);
  const nest = useMemo(() => nestGrid(plan, g), [plan, g]);
  const plate = useMemo(() => (design.backplate.enabled ? plateBox(design.backplate, plan) : null), [design.backplate, plan]);
  const issues = useMemo(() => validateGrid(g, plan, nest), [g, plan, nest]);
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
  const template = useCallback(
    (fills: boolean) => buildGridTemplate(g, plan, nest, design.units, { fills, plate: plateNote }),
    [g, plan, nest, design.units, plateNote],
  );
  const screenTemplate = useMemo(() => (view === 'template' ? template(true) : null), [view, template]);
  const buildPdf = useCallback(
    (p: PaperSize, or: PageOrientation) =>
      buildTiledPdf(template(false), { paper: p, margin: 10, overlap: 10, orientation: or }, 'Grid art cutting template'),
    [template],
  );
  const exportSvg = () =>
    downloadBlob(new Blob([templateToSvg(template(false), { trueScale: true })], { type: 'image/svg+xml' }), 'grid-template.svg');
  const closePreview = useCallback(() => setPreview(false), []);

  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;
  const artwork = (
    <GridArtwork3D plan={plan} woodRows={g.woodRows} woodCols={g.woodCols} backplate={design.backplate} plate={plate} hoverRib={hover} onHover={setHover} />
  );

  return (
    <div className="app">
      <header className="topbar">
        <h1>Strip Art Designer</h1>
        <ModeSwitch />
        <Segmented<View>
          value={view}
          onChange={setView}
          options={[
            { value: '3d', label: '3D model' },
            { value: 'template', label: 'Template' },
            { value: 'room', label: 'Preview' },
          ]}
        />
        <span className={errors ? 'badge error' : warnings ? 'badge warning' : 'badge ok'}>
          {errors ? `${errors} error${errors > 1 ? 's' : ''}` : warnings ? `${warnings} warning${warnings > 1 ? 's' : ''}` : 'All Good'}
        </span>
        <div className="spacer" />
        <TopbarMenu label="Export">
          <button onClick={() => setPreview(true)} title="Preview the 1:1 cutting layout tiled across printer pages">
            Template PDF
          </button>
          <button onClick={exportSvg} title="True-scale SVG for laser / CNC / large-format printing">
            Template SVG
          </button>
        </TopbarMenu>
        <FileMenu />
      </header>
      <GridPanel plan={plan} nest={nest} issues={issues} plate={plate} />
      <main className={`views ${view}`}>
        {view === '3d' && (
          <Model3D bounds={plan.bounds} plate={plate}>
            {artwork}
          </Model3D>
        )}
        {view === 'room' && (
          <RoomPreview bounds={plan.bounds} plate={plate}>
            <GridArtwork3D plan={plan} woodRows={g.woodRows} woodCols={g.woodCols} backplate={design.backplate} plate={plate} />
          </RoomPreview>
        )}
        {view === 'template' && screenTemplate && (
          <TemplateView
            drawing={screenTemplate}
            hoverStrip={hover}
            onHover={setHover}
            caption={`${nest.sheets} sheet${nest.sheets === 1 ? '' : 's'} · ${plan.rows.length + plan.cols.length} ribs`}
          />
        )}
      </main>
      {preview && (
        <PdfPreview
          title="Grid cutting template"
          build={buildPdf}
          filename={(p) => `grid-template-${p}.pdf`}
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
