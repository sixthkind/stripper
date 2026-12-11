import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useStore, type View } from '../state/store';
import { buildCutPlan } from '../core/cuts';
import { assemble } from '../core/assembly';
import { validate, validateAssembly } from '../core/validate';
import { plateBox } from '../core/backplate';
import { restsOnBack } from '../core/flatRails';
import { buildSupports, mountingBounds, mountingSheets, railBoxes, spacerBoxes, validateMounting } from '../core/mounting';
import { buildPartsTemplate } from '../export/mountingParts';
import { WOODS } from '../core/wood';
import { buildTemplate } from '../export/template';
import { buildOutlineTemplate, needsOutlineSheet } from '../export/logoTemplate';
import { buildAlignmentGuide, guideCover } from '../export/alignment';
import { buildMountingTemplate, mountingCover } from '../export/mounting';
import { PdfPreview } from './PdfPreview';
import { downloadBlob, templateToSvg } from '../export/svg';
import { buildTiledPdf, type PageOrientation, type PaperSize } from '../export/pdfTiled';
import { ParamsPanel } from './ParamsPanel';
import { Model3D } from './Model3D';
import { RoomPreview } from './RoomPreview';
import { Artwork3D } from './Artwork3D';
import { TemplateView } from './TemplateView';
import { TopbarMenu } from './TopbarMenu';
import { FileMenu, ModeSwitch, UnitsSwitch } from './FileMenu';
import { ChecksBadge } from './Checks';
import { GridApp } from './GridApp';
import { EXPERIMENTS } from '../experiments';
import { Segmented } from './fields';

const SPLIT_HANDLE = 8;

function LayoutIcon({ target }: { target: 'rows' | 'cols' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      {target === 'rows' ? (
        <>
          <rect x="2" y="1.5" width="12" height="5.5" rx="1" fill="none" stroke="currentColor" />
          <rect x="2" y="9" width="12" height="5.5" rx="1" fill="none" stroke="currentColor" />
        </>
      ) : (
        <>
          <rect x="1.5" y="2" width="5.5" height="12" rx="1" fill="none" stroke="currentColor" />
          <rect x="9" y="2" width="5.5" height="12" rx="1" fill="none" stroke="currentColor" />
        </>
      )}
    </svg>
  );
}

export function App() {
  const mode = useStore((s) => s.design.mode);
  if (mode === 'grid') return <GridApp />;
  const experiment = EXPERIMENTS.find((e) => e.mode === mode);
  if (experiment) {
    return (
      <Suspense fallback={<div className="loading">Loading experiment…</div>}>
        <experiment.App />
      </Suspense>
    );
  }
  return <StripApp />;
}

