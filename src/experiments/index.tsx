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
];
