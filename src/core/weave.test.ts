import { describe, expect, it } from 'vitest';
import { defaultDesign } from './defaults';
import { buildCutPlan } from './cuts';
import { assemble } from './assembly';
import { applyWeave, blockBounds, isFlipped } from './weave';
import { parseDesign } from '../export/project';
import { buildTemplate } from '../export/template';
import type { Alignment, Design, Weave } from './types';

function design(weave: Partial<Weave> = {}, patch: Partial<Design> = {}): Design {
  const d = { ...defaultDesign(), straightEdges: true, amplitude: 15, ...patch };
  d.weave = { ...d.weave, enabled: true, ...weave };
  return d;
}

function build(d: Design, alignment: Alignment = d.alignment) {
  const plan = buildCutPlan(d);
  const base = assemble(plan, alignment);
  return { plan, base, woven: applyWeave(base, d.weave, alignment) };
}

describe('basketweave', () => {
  it('does nothing when disabled', () => {
    const d = design({ enabled: false });
    const { base, woven } = build(d);
    expect(woven).toBe(base);
  });

  it('splits each strip into contiguous blocks covering every sample', () => {
    const d = design({ blocks: 5 });
    const { woven } = build(d, 'back');
    const M = woven.ys.length;
    for (const s of woven.strips) {
      expect(s.blocks).toHaveLength(5);
      expect(s.blocks![0].j0).toBe(0);
      expect(s.blocks![4].j1).toBe(M - 1);
      for (let b = 1; b < 5; b++) expect(s.blocks![b].j0).toBe(s.blocks![b - 1].j1);
      for (const blk of s.blocks!) expect(blk.zFront).toHaveLength(blk.j1 - blk.j0 + 1);
    }
  });

  it('end flip mirrors flipped blocks and leaves the others alone', () => {
    const d = design({ blocks: 4, flip: 'end' });
    const { base, woven } = build(d, 'back');
    woven.strips.forEach((s, i) => {
      for (const blk of s.blocks!) {
        const orig = base.strips[i].zFront.slice(blk.j0, blk.j1 + 1);
        expect(blk.zFront).toEqual(blk.flipped ? orig.reverse() : orig);
        expect(blk.zBack.every((z) => z === 0)).toBe(true);
      }
    });
  });

  it('flip patterns follow their rules', () => {
    expect(isFlipped(0, 0, 'checker')).toBe(false);
    expect(isFlipped(1, 0, 'checker')).toBe(true);
    expect(isFlipped(0, 1, 'checker')).toBe(true);
    expect(isFlipped(3, 1, 'rows')).toBe(true);
    expect(isFlipped(3, 2, 'rows')).toBe(false);
    expect(isFlipped(3, 0, 'columns')).toBe(true);
    expect(isFlipped(2, 5, 'columns')).toBe(false);
  });

  it('face flip with follow-cut alignment inverts the relief about the block mid-plane', () => {
    const d = design({ blocks: 3, flip: 'face' }, { alignment: 'sheet' });
    const { base, woven } = build(d, 'sheet');
    woven.strips.forEach((s, i) => {
      for (const blk of s.blocks!) {
        const f = base.strips[i].zFront.slice(blk.j0, blk.j1 + 1);
        const bk = base.strips[i].zBack.slice(blk.j0, blk.j1 + 1);
        if (!blk.flipped) {
          expect(blk.zFront).toEqual(f);
          continue;
        }
        const c = f.reduce((a, z, k) => a + (z + bk[k]) / 2, 0) / f.length;
        blk.zFront.forEach((z, k) => expect(z).toBeCloseTo(2 * c - bk[k], 9));
        blk.zBack.forEach((z, k) => expect(z).toBeCloseTo(2 * c - f[k], 9));
      }
    });
  });

  it('face flip with flat-back alignment keeps the depth unchanged', () => {
    const d = design({ flip: 'face' }, { alignment: 'back' });
    const { base, woven } = build(d, 'back');
    woven.strips.forEach((s, i) => expect(s.zFront).toEqual(base.strips[i].zFront));
  });

  it('bounds contain every block', () => {
    const d = design({ blocks: 6, flip: 'both' }, { alignment: 'sheet' });
    const { woven } = build(d, 'sheet');
    for (const s of woven.strips) {
      for (const blk of s.blocks!) {
        for (const z of [...blk.zFront, ...blk.zBack]) {
          expect(z).toBeGreaterThanOrEqual(woven.bounds.min[2] - 1e-9);
          expect(z).toBeLessThanOrEqual(woven.bounds.max[2] + 1e-9);
        }
      }
    }
  });

  it('block bounds snap to samples', () => {
    expect(blockBounds(161, 4)).toEqual([0, 40, 80, 120, 160]);
  });

  it('old projects without weave load with the defaults', () => {
    const old = { ...defaultDesign() } as Partial<Design>;
    delete old.weave;
    const d = parseDesign(JSON.stringify({ app: 'stripart', version: 1, design: old }));
    expect(d.weave).toEqual(defaultDesign().weave);
  });

  it('template draws one straight crosscut per block boundary', () => {
    const cuts = (d: Design) => buildTemplate(d, buildCutPlan(d), { fills: false, kerfLines: false }).prims.filter(
      (p) => p.k === 'poly' && p.cls === 'cut' && p.pts.length === 2,
    ).length;
    expect(cuts(design({ enabled: false }))).toBe(0);
    expect(cuts(design({ blocks: 5 }))).toBe(4);
  });
});
