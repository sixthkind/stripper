# Experiment ideas: patterns made from straight ribs

Notes for trying new patterns. The modes in this folder (Tri-grid, Hex) are working experiments; the main designs are Strips and Grid. Nothing below is built yet unless it says so.

## Already built

| Mode | Directions | Joints |
| --- | --- | --- |
| Grid (main design) | 2, at 90° | two ribs, half-lap |
| Tri-grid | 3, at 60° | three ribs meet at every joint, split into back / middle / front bands |
| Hex | 3, at 60°, offset | two ribs meet at every joint (regular hexagons with small triangles) |

## Rules that decide what is buildable

- **Stacking order.** Any set of straight ribs can be slotted together if the ribs can be put in an order. At each crossing the rib that is further forward in the order is slotted from the back, the other from the front, and the ribs drop in from the front in that order. The order must not be cyclic: an over-under weave can't be assembled.
- **Slot width at a crossing angle θ** is `thickness × cot(θ/2)`, because a straight slot has to hold the oblique parallelogram where the other rib passes through (`t / sin θ + t / tan θ`):

  | Angle | Slot width |
  | --- | --- |
  | 90° | 1.0 × t |
  | 60° | 1.73 × t |
  | 45° | 2.41 × t |
  | 36° | 3.08 × t |
  | 30° | 3.73 × t |

  Shallow angles mean wide, weak joints. The code uses `SLOT_FACTOR` (√3, for 60°) in `lattice.ts`; other angles need the formula above per crossing.
- **Gang-cutting** (clamp a set of ribs together and cut all the slots at once) needs every rib in the set to have slots in the same places. Parallel, evenly placed ribs keep that. Irregular patterns need a slot table per rib, which suits a laser or CNC, or a measured template, better than hand cutting.
- **Too many ribs through one point** (four or more) needs one band of the depth per rib, which makes thin, fragile wood. Offset the families so only two cross at a time (as Hex does).

## Candidates

1. **Octagons and squares (4.8.8).** Four directions at 45°, offset so only two cross at a time: the four-direction version of Hex. Crossings are 90° and 45°, so slots are 1.0 × t and 2.41 × t wide. Needs `lattice.ts` generalised from three fixed 60° sets to any set of directions, and four layers (back, two middle, front).
2. **Diamond / skew grid.** Two sets at an adjustable angle (rhombus cells), with spacing that can vary across the piece for a perspective or moiré look. The smallest change from Grid. Each set still shares its slot positions, so it can still be gang-cut.
3. **Five directions (Penrose-like).** Five sets at 36° steps with two spacings in the golden ratio (Ammann bars): a non-repeating pattern with 5-fold symmetry. Each rib needs its own slot table.
4. **Free line patterns.** A general engine for any list of lines plus a stacking order: star polygons such as {7/3}, a tangent "vortex" or iris, or string-art lines that trace a curve. Each rib needs its own slot table.
5. **Triangle to kagome slider.** The three Tri-grid families offset by a fraction of their spacing: 0 is Tri-grid and half a spacing is Hex. Only the large-offset end is buildable, because at small offsets the slots of the nearby crossings merge.

## Ideas not pursued

- Short brick-bond or herringbone pieces: a different joint (end laps), not through ribs.
- Two grids at different angles stacked in depth (moiré by parallax): they only touch at points, so they would need glue and spacers.

## How to add an experiment

See `index.tsx`: add the design sub-object (types, defaults, `parseDesign` merge, store actions), build its app in this folder on `RibAppShell`, and register it in `EXPERIMENTS`.
