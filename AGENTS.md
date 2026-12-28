# AGENTS.md

Orientation for coding agents working on this repo. `README.md` is for end users (features and settings); this file covers how the code fits together and how to change it safely.

## What this is

A browser-only design tool for plywood relief wall art. There are thirteen modes (`design.mode`). **Strips** and **Grid** are the main designs, switched with the segmented control in the top bar. **Tri-grid**, **Hex**, the five line experiments (**Octagon**, **Skew grid**, **Penrose**, **Free lines**, **Kagome slider**) and the four piece experiments (**Contour layers**, **Pin-art**, **Halftone panel**, **Angled slats**) are **experiments**: fully working, but kept in `src/experiments/` and listed under the top bar's "Experiments" menu, so there is room to try new patterns without touching the real designs.

- **Strips** (the original): cut a sheet into strips along a series of curves, rotate every strip 90° and glue them face to face. The cut edges become the relief.
- **Grid** (egg-crate): two sets of ribs standing on edge, crossing at 90° and joined with half-laps. Each rib has a straight back and a front edge that follows the relief.
- **Tri-grid** (triaxial egg-crate): three rib sets (A, B, C) at 60° on a triangular lattice, so all three cross at every joint. The depth at each joint is split into back, middle and front bands.
- **Hex** (trihexagonal): the same three 60° rib sets, shifted so only two cross at each joint, leaving regular hexagons with small triangles. Joints are plain half-laps at one slot height.
- **Line experiments** (Octagon, Skew grid, Penrose, Free lines, Kagome slider): any straight ribs at any angles, crossing two at a time with half-laps at one slot height, on the general line engine (`lines.ts`).
- **Piece experiments** (Contour layers, Pin-art, Halftone panel, Angled slats): not rib lattices; each has its own plan, checks, template and 3D (see below).

The app shows a 3D model, a room preview at real scale, and cutting templates (on screen, SVG, tiled PDF). There is no backend. It deploys to GitHub Pages at `https://sixthkind.github.io/stripper/` on every push to `main` (`.github/workflows/deploy.yml`). The `/stripper/` base path is set in `vite.config.ts`.

## Working with the experiments

`src/experiments/` is a sandbox. Keep it from leaking into the main designs.

- **Don't import from `src/experiments/` in main-design code.** The only allowed links are the `EXPERIMENTS` registry used by `ui/App.tsx` and `ui/FileMenu.tsx`.
- **Experiment work stays in that folder.** The exceptions are the settings that must live in `core/` so saved projects keep loading: `TriDesign`/`HexDesign` and `LineRibDesign` with its five sub-types (`OctDesign`, `SkewDesign`, `PenroseDesign`, `LinesDesign`, `KagomeDesign`, keyed by `LineModeKey`) and `PieceDesign` with its four (`ContourDesign`, `PinsDesign`, `HalftoneDesign`, `SlatsDesign`, keyed by `PieceModeKey`) in `core/types.ts`, `defaultTri`/`defaultHex`/`defaultOct`/`defaultContour`/… in `core/defaults.ts`, the `parseDesign` merges (`mergeLineMode`, `mergePiece`) in `export/project.ts`, the `SAVE_NAMES` entries in `ui/FileMenu.tsx`, and the `updateTri*`/`updateHex*`/`updateLineMode*`/`updatePiece*` actions in `state/store.ts`. Those belong to the experiments even though they sit in `core/`.
- **Don't copy patterns from the experiments into Strips or Grid** unless asked. `lattice.ts`, `latticeValidate.ts` and `lines*.ts` are used only by the experiments.
- **Changing shared helpers** (`packBlanks` in `core/grid.ts`, `sheetTemplate` in `export/gridTemplate.ts`, `RibAppShell`, `extrudeOutline`) can break the experiments. `npm test` covers them, so run it.
- Unless the task is about an experiment, ignore the folder.

## Guiding principle: buildability first

The output is a real piece of plywood art built from the templates. **Every mode and feature must be practical to cut and assemble in a normal workshop** (jigsaw or bandsaw, table saw, clamps; optionally laser or CNC).

