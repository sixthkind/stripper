/**
 * Core data model. All lengths are stored in millimetres; the UI converts for display.
 *
 * Coordinate conventions
 * - Sheet (template) space: x runs across the sheet (perpendicular to the strips),
 *   y runs along the strips (0 .. sheet length).
 * - Assembly space: strips are rotated 90° about their long axis and glued face to face.
 *   x = across the finished piece (strip i occupies [i·t, (i+1)·t]),
 *   y = height (same as sheet y), z = depth / relief (towards the viewer is +z).
 */

export type Units = 'mm' | 'in';
export type DimMode = 'sheet' | 'finished';
export type Alignment = 'back' | 'front' | 'center' | 'sheet';
export type PatternKind = 'preset' | 'keyframes' | 'heightmap';
export type PresetName = 'wave' | 'standing' | 'ripple' | 'perlin' | 'flow' | 'noise' | 'chirp' | 'diamond';

import type { WoodType } from './wood';

export type PaintMode = 'natural' | 'solid' | 'alternate' | 'gradient' | 'palette' | 'random';
/** Which surfaces get painted: the visible front edge, the glue faces (seen through gaps), or everything. */
export type PaintTarget = 'front' | 'sides' | 'all';
export type GradientDirection = 'across' | 'along' | 'diagonal';
export type PaintFinish = 'matte' | 'satin' | 'gloss';

export interface Paint {
  mode: PaintMode;
  /** Colours as #rrggbb. solid: [0]; alternate: [0],[1]; gradient: stops; palette/random: the set. */
  colors: string[];
  target: PaintTarget;
  direction: GradientDirection;
  /** Quantise gradients into this many bands (0 = smooth). Handy for mixing discrete batches. */
  steps: number;
  /** Strips per colour band for alternate / palette. */
  band: number;
  seed: number;
  /** Translucent stain: wood grain and plies show through the colour. */
  stain: boolean;
  finish: PaintFinish;
  /** Wood the strips are cut from (shown unpainted, or under a stain). */
  wood: WoodType;
}

export interface Backplate {
  enabled: boolean;
  /** Board thickness, mm. */
  thickness: number;
  /** Border around the piece on every side, mm. */
  margin: number;
  surface: 'wood' | 'paint';
  wood: WoodType;
  color: string;
  finish: PaintFinish;
}

export interface PresetParams {
  /** Wave cycles along the strip length. */
  frequency: number;
  /** Phase advance per cut, in cycles (0.05 = 1/20 of a cycle). */
  phaseStep: number;
  /** Cycles across the width (standing / diamond). */
  across: number;
  /** Decay rate for ripple. */
  falloff: number;
  /** Ripple centre, normalised 0..1 across width / along length. */
  cx: number;
  cy: number;
  seed: number;
  /** Perlin octaves (layers of detail). */
  octaves: number;
  /** Perlin persistence: how strong each finer octave is (0..1). */
  roughness: number;
  /** Domain-warp strength: bends the noise into swirling, flowing shapes. */
  warp: number;
  /** Taper the displacement towards the outer strips (sin envelope). */
  taper: boolean;
}

export interface KeyPoint {
  /** Position along the strip, 0..1. */
  v: number;
  /** Displacement, -1..1 (multiplied by amplitude). */
  d: number;
}

export interface KeyCurve {
  id: string;
  /** Position across the cut stack, 0..1 (0 = first cut, 1 = last cut). */
  u: number;
  points: KeyPoint[];
}

export interface Heightmap {
  w: number;
  h: number;
  /** Row-major grayscale values 0..1, row 0 = top of the image. */
  data: number[];
  name: string;
}

export interface PatternConfig {
  kind: PatternKind;
  preset: PresetName;
  params: PresetParams;
  keys: KeyCurve[];
  keySmooth: boolean;
  heightmap: Heightmap | null;
  heightInvert: boolean;
}

export type WeaveFlip = 'end' | 'face' | 'both';
export type WeavePattern = 'checker' | 'rows' | 'columns';

/**
 * Basketweave: after cutting the strips, crosscut every strip straight across into blocks
 * and flip alternate blocks.
 */
export interface Weave {
  enabled: boolean;
  /** Blocks per strip (number of crosscuts + 1). */
  blocks: number;
  /** 'end' = turned end for end (profile mirrored along the strip); 'face' = turned over front to back. */
  flip: WeaveFlip;
  /** Which blocks flip: checkerboard, alternate rows of blocks, or alternate strips. */
  pattern: WeavePattern;
}

/** Which kind of piece is being designed. */
export type DesignMode = 'strips' | 'grid';

