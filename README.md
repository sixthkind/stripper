# Strip Art Studio

A browser tool for designing plywood **strip-art** projects: cut a sheet of
plywood into sequential wavy strips, rotate each strip 90°, and glue them
face-to-face so they all sit on one wavy plane. The app previews the assembled
piece and prints a true 1:1 cutting template for the flat sheet.

Everything runs client-side — no backend, no account, no data leaves the browser.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
```

Other scripts:

```bash
npm test           # geometry / dimension unit tests
npm run build      # typecheck + production build into dist/
npm run preview    # serve the production build
```

## The geometry

```
 Flat sheet (template)                    Assembled piece (side view, across depth)
 y ↑  ~~~~~~~~~~~~~~  C_N                  z ↑  ~~~~~~ wavy top edge (same for every strip)
    │ ~~~~~~~~~~~~~~  C_2                     │  ▤ ▤ ▤ ▤ ▤ ▤ ▤   ← N strips, all level
    │ ~~~~~~~~~~~~~~  C_1                     │  ~~~~~~ wavy bottom edge
    │ ~~~~~~~~~~~~~~  C_0                     └──────────────────→ y (depth = N·T)
    └────────────────────→ x (W_s)
    thickness T into page
```

There are `N` strips and `N+1` **sequential** cut lines:

```
C_j(x) = y0 + j·A + w·g(x)        j = 0 … N
```

- `A` — **amplitude**: a length that is exactly the vertical step between
  successive cut curves, and also the height of one standing strip.
- `w` — **wave depth**: half the peak-to-peak of the generating curve `g(x) ∈ [-1, 1]`.
- Because `C_(j+1) − C_j = A` everywhere, strip *i*'s top cut **is** strip
  *i+1*'s bottom cut, so the strips nest exactly on the sheet.

Each strip is rotated 90° about its long axis: sheet height becomes assembled
height and plywood thickness `T` becomes assembled depth. Crucially, each
strip is then **translated back down by its own index** so they are all at the
same height. Strip `i` on the sheet spans `[y0 + i·A + w·g, y0 + (i+1)·A +
w·g]`; after translation every strip spans the identical band `[w + w·g,
w + A + w·g]`. The top and bottom of the finished piece are therefore one
wavy plane repeated across the depth — the same curve appears on the front
and back.

### Two different heights

The height of the cut band **on the sheet** and the height of the **assembled
piece** are not the same thing:

```
H_cut = N·A + 2w          vertical extent of the cut lines on the plywood
H_f   = A + 2w            height of the assembled piece (ONE strip + wave)
D_f   = N·T               depth (sheet height folds into depth)
W_f   = W_s               width unchanged
```

Wave depth is entered as a fraction `r` of the *cut band*, so `w = r·H_cut`
and `H_cut = N·A / (1 − 2r)`. Defining it this way keeps the flat template
unchanged regardless of the assembly, and makes the sheet-first /
finished-first conversion exactly reversible.

### Dimension modes

| | inputs | derived |
|---|---|---|
| **From plywood sheet** | `W_s, H_s, T, A, w` | `N = floor(H_s(1−2r)/A)`, `H_cut = N·A/(1−2r)`, `D_f = N·T`, `H_f = A + 2w`, waste `= H_s − H_cut` |
| **From finished size** | `W_f, D_f, H_f, T, w` | `N = round(D_f/T)`, `A = H_f(1−2r)/(1 + 2r(N−1))`, `H_cut = N·A/(1−2r)`, minimum sheet `W_f × H_cut` |

`T` is always required. Depth is quantised to whole strips (`D_f = N·T`), so
the app reports the actually achievable depth. In finished mode you can **pin
amplitude** to keep it as an input; finished height then becomes a readout.

**Worked example.** A 24 × 18 in sheet, ½ in plywood, 1 in amplitude and
1.75 in wave depth gives 14 strips:

```
finished: 24 in wide × 4.5 in tall × 7 in deep
sheet:    24 × 18 in (the 18 in of height becomes 7 in of depth)
```

To make the piece taller, increase **amplitude** or **wave depth** — not the
sheet height. A bigger sheet means more strips and therefore more depth.

## Controls

- **View** — 3D model / template / side-by-side split, plus template zoom
  (`Fit`, ½×, 1×, 2×, 4×).
- **Dimensions** — mode toggle, mm/inch units, sheet or finished dimensions,
  plywood thickness.
- **Amplitude & wave** — amplitude as a dimensioned length, wave depth as a
  slider. Small amplitude → more strips → a deeper finished piece.
- **Pattern** — sine, triangle, harmonic and complex presets; frequency,
  phase, harmonic count/mix and curve sample count.
- **3D display** — exploded-view gap, cut-edge outlines, alternating wood
  tones, bounding box.
- **Template** — kerf width, dashed kerf allowance, strip numbers, dimension
  lines and title block.

The **Results** panel and status bar show strip count, cut-line count,
finished size, required sheet, cut band, waste, strip width after kerf,
wavelength, and any validation errors or warnings.

## Exporting the template

- **Download 1:1 SVG** — a self-contained SVG whose user units are
  millimetres (`width`/`height` in `mm`), so the sheet outline prints at its
  exact physical size. A scale bar is included to verify.
- **Print / Save as PDF** — uses `@page` sized to the sheet for a single-page
  1:1 PDF. Print at **100% / actual size** (disable "fit to page").
- **Tile across standard pages** — splits the drawing across US Letter or A4
  pages using shifted SVG viewBoxes; each tile stays exactly 1:1. Match the
  cut lines at the tile edges when assembling the pages.

Red lines are the cuts; hatched bands at the top and bottom are waste to trim
off; numbers give the glue order.

## Physical notes

- Cut lines are **vertical translations** of one curve, so strips have constant
  *vertical* width `A`. Their true width measured perpendicular to the cut
  shrinks where the wave is steep (`A·cos θ`). The app warns when the
  wavelength is too short relative to the amplitude.
- The saw kerf reduces each strip to `A − kerf`. The template can show a
  dashed kerf allowance; the 3D preview uses the nominal step.
- Amplitude is clamped to at least `kerf + 3 mm` so a cuttable strip remains.
- When the strips are packed, adjacent strips share a full face. Those
  coincident internal faces are omitted from the mesh to avoid z-fighting;
  they reappear as soon as the exploded view creates a real gap.

## Layout

```
src/core/       pure, DOM-free math: curve, cuts, dimensions, assembly, SVG template
src/render/     three.js scene, assembled mesh, template view
src/ui/         control panel
src/print/      hidden print layout (single page or tiled)
src/App.tsx     state wiring
```

`src/core/core.test.ts` covers curve normalisation, both dimension solvers,
their round trip, validation, sequential cut spacing, the shared aligned
height band, mesh data and SVG output.
