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
export type PatternKind = 'preset' | 'keyframes' | 'heightmap' | 'model';
export type PresetName =
  | 'wave'
  | 'standing'
  | 'ripple'
  | 'perlin'
  | 'flow'
  | 'noise'
  | 'chirp'
  | 'diamond'
  | 'dunes'
  | 'ridges'
  | 'terraces'
  | 'pebbles'
  | 'spiral'
  | 'interference'
  | 'raindrops'
  | 'chevron';

import type { WoodType } from './wood';

/** `bySet` (grid only): one colour per rib set, [0] for the first set and [1] for the second. */
export type PaintMode = 'natural' | 'solid' | 'alternate' | 'gradient' | 'palette' | 'random' | 'bySet' | 'sides';
/** Which surfaces get painted: the visible front edge, the glue faces (seen through gaps), or everything. */
export type PaintTarget = 'front' | 'sides' | 'all';
export type GradientDirection = 'across' | 'along' | 'diagonal';
export type PaintFinish = 'matte' | 'satin' | 'gloss';

export interface Paint {
  mode: PaintMode;
  /**
   * Colours as #rrggbb. solid: [0]; alternate: [0],[1]; gradient: stops; palette/random: the set;
   * sides: [left / face A, right / face B, front edges (used when `target` is 'all')].
   */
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

/**
 * How the strips are held at their spacing. Both parts are cut from the strips' own plywood and
 * laminated `layers` plies high; that back band must stay below the shallowest relief.
 */
export type SupportStock = 'sheet' | 'board' | 'plank';
export type RailStyle = 'comb' | 'flat';

export interface Mounting {
  /** Plies (sheet thicknesses) in the back band: bars and rails are laminated this high. */
  layers: number;
  /** A full-length bar in every gap, glued into a back lamination. */
  spacers: boolean;
  /**
   * Rails across the top and bottom. 'comb': past the strip ends, slotted to hold every end.
   * 'flat': plain flat bars glued across the strip backs `inset` in from each end; the cut
   * pattern is flattened over them so every back touches the rail on one plane.
   */
  rails: {
    enabled: boolean;
    style: RailStyle;
    /** Flat rails: distance from each strip end to the rail's centre line, mm. */
    inset: number;
    /** Flat rails: thickness from the back band's plies (strip sheet), or `thickness` from other stock. */
    thicknessBy: 'plies' | 'custom';
    /** Flat rails with custom thickness: the rail stock's thickness, mm. */
    thickness: number;
    /** Rail width along the strips, mm. */
    width: number;
    /** How far the strip ends sit into the rail, mm. */
    slotDepth: number;
    /** Extra slot width over the strip thickness, mm. */
    clearance: number;
    /** Rail length past the outer strips on each side, mm. */
    overhang: number;
  };
  /**
   * Two cross pieces on edge (like Grid ribs), near the top and bottom ends. Their front edge
   * follows the strip backs, with a groove per strip for it to rest in.
   */
  supports: {
    enabled: boolean;
    /** Distance from each strip end to the support's centre line, mm. */
    inset: number;
    /** Tooth height above the groove floors, so the strips can't slide sideways, mm. */
    grooveDepth: number;
    /** Solid wood left below the deepest groove floor, mm. */
    web: number;
    /** Extra groove width over the strip thickness, mm. */
    clearance: number;
    /** Support length past the outer strips on each side, mm. */
    overhang: number;
    /** What the supports are cut from: the strips' sheet, a separate sheet, or a plank (e.g. a 1x3). */
    stock: SupportStock;
    /** Separate sheet for the supports ('board' stock), mm. */
    board: { width: number; length: number; thickness: number };
    /** Plank for the supports ('plank' stock): actual, not nominal, sizes in mm. */
    plank: { width: number; thickness: number; length: number };
  };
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
  /** Whole-number count: terrace levels, raindrops, chevrons across. */
  count: number;
  /** Taper the displacement towards the outer strips (sin envelope). */
  taper: boolean;
  /** How strongly the taper applies: 0 = none, 1 = fades fully to flat at the sides. */
  taperStrength: number;
  /** Where the taper begins, as a fraction of the width in from each side: 0.5 = from the centre. */
  taperStart: number;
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

/**
 * How an image is read.
 * - logo: high-contrast, thresholded to black and white; the logo rises on its edge curve.
 * - shape (strips only): the piece is cut to the logo's silhouette.
 * - outline: the logo is separated from its surround by a gap (strips) or a groove.
 * - grayscale: brightness sets the depth directly.
 */
export type ImageMode = 'logo' | 'shape' | 'outline' | 'grayscale';
/** fit: whole image inside the piece; fill: covers the piece (cropped); stretch: both axes; custom: fit × scale, moved. */
export type ImageFit = 'fit' | 'fill' | 'stretch' | 'custom';
/** Cross-section of the rise at the logo edge. */
export type EdgeCurve = 'linear' | 'smooth' | 'round' | 'cove';

export interface ImageSettings {
  mode: ImageMode;
  /** Black/white cut-off, 0..1. Negative = automatic (Otsu). */
  threshold: number;
  fit: ImageFit;
  /** Custom placement: size relative to 'fit', and centre offset as a fraction of the piece (-0.5..0.5, +y up). */
  scale: number;
  x: number;
  y: number;
  curve: EdgeCurve;
  /** Width of the rise at the logo edge, mm. 0 = automatic: as wide as your saw's minimum radius needs. */
  ramp: number;
  /** Where the rise sits relative to the logo edge. */
  rampAt: 'inside' | 'centre' | 'outside';
  /** Extra rise towards the middle of the logo (0 = flat top, 1 = pillowed), as a fraction of the logo height. */
  dome: number;
  /** Logo height as a fraction of the full relief (0 = flush with the background). */
  logoHeight: number;
  outline: {
    /** through: a real gap (the logo becomes an island on a backplate); groove: a channel, strips stay whole. */
    style: 'through' | 'groove';
    /** Gap / groove width, mm. */
    gap: number;
  };
  /** Shape / through-outline edge (strips): square strip ends, or trimmed to the outline after glue-up. */
  edge: 'stepped' | 'trim';
  /** Extra strip length past the outline for trimming, mm. */
  trimAllowance: number;
  waves: {
    enabled: boolean;
    /** contour: ripples that echo the logo outline; preset: the chosen pattern preset. */
    source: 'contour' | 'preset';
    /** Wave strength as a fraction of the full relief. */
    amount: number;
    /** Distance over which the waves die away from the logo, mm (ripple-like). 0 = no fade. */
    falloff: number;
    /** Calm margin around the logo edge before the waves start, mm. */
    clear: number;
    /** Contour ripple spacing, mm. */
    wavelength: number;
    region: 'outside' | 'inside' | 'both';
  };
}

/**
 * A 3D model seen straight on (orthographic), as a depth image: `depth` 0..1 is how near each
 * pixel is to the viewer (1 = nearest), `mask` 1 where the model covers the pixel. Row 0 = top.
 */
export interface DepthMap {
  w: number;
  h: number;
  depth: number[];
  mask: number[];
  name: string;
}

export interface ModelSettings {
  /** relief: the model stands out of a flat background; shape: the piece is cut to its silhouette (strips). */
  mode: 'relief' | 'shape';
  /** View direction, degrees: turn about the vertical axis, tilt about the horizontal, spin in the picture. */
  yaw: number;
  pitch: number;
  roll: number;
  fit: ImageFit;
  scale: number;
  x: number;
  y: number;
  /** Model depth as a fraction of the full relief. */
  depth: number;
  /** Height of the model's farthest part above the background, fraction of the model depth. */
  lift: number;
  /** Squeezes deep models into a shallower relief (0 = true proportions), keeping near detail. */
  flatten: number;
  /** Smoothing radius, mm. 0 = automatic: just enough for the saw's minimum radius. */
  smooth: number;
  edge: 'stepped' | 'trim';
  trimAllowance: number;
}

export interface PatternConfig {
  kind: PatternKind;
  preset: PresetName;
  params: PresetParams;
  keys: KeyCurve[];
  keySmooth: boolean;
  heightmap: Heightmap | null;
  /** Grayscale: invert brightness. Logo modes: swap logo and background. */
  heightInvert: boolean;
  image: ImageSettings;
  /** 3D model import: the rendered depth image (the mesh itself is not saved) and its settings. */
  depthmap: DepthMap | null;
  model: ModelSettings;
}

/** Which kind of piece is being designed. */
export type DesignMode = 'strips' | 'grid' | 'tri' | 'hex' | 'oct' | 'skew' | 'penrose' | 'lines' | 'kagome' | 'contour' | 'pins' | 'halftone' | 'slats';

/**
 * Egg-crate grid: two sets of profiled ribs standing on edge that cross at 90° and
 * interlock with half-lap slots. Every rib's back edge is straight (it sits on the wall
 * or backplate) and its front edge follows the relief surface.
 *
 * Grid space: x = across the piece (0..width), y = up (0..height), z = out from the back.
 * "Rows" are the horizontal ribs (running along x); "columns" the vertical ones.
 */
export interface GridDesign {
  /**
   * 'finished': width, height, rows and cols as entered. 'sheet': the biggest grid whose blanks
   * fit on `fromSheet.sheets` sheets at a fixed rib spacing (resolveGridSize fills them in).
   */
  sizeBy: 'finished' | 'sheet';
  fromSheet: GridFromSheet;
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
  /**
   * Turn both sets 45° inside the same width × height rectangle. Rib lengths then vary
   * (longest through the centre) and the "rows" and "cols" sets become the rising and falling ribs.
   */
  diagonal: boolean;
  /**
   * Paint for the ribs. `target`: front = the cut edges (relief and rib edges), sides = the
   * broad faces, all = both. Unpainted surfaces show `woodRows` / `woodCols`.
   */
  paint: Paint;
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
  /** Openings cut out of the grid to make shelves (axis-aligned grids only). */
  shelves: GridShelf[];
  /** Turns every shelf off (or back on) at once, keeping them for later. */
  shelvesOn: boolean;
}

/** Settings for sizing a grid from the sheets you have. */
export interface GridFromSheet {
  /** Sheets available. */
  sheets: number;
  /** Rib spacing across (between vertical ribs) and up (between horizontal ribs), mm. */
  spacingX: number;
  spacingY: number;
  /** Keep a width ÷ height ratio, or fix one side and grow the other. */
  fit: 'aspect' | 'height' | 'width';
  /** Width ÷ height, when fit = 'aspect'. */
  aspect: number;
  /** Length of the fixed side, mm, when fit = 'height' | 'width'. */
  side: number;
}

/**
 * A rectangle of cells opened up into a shelf. Cell (col, row) lies between vertical ribs col and
 * col + 1 and horizontal ribs row and row + 1, counted from the left and the bottom (0-based).
 * The ribs crossing the opening are cut back to its walls; the horizontal rib under it is the shelf.
 */
export interface GridShelf {
  col: number;
  row: number;
  /** Size in cells. */
  w: number;
  h: number;
  /** Bring the relief to `depth` around the opening, so the shelf, walls and top have a level front edge. */
  flat: boolean;
  /** Shelf depth from the wall when flat, mm. */
  depth: number;
}


/** The three rib directions of a tri-grid: A along the lattice axis, B at +60°, C at -60°. */
export type TriSet = 'a' | 'b' | 'c';

/** Settings shared by the 60° lattice modes (tri-grid and hex). */
export interface LatticeDesign {
  width: number;
  height: number;
  /** Measured plywood thickness. */
  thickness: number;
  /** Distance between neighbouring joints along every rib, mm. */
  pitch: number;
  /** Set A runs horizontally or vertically. */
  orientation: 'horizontal' | 'vertical';
  /** How far each rib runs past its end slots, mm. */
  overhang: number;
  baseDepth: number;
  relief: number;
  /** Added to the slot width (√3 × thickness) so ribs slide together. */
  clearance: number;
  /** The set that runs unbroken across the front. The next set (A→B→C→A) is the back set. */
  frontSet: TriSet;
  sheet: { width: number; height: number };
  kerf: number;
  minRadius: number;
  samples: number;
  pattern: PatternConfig;
  woodA: WoodType;
  woodB: WoodType;
  woodC: WoodType;
}

/**
 * Tri-grid (triaxial egg-crate): three sets of profiled ribs at 60° to each other, laid on
 * the lines of a triangular lattice so all three cross at every joint.
 *
 * At each joint the depth is split into three bands: the back set is solid from the back
 * up to band1, the middle set from band1 to band2, and the front set from band2 to the
 * front. Each rib is slotted away where the other two are solid, so every rib drops in
 * from the front, one set after another. Every slot has the same pitch along every rib
 * and every rib overhangs its end slots by the same amount, so one slotting jig cuts all
 * three sets. `pitch` is the triangle side.
 *
 * Space: x across (0..width), y up (0..height), z out from the back.
 */
export interface TriDesign extends LatticeDesign {
  /** Top of the back set's band (height above the back), mm. */
  band1: number;
  /** Top of the middle set's band, mm. */
  band2: number;
}

/**
 * Hex (trihexagonal egg-crate): three rib sets at 60°, each shifted half a line spacing so
 * ribs only ever cross two at a time. The cells are regular hexagons with small triangles
 * between them; `pitch` is the side of both.
 *
 * Joints are half-laps with one slot height: at every crossing the rib further forward is
 * slotted from the back (0..slotHeight) and the other from the front (slotHeight..front).
 * The back set only has front slots, the front set only back slots, and the middle set
 * alternates.
 */
export interface HexDesign extends LatticeDesign {
  /** Height of every slot bottom above the back, mm. */
  slotHeight: number;
}

/**
 * Settings shared by the line experiments (octagon, skew, Penrose, free lines, kagome
 * slider), which all run on the general straight-rib engine in `experiments/lines.ts`.
 * Every joint is a half-lap between two ribs at one slot height; the rib further forward
 * in the stacking order is slotted from the back. Slot width = thickness × cot(angle / 2)
 * + clearance, so it depends on the crossing angle.
 */
export interface LineRibDesign {
  width: number;
  height: number;
  thickness: number;
  /** How far each rib runs past its end joints; joints stay this far inside every edge, mm. */
  overhang: number;
  baseDepth: number;
  relief: number;
  /** Height of every slot bottom above the back, mm. */
  slotHeight: number;
  /** Added to every slot width so ribs slide together. */
  clearance: number;
  sheet: { width: number; height: number };
  kerf: number;
  minRadius: number;
  samples: number;
  pattern: PatternConfig;
  /** Wood per rib set, in set order (A, B, …). */
  woods: WoodType[];
}

/**
 * Octagon: four rib sets (A across, B up, C and D at ±45°).
 * - rosette: a square grid and the same grid turned 45°, sharing a centre cell, so the middle
 *   is a regular octagon with an 8-fold rosette around it. It never repeats, so most ribs
 *   need their own slot layout.
 * - repeat: the square grid with diagonals every 2 spacings, offset so only two ribs cross at
 *   a time. It repeats, so each set can be gang-cut.
 */
export interface OctDesign extends LineRibDesign {
  layout: 'rosette' | 'repeat';
  /** Square grid spacing (the octagon's width across flats in the rosette), mm. */
  spacing: number;
  /** Set index (0..3) further forward than all others; the next set is the back set. */
  frontSet: number;
}

/**
 * Skew grid: two rib sets at an adjustable angle (rhombus cells). Each set's spacing can ramp
 * across the piece for a perspective or moiré look; the gaps along every rib of a set are
 * then the same, so a set still stacks for gang-cutting.
 */
export interface SkewDesign extends LineRibDesign {
  /** Angle between the sets, degrees (90 = square grid). */
  angle: number;
  /** Set A runs horizontally or vertically. */
  orientation: 'horizontal' | 'vertical';
  /** Distance between neighbouring ribs, measured square to the ribs, mm. */
  spacingA: number;
  spacingB: number;
  /** Spacing ramp across the piece, -0.6..0.6: spacing runs from (1 - ramp) to (1 + ramp) times. */
  rampA: number;
  rampB: number;
  /** 'ramp': spacing grows steadily across; 'bulge': widest in the middle (fisheye). */
  rampShape: 'ramp' | 'bulge';
  frontSet: number;
}

/**
 * Penrose (Ammann bars): five rib sets at 36° steps, each spaced by a Fibonacci sequence of
 * long and short gaps (long = golden ratio × short). Five-fold rotational symmetry about the
 * centre, never repeating. Every rib has its own slot layout.
 */
export interface PenroseDesign extends LineRibDesign {
  /** Short gap, mm (long gap = 1.618 × this). */
  spacing: number;
  /** Phase of the Fibonacci sequence, 0..1. */
  phase: number;
  /** Shift of every set's lines off the centre, as a fraction of the short gap. */
  offset: number;
  /** Turns the whole pattern, degrees. */
  rotation: number;
  frontSet: number;
}

/**
 * Free lines: any set of straight ribs plus a stacking order. Generators: a star polygon
 * {n/k}, an iris (lines tangent to a circle), string-art stitching (lines tangent to a
 * parabola) or a custom list of segments. Every rib has its own slot layout.
 */
export interface LinesDesign extends LineRibDesign {
  kind: 'star' | 'iris' | 'stitch' | 'custom';
  /** Number of points or lines. */
  count: number;
  /** Star polygon step k in {n/k}. */
  step: number;
  /** Circle radius for star and iris, mm. */
  radius: number;
  rotation: number;
  /** Star: run the lines on to the edges instead of stopping at the star's points. */
  extend: boolean;
  /** Custom segments, one per line: "x1 y1 x2 y2" in mm from the bottom-left corner. */
  custom: string;
  /** Stacking order: list order (first line at the back) or the reverse. */
  order: 'list' | 'reverse';
}

/**
 * Kagome slider: the three 60° sets of Tri-grid, shifted against each other by a fraction of
 * their spacing. 0 = all three meet at every joint (tri-grid, not buildable as half-laps);
 * 0.5 = hexagons and triangles (the Hex experiment). In between, small and large triangles
 * with hexagons. Joints repeat, so each set can be gang-cut.
 */
export interface KagomeDesign extends LineRibDesign {
  /** Hexagon side at shift 0.5: the ribs of a set are √3 × this apart, mm. */
  pitch: number;
  /** 0..0.5 of the spacing. */
  shift: number;
  orientation: 'horizontal' | 'vertical';
  frontSet: number;
}

/** The design keys of the line experiments. */
export type LineModeKey = 'oct' | 'skew' | 'penrose' | 'lines' | 'kagome';

/** Settings shared by the piece experiments (contour layers, pin-art, halftone, slats). */
export interface PieceDesign {
  width: number;
  height: number;
  /** Measured plywood thickness, mm. */
  thickness: number;
  relief: number;
  sheet: { width: number; height: number };
  kerf: number;
  minRadius: number;
  pattern: PatternConfig;
}

/**
 * Contour layers (topographic stack): a full backboard plus one layer of ply per `thickness`
 * of relief. Layer k is the region where the relief is at least (k − ½) × thickness, cut
 * along its contour, and glued onto the layer below inside the outline printed on it.
 */
export interface ContourDesign extends PieceDesign {
  /** Narrowest part a piece may have (necks, islands), mm: about a jigsaw blade's turning room. */
  minFeature: number;
  /** Alternate the two woods layer by layer (a striped topo look). */
  alternate: boolean;
  woodA: WoodType;
  woodB: WoodType;
}

/**
 * Pin-art: square sticks crosscut to a few set lengths and glued end-on to a backboard on a
 * grid. A stick is `plies` strips of ply, each `plies` × thickness wide, glued face to face.
 */
export interface PinsDesign extends PieceDesign {
  plies: number;
  /** Air between neighbouring pins, mm. */
  gap: number;
  layout: 'square' | 'brick';
  /** Shortest pin, mm. */
  baseDepth: number;
  /** Number of different lengths (stop-block settings). */
  levels: number;
  wood: WoodType;
  boardWood: WoodType;
}

/**
 * Halftone drill panel: a grid of holes whose size (or depth) follows the pattern, drilled
 * with a few Forstner bits. Mount it over the backplate so the holes read dark.
 */
export interface HalftoneDesign extends PieceDesign {
  /** Centre to centre distance between neighbouring holes, mm. */
  pitch: number;
  layout: 'square' | 'hex';
  mode: 'size' | 'depth';
  /** Bit diameters you have, mm (size mode). */
  bits: number[];
  /** The one bit for depth mode, mm. */
  depthBit: number;
  /** Depth-stop settings between 0 and the deepest hole (depth mode). */
  depthSteps: number;
  /** Deepest hole (depth mode), mm. */
  maxDepth: number;
  /** Least wood between neighbouring holes, mm. */
  minWeb: number;
  /** No hole closer than this to the edge, mm. */
  margin: number;
  wood: WoodType;
}

/**
 * Angled slats: identical full-height slats between a top and a bottom rail, each turning on
 * dowel pivots and fixed at its own angle. One angle per slat, so the pattern changes only
 * across the piece: the pattern is averaged down each slat's column.
 */
export interface SlatsDesign extends PieceDesign {
  slatWidth: number;
  /** Pivot to pivot, mm. */
  pitch: number;
  /** 'relief': slats follow the slope of the relief; 'shade': brighter pattern = slat turned to face the light. */
  mapping: 'relief' | 'shade';
  /** Steepest slat angle either way, degrees (0 = slat flat to the wall). */
  maxAngle: number;
  /** Shade mapping: the light comes from the left, this far round from straight on, degrees. */
  light: number;
  /** Rails stand out from the wall this far, mm. */
  railDepth: number;
  dowel: number;
  wood: WoodType;
}

/** The design keys of the piece experiments. */
export type PieceModeKey = 'contour' | 'pins' | 'halftone' | 'slats';

export interface Design {
  mode: DesignMode;
  grid: GridDesign;
  tri: TriDesign;
  hex: HexDesign;
  oct: OctDesign;
  skew: SkewDesign;
  penrose: PenroseDesign;
  lines: LinesDesign;
  kagome: KagomeDesign;
  contour: ContourDesign;
  pins: PinsDesign;
  halftone: HalftoneDesign;
  slats: SlatsDesign;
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
  mounting: Mounting;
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
  /**
   * Shape / through-outline images: the y ranges (sheet y) of this strip that are kept, in
   * order. Absent = the whole length. The width profile is still defined everywhere.
   */
  spans?: [number, number][];
  /** Sheet x of the edge that faces front after assembly (lower x). */
  front: number[];
  /** Sheet x of the edge that faces back (higher x). */
  back: number[];
}

/** A kept piece of a strip placed on the sheet (template space: x across, y down from the top). */
export interface PiecePlacement {
  strip: number;
  /** Kept sheet-y range of the strip. */
  span: [number, number];
  x: number;
  y: number;
  /** Bounding box across the sheet and along it, mm. */
  w: number;
  h: number;
}

/** Shape / through-outline images: only the kept pieces, packed onto the sheet. */
export interface PieceNest {
  placements: PiecePlacement[];
  /** Pieces that do not fit the sheet. */
  overflow: PiecePlacement[];
  /** Extent of the packed pieces, mm. */
  width: number;
  length: number;
  /** Total bounding-box area of the pieces, mm². */
  area: number;
}

export interface CutPlan {
  /** Present when strips are cut short (see `Strip.spans`): the pieces packed onto the sheet. */
  nest?: PieceNest;
  layout: Layout;
  /** y sample positions, shared by all curves. */
  ys: number[];
  cuts: Cut[];
  strips: Strip[];
  /** Nominal front position of each strip (used by 'sheet' alignment). */
  nominalFront: number[];
  /** Flat rails: how far the strips are bent back over the rails so the rails sit flush with the rearmost back, mm. */
  railOffset?: number;
}
