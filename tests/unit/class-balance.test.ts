/* 职业平衡 pass (GDD §5, 2026-12-04): the table numbers, shields that never stack, and PK copies that keep every
   school's touch (combo, crit, shield, the 降攻 chance). Source patch: tools/content/patch-class-balance.mjs. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { G, cfg } from '../../src/core/data/content';
import { makeRng } from '../../src/core/rng';
import { createBattle, beginRound, runRound, heroOf, living } from '../../src/core/battle/battle';
import { pkBattle, pkFighter } from '../../src/core/battle/pk';
import type { SaveData } from '../../src/core/progress/save';

beforeAll(loadTestContent);
const SK = (id: string) => G().common.skills[id];
const EQ = (id: string) => G().common.equipment[id];

function mage(skill: string, level = 30): SaveData {
  const s = freshSave();
  s.adventure.level = level; s.skills.schools = ['fire', 'water', 'wind', 'earth', 'thunder']; s.skills.owned[skill] = 1; s.skills.loadout = [skill];
  s.pets = []; s.activePet = null;
  return s;
}

describe('the tables', () => {
  it('every bow skill has +20% crit; the sword set weapons hit like the hammer ones, the bow ones like the old sword', () => {
    for (const t of [1, 2, 3, 4]) expect(SK(`w_bow${t}`).effects.find(e => e.kind === 'crit')?.value).toBe(0.2);
    for (const n of ['01', '04', '07']) {
      expect(EQ(`set_${n}_sword_weapon`).stats.patk).toBe(EQ(`set_${n}_hammer_weapon`).stats.patk);
      expect(EQ(`set_${n}_bow_weapon`).stats.patk).toBeLessThan(EQ(`set_${n}_sword_weapon`).stats.patk);
    }
  });
  it("the sword weapon budget is the hammer's, the bow one the sword's old share, and every sword and bow follows it", () => {
    const b = cfg().equipBudget;
    expect([b['weapon:sword'].atk, b['weapon:hammer'].atk, b['weapon:bow'].atk]).toEqual([0.5, 0.5, 0.44]);
    expect(EQ('legend_houyi_sun').stats.patk).toBe(51); // round(0.44 × the hero's Lv24 attack 115.2)
  });
  it('a 魔力 point gives 魔力 +2 and 魔法攻击 +2 (2026-12-12 体系平衡); an 攻击 point 物理攻击 +2', () => {
    expect(cfg().heroPointStats).toMatchObject({ mp: { mp: 2, matk: 2 }, atk: { patk: 2 } });
  });
  it('大地 shields are 5/4/7/6% of max HP; mage tiers 3 and 4 cost 15 / 22 mana at power 3.8 / 2.55', () => {
    expect([1, 2, 3, 4].map(t => SK(`m_earth${t}`).effects.find(e => e.kind === 'shield')?.value)).toEqual([0.05, 0.04, 0.07, 0.06]);
    for (const el of ['fire', 'water', 'wind', 'earth', 'thunder']) {
      expect([SK(`m_${el}3`).power, SK(`m_${el}3`).mpCost]).toEqual([3.8, 15]);
      expect([SK(`m_${el}4`).power, SK(`m_${el}4`).mpCost]).toEqual([2.55, 22]);
    }
  });
});

describe('school skill power (2026-12-12)', () => {
  it('every tier-1 school skill hits harder than every 通用 skill, and each tier beats the one before', () => {
    const common = ['strike', 'fireball', 'light_beam'].map(id => SK(id).power);
    for (const [cls, schools] of [['w', ['sword', 'blade', 'hammer', 'bow']], ['m', ['fire', 'water', 'wind', 'earth', 'thunder']]] as const)
      for (const sc of schools) {
        const p = [1, 2, 3, 4].map(t => SK(`${cls}_${sc}${t}`).power);
        expect(p[0]).toBeGreaterThan(Math.max(...common));
        expect(p).toEqual(cls === 'w' ? [2.2, 2.0, 3.7, 3.2] : [2.1, 1.6, 3.8, 2.55]);
      }
  });
});

describe('shields never stack', () => {
  it('a 大地 skill keeps a bigger shield that is still up, and tops up a smaller one', () => {
    const s = mage('m_earth3');
    const b = createBattle(s, 'f_grass', makeRng(1)), h = heroOf(b);
    const cast = () => { const rng = makeRng(2); beginRound(b, rng); for (const e of living(b)) { e.hp = e.maxHp = 1e6; e.stun = 9; } runRound(b, { [h.key]: { kind: 'skill', skill: 'm_earth3', target: living(b)[0].key } }, { me: true }, rng); };
    const own = Math.round(h.maxHp * 0.07);
    h.shield = own * 3; cast();
    expect(h.shield).toBe(own * 3);
    h.shield = 1; cast();
    expect(h.shield).toBe(own);
  });
});

describe('PK copies keep every school\'s touch', () => {
  const copy = (skill: string) => pkFighter(mage(skill), 'x').hero.move;
  it('刀术 combo, 疾风 crit, 大地 shield and 潮汐\'s 降攻 chance go into the move', () => {
    const blade = freshSave(); blade.adventure.level = 30; blade.skills.schools = ['sword', 'blade', 'hammer', 'bow']; blade.skills.owned.w_blade3 = 1; blade.skills.loadout = ['w_blade3'];
    blade.inventory.equipment.push({ uid: 'w', base: 'set_03_blade_weapon', quality: 'set', enhance: 0, affixes: [] }); blade.inventory.equipped = { weapon: 'w' };
    expect(pkFighter(blade, 'x').hero.move.combo).toBe(0.5);
    expect(copy('m_wind3').crit).toBe(0.7); // 风系暴击 2026-12-12 加倍（§5.9）
    expect(copy('m_earth3')).toMatchObject({ shield: 0.07, shieldTurns: 2 });
    expect(copy('m_water3')).toMatchObject({ weaken: 0.25, weakenChance: 0.6 });
  });
  it('a copy\'s 大地 shield goes up when it casts and is gone a few rounds later', () => {
    const me = freshSave(); me.adventure.level = 30; me.pets = []; me.activePet = null;
    me.skills.loadout = ['strike'];
    const rng = makeRng(5), b = pkBattle(me, pkFighter(mage('m_earth3'), 'x'), rng);
    const foe = b.enemies[0], h = heroOf(b);
    h.hp = h.maxHp = 1e7; foe.hp = foe.maxHp = 1e7;
    beginRound(b, rng); runRound(b, { [h.key]: { kind: 'defend' } }, { me: true }, rng);
    expect(foe.shield).toBe(Math.round(foe.maxHp * 0.07));
    // it recasts every round, so stun it to stop the refresh, then watch the shield run out
    foe.stun = 9; const seen: number[] = [];
    for (let i = 0; i < 4; i++) { beginRound(b, rng); runRound(b, { [h.key]: { kind: 'defend' } }, { me: true }, rng); seen.push(foe.shield); }
    expect(seen[seen.length - 1]).toBe(0);
  });
});
