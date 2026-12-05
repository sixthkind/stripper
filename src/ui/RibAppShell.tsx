import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useStore, type View } from '../state/store';
import type { Issue } from '../core/validate';
import type { PlateBox } from '../core/backplate';
import type { TemplateDrawing } from '../export/template';
import { downloadBlob, templateToSvg } from '../export/svg';
import { buildTiledPdf, type PageOrientation, type PaperSize } from '../export/pdfTiled';
import { Model3D } from './Model3D';
import { RoomPreview } from './RoomPreview';
import { TemplateView } from './TemplateView';
import { TopbarMenu } from './TopbarMenu';
import { PdfPreview } from './PdfPreview';
import { FileMenu, ModeSwitch } from './FileMenu';
import { Segmented } from './fields';

type RibView = '3d' | 'template' | 'room';

interface Props {
  issues: Issue[];
  panel: ReactNode;
  bounds: { min: [number, number, number]; max: [number, number, number] };
  plate: PlateBox | null;
  /** The artwork; `interactive` adds hover highlighting (off in the room preview). */
  artwork: (interactive: boolean) => ReactNode;
  /** The cutting template; `fills` adds the hoverable rib regions (screen only). */
  template: (fills: boolean) => TemplateDrawing;
  caption: string;
  /** e.g. "Grid": used in the PDF title and file names. */
  name: string;
  /** Marks the design as an experiment in the header. */
  experimental?: boolean;
}

/** Header, views and exports shared by the rib-based modes (grid, tri-grid). */
export function RibAppShell({ issues, panel, bounds, plate, artwork, template, caption, name, experimental }: Props) {
  const storeView = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const hover = useStore((s) => s.hoverStrip);
  const setHover = useStore((s) => s.setHoverStrip);
  const view: RibView = storeView === 'template' || storeView === 'room' ? storeView : '3d';

  const [paper, setPaper] = useState<PaperSize>('a4');
  const [orientation, setOrientation] = useState<PageOrientation>('auto');
  const [preview, setPreview] = useState(false);
  const stem = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

  const screenTemplate = useMemo(() => (view === 'template' ? template(true) : null), [view, template]);
  const buildPdf = useCallback(
    (p: PaperSize, or: PageOrientation) =>
      buildTiledPdf(template(false), { paper: p, margin: 10, overlap: 10, orientation: or }, `${name} art cutting template`),
    [template, name],
  );
  const exportSvg = () =>
    downloadBlob(new Blob([templateToSvg(template(false), { trueScale: true })], { type: 'image/svg+xml' }), `${stem}-template.svg`);
  const closePreview = useCallback(() => setPreview(false), []);

  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;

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
        {experimental && (
          <span className="badge experiment" title="An experimental design: it works, but it is not one of the main designs">
            Experiment
          </span>
        )}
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
      {panel}
      <main className={`views ${view}`}>
        {view === '3d' && (
          <Model3D bounds={bounds} plate={plate}>
            {artwork(true)}
          </Model3D>
        )}
        {view === 'room' && (
          <RoomPreview bounds={bounds} plate={plate}>
            {artwork(false)}
          </RoomPreview>
        )}
        {view === 'template' && screenTemplate && <TemplateView drawing={screenTemplate} hoverStrip={hover} onHover={setHover} caption={caption} />}
      </main>
      {preview && (
        <PdfPreview
          title={`${name} cutting template`}
          build={buildPdf}
          filename={(p) => `${stem}-template-${p}.pdf`}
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

/** Backplate size and surface, for the template notes. */
export function plateNoteFor(
  plate: PlateBox | null,
  bp: { thickness: number; surface: string; wood: string },
  woodLabel: (w: string) => string,
): { w: number; h: number; t: number; surface: string } | undefined {
  if (!plate) return undefined;
  return {
    w: plate.x1 - plate.x0,
    h: plate.y1 - plate.y0,
    t: bp.thickness,
    surface: bp.surface === 'wood' ? woodLabel(bp.wood) : 'painted',
  };
}
