import type { GridDesign } from './types';
import type { Issue } from './validate';
import { buildGridPlan, nestGrid, type GridNest } from './grid';

/** How a 'From sheet' grid was sized. */
export interface GridSizing {
  sheetsUsed: number;
  sheetsAvailable: number;
  /** Why the next size up failed: more sheets only help when it is 'sheets'. */
  limit: 'sheets' | 'ribLength';
  /** False when even the smallest grid does not fit (the smallest is returned anyway). */
  fits: boolean;
}

/** Search cap on the number of cells along the growing side. */
const MAX_CELLS = 200;
/** Profile samples while searching; the chosen size is checked again at full resolution. */
const SEARCH_SAMPLES = 24;

/** The grid for step n: the growing side is n whole cells, so the rib spacing is exact. */
function candidate(g: GridDesign, n: number): GridDesign {
  const f = g.fromSheet;
  const sx = Math.max(1, f.spacingX);
  const sy = Math.max(1, f.spacingY);
  let W: number;
  let H: number;
  let cols: number;
  let rows: number;
  if (f.fit === 'height') {
    H = Math.max(1, f.side);
    rows = Math.max(2, Math.round(H / sy));
    cols = n;
    W = n * sx;
  } else if (f.fit === 'width') {
    W = Math.max(1, f.side);
    cols = Math.max(2, Math.round(W / sx));
    rows = n;
    H = n * sy;
  } else {
    const aspect = Math.max(0.05, f.aspect);
    cols = n;
    W = n * sx;
    rows = Math.max(2, Math.round(W / aspect / sy));
    H = rows * sy;
  }
  if (g.diagonal) {
    // Turned grids space both sets across the diagonal extent (see diagonalSpecs).
    const D = (W + H) * Math.SQRT1_2;
    rows = Math.max(1, Math.round(D / sy));
    cols = Math.max(1, Math.round(D / sx));
  }
  return { ...g, width: W, height: H, rows, cols };
}

function nestFor(g: GridDesign): GridNest {
  return nestGrid(buildGridPlan(g), g);
}

const fitsOn = (nest: GridNest, sheets: number) => !nest.overflow.length && nest.sheets <= sheets;

/**
 * Fill in width, height, rows and cols for a grid sized from its sheets: the biggest grid at the
 * set rib spacing whose blanks nest on the sheets available. Ribs are never longer than the sheet
 * (no splicing), so past that point extra sheets cannot make the piece bigger.
 */
export function resolveGridSize(g: GridDesign): { grid: GridDesign; sizing: GridSizing | null } {
  if (g.sizeBy !== 'sheet') return { grid: g, sizing: null };
  const sheets = Math.max(1, Math.round(g.fromSheet.sheets));
  const quick = (n: number) => nestFor({ ...candidate(g, n), samples: SEARCH_SAMPLES });

  // Every size that fits, smallest first. Overflow only gets worse as the ribs get longer, so stop there.
  const fitting: number[] = [];
  let overflowAt = Infinity;
  for (let n = 2; n <= MAX_CELLS; n++) {
    const nest = quick(n);
    if (nest.overflow.length) {
      overflowAt = n;
      break;
    }
    if (nest.sheets <= sheets) fitting.push(n);
    else if (nest.sheets > 2 * sheets + 2) break; // far past the limit: shelf packing won't come back
  }

  // Confirm at full resolution (profiles sampled finer can be a touch taller).
  for (let i = fitting.length - 1; i >= 0; i--) {
    const n = fitting[i];
    const grid = candidate(g, n);
    const nest = nestFor(grid);
    if (fitsOn(nest, sheets)) {
      return {
        grid,
        sizing: { sheetsUsed: nest.sheets, sheetsAvailable: sheets, limit: overflowAt === n + 1 ? 'ribLength' : 'sheets', fits: true },
      };
    }
  }
  const grid = candidate(g, 2);
  const nest = nestFor(grid);
  return { grid, sizing: { sheetsUsed: nest.sheets, sheetsAvailable: sheets, limit: nest.overflow.length ? 'ribLength' : 'sheets', fits: false } };
}

/** Checks about the sheet sizing itself; validateGrid covers the resolved grid. */
export function gridSizeIssues(sizing: GridSizing | null): Issue[] {
  if (!sizing) return [];
  const { sheetsUsed, sheetsAvailable: n } = sizing;
  const of = `${n} sheet${n === 1 ? '' : 's'}`;
  if (!sizing.fits) {
    return [
      {
        severity: 'error',
        message:
          sizing.limit === 'ribLength'
            ? 'Even the smallest grid has ribs longer than the sheet. Use a smaller rib spacing or fixed side, or a longer sheet.'
            : `The blanks for the smallest grid do not fit on ${of}. Add sheets, use a wider rib spacing or a shallower relief.`,
      },
    ];
  }
  const issues: Issue[] = [];
  if (sizing.limit === 'ribLength') {
    issues.push({
      severity: 'info',
      message: 'The longest ribs already use the full sheet length, so more sheets will not make the grid bigger. A longer sheet would.',
    });
  }
  if (sheetsUsed < n) {
    issues.push({ severity: 'info', message: `The grid uses ${sheetsUsed} of your ${of}.` });
  }
  return issues;
}
