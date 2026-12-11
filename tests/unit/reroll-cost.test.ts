/* Reroll cost (GDD §7.3, 2026-12-11): gold and reroll stones double per locked affix and grow with the piece's level
   and quality; every coefficient comes from common.xlsx › config. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent } from './helpers';
import { rerollCost } from '../../src/core/forge/forge';
import { cfg, G } from '../../src/core/data/content';

beforeAll(loadTestContent);
const byLevel = () => {
  const eq = Object.values(G().common.equipment).filter(e => !e.effectId && !e.pvp);
  return { lo: eq.reduce((a, e) => e.level < a.level ? e : a), hi: eq.reduce((a, e) => e.level > a.level ? e : a) };
};
const affixes = (n: number, locked: number) => Array.from({ length: n }, (_, i) => ({ attr: `a${i}`, value: 1, locked: i < locked }));
const cost = (base: string, quality: string, locked = 0) => rerollCost({ base, quality: quality as never, affixes: affixes(3, locked) as never });

describe('reroll cost', () => {
  it('follows the formula from the table', () => {
    const { hi } = byLevel(), c = cfg(), lv = hi.level - 1, mul = 2;
    const r = cost(hi.id, 'purple', 1);
    expect(r.gold).toBe(Math.round(c.rerollGold * mul * (1 + c.rerollGoldPerLevel * lv) * c.rerollQualityMul.purple));
    expect(r.stones).toBe(Math.ceil(mul * (1 + c.rerollStonePerLevel * lv) * c.rerollStoneQualityMul.purple - 1e-9));
  });
  it('a Lv 1 green piece costs what it always did', () => {
    const lv1 = Object.values(G().common.equipment).find(e => e.level === 1)!, c = cfg();
    for (const k of [0, 1, 2]) expect(cost(lv1.id, 'green', k)).toEqual({ gold: c.rerollGold * 2 ** k, stones: 2 ** k });
  });
  it('costs more on a higher-level piece', () => {
    const { lo, hi } = byLevel();
    expect(cost(hi.id, 'green').gold).toBeGreaterThan(cost(lo.id, 'green').gold);
    expect(cost(hi.id, 'green').stones).toBeGreaterThan(cost(lo.id, 'green').stones);
  });
  it('costs more gold for a better quality, never fewer stones; each lock doubles it', () => {
    const { hi } = byLevel(), order = ['green', 'blue', 'purple', 'orange', 'red'];
    for (let i = 1; i < order.length; i++) {
      expect(cost(hi.id, order[i]).gold).toBeGreaterThan(cost(hi.id, order[i - 1]).gold);
      expect(cost(hi.id, order[i]).stones).toBeGreaterThanOrEqual(cost(hi.id, order[i - 1]).stones);
    }
    expect(cost(hi.id, 'red').stones).toBeGreaterThan(cost(hi.id, 'green').stones);
    expect(cost(hi.id, 'blue', 1).gold).toBe(Math.round(cost(hi.id, 'blue', 0).gold * 2));
  });
});
