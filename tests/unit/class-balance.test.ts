/* 职业平衡 pass (GDD §5, 2026-12-04): the table numbers, shields that never stack, and PK copies that keep every
   school's touch (combo, crit, shield, the 降攻 chance). Source patch: tools/content/patch-class-balance.mjs. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent } from './helpers';
import { G, cfg } from '../../src/core/data/content';

beforeAll(loadTestContent);
const EQ = (id: string) => G().common.equipment[id];


describe('the tables', () => {
  it("the sword weapon budget is the hammer's, the bow one the sword's old share, and every sword and bow follows it", () => {
    const b = cfg().equipBudget;
    expect([b['weapon:sword'].atk, b['weapon:hammer'].atk, b['weapon:bow'].atk]).toEqual([0.5, 0.5, 0.44]);
    expect(EQ('legend_houyi_sun').stats.patk).toBe(51); // round(0.44 × the hero's Lv24 attack 115.2)
  });
  it('a 魔力 point gives 魔力 +2 and 魔法攻击 +2 (2026-12-12 体系平衡); an 攻击 point 物理攻击 +2', () => {
    expect(cfg().heroPointStats).toMatchObject({ mp: { mp: 2, matk: 2 }, atk: { patk: 2 } });
  });
});



