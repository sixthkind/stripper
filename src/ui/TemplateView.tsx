import { useMemo, useState, type ReactNode } from 'react';
import type { TemplateDrawing } from '../export/template';
import { templateToSvg } from '../export/svg';

interface Props {
  drawing: TemplateDrawing;
  hoverStrip: number | null;
  onHover: (i: number | null) => void;
  /** Text in the toolbar; defaults to the sheet size. */
  caption?: string;
  /** Extra controls shown in the toolbar. */
  extra?: ReactNode;
}

export function TemplateView({ drawing, hoverStrip, onHover, caption, extra }: Props) {
  const [zoom, setZoom] = useState(1);
  const svg = useMemo(() => templateToSvg(drawing, { trueScale: false, hover: hoverStrip }), [drawing, hoverStrip]);

  return (
    <div className="template">
      <div className="hud">
        <button onClick={() => setZoom((z) => Math.max(0.25, z / 1.5))}>−</button>
        <span>{Math.round(zoom * 100)}%</span>
        <button onClick={() => setZoom((z) => Math.min(12, z * 1.5))}>+</button>
        <button onClick={() => setZoom(1)}>Fit</button>
        {extra}
        <span className="muted">
          {caption ?? `Sheet ${drawing.width.toFixed(0)} × ${drawing.height.toFixed(0)} mm`}
          {hoverStrip !== null && ` · strip ${hoverStrip + 1}`}
        </span>
      </div>
      <div className="template-scroll">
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
