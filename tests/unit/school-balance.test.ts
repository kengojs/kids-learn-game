/* 体系平衡（GDD §5.9 / §6.1，2026-12-12，tools/content/patch-school-balance.mjs）：魔力点 魔力 +2 / 魔法攻击 +2，法师二级 1.6，
   风系暴击加倍，首领抗控（眩晕几率、灼烧、降攻都 × 0.5，config bossControl）。 */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { G, cfg } from '../../src/core/data/content';
import { makeRng } from '../../src/core/rng';
import { createBattle, beginRound, runRound, heroOf, living, bossControl, type Unit } from '../../src/core/battle/battle';

beforeAll(loadTestContent);
const SK = (id: string) => G().common.skills[id];

describe('the tables', () => {
  it('a 魔力 point gives as much spell attack as an 攻击 point gives physical attack', () => {
    expect(cfg().heroPointStats?.mp).toEqual({ mp: 2, matk: 2 });
    expect(cfg().heroPointStats?.atk).toEqual({ patk: 2 });
  });
  it('mage tier 2 hits everyone at 1.6; wind skills crit 0.5 / 0.4 / 0.7 / 0.6 more', () => {
    for (const el of ['fire', 'water', 'wind', 'earth', 'thunder']) expect(SK(`m_${el}2`).power).toBe(1.6);
    expect([1, 2, 3, 4].map(t => SK(`m_wind${t}`).effects.find(e => e.kind === 'crit')?.value)).toEqual([0.5, 0.4, 0.7, 0.6]);
  });
  it('bosses resist control: stun chance, burn and 降攻 × 0.5', () => {
    expect(bossControl()).toEqual({ stunChance: 0.5, burnMul: 0.5, atkDownMul: 0.5 });
  });
});

/** casts `skill` at the first enemy of `battleId` until its effect lands; returns that enemy */
function castUntil(battleId: string, skill: string, landed: (t: Unit) => boolean) {
  for (let seed = 1; seed < 200; seed++) {
    const s = freshSave(); s.adventure.level = 30; s.skills.schools = ['fire', 'water']; s.skills.owned[skill] = 1; s.skills.loadout = [skill];
    s.pets = []; s.activePet = null;
    const rng = makeRng(seed), b = createBattle(s, battleId, rng), h = heroOf(b);
    h.hp = h.maxHp = 1e7;
    beginRound(b, rng);
    const t = living(b)[0];
    t.hp = t.maxHp = 1e7;
    runRound(b, { [h.key]: { kind: 'skill', skill, target: t.key } }, { me: true }, rng);
    if (landed(t)) return t;
  }
  throw new Error('never landed');
}

describe('首领抗控 in battle', () => {
  it('a fire skill burns a boss for half its share, a plain monster for all of it', () => {
    expect(castUntil('a_boss', 'm_fire1', t => t.burnTurns > 0).burn).toBeCloseTo(0.03);
    expect(castUntil('a_b4', 'm_fire1', t => t.burnTurns > 0).burn).toBeCloseTo(0.06);
  });
  it('a water skill weakens a boss by half as much, a plain monster fully', () => {
    expect(castUntil('a_boss', 'm_water1', t => t.atkDownTurns > 0).atkDown).toBeCloseTo(0.1);
    expect(castUntil('a_b4', 'm_water1', t => t.atkDownTurns > 0).atkDown).toBeCloseTo(0.2);
  });
});
