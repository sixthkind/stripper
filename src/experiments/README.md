# Experiments

A sandbox for patterns that work but are not main designs (Tri-grid, Hex, the line experiments: Octagon, Skew grid, Penrose, Free lines, Kagome slider, and the piece experiments: Contour layers, Pin-art, Halftone panel, Angled slats). The main designs are Strips and Grid.

- Main-design code must not import from this folder. Only the `EXPERIMENTS` registry in `index.tsx` is used by `ui/App.tsx` and `ui/FileMenu.tsx`.
- Their design types, defaults, project merge and store actions live in `core/`, `export/project.ts` and `state/store.ts` so saved projects keep loading.
- `lattice.ts` and `latticeValidate.ts` (the 60° lattice modes) and `lines*.ts` (the general line engine) are used only by the experiments.
- Pattern ideas, buildability rules and how to add an experiment: `IDEAS.md`. Overall project notes: `../../AGENTS.md`.
