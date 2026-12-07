import { useMemo } from 'react';
import { buildTemplateSVG, TEMPLATE_PAD } from '../core/template';
import type { CutLayout } from '../core/cuts';
import type { SolvedDesign } from '../core/dimensions';
import type { DesignParams } from '../core/params';

interface Tile {
  viewBox: { x: number; y: number; w: number; h: number };
  w: number;
  h: number;
  label: string;
}

interface Props {
  layout: CutLayout;
  solved: SolvedDesign;
  params: DesignParams;
}

/**
 * Hidden on screen, revealed by @media print. A single non-tiled sheet sets
 * @page to the exact sheet size for a 1:1 PDF. Tiled mode splits the drawing
 * across standard pages with overlapping nothing — each tile uses a shifted
 * SVG viewBox so the scale stays exactly 1:1.
 */
export function PrintLayout({ layout, solved, params }: Props) {
  const { pageCSS, tiles } = useMemo(() => {
    const pad = TEMPLATE_PAD;
    const fullW = layout.W + 2 * pad;
    const fullH = layout.H + 2 * pad;
    const out: Tile[] = [];
    let css = '';

    if (!params.tilePrint) {
      css = `@page { size: ${fullW.toFixed(2)}mm ${fullH.toFixed(2)}mm; margin: 0; }`;
      out.push({
        viewBox: { x: -pad, y: -pad, w: fullW, h: fullH },
        w: fullW,
        h: fullH,
        label: '',
      });
    } else {
      const pw = params.pageSize === 'a4' ? 210 : 215.9;
      const ph = params.pageSize === 'a4' ? 297 : 279.4;
      const m = 12;
      const cw = pw - 2 * m;
      const ch = ph - 2 * m - 8;
      css = `@page { size: ${pw}mm ${ph}mm; margin: ${m}mm; }`;
      const cols = Math.max(1, Math.ceil(fullW / cw));
      const rows = Math.max(1, Math.ceil(fullH / ch));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          out.push({
            viewBox: { x: -pad + c * cw, y: -pad + r * ch, w: cw, h: ch },
            w: cw,
            h: ch,
            label: `1:1 tile  row ${r + 1}/${rows}  ·  col ${c + 1}/${cols}  —  match the cut lines at the tile edges`,
          });
        }
      }
    }
    return { pageCSS: css, tiles: out };
  }, [layout, params.tilePrint, params.pageSize]);

  return (
    <div className="print-only">
      <style>{pageCSS}</style>
      {tiles.map((tile, i) => (
        <div className="print-page" key={i}>
          <div
            className="print-tile"
            style={{ width: `${tile.w}mm`, height: `${tile.h}mm` }}
            dangerouslySetInnerHTML={{
              __html: buildTemplateSVG(layout, solved, params, {
                viewBox: tile.viewBox,
                widthMM: tile.w,
                heightMM: tile.h,
              }),
            }}
          />
          {tile.label && <div className="print-caption">{tile.label}</div>}
        </div>
      ))}
    </div>
  );
}
