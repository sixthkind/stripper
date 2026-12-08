import { describe, expect, it } from 'vitest';
import { defaultPaint, defaultDesign } from './defaults';
import { formatRanges, gradientAt, mixHex, paintAt, paintSchedule, sideColours } from './paint';
import { buildCutPlan } from './cuts';
import { buildTemplate } from '../export/template';
import { templateToSvg } from '../export/svg';
import { parseDesign } from '../export/project';
import type { Paint } from './types';

const P = (patch: Partial<Paint>): Paint => ({ ...defaultPaint(), ...patch });
const A = '#ff0000', B = '#0000ff', C = '#00ff00';

describe('paint schemes', () => {
  it('natural is unpainted', () => {
    expect(paintAt(P({ mode: 'natural' }), 0, 10, 0.5)).toBeNull();
  });

  it('alternate swaps every band of strips', () => {
    const p = P({ mode: 'alternate', colors: [A, B], band: 1 });
    expect([0, 1, 2, 3].map((i) => paintAt(p, i, 10, 0))).toEqual([A, B, A, B]);
    const p2 = { ...p, band: 2 };
    expect([0, 1, 2, 3, 4].map((i) => paintAt(p2, i, 10, 0))).toEqual([A, A, B, B, A]);
  });

  it('palette cycles in order', () => {
    const p = P({ mode: 'palette', colors: [A, B, C] });
    expect([0, 1, 2, 3].map((i) => paintAt(p, i, 10, 0))).toEqual([A, B, C, A]);
  });

  it('gradient across hits the end stops on the outer strips', () => {
    const p = P({ mode: 'gradient', colors: [A, B], direction: 'across' });
    expect(paintAt(p, 0, 10, 0.3)).toBe(A);
    expect(paintAt(p, 9, 10, 0.3)).toBe(B);
    // constant along a strip
    expect(paintAt(p, 4, 10, 0)).toBe(paintAt(p, 4, 10, 1));
  });

  it('gradient along varies along the strip only', () => {
    const p = P({ mode: 'gradient', colors: [A, B], direction: 'along' });
    expect(paintAt(p, 3, 10, 0)).toBe(A);
    expect(paintAt(p, 3, 10, 1)).toBe(B);
    expect(paintAt(p, 0, 10, 0.5)).toBe(paintAt(p, 9, 10, 0.5));
    expect(paintSchedule(p, 10)).toBeNull();
  });

  it('stepped gradient uses exactly that many colours', () => {
    const p = P({ mode: 'gradient', colors: [A, C, B], steps: 4 });
    const cols = new Set(Array.from({ length: 40 }, (_, i) => paintAt(p, i, 40, 0)));
    expect(cols.size).toBe(4);
    expect(cols.has(A) && cols.has(B)).toBe(true);
  });

  it('random never repeats a colour on neighbouring bands', () => {
    const p = P({ mode: 'random', colors: [A, B, C], seed: 3 });
    const seq = Array.from({ length: 60 }, (_, i) => paintAt(p, i, 60, 0));
    for (let i = 1; i < seq.length; i++) expect(seq[i]).not.toBe(seq[i - 1]);
    expect(new Set(seq).size).toBe(3);
  });

  it('mixes in linear light (midpoint is brighter than naive sRGB average)', () => {
    expect(mixHex('#000000', '#ffffff', 0.5)).toBe('#bcbcbc');
    expect(gradientAt([A, B], 0)).toBe(A);
  });

  it('the sides scheme paints the two side faces different colours', () => {
    const p = P({ mode: 'sides', colors: [C, B, A], target: 'sides' });
    expect(sideColours(p)).toEqual([C, B]);
    expect(paintAt(p, 0, 10, 0.5, 0)).toBe(C);
    expect(paintAt(p, 3, 10, 0.5, 1)).toBe(B);
    expect(paintAt(p, 0, 10, 0.5)).toBeNull(); // front edges stay natural
    expect(paintAt({ ...p, target: 'all' }, 0, 10, 0.5)).toBe(A); // unless every surface is painted
    expect(paintSchedule(p, 5)).toEqual([]);
  });

  it('other schemes paint both sides the same', () => {
    const p = P({ mode: 'solid', colors: [A] });
    expect(sideColours(p)).toBeNull();
    expect(paintAt(p, 0, 10, 0.5, 1)).toBe(A);
  });

  it('schedules strips by colour', () => {
    const s = paintSchedule(P({ mode: 'alternate', colors: [A, B] }), 5)!;
    expect(s).toEqual([
      { color: A, strips: [0, 2, 4] },
      { color: B, strips: [1, 3] },
    ]);
    expect(formatRanges([0, 1, 2, 4, 6, 7])).toBe('1–3, 5, 7–8');
  });
});

describe('paint in exports', () => {
  it('template shows swatches and a schedule', () => {
    const d = defaultDesign();
    d.paint = P({ mode: 'alternate', colors: [A, B] });
    const t = buildTemplate(d, buildCutPlan(d), { fills: false, kerfLines: false });
    const svg = templateToSvg(t, { trueScale: true });
    expect(svg).toContain('fill:#ff0000');
    expect(svg).toContain('Colour schedule');
    expect(svg).toContain('#FF0000: strips 1, 3, 5');
  });

  it('natural wood adds no swatches', () => {
    const d = defaultDesign();
    const t = buildTemplate(d, buildCutPlan(d), { fills: true, kerfLines: false });
    expect(t.prims.some((p) => p.k === 'swatch')).toBe(false);
  });

  it('old project files get default paint', () => {
    const d = parseDesign(JSON.stringify({ design: { pitch: 30 } }));
    expect(d.paint.mode).toBe('natural');
    expect(d.paint.colors.length).toBeGreaterThanOrEqual(3);
  });

  it('old split-sides saves load as the sides scheme', () => {
    const old = { mode: 'solid', colors: [A], target: 'all', splitSides: true, sideColors: [C, B] };
    const d = parseDesign(JSON.stringify({ design: { paint: old, grid: { paint: { ...old, target: 'sides' } } } }));
    expect(d.paint).toMatchObject({ mode: 'sides', colors: [C, B, A], target: 'all' });
    expect(d.grid.paint).toMatchObject({ mode: 'sides', colors: [C, B], target: 'sides' });
    expect('splitSides' in d.paint).toBe(false);
    // Split sides did nothing with only the front edges painted, so that keeps its scheme.
    const front = parseDesign(JSON.stringify({ design: { paint: { ...old, target: 'front' } } }));
    expect(front.paint).toMatchObject({ mode: 'solid', colors: [A] });
    expect('sideColors' in front.paint).toBe(false);
  });

  it('two swatches per strip and a schedule when the sides differ', () => {
    const d = defaultDesign();
    d.paint = P({ mode: 'sides', colors: [A, B], target: 'sides' });
    const plan = buildCutPlan(d);
    const t = buildTemplate(d, plan, { fills: false, kerfLines: false });
    const text = t.prims.filter((p) => p.k === 'text').map((p) => (p as { text: string }).text).join('\n');
    expect(text).toContain('Left face: all strips');
    expect(text).toContain('Right face: all strips');
    const rows = Math.max(2, Math.round(plan.layout.sheetLength / 180));
    expect(t.prims.filter((p) => p.k === 'swatch')).toHaveLength(plan.strips.length * rows * 2 + 2); // + the two schedule entries
  });
});
