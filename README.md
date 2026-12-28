# Strip art generator

A design tool for plywood strip art. You cut a sheet of plywood into strips along a series of curves, rotate every strip 90°, and glue the strips face to face to make a 3D relief.

**[Use the Strip Art Designer online](https://sixthkind.github.io/stripper/)** — no installation required.

![./demo/preview.png](./demo/preview.png)


## Running

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # geometry / export tests
npm run build
```

## Features

- **3D model** of the assembled piece, with plywood laminations, adjustable raking light, a wall with shadows, and orbit controls.
- **Room preview**: see the current piece at real scale in an interactive living room, bedroom or kitchen, with orbit controls and a one-click camera reset.
- **Template view**: Shows the cuts on the original piece of woodcut to scale.

![./demo/template.png](./demo/template.png)
- **Printer templates**: PDF or SVG, print templates to any printer to use a jigsaw to cut the patterns. You can also export the SVG to a laser cutter, CNC or plotter.
- **End alignment guide**: a 1:1 outline of the strips' bottom and top ends, useful for alignmentment if your design doesn't have a flat back.
- **Mounting template**: a 1:1 outline template of the backplate, with crosshairs for where to drill and mount strips where they contact the backplate, needed for designs with gaps.

## Grid mode (egg-crate)

Switch **Strips | Grid** in the top bar to design a different kind of piece: two sets of plywood ribs standing on edge that cross at 90° and slot together with half-lap joints. Each rib's back edge is straight (it sits on the wall) and its front edge follows the relief.

- **Settings**: finished width and height, measured ply thickness, number of horizontal and vertical ribs, base depth plus relief, slot height and clearance, which set runs unbroken across the front, and a pattern (the same presets, or an image heightmap).
- **From sheet or from finished piece** (Size tab): *From finished piece* takes the width, height and rib counts you enter and tells you how many sheets the blanks need. *From sheet* works the other way, like Strips: enter your sheet size, how many sheets you have and the rib spacing, and the app finds the biggest grid whose blanks nest on those sheets. The spacing stays fixed, so a bigger grid gets more ribs and the cells look the same. Choose the shape by proportion (width ÷ height, scaled up as far as the sheets allow) or by a fixed height or width (the other side grows). More sheets make a bigger piece only until the longest ribs reach the sheet length: ribs are never spliced, so the panel and the checks say when a longer sheet, not more sheets, is what would help. **Use as finished size** copies the result into From finished piece for fine-tuning.
- **Built to be buildable**: every slot bottom sits at the same height above the back, and each set's slots are in the same places on every rib. Every blank in a set is ripped to the same height. So you can clamp a whole set into a stack and gang-cut all its slots at once, before cutting any curves.
- **Rotate grid 45°**: turns both sets to ±45° inside the same width × height rectangle, so the piece is still a square (or whatever rectangle you set) and the ribs become shorter toward the corners. Rib lengths are worked out for you. Ribs that would be held by fewer than two joints are left out, and the ends are cut square, so the edge is stepped. Each blank carries a centre tick, and every set's slots are at the same offsets from it, so a set can still be stacked on the ticks and gang-cut.
- **Shelves** (Shape tab): open up a rectangle of cells to make a usable shelf. Drag across the cell map to add one, or set its cells by number. The horizontal rib under the opening is the shelf, the vertical ribs at its sides are its walls, and it is held up by the vertical ribs below it at every crossing. Ribs that crossed the opening are cut back flush with the wall's outer face, so each ends in a half-lap tongue that drops into the wall's slot; ribs cut on both sides of a shared wall leave it as a free-standing divider. **Flat shelf** levels the relief to a depth you choose over the opening and eases back to the pattern about one cell away, so the shelf, walls and top have straight front edges. Split ribs are nested as one full-length blank: gang-cut their slots with the rest of the set, then saw out the waste along the slot walls. The template lists each shelf's inside size and its floor and wall ribs. **Shelves on** turns every shelf off or back on at once; turned-off shelves are kept, so you can compare the grid with and without them. Not available on a grid rotated 45°. Checks warn about shelves past the outer ribs, overlapping shelves, pieces left with one joint, and shelves under 50 mm deep.
- **Paint**: the same schemes as Strips (solid, two-colour alternate, gradient, palette, random, shuffle) plus **One colour per rib set**, which gives the two sets their own colours, and **Different colour each side** (face A / face B of every rib). Choose whether the cut edges, the rib faces or the whole rib is painted, matte/satin/gloss, and stain (grain shows through). The 3D view and the room preview show it, and the template gets a colour swatch on every blank plus a colour schedule listing which ribs get which colour. Paint after cutting and before assembly, and keep the slot walls thin or masked, since each coat thickens the joint.
- **Template**: the blanks nested on your sheet size (rip lines dashed), each rib outlined with its slots, slots labelled with the rib they cross, slot widths, depths and positions, and the build order. Export it as a tiled PDF or a true-scale SVG.
- **Checks**: material left beside each slot, cell openings, end slots too close to rib ends, saw radius, shelves, and ribs that don't fit on the sheet.

## Images and logos

Load a high-contrast picture (a client logo, say) on the Pattern tab. Transparent areas count as white. The image can be read four ways:

- **Logo** (the default): the picture is cut to black and white (automatic cut-off, or set your own) and the logo rises from the background. The colour that isn't on the image border is the logo; **Swap logo and background** reverses it.
- **Shape** (Strips only): the piece *is* the logo. Each strip is cut to the logo's silhouette. The cutting template draws only those pieces, packed onto the sheet: strips that miss the logo cost no wood, and the sheet needed shrinks to match. Each piece shows its strip number and length. This needs a flat-back, flat-front or centred alignment; "Follow cut pattern" shares cuts between strips, so it still uses the whole sheet. **Edge: Stepped** cuts every strip square at the outline, so the edge steps one ply at a time. **Edge: Trimmed** leaves each strip a few mm long: glue up on the full-size **Outline** sheet, trace the red line and cut it with a bandsaw or jigsaw.
- **Outline**: the logo is separated from its surround by a gap. **Through gap** (Strips) cuts the strips apart around the logo, so the logo and the surround are separate pieces that mount on the backplate (a check enforces this). **Groove** keeps the strips whole and cuts a narrow channel round the logo. Grid and the experiments use the groove.
- **Gray**: brightness sets the depth directly, as before. Old saved projects with an image load this way.

Shape and through-gap outlines drop spacer bars, rails and supports (they assume full-length strips); mount the pieces on a backplate. A check warns if you leave them on.

**Placement**: *Fit* (the whole image inside the piece, the default), *Fill* (covers the piece, cropped), *Stretch*, or *Custom* with scale and X / Y position sliders. A small preview shows the resulting relief.

**Edge curve**: every ridge of the logo gets the same cross-section, measured in mm from the logo's edge, so it no longer depends on how the strips happen to cross it. Choose the profile (smooth S-curve, straight slope, rounded, cove), the **rise width** (automatic by default: the narrowest rise your saw's minimum radius can follow, so the cut curves stay smooth; set it by hand for a sharper or softer edge, and a check warns if it's too steep), whether the rise sits inside, centred on or outside the edge, the logo height (0 = flush) and an optional pillowed top.

**Waves around the logo**: add the flowing patterns back in. Waves can echo the logo's outline as ripples, or use any pattern preset. They keep a calm margin next to the logo and then fade away with distance, like the ripple falloff.

## 3D models

Choose **3D model** on the Pattern tab and load an **STL, OBJ, PLY or glTF (.glb)** file. The model is looked at straight on, and how near each point is to you becomes the relief: the nearest parts stick out furthest. Until a file is loaded a demo torus is shown.

- **View**: look from the front, back, sides, top or bottom, then fine-tune with **Turn**, **Tilt** and **Spin**. The mesh is kept in memory only; a saved project keeps the rendered depth, so after reopening it, load the file again to change the view.
- **Placement**: Fit, Fill, Stretch or Custom, as for images.
- **Depth**: **Model depth** (how much of the relief the model uses), **Lift** (how far the model's back stands off the background) and **Flatten** (squeezes a deep model into a shallow bas-relief so the near detail stays readable).
- **Smoothing**: automatic by default. The model is blurred just enough that every cut curve stays within your saw's minimum radius, so detail smaller than a few cm is lost on a typical setup. Set it by hand for more or less detail; a check warns when it's finer than the saw can follow.
- **Relief or Shape** (Strips): Relief sets the model in a flat background. **Shape** cuts the piece to the model's silhouette, exactly like the image Shape mode (only the needed pieces are packed, stepped or trimmed edge, Outline sheet, backplate for silhouettes in several parts). Grid and the experiments always use Relief.

## Experiments

Tri-grid, Hex, Octagon, Skew grid, Penrose, Free lines, Kagome slider, Contour layers, Pin-art, Halftone panel and Angled slats are experimental designs. They work like Grid but are kept separate from the main designs while new patterns are tried. Open them from the **Experiments** menu in the top bar; their header shows an *Experiment* badge. Notes on other patterns that could be built are in [`src/experiments/IDEAS.md`](src/experiments/IDEAS.md).

### Tri-grid (triaxial egg-crate)

Open **Tri-grid** from the Experiments menu for three sets of ribs (A, B and C) at 60° to each other, laid on a triangular lattice so all three cross at every joint. The open cells are triangles, so the finished lattice is rigid.

- **Joints**: at each joint the depth is split into three bands. The back set is solid from the wall up to the *back band top*, the middle set up to the *middle band top*, and the front set from there to the front. Each rib is slotted where the other two are solid, so you stand the back set up and drop the middle set and then the front set in from the front. Because the ribs cross at 60°, the straight-cut slots are √3 × the ply thickness wide. That leaves small gaps at each joint, so glue every joint.
- **Built to be buildable**: every rib in every set has a slot every *joint spacing*, and the same *overhang* past its end slots. So on every rib the slot centres sit at the same distances from the end, and one spacing jig cuts all three sets. Each set's blanks share one height, so you can stack a set and gang-cut its slots.
- **Settings**: size, measured thickness, joint spacing (the triangle side), whether set A runs horizontally or vertically, overhang, base depth and relief, the two band heights, slot clearance, which set runs unbroken across the front, pattern, sheet, and wood for each set.
- **Template and checks**: the same nested-blank layout as grid mode, with every slot labelled with the two ribs that cross there. Checks cover material in each band, material between slots, cell openings, overhang limits, saw radius and sheet fit.

### Hex (hexagons and triangles)

Open **Hex** from the Experiments menu for a honeycomb-like pattern of regular hexagons with small triangles between them (the trihexagonal tiling). A pure honeycomb can't be made from long slotted ribs, because every corner is a Y where three short edges meet. This pattern can: it is three sets of ribs (A, B and C) at 60°, each shifted so ribs only ever cross **two at a time**. Every joint is a simple half-lap, so it is easier to cut than Tri-grid.

- **Joints**: the three sets are layered back, middle, front. Where two ribs cross, the one further forward is slotted from the back and the other from the front, with every slot bottom the same *slot height* above the back. So the back set has only front slots, the front set only back slots, and the middle set both. Assemble by standing the back set on its backs, then dropping the middle set and the front set in from the front. Because the ribs cross at 60°, the straight-cut slots are √3 × the ply thickness wide, which leaves small gaps: glue every joint.
- **Built to be buildable**: slots are *joint spacing* (the hexagon side) apart on every rib, with the same *overhang* past the end slots, so one spacing jig cuts all three sets. Back-set and front-set ribs can each be gang-cut as one stack. Middle ribs come in two types (their slots alternate back/front starting on either side), and the template lists which ribs are which, so you cut each type as its own stack.
- **Settings**: size, measured thickness, joint spacing, whether set A runs horizontally or vertically, overhang, base depth and relief, slot height and clearance, which set runs unbroken across the front, pattern, sheet, and wood for each set.
- **Template and checks**: the same nested-blank layout as the other rib modes, with the crossing rib named at every slot. Checks cover material above and below the slots, material between slots, triangle openings, overhang limits, saw radius and sheet fit.

### Line experiments: Octagon, Skew grid, Penrose, Free lines, Kagome slider

These five run on one general engine for straight ribs, so they share their rules, settings, template and checks.

- **Joints**: only two ribs ever cross at a point, and every joint is a half-lap with its slot bottom at one *slot height* above the back. Of the two ribs, the one that goes in later is slotted from the back and the other from the front, so the ribs drop in from the front one after another. Ribs can cross at any angle. A straight slot is *thickness × cot(angle / 2)* wide (1 × at 90°, 1.73 × at 60°, 2.41 × at 45°, 3.08 × at 36°), so shallow crossings make wide, weak joints. Glue every joint.
- **Rib ends**: joints stay one *overhang* inside every edge, and each rib runs one overhang past its end joints. If a rib end would still run into a rib it has no joint with, it is cut back to clear it, and the checks tell you.
- **Gang-cutting**: the template groups ribs whose slots are a run of a longer rib's slots (same widths, same sides, no extra slots). It lists each stack with where each blank's left end sits along the first one, so you clamp and cut them together. Ribs that don't fit a stack get a slot table (distances from the left end, b = from the back edge, f = from the top edge) on top of their 1:1 outline. The template also gives the assembly order.
- **Checks**: slot height against the shallowest joint, wood between neighbouring slots (overlapping slots mean three ribs nearly meet), material past the end slots, crossings under 30°, ribs running side by side closer than the ply, saw radius and sheet fit.
- **Shared settings**: size, measured thickness, overhang, base depth and relief, slot height and clearance, pattern, sheet, kerf, saw radius, a wood for each set, and the backplate.

The modes:

- **Octagon**: four sets (A across, B up, C and D at 45°). A true octagon-and-square tiling can't be made from straight through-ribs, because its edges don't line up across the piece. So there are two layouts.
  - *Rosette*: a square grid and the same grid turned 45° about a shared centre. The middle is a regular octagon with an 8-fold rosette round it. The grids never line up again, so further out the crossings drift close together. Keep the spacing above about 20 × the thickness (about 240 mm for 12 mm ply). Most ribs get their own slot table.
  - *Repeating*: the square grid with diagonals every two spacings, offset so only two ribs cross at a time. Each set is cut in one or two stacks.
- **Skew grid**: two sets at any angle from 30° to 90°, so the cells are diamonds. Each set has its own spacing, which can ramp across the piece (steady, or a bulge in the middle) for a perspective or moiré look. Every rib in a set still has the same gaps between its slots, so each set stacks for gang-cutting.
- **Penrose**: five sets at 36° steps (Ammann bars). Each set is spaced by the Fibonacci sequence of short and golden-ratio long gaps, so the pattern never repeats and has 5-fold symmetry about the centre. Ribs cross at 72° or 36°, so keep the short gap above about 12 × the thickness. *Find the widest joints* tries phases and offsets and keeps the one with the most wood between slots. Every rib has its own slot table.
- **Free lines**: one set of ribs from a generator, stacked in list order or the reverse.
  - *Star polygon {n/k}*: chords between every k-th of n points on a circle, crossing in an X at each point; *Run lines to the edges* continues them to the edges.
  - *Iris*: lines tangent to a circle. No three ever meet.
  - *String-art stitching*: lines tangent to a parabola in a corner. Neighbouring lines cross at shallow angles, so only 3 or 4 lines are practical.
  - *Custom list*: one segment per line, `x1 y1 x2 y2` in mm from the bottom-left corner.
  
  Rib ids follow the list (L1, L2, …).
- **Kagome slider**: the three 60° sets of Tri-grid, slid against each other by a *shift* of their spacing. At 0 all three meet at every joint (Tri-grid, which can't be built with half-laps, and the checks say so). At 0.5 it is Hex. In between you get small and large triangles with hexagons between them. The panel shows the smallest shift that leaves enough wood between slots. It repeats, so each set is gang-cut.

### Piece experiments: Contour layers, Pin-art, Halftone panel, Angled slats

These four aren't rib lattices. Each works out its own workshop process, template and checks, and all of them take the shared patterns (presets, images, 3D models) and the backplate.

- **Contour layers** (topographic stack): a full backboard plus one layer of ply for each ply thickness of relief. Layer k is everywhere the relief is at least (k − ½) plies high, so the stack rounds the relief to whole plies. The template nests every piece on the sheets with its outline and cut-outs in red, a start-hole circle in each cut-out, and the outline of the next layer dashed on it.
  - *To build*: spray-mount the 1:1 printout on the ply, cut through paper and wood (jigsaw, scroll saw or CNC), keep the paper on, and glue each layer inside the dashed line on the one below.
  - *Settings*: narrowest part, saw radius, and alternating two woods layer by layer for a striped topo look.
  - *Checks*: narrow necks and slivers (reported where they are), curves tighter than the saw (small round holes are better drilled), tiny pieces left out, sheet fit.
- **Pin-art**: square pins glued end-on to a backboard on a square or brick grid, each cut to the nearest of a few lengths.
  - *To build*: rip strips *plies × thickness* wide, glue *plies* strips face to face into square sticks, and crosscut against a stop block, one setting per letter.
  - *Template*: a 1:1 placement sheet with a letter in every square, plus the cut list (letter, length, count) and the number of strips and sheets.
  - *Checks*: pins longer than 8 × their width, lengths too close to tell apart, very large pin counts.
- **Halftone panel**: a grid of holes (hexagonal or square) whose size follows the pattern (through holes, drilled with the bits you list), or one bit with blind holes whose depth follows the pattern (a few depth-stop settings).
  - *Size*: hole area follows the pattern, so it reads as a halftone. Bits wider than spacing − *wood between holes* are never used, so neighbouring holes always keep that much wood.
  - *Template*: a 1:1 drilling sheet with a crosshair, circle and letter at every hole, and the count per bit.
  - *Checks*: bits too wide, blind holes that would break through (at least 3 mm of floor), very many holes.
  - Put a dark backplate behind through holes so they read as dots.
- **Angled slats**: identical full-height slats between a top and a bottom rail. Each slat turns on dowel pivots and is fixed at its own angle.
  - *Angles*: *Shade* turns brighter parts of the pattern toward a light from the left. *Follow the relief* takes the relief's slope across each slat. One angle per slat means the picture changes only across the piece: the pattern is averaged down each slat.
  - *Template*: a 1:1 rail strip with every pivot and a line at each slat's angle. Drill both rails from it, spray-mount it on the bottom rail, and turn each slat's foot onto its line.
  - *Checks*: neighbouring slats that would touch, slats hitting the wall, dowels too thick for the slat ends, faint pictures.

## Config

The side panel has the same tabs in every mode: **Size** (including the cutting settings: sheet stock, kerf, saw radius, clearances), **Pattern**, **Shape**, **Finish** (wood and paint) and **Mounts** (spacers, rails, supports and the backplate). The panel remembers the last tab you used, and the left/right arrow keys move between tabs. The mm / in switch is in the top bar.

- **Size**: start from the **sheet** (W × L, with the strip count worked out for you) or from the **finished piece** (with the sheet size worked out for you). Thickness is an input in both modes; saw kerf, minimum strip width and minimum cut radius are under the **Cutting** heading of the same tab. Units can be mm or inches.
- **Strip depth and amplitude**: the mean strip width sets the mean depth. Amplitude sets how far each cut swings from straight, which controls how deep the relief is.
- **Gap between strips**: a slider that spaces the strips apart in the finished piece (with spacers). The pattern is laid out across the finished piece in real millimetres, so gaps leave out slices of it instead of stretching it:
  - in *sheet* mode the piece gets wider
  - in *finished* mode the width stays the same and fewer strips are needed.
- **Depth alignment**:
  - flat back (for wall mounting)
  - flat front
  - centred
  - follow the cut pattern. With **Rest on back**, which is on by default, each strip is tilted slightly into the pose it settles in when laid back-down on a flat board: it touches the board at two contact points with its weight balanced between them. The whole back then sits on one plane, ready for mounting on a board. The glue guide lists each strip's contact points. Checks warn about strips that balance on a single bump and would rock.
- **Patterns**:
  - presets: travelling wave, standing wave, ripple, **Perlin noise**, **flowing waves**, value noise, accelerating twist, diamond. The Perlin-based presets have detail, roughness and flow (domain warp) controls, plus a "new random pattern" button. Any preset can taper towards the sides, with *Taper starts at* (how far in from each side the taper begins; 0.5 = from the centre) and *Taper strength* (0 = none, 1 = fades to flat at the outer strips) sliders
  - experimental presets, listed under **Experiments** in the preset menu: **sand dunes** (gentle windward slopes and steep slip faces, with crests bent by the wind), **mountain ridges** (ridged noise with crests rounded enough to saw), **contour terraces** (a topographic map with flat levels and rounded risers; choose the number of levels), **pebbles** (rounded stones, neat or scattered), **spiral** (any whole number of arms around a centre you choose), **interference** (rings from two sources that beat into moire bands), **raindrops** (ripples from several seeded drops) and **chevron** (V-shaped bands across the piece). They are tuned to pass the saw-radius check at default settings in both Strips and Grid
  - **hand-drawn** key curves, interpolated across the stack
  - an **image** or logo (see [Images and logos](#images-and-logos)).
  - a **3D model** (see [3D models](#3d-models)).
- **Paint**: colour the strips with one of these schemes:
  - natural wood
  - solid colour
  - two-colour alternate
  - gradient: across the strips, along them, or diagonal; smooth or in a set number of steps
  - palette repeat
  - random from a palette, with no two neighbours alike
  - different colour each side: one colour on every left face and another on every right face, with an optional third colour for the front edges.

  Colour bands can be several strips wide. You can paint the front edges, the side faces (which show through gaps) or the whole strip, in a matte, satin or gloss finish, or as a translucent stain. There are starter palettes. The template puts a colour swatch on each strip and lists which strips (and faces) get which colour, so you can paint in batches.
- **Wood types**: maple (lightest), birch ply, pine, oak, cherry, walnut or wenge (darkest), for the strips and the backplate. Each sets the colour of the face veneer, the plywood layers and the grain. The strips' wood also shows through a stain.
- **Backplate**: an optional board behind the piece, with a set thickness and border. Its surface can be wood (any of the wood types) or painted (colour plus matte/satin/gloss finish). It shows in the 3D view, and its cut size appears in the panel and on the cutting template. With *Rest on back*, the strips' contact points sit exactly on the board.
- **Checks**: click the status badge in the top bar to see them. Hovering a check highlights its strip. Flags strips narrower than the minimum width, cuts that cross, cuts tighter than your saw's radius, and a sheet that is too small.
- **Export**:
  - a true-scale **SVG** in mm, for a laser, CNC or plotter
  - a **tiled PDF** (A4, A3 or Letter) with a 100 mm test square, crop marks, overlap guides and an assembly map.
- **Glue guide** (its own view, plus *Guide PDF* and *Guide SVG* exports) for lining the strips up in depth, which matters most with *follow cut pattern* alignment. It contains:
  - 1:1 outlines of each strip's bottom and top end, in assembly order and including any gaps
  - a heavy straight-edge reference line behind the piece
  - a depth ruler
  - a table of distances from that line to each strip's back corner.

  To use it, stand the strips on the bottom outline while gluing, or measure from a straight edge.
- **How the strips are held** (Mounts tab): pick one method. **Screw to board** glues and screws every strip to a board from behind; the Mounting view shows the board with its drill points, and *Rest on back* is repeated here because it decides where those points go. **Rails** or **Supports** hold the strips instead, so there are no drill points; the Mounting view shows the parts to cut. *Spacer bars* can be added to any method; when screwing with spacer bars, the Mounting view has a switch between the board and the spacer bar sheet. The Export menu only offers the drawings that apply (*Mounting board* and/or *Mounting parts* PDF and SVG).
- **Mounting board template** (Screw to board): a 1:1 template of the backplate. It shows each strip's footprint and red crosshairs at its glue + screw points: the contact points with *Rest on back*, otherwise ¼ and ¾ along the strip, and always at least 15 mm in from the ends. Strips that rock also get shim heights. Print the *board back* version to drill screw holes from behind. The cover page lists every point measured from the board's corner. Suggested method: glue (PVA on bare wood, or thickened epoxy) at each crosshair, with a short screw from behind as the clamp, and spacer blocks in the gaps.
- **Mounting parts (spacer bars, rails and profiled supports)**: ways to hold the strips at their spacing without relying on a board. Rails and supports are alternatives to each other and to screwing; spacer bars go with any of them. All are cut from the strips' own plywood. Bars and rails are laminated *Plies in the back band* high (default 1). The band must stay below the shallowest relief, which is checked.
  - *Spacer bars*: a full-length bar in every gap, ripped to the gap width with one fence setting. Lay strip, bar, strip, bar on a flat bench with the backs down and clamp across. The result is a solid back that holds its own spacing. It touches both neighbours over less of its length when the strip backs wave (Sheet alignment), and a warning says so.
  - *Slotted rails*: a comb rail past the top and bottom ends, with a slot (strip thickness plus clearance) for every strip end. Slots are straight saw cuts. Rails fix the spacing at the ends only, so use them together with bars on long pieces.
  - *Flat rails* (Rails > Flat): plain flat bars glued across the strip backs. *Rail thickness* is either *Plies of the sheet* (laminated from the strip sheet, shared with the spacer bars) or *Set thickness* (any thickness in mm or in, cut from your own board or plank, so the rails are listed on the Parts sheet but not nested on the strip sheet). They sit at *Rail distance from ends* (to the rail's centre line) near the top and bottom, so simple glue holds the piece with no slots to cut. For glue to work every strip back must touch the rail on one plane, so the cut pattern is flattened over each rail (to its undisplaced level) and eased back in over a length set by the saw radius. The rails are what fix to the wall, so their back must be level with the deepest point of the strip backs: where a rail is thinner than the relief behind it, the strips are bent back over the rails by the shortfall (the template note gives the amount) so the rails sit flush. The strip template draws the rail edges as lines R to mark across the backs. Rest on back is turned off (the strips sit on the rails instead). With Flat back alignment the backs are already straight, so the pattern is left unchanged. Checks warn if a strip back would sit off a rail.
  - *Profiled supports*: two cross pieces stood on edge near the top and bottom ends, the same way Grid mode's ribs stand. Their back edge is straight and goes to the wall; their front edge follows the strip backs at that height, with a groove (strip thickness plus clearance) for each strip to rest in. Teeth between the grooves hold the strips sideways and stop short of the strip fronts so they never show. Settings: distance from the ends, groove depth, wood below the deepest groove, clearance and overhang. Spacer bars are cut short where a support crosses them. *Supports cut from* picks the stock: the strip sheet, another sheet (width, length, thickness) or a plank (1x2, 1x3, 1x4, 1x6, 2x4 presets, or a custom actual size). Use another sheet or a plank when the supports are longer than the strip sheet. On a plank the profile fills the plank's width, with the factory edge as the straight back, and a check says if the plank is too narrow or too short. This is the option for curved backs (Follow cut pattern); slotted rails suit Back alignment.
  - The **Mounting** view (plus *Mounting parts PDF* and *SVG*) nests the bars, rail blanks and support profiles (strip numbers in each groove) onto plywood sheets with numbered build notes.
- **PDF previews**: *Template PDF…* and *Guide PDF…* open the generated PDF in a preview window. You can switch paper size there (A4, A3 or Letter), see the page count, then download. Pages that would be blank are left out. Paper orientation is chosen to print the fewest sheets, with the paper's long side along the design's long side when the counts tie. The guide prints only its full-size outlines as tiles; its instructions and table go on the cover page.
- **Save / Open** the project as JSON. The app also autosaves in the browser.

## Code layout

- `src/core`: pure geometry, which has tests.
  - `dimensions`: works out the layout
  - `cuts`: the cut curves and strips
  - `assembly`: places the strips in 3D
  - `validate`
  - `patterns/*`
- `src/export`: one set of template primitives (`template.ts`) is rendered to the screen, to SVG and to PDF, so they always match.
- `src/ui`: the React, three.js and zustand front end.
