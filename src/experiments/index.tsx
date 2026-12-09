import { lazy, type ComponentType } from 'react';
import type { DesignMode } from '../core/types';

/**
 * Experimental design modes. They are fully working, but kept apart from the main designs
 * (Strips and Grid): their code lives in this folder, they are loaded on demand, and the
 * top bar lists them under "Experiments". To add one: add its design sub-object (types,
 * defaults, `parseDesign`, store actions), build its App here, and register it below.
 */
export interface Experiment {
  mode: DesignMode;
  label: string;
  App: ComponentType;
}

export const EXPERIMENTS: Experiment[] = [
  { mode: 'tri', label: 'Tri-grid', App: lazy(() => import('./TriApp').then((m) => ({ default: m.TriApp }))) },
  { mode: 'hex', label: 'Hex', App: lazy(() => import('./HexApp').then((m) => ({ default: m.HexApp }))) },
  { mode: 'oct', label: 'Octagon', App: lazy(() => import('./OctApp').then((m) => ({ default: m.OctApp }))) },
  { mode: 'skew', label: 'Skew grid', App: lazy(() => import('./SkewApp').then((m) => ({ default: m.SkewApp }))) },
  { mode: 'penrose', label: 'Penrose', App: lazy(() => import('./PenroseApp').then((m) => ({ default: m.PenroseApp }))) },
  { mode: 'lines', label: 'Free lines', App: lazy(() => import('./FreeApp').then((m) => ({ default: m.FreeApp }))) },
  { mode: 'kagome', label: 'Kagome slider', App: lazy(() => import('./KagomeApp').then((m) => ({ default: m.KagomeApp }))) },
  { mode: 'contour', label: 'Contour layers', App: lazy(() => import('./ContourApp').then((m) => ({ default: m.ContourApp }))) },
  { mode: 'pins', label: 'Pin-art', App: lazy(() => import('./PinsApp').then((m) => ({ default: m.PinsApp }))) },
  { mode: 'halftone', label: 'Halftone panel', App: lazy(() => import('./HalftoneApp').then((m) => ({ default: m.HalftoneApp }))) },
  { mode: 'slats', label: 'Angled slats', App: lazy(() => import('./SlatsApp').then((m) => ({ default: m.SlatsApp }))) },
];