function StripApp() {
  const design = useStore((s) => s.design);
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const hoverStrip = useStore((s) => s.hoverStrip);
  const setHoverStrip = useStore((s) => s.setHoverStrip);

  const [kerfLines, setKerfLines] = useState(false);
  const [paper, setPaper] = useState<PaperSize>('a4');
  const [preview, setPreview] = useState<'template' | 'guide' | 'mounting' | 'parts' | 'outline' | null>(null);
  const [mirrored, setMirrored] = useState(false);
  // The Mounting view shows the board's drill template, the parts sheet, or (screwing with
  // spacer bars) either one, picked here.
  const [mountPick, setMountPick] = useState<'board' | 'parts'>('board');
  const [orientation, setOrientation] = useState<PageOrientation>('auto');
  const [splitRatio, setSplitRatio] = useState(0.5);
  const [splitDirection, setSplitDirection] = useState<'rows' | 'cols'>('rows');
  const viewsRef = useRef<HTMLElement>(null);

  const plan = useMemo(() => buildCutPlan(design), [design]);
  const assembly = useMemo(
    () => assemble(plan, design.alignment, { restOnBack: restsOnBack(design) }),
    [plan, design],
  );

  const parts = useMemo(() => [...spacerBoxes(assembly, design), ...railBoxes(assembly, design)], [assembly, design]);
  const bounds = useMemo(() => mountingBounds(assembly, design), [assembly, design]);
  const supports = useMemo(() => buildSupports(assembly, design), [assembly, design]);
  // The backplate sits behind everything, supports included.
  const plate = useMemo(
    () => (design.backplate.enabled ? plateBox(design.backplate, { bounds }) : null),
    [design.backplate, bounds],
  );
  const issues = useMemo(
    () => [...validate(design, plan), ...validateAssembly(design, assembly), ...validateMounting(design, assembly)],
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
  const sheets = mountingSheets(design);
  const mountSheet: 'board' | 'parts' = sheets.board && sheets.parts ? mountPick : sheets.board ? 'board' : 'parts';
  const screenMounting = useMemo(
    () => (view === 'mounting' && mountSheet === 'board' ? buildMountingTemplate(design, plan, assembly, { mirrored, fills: true }) : null),
    [view, mountSheet, design, plan, assembly, mirrored],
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
  const screenParts = useMemo(
    () => (view === 'mounting' && mountSheet === 'parts' ? buildPartsTemplate(design, assembly, { fills: true }) : null),
    [view, mountSheet, design, assembly],
  );
  const buildPartsPdf = useCallback(
    (p: PaperSize, or: PageOrientation) =>
      buildTiledPdf(
        buildPartsTemplate(design, assembly, { fills: false }),
        { paper: p, margin: 10, overlap: 10, orientation: or },
        'Spacer bars and rails',
      ),
    [design, assembly],
  );
  const exportPartsSvg = () => {
    const t = buildPartsTemplate(design, assembly, { fills: false });
    downloadBlob(new Blob([templateToSvg(t, { trueScale: true })], { type: 'image/svg+xml' }), 'strip-parts.svg');
  };
  const outlineSheet = needsOutlineSheet(design);
  const screenOutline = useMemo(
    () => (view === 'outline' && outlineSheet ? buildOutlineTemplate(design, plan) : null),
    [view, outlineSheet, design, plan],
  );
  const buildOutlinePdf = useCallback(
    (p: PaperSize, or: PageOrientation) =>
      buildTiledPdf(buildOutlineTemplate(design, plan), { paper: p, margin: 10, overlap: 10, orientation: or }, 'Outline sheet'),
    [design, plan],
  );
  const exportOutlineSvg = () => {
    downloadBlob(new Blob([templateToSvg(buildOutlineTemplate(design, plan), { trueScale: true })], { type: 'image/svg+xml' }), 'strip-outline.svg');
  };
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
  // The outline sheet only exists for trimmed edges; fall back if the setting changes under it.
  useEffect(() => {
    if (view === 'outline' && !outlineSheet) setView('template');
  }, [view, outlineSheet, setView]);
  const closePreview = useCallback(() => setPreview(null), []);
  const exportGuideSvg = () => {
    const g = buildAlignmentGuide(design, plan, assembly, { fills: false });
    downloadBlob(new Blob([templateToSvg(g, { trueScale: true })], { type: 'image/svg+xml' }), 'strip-alignment-guide.svg');
  };

  const startSplitDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = viewsRef.current;
    if (!el) return;
    e.preventDefault();
    const rect = el.getBoundingClientRect();
    const horizontal = splitDirection === 'cols';
    const free = (horizontal ? rect.width : rect.height) - SPLIT_HANDLE;
    if (free <= 0) return;
    const onMove = (ev: globalThis.PointerEvent) => {
      const pos = horizontal ? ev.clientX - rect.left : ev.clientY - rect.top;
      const ratio = (pos - SPLIT_HANDLE / 2) / free;
      setSplitRatio(Math.min(0.85, Math.max(0.15, ratio)));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
    document.body.style.cursor = horizontal ? 'col-resize' : 'row-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const splitStyle =
    view === 'split'
      ? splitDirection === 'rows'
        ? { gridTemplateRows: `minmax(0, ${splitRatio}fr) ${SPLIT_HANDLE}px minmax(0, ${1 - splitRatio}fr)` }
        : { gridTemplateColumns: `minmax(0, ${splitRatio}fr) ${SPLIT_HANDLE}px minmax(0, ${1 - splitRatio}fr)`, gridTemplateRows: '1fr' }
      : undefined;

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
            { value: 'split', label: 'Split' },
            { value: 'guide', label: 'Alignment' },
            { value: 'mounting', label: 'Mounting' },
            ...(outlineSheet ? [{ value: 'outline' as const, label: 'Outline' }] : []),
            { value: 'room', label: 'Preview' },
          ]}
        />
        <UnitsSwitch />
        <ChecksBadge issues={issues} okText="No problems: every strip is wide enough and every cut is within the saw's radius." />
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
          {sheets.board && (
            <>
              <button onClick={() => setPreview('mounting')} title="Preview the 1:1 board template: strip footprints and glue + screw points">
                Mounting board PDF
              </button>
              <button onClick={exportMountingSvg} title="Mounting board template as a true-scale SVG">
                Mounting board SVG
              </button>
            </>
          )}
          {sheets.parts && (
            <>
              <button onClick={() => setPreview('parts')} title="Preview the cutting sheets for the spacer bars, rails and supports">
                Mounting parts PDF
              </button>
              <button onClick={exportPartsSvg} title="Spacer bar, rail and support sheets as a true-scale SVG">
                Mounting parts SVG
              </button>
            </>
          )}
          {outlineSheet && (
            <>
              <button onClick={() => setPreview('outline')} title="Full-size outline to glue up on and trace for trimming">
                Outline PDF
              </button>
              <button onClick={exportOutlineSvg} title="Outline sheet as a true-scale SVG">
                Outline SVG
              </button>
            </>
          )}
        </TopbarMenu>
        <FileMenu />
      </header>
      <ParamsPanel plan={plan} plate={plate} assembly={assembly} />
      <main ref={viewsRef} className={`views ${view}`} style={splitStyle}>
        {view === 'room' && (
          <RoomPreview bounds={bounds} plate={plate}>
            <Artwork3D assembly={assembly} plies={design.plies} paint={design.paint} backplate={design.backplate} plate={plate} parts={parts} supports={supports} />
          </RoomPreview>
        )}
        {(view === '3d' || view === 'split') && (
          <Model3D bounds={bounds} plate={plate}>
            <Artwork3D
              assembly={assembly}
              parts={parts}
              supports={supports}
              plies={design.plies}
              paint={design.paint}
              backplate={design.backplate}
              plate={plate}
              hoverStrip={hoverStrip}
              onHover={setHoverStrip}
            />
          </Model3D>
        )}
        {view === 'split' && (
          <div
            className={`split-handle ${splitDirection === 'rows' ? 'rows' : 'cols'}`}
            role="separator"
            aria-orientation={splitDirection === 'rows' ? 'horizontal' : 'vertical'}
            aria-label="Resize split view"
            title="Drag to resize"
            onPointerDown={startSplitDrag}
          />
        )}
        {(view === 'template' || view === 'split') && (
          <TemplateView
            drawing={screenTemplate}
            hoverStrip={hoverStrip}
            onHover={setHoverStrip}
            extra={
              <label className="check">
                <input type="checkbox" checked={kerfLines} onChange={(e) => setKerfLines(e.target.checked)} /> Kerf
              </label>
            }
            actions={
              view === 'split' ? (
                <button
                  className="icon-button"
                  onClick={() => setSplitDirection((d) => (d === 'rows' ? 'cols' : 'rows'))}
                  title={splitDirection === 'rows' ? 'Switch to side-by-side layout' : 'Switch to top-and-bottom layout'}
                  aria-label={splitDirection === 'rows' ? 'Switch to side-by-side layout' : 'Switch to top-and-bottom layout'}
                >
                  <LayoutIcon target={splitDirection === 'rows' ? 'cols' : 'rows'} />
                </button>
              ) : undefined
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
        {view === 'outline' && screenOutline && (
          <TemplateView drawing={screenOutline} hoverStrip={null} onHover={() => {}} caption="Outline sheet: glue the strips up on this, then trace and cut the red line" />
        )}
        {view === 'mounting' && (
          <div className="stack">
            {sheets.board && (
              <div className="hud">
                {sheets.parts && (
                  <Segmented<'board' | 'parts'>
                    value={mountSheet}
                    onChange={setMountPick}
                    options={[
                      { value: 'board', label: 'Board & drill points' },
                      { value: 'parts', label: 'Spacer bars' },
                    ]}
                  />
                )}
                {mountSheet === 'board' && mirrorToggle}
              </div>
            )}
            {screenMounting && (
              <TemplateView
                drawing={screenMounting}
                hoverStrip={hoverStrip}
                onHover={setHoverStrip}
                caption={`Mounting board ${screenMounting.width.toFixed(0)} × ${screenMounting.height.toFixed(0)} mm${design.backplate.enabled ? '' : ' (no backplate set)'}${
                  design.alignment === 'sheet' && !design.restOnBack ? ': turn on Rest on back (Mounts tab) to drill at the strips\' contact points' : ''
                }`}
              />
            )}
            {screenParts && (
              <TemplateView
                drawing={screenParts}
                hoverStrip={hoverStrip}
                onHover={setHoverStrip}
                caption={`Mounting parts: ${[design.mounting.spacers && 'spacer bars', design.mounting.rails.enabled && 'rails', design.mounting.supports.enabled && 'supports'].filter(Boolean).join(', ')}. Change the method in the Mounts tab.`}
              />
            )}
          </div>
        )}
      </main>
      {preview && (
        <PdfPreview
          title={preview === 'outline' ? 'Outline sheet' : preview === 'template' ? 'Cutting template' : preview === 'guide' ? 'Glue guide' : preview === 'parts' ? 'Mounting parts' : 'Mounting template'}
          build={preview === 'outline' ? buildOutlinePdf : preview === 'template' ? buildTemplatePdf : preview === 'guide' ? buildGuidePdf : preview === 'parts' ? buildPartsPdf : buildMountingPdf}
          extra={preview === 'mounting' ? mirrorToggle : undefined}
          filename={(p) =>
            preview === 'outline'
              ? `strip-outline-${p}.pdf`
              : preview === 'template'
              ? `strip-template-${p}.pdf`
              : preview === 'guide'
                ? `strip-alignment-guide-${p}.pdf`
                : preview === 'parts'
                  ? `strip-parts-${p}.pdf`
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
