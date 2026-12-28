import { describe, expect, it } from 'vitest';
import { defaultGrid } from './defaults';
import { buildGridPlan, nestGrid } from './grid';
import { gridSizeIssues, resolveGridSize } from './gridSize';
import { parseDesign } from '../export/project';
import type { GridDesign, GridFromSheet } from './types';

const fromSheet = (f: Partial<GridFromSheet> = {}, patch: Partial<GridDesign> = {}): GridDesign => {
  const g = defaultGrid();
  return { ...g, ...patch, sizeBy: 'sheet', fromSheet: { ...g.fromSheet, ...f } };
};

const nestOf = (g: GridDesign) => nestGrid(buildGridPlan(g), g);

describe('resolveGridSize', () => {
  it('leaves a finished-size grid alone', () => {
    const g = defaultGrid();
    const r = resolveGridSize(g);
    expect(r.grid).toBe(g);
    expect(r.sizing).toBeNull();
  });

  it('makes a bigger grid from more sheets, within the sheets given', () => {
    const one = resolveGridSize(fromSheet({ sheets: 1 }));
    const two = resolveGridSize(fromSheet({ sheets: 2 }));
    expect(one.sizing?.fits).toBe(true);
    expect(two.grid.width * two.grid.height).toBeGreaterThan(one.grid.width * one.grid.height);
    for (const [r, n] of [[one, 1], [two, 2]] as const) {
      const nest = nestOf(r.grid);
      expect(nest.overflow).toHaveLength(0);
      expect(nest.sheets).toBeLessThanOrEqual(n);
      expect(r.sizing?.sheetsUsed).toBe(nest.sheets);
    }
  });

  it('keeps the rib spacing exact and the aspect ratio within a cell', () => {
    const r = resolveGridSize(fromSheet({ spacingX: 80, spacingY: 100, aspect: 1.5, sheets: 2 }));
    const plan = buildGridPlan(r.grid);
    expect(plan.spacing.x).toBeCloseTo(80, 6);
    expect(plan.spacing.y).toBeCloseTo(100, 6);
    expect(Math.abs(r.grid.width / 1.5 - r.grid.height)).toBeLessThanOrEqual(100);
  });

  it('keeps a fixed height and grows the width', () => {
    const r = resolveGridSize(fromSheet({ fit: 'height', side: 600, sheets: 2 }));
    expect(r.grid.height).toBe(600);
    expect(r.grid.width).toBeGreaterThan(600);
  });

  it('stops at the sheet length however many sheets there are', () => {
    const g = fromSheet({ sheets: 10 });
    const r = resolveGridSize(g);
    expect(r.grid.width).toBeLessThanOrEqual(g.sheet.width);
    expect(r.grid.height).toBeLessThanOrEqual(g.sheet.width);
    expect(r.sizing?.limit).toBe('ribLength');
    expect(gridSizeIssues(r.sizing).some((i) => i.severity === 'info' && /full sheet length/.test(i.message))).toBe(true);
  });

  it('reports an error when nothing fits', () => {
    const r = resolveGridSize(fromSheet({ sheets: 1 }, { sheet: { width: 2440, height: 60 } }));
    expect(r.sizing?.fits).toBe(false);
    expect(gridSizeIssues(r.sizing).some((i) => i.severity === 'error')).toBe(true);
  });

  it('sizes a grid turned 45°', () => {
    const r = resolveGridSize(fromSheet({ sheets: 2 }, { diagonal: true }));
    expect(r.sizing?.fits).toBe(true);
    const nest = nestOf(r.grid);
    expect(nest.overflow).toHaveLength(0);
    expect(nest.sheets).toBeLessThanOrEqual(2);
  });

  it('loads old saves with finished sizing', () => {
    const d = parseDesign(JSON.stringify({ mode: 'grid', grid: { width: 500 } }));
    expect(d.grid.sizeBy).toBe('finished');
    expect(d.grid.fromSheet).toEqual(defaultGrid().fromSheet);
    const kept = parseDesign(JSON.stringify({ grid: { sizeBy: 'sheet', fromSheet: { sheets: 3 } } }));
    expect(kept.grid.fromSheet.sheets).toBe(3);
    expect(kept.grid.fromSheet.spacingX).toBe(defaultGrid().fromSheet.spacingX);
  });
});
