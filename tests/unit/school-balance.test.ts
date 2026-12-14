/* 体系平衡（GDD §5.9 / §6.1，2026-12-12，tools/content/patch-school-balance.mjs）：魔力点 魔力 +2 / 魔法攻击 +2，法师二级 1.6，
   风系暴击加倍，首领抗控（眩晕几率、灼烧、降攻都 × 0.5，config bossControl）。 */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent } from './helpers';
import { cfg } from '../../src/core/data/content';
import { bossControl } from '../../src/core/battle/battle';

beforeAll(loadTestContent);

describe('the tables', () => {
  it('a 魔力 point gives as much spell attack as an 攻击 point gives physical attack', () => {
    expect(cfg().heroPointStats?.mp).toEqual({ mp: 2, matk: 2 });
    expect(cfg().heroPointStats?.atk).toEqual({ patk: 2 });
  });
  it('bosses resist control: stun chance, burn and 降攻 × 0.5', () => {
    expect(bossControl()).toEqual({ stunChance: 0.5, burnMul: 0.5, atkDownMul: 0.5 });
  });
});


