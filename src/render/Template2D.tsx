import { useEffect, useMemo, useRef, useState } from 'react';
import { buildTemplateSVG, TEMPLATE_PAD } from '../core/template';
import type { CutLayout } from '../core/cuts';
import type { SolvedDesign } from '../core/dimensions';
import type { DesignParams } from '../core/params';

interface Props {
  layout: CutLayout;
  solved: SolvedDesign;
  params: DesignParams;
  /** 0 = fit the whole sheet in the pane; otherwise a zoom multiplier */
  zoom: number;
}

export function Template2D({ layout, solved, params, zoom }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [fitZoom, setFitZoom] = useState(1);

  const svg = useMemo(
    () => buildTemplateSVG(layout, solved, params),
    [layout, solved, params],
  );

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const compute = () => {
      const contentW = Math.max(1, el.clientWidth - 32);
      const contentH = Math.max(1, el.clientHeight - 32);
      const sheetW = layout.W + 2 * TEMPLATE_PAD;
      const sheetH = layout.H + 2 * TEMPLATE_PAD;
      const targetWidth = Math.min(contentW, contentH * (sheetW / sheetH));
      setFitZoom(Math.max(0.05, Math.min(2, targetWidth / contentW)));
    };

    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [layout.W, layout.H]);

  const effectiveZoom = zoom === 0 ? fitZoom : zoom;

  return (
    <div className="template-scroll" ref={scrollRef}>
      <div
        className="template-doc"
        style={{ width: `${effectiveZoom * 100}%` }}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    </div>
  );
}