- Before writing geometry, work out the workshop process: cut order, what can be gang-cut, jigs, tolerances, joint strength, how the pieces go together.
- Then make the template, the checks and the build notes support that process, and explain it in plain numbered steps.
- History: a "basketweave" option (crosscut the strips into blocks and flip alternate blocks) looked fine in 3D, but the user rejected it as unbuildable. Grid mode replaced it as the second technique, and the option has been removed. Don't repeat that mistake.

## Commands

```bash
npm install
npm run dev        # Vite dev server, http://localhost:5173/stripper/
npm test           # vitest run (node environment, no DOM)
npm run typecheck  # tsc --noEmit
npm run build      # typecheck + vite build into dist/
```

Before calling a change done, run `npm test` and `npm run build`. Both must pass.

## Stack

React 18, TypeScript (strict), Vite 5, zustand 4, three.js 0.169 through `@react-three/fiber` and `@react-three/drei`, jsPDF 2.5, vitest 2. Dependency versions are pinned exactly; keep them that way.

## Layout and data flow

```
src/
  core/         pure geometry and validation for the main designs. No React, no three. Tested.
  export/       template primitives, plus their SVG, PDF and project-file renderers
  state/        zustand store (store.ts)
  ui/           React components, three.js scenes, panels
  experiments/  Tri-grid, Hex and the line experiments: core, template, panels and apps in one folder, loaded on demand
demo/        demo.json (loaded by the Demo menu item), README screenshots
```

### Strips pipeline (`src/core`)

```
Design
  → resolveLayout        dimensions.ts   sheet vs finished size, strip count
  → buildCutPlan         cuts.ts         cut curves and strips on the sheet. 'sheet' alignment shares cuts; back/front/center
                                         cut each strip as its own blank with a straight datum edge (separateStrips)
  → assemble             assembly.ts     rotate and place strips in 3D (alignment, rest on back)
  → validate / validateAssembly  validate.ts   Issue[] (error | warning | info)
```

Patterns are in `core/patterns/`:
- `presets.ts` (`presetDisplacement`)
- `keyframes.ts` (hand-drawn key curves)
- `heightmap.ts` (images)
- `perlin.ts`

Images are in `patterns/logo.ts`. `logoField` binarises the image, lays it on the piece (`imagePlacement`: fit / fill / stretch / custom) and builds a signed distance field in piece mm; `imageHeight` turns that into the 0..1 relief (edge curve, outline groove, waves) and is used by both `cuts.ts` and `gridField`, so strips, grid and the experiments read images the same way. `PatternConfig.image` (`ImageSettings`) holds the settings; `mergePattern` in `export/project.ts` migrates old saves to grayscale. Shape and through-gap outline modes set `Strip.spans` (kept y ranges, from `stripSpans`); everything downstream must cope with a strip being several pieces: `assemble` copies the spans, `Artwork3D` renders one mesh per span (`sliceStrip`), `buildTemplate` draws crosscuts, and `mounting.ts` returns no bars, rails or supports (`hasSpans`). Trimmed edges use the full-size outline sheet (`export/logoTemplate.ts`, the `outline` view). The 3D view shows trimmed shapes at their pre-trim (allowance) size.

