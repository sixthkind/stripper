import type { Prim, PrimClass, TemplateDrawing } from './template';

const STYLE: Record<PrimClass, string> = {
  sheet: 'fill:#fbf6ec;stroke:#222;stroke-width:0.5',
  strip: 'stroke:none',
  cut: 'fill:none;stroke:#d0021b;stroke-width:0.35',
  kerf: 'fill:none;stroke:#999;stroke-width:0.15',
  reg: 'fill:none;stroke:#2266cc;stroke-width:0.25;stroke-dasharray:4 3',
  mark: 'fill:none;stroke:#222;stroke-width:0.3',
  label: 'fill:#222;font-family:Helvetica,Arial,sans-serif;font-weight:bold',
  note: 'fill:#444;font-family:Helvetica,Arial,sans-serif',
};

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function primToSvg(p: Prim, hover: number | null): string {
  if (p.k === 'poly') {
    const pts = p.pts.map(([x, y]) => `${x},${y}`).join(' ');
    let style = STYLE[p.cls];
    let attrs = '';
    if (p.cls === 'strip' && p.strip !== undefined) {
      const fill = p.strip === hover ? '#ffd76a' : p.fill ?? (p.strip % 2 ? '#efe2c6' : '#f7eedb');
      const op = p.fill && p.strip !== hover ? ';fill-opacity:0.45' : '';
      style = `${style};fill:${fill}${op}`;
      attrs = ` data-strip="${p.strip}"`;
    }
    const tag = p.closed ? 'polygon' : 'polyline';
    return `<${tag} points="${pts}" style="${style}"${attrs}/>`;
  }
  if (p.k === 'swatch') {
    return `<rect x="${p.x}" y="${p.y}" width="${p.size}" height="${p.size}" style="fill:${p.fill};stroke:#222;stroke-width:0.2"/>`;
  }
  return `<text x="${p.x}" y="${p.y}" font-size="${p.size}" text-anchor="${p.anchor}" style="${STYLE[p.cls]}">${esc(p.text)}</text>`;
}

/**
 * Render a template as SVG. With `trueScale`, width/height carry mm units so the file
 * prints / imports at 1:1 in Inkscape, Illustrator, LightBurn, etc.
 */
export function templateToSvg(t: TemplateDrawing, opts: { trueScale: boolean; hover?: number | null }): string {
  const { x, y, w, h } = t.view;
  const size = opts.trueScale ? `width="${w}mm" height="${h}mm"` : 'width="100%" height="100%"';
  const groups: Record<string, string[]> = { base: [], cuts: [], marks: [], labels: [] };
  for (const p of t.prims) {
    const svg = primToSvg(p, opts.hover ?? null);
    if (p.k !== 'swatch' && (p.cls === 'cut' || p.cls === 'kerf')) groups.cuts.push(svg);
    else if (p.k === 'swatch' || p.cls === 'label' || p.cls === 'note') groups.labels.push(svg);
    else if (p.cls === 'mark' || p.cls === 'reg') groups.marks.push(svg);
    else groups.base.push(svg);
  }
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" ${size} viewBox="${x} ${y} ${w} ${h}">`,
    `<g id="sheet">${groups.base.join('')}</g>`,
    `<g id="marks">${groups.marks.join('')}</g>`,
    `<g id="cuts">${groups.cuts.join('')}</g>`,
    `<g id="labels">${groups.labels.join('')}</g>`,
    '</svg>',
  ].join('\n');
}

export function downloadBlob(data: Blob, filename: string): void {
  const url = URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
