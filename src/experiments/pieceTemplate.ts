import type { Prim, TemplateDrawing } from '../export/template';

/**
 * A 1:1 drawing of one board (pin placement, drilling, rail) with build notes and a 100 mm
 * scale bar below it, laid out like `sheetTemplate`. Board coordinates are piece mm with y
 * up; `Y` turns them into drawing coordinates (y down).
 */
export function boardDrawing(W: number, H: number, draw: (Y: (y: number) => number) => Prim[], lines: string[]): TemplateDrawing {
  const Y = (y: number) => Math.round((H - y) * 100) / 100;
  const prims: Prim[] = [
    {
      k: 'poly',
      cls: 'sheet',
      closed: true,
      pts: [
        [0, 0],
        [W, 0],
        [W, H],
        [0, H],
      ],
    },
    ...draw(Y),
  ];
  const base = H + 12;
  lines.forEach((text, i) => prims.push({ k: 'text', cls: 'note', x: 0, y: base + i * 7, size: i === 0 ? 5 : 4.2, text, anchor: 'start' }));
  const sb = base + lines.length * 7 + 4;
  prims.push({ k: 'poly', cls: 'mark', pts: [[0, sb], [100, sb]] });
  for (let i = 0; i <= 10; i++) prims.push({ k: 'poly', cls: 'mark', pts: [[i * 10, sb], [i * 10, sb + (i % 5 === 0 ? 3 : 1.5)]] });
  prims.push({ k: 'text', cls: 'note', x: 102, y: sb + 2, size: 4, text: '100 mm', anchor: 'start' });
  const bottom = sb + 8;
  return { prims, width: W, height: H, view: { x: -12, y: -12, w: Math.max(W, 600) + 24, h: bottom + 24 }, sections: [{ y: -6, h: bottom + 12 }] };
}

/** A circle as a closed polygon. */
export function circlePts(cx: number, cy: number, r: number, n = 24): [number, number][] {
  return Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * i) / n;
    return [Math.round((cx + r * Math.cos(a)) * 100) / 100, Math.round((cy + r * Math.sin(a)) * 100) / 100] as [number, number];
  });
}

/** A small + crosshair. */
export function crosshair(x: number, y: number, s: number): Prim[] {
  return [
    { k: 'poly', cls: 'mark', pts: [[x - s, y], [x + s, y]] },
    { k: 'poly', cls: 'mark', pts: [[x, y - s], [x, y + s]] },
  ];
}
