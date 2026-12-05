import { useMemo, useRef, useState, type ReactNode } from 'react';
import type { TemplateDrawing } from '../export/template';
import { templateToSvg } from '../export/svg';

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 12;

interface Props {
  drawing: TemplateDrawing;
  hoverStrip: number | null;
  onHover: (i: number | null) => void;
  /** Text in the toolbar; defaults to the sheet size. */
  caption?: string;
  /** Extra controls shown in the toolbar. */
  extra?: ReactNode;
  /** Controls pinned to the right of the toolbar. */
  actions?: ReactNode;
}

export function TemplateView({ drawing, hoverStrip, onHover, caption, extra, actions }: Props) {
  const [zoom, setZoom] = useState(1);
  const scrollRef = useRef<HTMLDivElement>(null);
  const svg = useMemo(() => templateToSvg(drawing, { trueScale: false, hover: hoverStrip }), [drawing, hoverStrip]);

  const fit = () => {
    const el = scrollRef.current;
    if (!el) return;
    const style = getComputedStyle(el);
    const w = el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const h = el.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    if (w <= 0 || h <= 0) return;
    // The drawing is scaled to the full width at 100%, so also cap by the height.
    const heightFit = h / (w * (drawing.view.h / drawing.view.w));
    setZoom(Math.max(MIN_ZOOM, Math.min(1, heightFit)));
  };

  return (
    <div className="template">
      <div className="hud">
        <button onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z / 1.5))}>−</button>
        <span>{Math.round(zoom * 100)}%</span>
        <button onClick={() => setZoom((z) => Math.min(MAX_ZOOM, z * 1.5))}>+</button>
        <button onClick={fit} title="Fit the whole template in the view">Fit</button>
        {extra}
        <span className="muted">
          {caption ?? `Sheet ${drawing.width.toFixed(0)} × ${drawing.height.toFixed(0)} mm`}
          {hoverStrip !== null && ` · strip ${hoverStrip + 1}`}
        </span>
        {actions && <div className="hud-actions">{actions}</div>}
      </div>
      <div className="template-scroll" ref={scrollRef}>
        <div
          className="template-svg"
          style={{
            width: `${zoom * 100}%`,
            aspectRatio: `${drawing.view.w} / ${drawing.view.h}`,
          }}
          onMouseMove={(e) => {
            const el = (e.target as Element).closest('[data-strip]');
            onHover(el ? Number(el.getAttribute('data-strip')) : null);
          }}
          onMouseLeave={() => onHover(null)}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      </div>
    </div>
  );
}