3D models (`pattern.kind === 'model'`) are in `patterns/model.ts`. The UI (`ui/loadModel.ts`, using three's STL/OBJ/PLY/GLTF loaders) turns a file into a triangle soup, and the pure `renderDepth` z-buffers it into a `DepthMap` (`PatternConfig.depthmap`; the mesh stays in memory only, so saves stay small). `modelHeight` lays it on the piece with the image placement, then Gaussian-smooths it (`modelSmoothing`, automatic from the saw radius). `cutPattern` turns the silhouette into a logo pattern, so Shape mode, nesting, the checks and the outline sheet reuse the logo code: call it wherever cut code reads `d.pattern` as an image.

Paint is in `paint.ts`, wood looks in `wood.ts`, and the backplate box in `backplate.ts`.
Mounting (`design.mounting`) is in `mounting.ts`: spacer bar boxes, slotted rail boxes, profiled supports (`buildSupports`: cross pieces on edge whose groove floors are the min strip back over the support's thickness, rendered with the grid's `extrudeOutline`/`placeRib`; `supportStock` gives their thickness and the area they nest on: the strip sheet, a separate sheet, or a plank, which is one shelf, with the web sized to fill its width), the parts list nested with `packBlanks`, and `validateMounting`. The back band is `layers` plies tall (`layers * sheet.thickness`) and must stay under `reliefFloor`, the shallowest `zFront` above the back plane. The Parts sheet is `export/mountingParts.ts`, built on `sheetTemplate`. Rails come in two styles (`rails.style`): 'comb' (slotted, past the strip ends) and 'flat' (plain bars glued across the strip backs at `rails.inset`). Flat rails change the cuts: `core/flatRails.ts` (kept out of `mounting.ts` to avoid a `mounting → grid → cuts` cycle) gives `flatWeight`, which `buildSharedPlan` uses to ease the displacement to 0 (heightmaps to 0.5) over each rail, except with Back alignment; `restsOnBack(d)` turns the tilt off, so call it instead of reading `d.restOnBack` when assembling. `buildCutPlan` then measures how far the rails' back face (glue plane minus `railThickness`) sits in front of the rearmost strip back and rebuilds with that `offset` (`plan.railOffset`): shared cuts move both edges back, separate strips widen at the back (Centred both ways). Flat rail thickness is `railThickness(d)` (plies, or `rails.thickness` when `thicknessBy` is 'custom'; then the rails are one piece each and not packed on the strip sheet, `MountingParts.railStock`); `bandHeight` stays the plies height for bars and comb rails. `flatRailFit` (mounting.ts) gives each rail's glue plane and checks. Rails and supports are mutually exclusive: `mountingMethod` derives 'screw' | 'rails' | 'supports' from the enabled flags and `withMountingMethod` sets them; `mountingSheets` says whether the Mounting view shows the board drill template, the parts sheet, or both (screw + spacer bars).

### Grid pipeline (`src/core`)

```
GridDesign (design.grid)
  → resolveGridSize gridSize.ts      'From sheet' (sizeBy): fills in width/height/rows/cols, the biggest grid at a
                                     fixed spacing that nests on fromSheet.sheets sheets; GridApp uses the result
  → buildGridPlan   grid.ts          rib positions, profiles, slots, outlines
  → nestGrid        grid.ts          rectangular blanks shelf-packed onto sheets
  → validateGrid    gridValidate.ts  Issue[]
```

`gridField` reuses the strip presets and heightmaps, so patterns look the same in both modes. `packBlanks` (in `grid.ts`) is the generic shelf packer that both rib modes use.

### Tri-grid and Hex pipelines (`src/experiments`)

Both 60° modes share `lattice.ts`. `buildLattice(design, spec)` lays ribs on a triangular lattice, prunes ribs with fewer than two joints, places slots, samples front profiles and builds outlines. A mode is only a `LatticeSpec`:
- `centre`: centre the lattice on a point or on a triangle's centroid.
- `hasLine(set, line)`: which lattice lines carry a rib.
- `notch(set, here, layers)`: which half of the joint this rib cuts, as `{back, front}` heights.

```
TriDesign (design.tri)  → buildTriPlan (tri.ts)  → nestTri  → validateTri (triValidate.ts)
HexDesign (design.hex)  → buildHexPlan (hex.ts)  → nestHex  → validateHex (hexValidate.ts)

(all in src/experiments; the design types and defaults stay in core/types.ts and core/defaults.ts)
```

### Line experiments (`src/experiments/lines.ts`)

Octagon, Skew grid, Penrose, Free lines and Kagome slider share one engine for arbitrary straight ribs. A mode only generates `LineDef`s (`set`, `rank`, a point `p`, a unit `dir`, optional joint limits `lo`/`hi` along it) in `oct.ts`, `skew.ts`, `penrose.ts`, `free.ts`, `kagome.ts`; `buildLines` does the rest:
- joint zone per line = the piece inset by `overhang`, within `lo..hi`; every crossing of two lines inside both zones is a joint
- lines with fewer than two joints are dropped (repeated until stable); ribs run `overhang` past their end joints
- a rib end that still runs into a rib it has no joint with is cut back to clear it (`trimmedBy`); near-parallel ribs closer than the thickness are reported in `clashes`
- slot width per joint = `slotWidthAt(t, angle, clearance)` = t·cot(θ/2) + clearance; the rib further forward in the stacking order (rank, then set, then rib number) is slotted from the back, the other from the front, at one `slotHeight`
- `order`/`step`: the assembly order. `stackGroups` finds gang-cut stacks (ribs whose slots are a run of a longer rib's, at a `shift`); `nestLines` packs one blank height per set

```
XxxDesign (design.oct | skew | penrose | lines | kagome) → buildXxxPlan → nestLines → validateLines (linesValidate.ts)
```

### Piece experiments (`src/experiments`)

```
ContourDesign  → buildContourPlan (contour.ts)   → nestContour → validateContour → buildContourTemplate → ContourArtwork3D
PinsDesign     → buildPinsPlan (pins.ts)                       → validatePins    → buildPinsTemplate    → PinsArtwork3D
HalftoneDesign → buildHalftonePlan (halftone.ts)               → validateHalftone→ buildHalftoneTemplate→ HalftoneArtwork3D
SlatsDesign    → buildSlatsPlan (slats.ts)                     → validateSlats   → buildSlatsTemplate   → SlatsArtwork3D
```

- All read the pattern through `gridField`. Each `XxxApp.tsx` builds its own `TabbedPanel` (same tab order) and uses `RibAppShell`.
- Contour layers traces levels with `isoContours` (`core/patterns/logo.ts`, the marching squares `logoContours` also uses) on a grid padded below every level, so loops close along the board edge. Outer loops vs cut-outs come from nesting depth. Narrow parts come from a chamfer distance transform (an opening by minFeature/2). Each piece carries `next`: the outlines and cut-outs of the layer-above pieces that sit on it, printed dashed so the stack glues up by eye. `woodPoint`/`isWood` give a point safely inside a piece. Pieces nest by bounding box in 50 mm height bands with `packBlanks`.
- `pieceTemplate.ts` (`boardDrawing`, `circlePts`, `crosshair`) draws a single 1:1 board with notes and a scale bar (pin placement, halftone drilling, slat rail).

`LineModeApp.tsx` wires plan → nest → checks → template (`linesTemplate.ts`) → 3D (`LineArtwork3D.tsx`) → panel (`LinesPanel.tsx`, tabs shared; each `XxxApp.tsx` passes its layout and order fields). `cyclicRank` gives the Tri-grid-style stacking (front set last, the next set first). `linesTestUtil.ts` has `expectBuildable` (half-laps match, assembly order, nothing touches without a joint): use it for any new line mode.

`nestLattice` and `validateLattice` (`latticeValidate.ts`, spacing / ends / saw radius / sheet fit) are shared; each mode adds only its joint checks. `notchedOutline` builds a rib outline with notches from the back and/or front and is general enough for new rib modes.

### Export (`src/export`)

All drawings use one primitive format: `Prim` / `TemplateDrawing` in `template.ts`, with `PrimClass` values `sheet | strip | cut | kerf | reg | mark | label | note`. The same drawing is rendered:
- on screen by `ui/TemplateView.tsx`
- to SVG by `templateToSvg` in `svg.ts`
- to a tiled PDF by `buildTiledPdf` in `pdfTiled.ts`

So the three outputs always match. Drawing builders:
- `template.ts`: strip cutting template
- `gridTemplate.ts`: `sheetTemplate` (generic sheets + blanks + outlines + notes, shared by rib modes) and the grid cutting template
- `src/experiments/triTemplate.ts`: tri-grid cutting template and build notes; also exports `latticeLabels` and `lengthList`, shared with `hexTemplate.ts` (`src/experiments/hexTemplate.ts`: hex cutting template and build notes)
- `alignment.ts`: glue guide
- `mounting.ts`: backplate mounting template

`project.ts` handles save and load. `serializeDesign` writes the design, and `parseDesign` deep-merges defaults so old project files keep loading.

### State and UI

- `state/store.ts`:
  - holds the `Design` and the current `View`
  - provides `update*` actions such as `updateGrid`, `updatePaint` and `updateGridPaint`
  - autosaves to localStorage under `stripart.design`
- `ui/App.tsx`: `App` renders `StripApp` or `GridApp`, or an experiment's app from the `EXPERIMENTS` registry (`src/experiments/index.tsx`, loaded with `React.lazy`), depending on `design.mode`.
- `ui/RibAppShell.tsx`: header, views (3D, template, room) and PDF/SVG export shared by `GridApp` and the experiments (it takes `experimental` to show an "Experiment" badge). Each mode app only computes its plan, nest, issues and template, then passes them in.
- `ui/Model3D.tsx` and `ui/RoomPreview.tsx` are generic hosts. They take `bounds`, `plate` and the artwork as `children`.
- The artwork is either:
  - `ui/Artwork3D.tsx`: strips, built by `stripGeometry.ts`. It also exports `BackplateMesh`.
  - `ui/GridArtwork3D.tsx`: grid ribs. It exports the shared `extrudeOutline`, `placeRib`, `useWoodMaterials` and `pliesFor`.
  - `src/experiments/TriArtwork3D.tsx`: tri-grid and hex ribs (any lattice plan), built from those helpers.
- Panels:
  - `ParamsPanel.tsx`: strips
  - `GridPanel.tsx`: grid
  - `src/experiments/LatticePanel.tsx`: the shared panel for the 60° modes; `TriPanel.tsx` and `HexPanel.tsx` only add their own joint fields
  - `PatternSection.tsx`: the preset/image pattern section shared by the rib modes, plus `HeightmapInput` (also used by Strips)
  - `PaintPanel.tsx`, `BackplatePanel.tsx`
  - `PresetFields.tsx`: shared preset controls, `PRESET_PARAMS` and `PARAM_META`
  - `fields.tsx`: basic inputs
  - `Section.tsx`: `TabbedPanel` (the panel's `<aside>`: one tab per `Section` child, the active tab remembered in localStorage under `stripart.tab`), `Section` (one tab), `Sub` (collapsed "advanced" group) and `Group` (indents options under the checkbox that enables them)
  - Every panel has the same tabs in the same order: Size (with a Cutting heading for sheet stock, kerf, radius and clearances), Shape, Pattern, Finish, Mounts. Put new fields in one of them, and keep `Section`s as direct children of `TabbedPanel`.
- `Checks.tsx`: `ChecksBadge`, the top-bar status badge that opens the issues list (`ChecksList`). Checks are not in the side panel; each app passes its `okText`.
- `FileMenu.tsx` exports `FileMenu` (Save, Open, Demo, Reset) `ModeSwitch` (Strips / Grid, plus the Experiments menu built from `EXPERIMENTS`) and `UnitsSwitch` (mm / in). `PdfPreview.tsx` is the PDF preview dialog.

## Conventions

- **Units.** Everything is in mm internally. `units: 'mm' | 'in'` only changes how values are displayed and formatted.
- **Strip coordinates.** Sheet x runs across the strips and y along them. Templates draw with `Y = L − y`.
- **Grid coordinates.**
  - Piece: x across, y up, z out from the wall (z = 0 is the back).
  - Rib-local: `s` along the rib (left to right for rows, bottom to top for cols) and `z` up from the straight back edge.
  - Horizontal ribs are "rows" with ids H1.., vertical ribs are "cols" with ids V1...
  - Ribs are placed in 3D with `Matrix4.makeBasis`. Keep the determinant at +1, or the faces turn inside out.
- **Grid invariants.** These make gang-cutting possible; don't break them.
  - Every slot bottom sits at the same `slotHeight` above the back.
  - Slot width = thickness + clearance.
  - Every blank in a set has the same height (set max + `BLANK_ALLOWANCE`).
  - The `frontSet` gets slots from the back. The other set gets slots from the front.
- **Grid paint (`GridDesign.paint`).** A separate `Paint` from the strips' (`design.paint`), edited with the shared `PaintPanel` (its `grid` prop swaps in the grid's paint and labels). `core/gridPaint.ts` picks a rib's colour (`ribPaintAt`) and builds the colour schedule; `GridArtwork3D` writes it into vertex colours (extrude group 0 = broad faces, group 1 = cut edges). The extra `bySet` paint mode is grid-only. Unpainted surfaces use `woodRows` / `woodCols`.
- **Rotated grid (`GridDesign.diagonal`).** Same ribs turned ±45° in the same rectangle; handled in `diagonalSpecs` (`core/grid.ts`).
  - Every `GridRib` carries `origin`, `dir` and `centre`; the 3D view places ribs from those, so any rib direction works.
  - Rib lengths vary. Slots are at the same offsets from the piece's centre line (`slot.at - rib.centre`) on every rib of a set, so a set is gang-cut with its blanks stacked on the centre ticks.
  - Ribs are clipped to the rectangle inset by 0.35 × thickness (square ends). Ribs held by fewer than two joints are dropped, so fewer ribs than requested may remain (an info issue says so).
  - Rows are the rising ribs (ids `A1..`) and cols the falling ribs (`B1..`); axis-aligned grids keep `H`/`V`.
- **Shelves (`GridDesign.shelves`).** Rectangles of cells opened up in an axis-aligned grid (`resolveShelves` → `plan.openings`; ignored when turned 45° or when `shelvesOn` is false, which keeps the list but leaves every shelf out of the plan and the checks).
  - A `GridRib` can be a *piece* of a rib line: `id` gets a letter (`H4a`), `line` is the whole line's id, `offset` is where the piece starts on it, and `index` is the line index. Count lines with `plan.xs`/`plan.ys`, not `rows.length`/`cols.length` (paint gradients do).
  - `cutOpenings` cuts pieces flush with the wall rib's outer face, so the last slot runs off the end (`slot.atEnd`, a half-lap tongue); it keeps only joints both ribs still have. Slots stay at whole-rib positions, and `nestGrid` keeps a line's pieces on one full-length blank so the set is still gang-cut.
  - Flat shelves change the depth field (`flattenAround`), not single ribs, so both ribs at every joint stay the same depth.
- **Tri-grid and Hex invariants.** These make one jig cut every rib; don't break them.
  - Every rib's slots sit at `overhang + k·pitch` from its start, and its length is `2·overhang + (n−1)·pitch`.
  - Slot width = √3 × thickness + clearance, because a straight slot has to let a 60° rib through.
  - Tri-grid bands: back set solid 0..band1, middle band1..band2, front band2..front. The front set is chosen, and the next set in A→B→C order is the back set.
  - Hex: lattice points with p and q both even are hexagon centres and carry no rib. Set A has ribs where q is odd, B where p is odd, C where p + q is odd, so exactly two ribs cross at every joint. The more forward layer is slotted from the back (0..slotHeight), the other from the front. The middle set therefore alternates, and its ribs come in two types (`middleTypes`).
  - Joints are lattice points at least `overhang` from every edge. A rib must never reach a lattice point it isn't slotted for (a test checks this).
  - The lattice is centred on a triangle's centroid, so no rib runs through the middle of a centred pattern.
- **Line experiment invariants.** Only two ribs meet at a joint (three near one point shows up as overlapping slots, an error). Every rib end clears every rib it has no joint with (`expectBuildable` checks footprints). Generators centre a cell, not a rib, on the piece where the pattern allows, so no rib runs through the middle of a centred pattern.
- **Core stays pure.** Geometry goes in `src/core` with tests. UI files only call it.
- **Template text** goes through jsPDF Helvetica, which only covers Latin-1. Use ASCII labels (not `⇅`, `→` and so on) in anything that ends up in a PDF.
- Keep comments short and focused on why. Match the existing code style.

## Recipes

- **New design field**
  1. Add the field in `core/types.ts` and its default in `core/defaults.ts`.
  2. Add a deep-merge line in `export/project.ts` `parseDesign` if it's nested, so old saves still load.
  3. Add a store action if needed, then the UI field in the right panel.
  4. Add a test.
- **New pattern preset:** add it to `core/patterns/presets.ts` and the `PresetName` type, then to `PRESET_PARAMS` and `PARAM_META` in `ui/PresetFields.tsx`.
- **New check:** return an `Issue` from `core/validate.ts` (strips) or `core/gridValidate.ts` (grid). It shows up automatically in the Checks dropdown on the top-bar badge.
- **New template element:** push `Prim`s with an existing `PrimClass`. The screen, SVG and PDF renderers need no changes.
- **New experiment:** put it in `src/experiments/` (see `index.tsx` and `IDEAS.md`, which lists pattern ideas and the rules for what is buildable). Register it in `EXPERIMENTS`. Move it out to `core`/`ui` only if it becomes a main design.
- **New mode:** follow Grid or Tri-grid. It needs:
  - its own design sub-object, default and `parseDesign` merge
  - a core plan module and a validate module, with tests
  - a template builder
  - a 3D artwork component rendered inside `Model3D` and `RoomPreview`
  - a panel and an `XxxApp` built on `RibAppShell`, wired into `App` and `ModeSwitch` (in `FileMenu.tsx`)
  - a README section

  Work out the build process first (see the principle above).

## Gotchas

- Don't mutate shared arrays in geometry code. An in-place `reverse()` in `ribOutline` once corrupted slot ordering. Copy first (`[...arr].reverse()`).
- three.js geometries are float32. Compare bounding boxes in tests with loose precision (`toBeCloseTo(x, 3)`), not exact equality.
- Dispose three.js geometries, materials and textures in `useEffect` cleanups. The existing components show the pattern.
- `dist/` is build output and git-ignored.

## Testing

- Tests sit next to the code as `*.test.ts`, mostly in `src/core` and `src/export`, plus a few `src/ui` helpers.
- Typical style: start from `defaultDesign()` or `defaultGrid()`, apply a patch, run the real pipeline, and assert on geometry, issues or template prims.
- For UI changes, run `npm run dev` and look at the 3D, Template and Room views for the affected mode in a browser, with no console errors. Tests can't show you whether a template is actually buildable.

## Current state and open items

- **Experiments** (Tri-grid, Hex, Octagon, Skew grid, Penrose, Free lines, Kagome slider) stay separate on purpose while new patterns are tried. Pattern ideas and notes are in `src/experiments/IDEAS.md`.
- **Tri-grid and Hex gaps:**
  - Slots are straight cuts, so each joint has visible triangular gaps. Bevelled slot walls would be tighter but much harder to cut.
  - Rib ends are square, not mitred to the piece edge.
- **Piece experiment gaps:**
  - Contour layers nest pieces by bounding box: rings waste their middle (the notes say to cut small pieces from it). Layers are located by the printed outline, not dowels: dowels would need blind holes in both faces, which a front-view template can't place.
  - Angled slats: one angle per slat, so the picture only changes across the piece.
  - Pin-art: the pins in the 3D view don't highlight on hover.
- **Line experiment gaps:**
  - Octagon cannot be a true 4.8.8 tiling (its edges don't continue as straight through-ribs). The rosette is the closest buildable layout, and it is quasi-periodic, so most ribs have their own slot table.
  - Penrose and free lines give most ribs their own slot table: practical by tracing the 1:1 template, easier by laser or CNC.
  - No stacking-order editor beyond front set / list order.
- **Grid gaps:**
  - no closed outer frame (the outer ribs stop half a cell past the last crossing; turned grids end in square-cut ribs, so the edge is stepped, not a straight frame)
  - no dog-bone corners for CNC
  - nesting is simple shelf packing
- When you add a user-facing feature, update `README.md` too.
