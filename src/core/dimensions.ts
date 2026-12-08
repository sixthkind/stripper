import type { Design, Layout } from './types';

/** Width of sheet consumed by n strips of mean width p separated by n-1 kerfs. */
export function stripsWidth(n: number, pitch: number, kerf: number): number {
  return n * pitch + Math.max(0, n - 1) * kerf;
}

/** Extra sheet kept on each side when the outer cuts are wavy rather than factory edges. */
export function edgeMargin(d: Design): number {
  if (d.straightEdges && d.pattern.kind !== 'heightmap' && d.pattern.kind !== 'model') return 0;
  return d.amplitude + d.kerf;
}

/**
 * Resolve strip count and sheet / finished sizes from either input mode.
 * - sheet mode: the sheet is given; fit as many strips as possible.
 * - finished mode: the finished width/height is given; work out the sheet needed.
 */
export function resolveLayout(d: Design, count?: number): Layout {
  const t = d.sheet.thickness;
  const p = d.pitch;
  const k = d.kerf;
  const g = Math.max(0, d.gap ?? 0);
  const margin = edgeMargin(d);
  // Heightmaps start from a straight factory edge and only the far edge is wavy.
  const totalMargin = d.pattern.kind === 'heightmap' || d.pattern.kind === 'model' ? margin : 2 * margin;

  let stripCount: number;
  let sheetLength: number;
  let sheetWidth: number;

  if (d.dimMode === 'sheet') {
    const available = d.sheet.width - totalMargin;
    stripCount = count ?? Math.max(1, Math.floor((available + k) / (p + k)));
    sheetLength = d.sheet.length;
    sheetWidth = d.sheet.width;
  } else {
    // n·t + (n−1)·g ≈ finished width
    stripCount = Math.max(1, Math.round((d.finished.width + g) / (t + g)));
    sheetLength = d.finished.height;
    sheetWidth = stripsWidth(stripCount, p, k) + totalMargin;
  }

  return {
    stripCount,
    sheetWidth,
    sheetLength,
    thickness: t,
    requiredSheetWidth: stripsWidth(stripCount, p, k) + totalMargin,
    finishedWidth: stripCount * t + (stripCount - 1) * g,
    finishedHeight: sheetLength,
    margin,
    gap: g,
    patternWidth: d.dimMode === 'finished' ? d.finished.width : stripCount * t,
  };
}