/**
 * Egg-crate grid: two sets of profiled ribs standing on edge that cross at 90° and
 * interlock with half-lap slots. Every rib's back edge is straight (it sits on the wall
 * or backplate) and its front edge follows the relief surface.
 *
 * Grid space: x = across the piece (0..width), y = up (0..height), z = out from the back.
 * "Rows" are the horizontal ribs (running along x); "columns" the vertical ones.
 */
export interface GridDesign {
  /** Finished outer size of the grid, mm. */
  width: number;
  height: number;
  /** Measured plywood thickness: sets slot width and rib thickness. */
  thickness: number;
  /** Number of horizontal ribs. */
  rows: number;
  /** Number of vertical ribs. */
  cols: number;
  /** Shallowest rib height (depth from the back), mm. */
  baseDepth: number;
  /** Extra depth where the pattern is highest, mm. */
  relief: number;
  /**
   * Height of every slot bottom above the back, mm. It is the same for all crossings, so
   * each set of ribs can be clamped together and its slots gang-cut in one go.
   */
  slotHeight: number;
  /** Added to the thickness for the slot width, so ribs slide together. */
  clearance: number;
  /** The set that runs unbroken across the front. It gets the back slots; the other set front slots. */
  frontSet: 'rows' | 'cols';
  /** Plywood sheet the rib blanks are ripped from. Ribs run along its width. */
  sheet: { width: number; height: number };
  kerf: number;
  /** Tightest radius your saw can follow on the profiles. */
  minRadius: number;
  /** Samples along each rib profile. */
  samples: number;
  /** Relief pattern: presets or an image (hand-drawn key curves are strip-only). */
  pattern: PatternConfig;
  woodRows: WoodType;
  woodCols: WoodType;
}

export interface Design {
  mode: DesignMode;
  grid: GridDesign;
  units: Units;
  dimMode: DimMode;
  /** Plywood sheet (used in 'sheet' mode for width/length; thickness always). */
  sheet: { width: number; length: number; thickness: number };
  /** Desired finished piece (used in 'finished' mode). */
  finished: { width: number; height: number };
  /**
   * Space left between neighbouring strips in the assembled piece (spacers).
   * The pattern is defined across the finished piece in mm, so gaps reveal it at the
   * strips' real positions rather than stretching it.
   */
  gap: number;
  /** Saw blade kerf: material lost per cut. */
  kerf: number;
  /** Mean strip width on the sheet = mean depth of the finished relief. */
  pitch: number;
  /** Maximum cut displacement from its nominal straight line. */
  amplitude: number;
  /** Narrowest strip allowed before a warning. */
  minStripWidth: number;
  /** Tightest cut radius your saw can follow. */
  minRadius: number;
  /** Keep the outer sheet edges straight (first and last "cuts" are the factory edges). */
  straightEdges: boolean;
  /** Plies in the plywood (for rendering the laminations). */
  plies: number;
  /** Samples along each curve. */
  samples: number;
  alignment: Alignment;
  /**
   * 'Follow cut pattern' only: tilt each strip into the pose it naturally rests in when laid
   * back-down on a flat board (two contact points, weight balanced between them), so the
   * whole back sits on one plane for board mounting.
   */
  restOnBack: boolean;
  backplate: Backplate;
  weave: Weave;
  pattern: PatternConfig;
  paint: Paint;
}

export interface Layout {
  stripCount: number;
  sheetWidth: number;
  sheetLength: number;
  thickness: number;
  /** Width of sheet actually consumed by the strips (incl. margins). */
  requiredSheetWidth: number;
  finishedWidth: number;
  finishedHeight: number;
  /** Margin left on each side when edges are cut (not straight). */
  margin: number;
  /** Gap between strips in the assembled piece. */
  gap: number;
  /**
   * Width the pattern is laid out over. It does not change with the gap, so
   * adding gaps never stretches the pattern. 'finished' mode: the requested width;
   * 'sheet' mode: the gapless width (strips × thickness).
   */
  patternWidth: number;
}

export interface Cut {
  /** Centreline x at each sample. */
  x: number[];
  /** Material removed by this cut (0 for factory sheet edges). */
  kerf: number;
}

export interface Strip {
  index: number;
  /** Sheet x of the edge that faces front after assembly (lower x). */
  front: number[];
  /** Sheet x of the edge that faces back (higher x). */
  back: number[];
}

export interface CutPlan {
  layout: Layout;
  /** y sample positions, shared by all curves. */
  ys: number[];
  cuts: Cut[];
  strips: Strip[];
  /** Nominal front position of each strip (used by 'sheet' alignment). */
  nominalFront: number[];
}
