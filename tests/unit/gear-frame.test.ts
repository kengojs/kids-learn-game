/* Spliced equipment frames (GDD §7.6): which kit each quality uses, how big the pieces are drawn so two corners fit
   and pixels stay square, where the studs go, and that every kit's pieces are exported. Set quality ≈ orange power. */
import { describe, it, expect, beforeAll } from 'vitest';
import { existsSync } from 'node:fs';
import { loadTestContent } from './helpers';
import { G } from '../../src/core/data/content';
import { gearTier, frameScale, studSpots } from '../../src/ui/gearlayout';
import { GEAR_ART } from '../../src/ui/gear-art';

beforeAll(loadTestContent);

describe('gear frames', () => {
  it('gives set, orange and red their own kit, the rest the tinted plain one', () => {
    expect(['white', 'green', 'blue', 'purple'].map(gearTier)).toEqual(['plain', 'plain', 'plain', 'plain']);
    expect(['set', 'orange', 'red'].map(gearTier)).toEqual(['set', 'orange', 'red']);
  });
  it('draws the pieces at whole canvas pixels and shrinks them until two corners fit', () => {
    expect(frameScale(29, 560, 600, 2, 2)).toBe(2);
    expect(frameScale(29, 104, 104, 1, 2)).toBe(1);
    const s = frameScale(29, 76, 520, 1, 2);
    expect(2 * 29 * s).toBeLessThanOrEqual(76 * 0.8);
    expect((s * 2) % 1).toBe(0);
    expect(frameScale(29, 20, 20, 2, 1)).toBe(1); // never below one canvas pixel
  });
  it('puts studs on the side and bottom edges, more on wide frames', () => {
    expect(studSpots(100, 100, 10)).toEqual([{ x: -45, y: 0 }, { x: 45, y: 0 }, { x: 0, y: 45 }]);
    expect(studSpots(560, 600, 20)).toHaveLength(7);
  });
  it('has every kit exported: corner, edge, crest and stud', () => {
    for (const t of ['plain', 'set', 'orange', 'red']) {
      const a = GEAR_ART[t];
      expect(a, t).toBeTruthy();
      expect(a.T, t).toBeLessThan(a.C);
      for (const p of ['corner', 'edge', 'crest', 'stud']) expect(existsSync(`public/assets/gear/${t}_${p}.png`), `${t}_${p}`).toBe(true);
    }
  });
  it('makes set pieces about as strong as orange gear', () => {
    const q = (id: string) => G().common.qualities.find(x => x.id === id)!.statMul;
    expect(q('set')).toBe(2.75); // between purple 2.5 and orange 3 (2026-12-11)
    expect(q('set')).toBeGreaterThan(q('purple'));
    expect(q('set')).toBeLessThanOrEqual(q('orange'));
  });
});
