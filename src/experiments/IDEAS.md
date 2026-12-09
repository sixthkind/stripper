# Experiment ideas: patterns made from straight ribs

Notes for trying new patterns. The modes in this folder are working experiments; the main designs are Strips and Grid. Every candidate below is now built (see the table); new ideas go under Candidates.

## Already built

| Mode | Directions | Joints |
| --- | --- | --- |
| Grid (main design) | 2, at 90° | two ribs, half-lap |
| Tri-grid | 3, at 60° | three ribs meet at every joint, split into back / middle / front bands |
| Hex | 3, at 60°, offset | two ribs meet at every joint (regular hexagons with small triangles) |
| Octagon | 4, at 45° | two ribs, half-lap; rosette or repeating layout |
| Skew grid | 2, at 30°–90° | two ribs, half-lap; spacing can ramp |
| Penrose | 5, at 36° steps | two ribs, half-lap; Fibonacci spacing |
| Free lines | any | two ribs, half-lap; star, iris, stitching or custom |
| Kagome slider | 3, at 60°, slid | two ribs, half-lap; between Tri-grid (0) and Hex (0.5) |

Piece experiments (not rib lattices):

| Mode | Technique | Tools |
| --- | --- | --- |
| Contour layers | one ply layer per contour, stacked on a backboard | jigsaw, scroll saw or CNC 2D |
| Pin-art | square pins at a few lengths, end-on on a board | table saw, stop block |
| Halftone panel | holes sized (or deepened) by the pattern | drill press + Forstner bits, or CNC |
| Angled slats | identical slats on pivots, each at its own angle | table saw, drill, dowelling jig |

The last five run on the general line engine (`lines.ts`): any list of lines plus a stacking order, one slot height, slot width per crossing angle, gang-cut stacks found automatically.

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

  Shallow angles mean wide, weak joints. `lattice.ts` uses `SLOT_FACTOR` (√3, for 60°); `lines.ts` uses `slotWidthAt` per crossing.
- **Gang-cutting** (clamp a set of ribs together and cut all the slots at once) needs every rib in the set to have slots in the same places. Parallel, evenly placed ribs keep that. Irregular patterns need a slot table per rib, which suits a laser or CNC, or a measured template, better than hand cutting.
- **Too many ribs through one point** (four or more) needs one band of the depth per rib, which makes thin, fragile wood. Offset the families so only two cross at a time (as Hex does).

## Built from the candidate list (notes)

1. **Octagons and squares (4.8.8)** → *Octagon*. A true 4.8.8 tiling can't be made from through-ribs: carried on as straight lines, its edges cut through the octagons. A periodic 4-direction layout with only two ribs per crossing exists (diagonals every 2 spacings, offset 0.3 and 0.7), but it reads as a square grid with diagonals. The octagon look comes from the *rosette*: a square grid and the same grid turned 45° about a shared centre, giving a regular octagon in the middle. It is quasi-periodic, so the closest crossings are about 0.12 × spacing apart; with 12 mm ply keep the spacing ≥ ~240 mm. Both layouts are offered.
2. **Diamond / skew grid** → *Skew grid*. Ramped spacing keeps each set stackable: along every rib of a set the slot gaps are the other set's spacings / sin(angle).
3. **Five directions (Penrose-like)** → *Penrose*. Every set is the first turned by 72°; the sequence phase and offset decide how close crossings get, so there is a search (*Find the widest joints*). With the search, the closest slots are about 0.2 × short gap − 17 mm apart for 12 mm ply.
4. **Free line patterns** → *Free lines*: star {n/k}, iris, string-art stitching, custom segments. Stitching is inherently shallow (neighbours cross under 30°), so only 3–4 lines are practical; stars with k near n/2 have sharp, wide-slotted points; {n/(n/2)} is all diameters and is rejected.
5. **Triangle to kagome slider** → *Kagome slider*. Shift each set by shift/3 of its spacing: three lines meet only when the shifts sum to a whole number, so any shift in (0, 1) gives two-rib joints. Small triangles have side 2·pitch·shift, so the shift must be at least (slot width + 8 mm) / (2·pitch).

## Candidates

(none yet)

## Piece experiments: notes

- **Contour layers**: located by printing the next layer's outline on each piece (spray-mounted pattern, paper left on), not dowels. Feathered tips where a contour grazes the board edge are expected; the narrow check ignores spots under 1.5 × minFeature².
- **Angled slats**: full-height slats can take only one angle, so the picture changes only across the piece. Segmented slats on mitre-cut wedges would give a 2D picture but many more parts; not built.
- Further piece ideas from the same brainstorm, not built: shadow-box layers (stacked cut-out sheets on spacers), radial strips (wedge strips glued into a disc), concentric rings raised to different depths, faceted (low-poly) tiles. Kerf-bent waves and ply-edge mosaics were judged not template-friendly.

## Ideas not pursued

- Short brick-bond or herringbone pieces: a different joint (end laps), not through ribs.
- Two grids at different angles stacked in depth (moiré by parallax): they only touch at points, so they would need glue and spacers.

## How to add an experiment

See `index.tsx`: add the design sub-object (types, defaults, `parseDesign` merge, store actions), build its app in this folder on `RibAppShell`, and register it in `EXPERIMENTS`.
