/* Enhance cost (GDD §7.2, 2026-12-11): gold and forge stones grow with the target enhance level, the piece's level and
   its quality; every coefficient comes from common.xlsx › config. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent } from './helpers';
import { enhanceCost } from '../../src/core/forge/forge';
import { cfg, G } from '../../src/core/data/content';

beforeAll(loadTestContent);
const byLevel = () => {
  const eq = Object.values(G().common.equipment).filter(e => !e.effectId);
  return { lo: eq.reduce((a, e) => e.level < a.level ? e : a), hi: eq.reduce((a, e) => e.level > a.level ? e : a) };
};
const cost = (base: string, quality: string, enhance = 0) => enhanceCost({ base, quality: quality as never, enhance });

describe('enhance cost', () => {
  it('follows the formula from the table', () => {
    const { hi } = byLevel(), c = cfg(), t = 4, lv = hi.level - 1;
    const r = cost(hi.id, 'blue', t - 1);
    expect(r.gold).toBe(Math.round(c.enhanceGold * t * (1 + c.enhanceGoldPerLevel * lv) * c.enhanceQualityMul.blue));
    expect(r.stones).toBe(Math.ceil(t / c.enhanceStoneEvery * (1 + c.enhanceStonePerLevel * lv) * c.enhanceStoneQualityMul.blue - 1e-9));
  });
  it('a Lv 1 white piece costs what it always did', () => {
    const lv1 = Object.values(G().common.equipment).find(e => e.level === 1)!, c = cfg();
    for (const e of [0, 2, 5]) expect(cost(lv1.id, 'white', e)).toEqual({ gold: c.enhanceGold * (e + 1), stones: Math.ceil((e + 1) / c.enhanceStoneEvery) });
  });
  it('costs more on a higher-level piece', () => {
    const { lo, hi } = byLevel();
    expect(lo.level).toBeLessThan(hi.level);
    expect(cost(hi.id, 'white', 8).gold).toBeGreaterThan(cost(lo.id, 'white', 8).gold);
    expect(cost(hi.id, 'white', 8).stones).toBeGreaterThan(cost(lo.id, 'white', 8).stones);
  });
  it('costs more gold for each better quality, and never fewer stones', () => {
    const { hi } = byLevel(), order = ['white', 'green', 'blue', 'purple', 'orange', 'red'];
    for (let i = 1; i < order.length; i++) {
      expect(cost(hi.id, order[i], 5).gold).toBeGreaterThan(cost(hi.id, order[i - 1], 5).gold);
      expect(cost(hi.id, order[i], 5).stones).toBeGreaterThanOrEqual(cost(hi.id, order[i - 1], 5).stones);
    }
    expect(cost(hi.id, 'red', 5).stones).toBeGreaterThan(cost(hi.id, 'white', 5).stones);
  });
});
