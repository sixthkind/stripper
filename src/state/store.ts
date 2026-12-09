import { create } from 'zustand';
import { defaultDesign } from '../core/defaults';
import { parseDesign, serializeDesign } from '../export/project';
import type { Design, GridDesign, Paint, HexDesign, LineModeKey, PatternConfig, PieceModeKey, PresetParams, TriDesign } from '../core/types';

export type View = '3d' | 'room' | 'template' | 'split' | 'guide' | 'mounting' | 'outline';

interface State {
  design: Design;
  view: View;
  hoverStrip: number | null;
  selectedKey: string | null;
  setDesign: (d: Design) => void;
  update: (patch: Partial<Design>) => void;
  updateSheet: (patch: Partial<Design['sheet']>) => void;
  updateFinished: (patch: Partial<Design['finished']>) => void;
  updatePattern: (patch: Partial<PatternConfig>) => void;
  updateParams: (patch: Partial<PresetParams>) => void;
  updatePaint: (patch: Partial<Paint>) => void;
  updateGridPaint: (patch: Partial<Paint>) => void;
  updateGrid: (patch: Partial<GridDesign>) => void;
  updateGridPattern: (patch: Partial<PatternConfig>) => void;
  updateGridParams: (patch: Partial<PresetParams>) => void;
  updateTri: (patch: Partial<TriDesign>) => void;
  updateTriPattern: (patch: Partial<PatternConfig>) => void;
  updateTriParams: (patch: Partial<PresetParams>) => void;
  updateHex: (patch: Partial<HexDesign>) => void;
  updateHexPattern: (patch: Partial<PatternConfig>) => void;
  updateHexParams: (patch: Partial<PresetParams>) => void;
  /** The line experiments (octagon, skew, Penrose, free lines, kagome slider), by design key. */
  updateLineMode: <K extends LineModeKey>(key: K, patch: Partial<Design[K]>) => void;
  updateLineModePattern: (key: LineModeKey, patch: Partial<PatternConfig>) => void;
  updateLineModeParams: (key: LineModeKey, patch: Partial<PresetParams>) => void;
  /** The piece experiments (contour layers, pin-art, halftone, slats), by design key. */
  updatePiece: <K extends PieceModeKey>(key: K, patch: Partial<Design[K]>) => void;
  updatePiecePattern: (key: PieceModeKey, patch: Partial<PatternConfig>) => void;
  updatePieceParams: (key: PieceModeKey, patch: Partial<PresetParams>) => void;
  setView: (v: View) => void;
  setHoverStrip: (i: number | null) => void;
  setSelectedKey: (id: string | null) => void;
  reset: () => void;
}

const STORAGE_KEY = 'stripart.design';

function loadSaved(): Design {
  try {
    const s = localStorage.getItem(STORAGE_KEY);
    if (s) return parseDesign(s);
  } catch {
    /* storage unavailable or corrupt: fall back to defaults */
  }
  return defaultDesign();
}

export const useStore = create<State>((set) => ({
  design: loadSaved(),
  view: '3d',
  hoverStrip: null,
  selectedKey: null,
  setDesign: (design) => set({ design }),
  update: (patch) => set((s) => ({ design: { ...s.design, ...patch } })),
  updateSheet: (patch) => set((s) => ({ design: { ...s.design, sheet: { ...s.design.sheet, ...patch } } })),
  updateFinished: (patch) =>
    set((s) => ({ design: { ...s.design, finished: { ...s.design.finished, ...patch } } })),
  updatePattern: (patch) =>
    set((s) => ({ design: { ...s.design, pattern: { ...s.design.pattern, ...patch } } })),
  updateParams: (patch) =>
    set((s) => ({
      design: {
        ...s.design,
        pattern: { ...s.design.pattern, params: { ...s.design.pattern.params, ...patch } },
      },
    })),
  updatePaint: (patch) => set((s) => ({ design: { ...s.design, paint: { ...s.design.paint, ...patch } } })),
  updateGridPaint: (patch) => set((s) => ({ design: { ...s.design, grid: { ...s.design.grid, paint: { ...s.design.grid.paint, ...patch } } } })),
  updateGrid: (patch) => set((s) => ({ design: { ...s.design, grid: { ...s.design.grid, ...patch } } })),
  updateGridPattern: (patch) =>
    set((s) => ({ design: { ...s.design, grid: { ...s.design.grid, pattern: { ...s.design.grid.pattern, ...patch } } } })),
  updateGridParams: (patch) =>
    set((s) => {
      const g = s.design.grid;
      return { design: { ...s.design, grid: { ...g, pattern: { ...g.pattern, params: { ...g.pattern.params, ...patch } } } } };
    }),
  updateTri: (patch) => set((s) => ({ design: { ...s.design, tri: { ...s.design.tri, ...patch } } })),
  updateTriPattern: (patch) =>
    set((s) => ({ design: { ...s.design, tri: { ...s.design.tri, pattern: { ...s.design.tri.pattern, ...patch } } } })),
  updateTriParams: (patch) =>
    set((s) => {
      const g = s.design.tri;
      return { design: { ...s.design, tri: { ...g, pattern: { ...g.pattern, params: { ...g.pattern.params, ...patch } } } } };
    }),
  updateHex: (patch) => set((s) => ({ design: { ...s.design, hex: { ...s.design.hex, ...patch } } })),
  updateHexPattern: (patch) =>
    set((s) => ({ design: { ...s.design, hex: { ...s.design.hex, pattern: { ...s.design.hex.pattern, ...patch } } } })),
  updateHexParams: (patch) =>
    set((s) => {
      const g = s.design.hex;
      return { design: { ...s.design, hex: { ...g, pattern: { ...g.pattern, params: { ...g.pattern.params, ...patch } } } } };
    }),
  updateLineMode: (key, patch) => set((s) => ({ design: { ...s.design, [key]: { ...s.design[key], ...patch } } })),
  updateLineModePattern: (key, patch) =>
    set((s) => ({ design: { ...s.design, [key]: { ...s.design[key], pattern: { ...s.design[key].pattern, ...patch } } } })),
  updateLineModeParams: (key, patch) =>
    set((s) => {
      const g = s.design[key];
      return { design: { ...s.design, [key]: { ...g, pattern: { ...g.pattern, params: { ...g.pattern.params, ...patch } } } } };
    }),
  updatePiece: (key, patch) => set((s) => ({ design: { ...s.design, [key]: { ...s.design[key], ...patch } } })),
  updatePiecePattern: (key, patch) =>
    set((s) => ({ design: { ...s.design, [key]: { ...s.design[key], pattern: { ...s.design[key].pattern, ...patch } } } })),
  updatePieceParams: (key, patch) =>
    set((s) => {
      const g = s.design[key];
      return { design: { ...s.design, [key]: { ...g, pattern: { ...g.pattern, params: { ...g.pattern.params, ...patch } } } } };
    }),
  setView: (view) => set({ view }),
  setHoverStrip: (hoverStrip) => set({ hoverStrip }),
  setSelectedKey: (selectedKey) => set({ selectedKey }),
  reset: () => set({ design: defaultDesign(), selectedKey: null }),
}));

// Autosave (debounced). Storage is a convenience only; failures are ignored.
let timer: ReturnType<typeof setTimeout> | undefined;
useStore.subscribe((s, prev) => {
  if (s.design === prev.design) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, serializeDesign(s.design));
    } catch {
      /* ignore */
    }
  }, 400);
});
