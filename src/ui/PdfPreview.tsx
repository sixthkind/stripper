import { useEffect, useMemo } from 'react';
import type { jsPDF } from 'jspdf';
import type { PageOrientation, PaperSize } from '../export/pdfTiled';
import { downloadBlob } from '../export/svg';

interface Props {
  title: string;
  filename: (paper: PaperSize) => string;
  build: (paper: PaperSize, orientation: PageOrientation) => jsPDF;
  paper: PaperSize;
  onPaper: (p: PaperSize) => void;
  orientation: PageOrientation;
  onOrientation: (o: PageOrientation) => void;
  onClose: () => void;
  /** Extra controls shown in the header (e.g. a front/back toggle). */
  extra?: React.ReactNode;
}

/** Modal that renders a generated PDF in the browser's viewer before downloading it. */
export function PdfPreview({ title, filename, build, paper, onPaper, orientation, onOrientation, onClose, extra }: Props) {
  const built = useMemo(() => {
    try {
      const doc = build(paper, orientation);
      return { ok: { blob: doc.output('blob'), pages: doc.getNumberOfPages() }, error: null };
    } catch (e) {
      return { ok: null, error: (e as Error).message };
    }
  }, [build, paper, orientation]);
  const result = built.ok;
  const error = built.error;
  const url = useMemo(() => (result ? URL.createObjectURL(result.blob) : null), [result]);
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="modal-head">
          <strong>{title}</strong>
          <select value={paper} onChange={(e) => onPaper(e.target.value as PaperSize)} title="Paper size">
            <option value="a4">A4</option>
            <option value="a3">A3</option>
            <option value="letter">Letter</option>
          </select>
          <select
            value={orientation}
            onChange={(e) => onOrientation(e.target.value as PageOrientation)}
            title="Page orientation. Auto uses whichever needs the fewest sheets (portrait on a tie)."
          >
            <option value="auto">Auto orientation</option>
            <option value="portrait">Portrait</option>
            <option value="landscape">Landscape</option>
          </select>
          {extra}
          {result && <span className="muted">{result.pages} page{result.pages === 1 ? '' : 's'}</span>}
          <div className="spacer" />
          <button className="primary" disabled={!result} onClick={() => result && downloadBlob(result.blob, filename(paper))}>
            Download PDF
          </button>
          <button onClick={onClose}>Close</button>
        </div>
        {error ? <p className="err pad">Could not build the PDF: {error}</p> : url && <iframe className="pdf-frame" src={`${url}#view=FitH`} title={title} />}
      </div>
    </div>
  );
}
