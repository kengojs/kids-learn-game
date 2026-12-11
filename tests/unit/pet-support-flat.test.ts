/* GDD §8.1 (2026-12-11): a pet's shield and heal are fixed amounts, flat + perLevel × pet level + ratio × one of the pet's
   own stats (battle/support.ts), no longer a share of the receiver's max HP — so a hero with huge gear HP does not get a
   huge pet shield. Hero skills without `stat` keep the share-of-max-HP rule. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { G } from '../../src/core/data/content';
import { createBattle, beginRound, runRound, heroOf, petOf, living } from '../../src/core/battle/battle';
import { supportAmount, casterStat } from '../../src/core/battle/support';
import { givePet } from '../../src/core/progress/adventure';
import { makeRng } from '../../src/core/rng';
import type { SkillEffect } from '../../src/core/data/types';

beforeAll(loadTestContent);
const PET_SUPPORT = ['mist_veil', 'grandma_cake', 'brick_wall', 'golden_egg', 'white_feather', 'moonlight', 'p_earth2', 'p_earth3'];

describe('pet support skills give fixed amounts', () => {
  it('every pet shield and heal names a stat to scale with', () => {
    for (const id of PET_SUPPORT) for (const f of G().common.skills[id].effects.filter(e => e.kind === 'shield' || e.kind === 'heal'))
      expect(f.stat, `${id} ${f.kind}`).toMatch(/^(hp|mp|def|atk|matk)$/);
  });
  it('different skills scale with different stats (魔力, 体力, 防御)', () => {
    const stats = new Set(PET_SUPPORT.flatMap(id => G().common.skills[id].effects.map(e => e.stat)).filter(Boolean));
    expect([...stats].sort()).toEqual(['def', 'hp', 'mp']);
  });
  it('computes flat + perLevel × level + ratio × stat, ignoring the receiver HP', () => {
    const fx: SkillEffect = { kind: 'shield', value: 0.3, stat: 'mp', flat: 20, perLevel: 4, ratio: 1.5 };
    const pet = { level: 10, maxHp: 400, maxMp: 38, stats: {} };
    expect(supportAmount(fx, pet, 100)).toBe(20 + 40 + 57);
    expect(supportAmount(fx, pet, 99999)).toBe(117);
  });
  it('adds 治疗加成 to a heal but not to a shield', () => {
    const base = { value: 0, stat: 'hp', flat: 100, perLevel: 0, ratio: 0 };
    const c = { level: 1, maxHp: 500, stats: { heal_bonus: 0.5 } };
    expect(supportAmount({ kind: 'heal', ...base }, c, 0)).toBe(150);
    expect(supportAmount({ kind: 'shield', ...base }, c, 0)).toBe(100);
  });
  it('keeps the share-of-max-HP rule for an effect without a stat (hero skills)', () => {
    expect(supportAmount({ kind: 'shield', value: 0.45 }, { maxHp: 10, stats: {} }, 1000)).toBe(450);
  });
  it('reads 体力 and 魔力 from the unit maxima', () => {
    expect(casterStat({ maxHp: 300, maxMp: 40, stats: { def: 7 } }, 'hp')).toBe(300);
    expect(casterStat({ maxHp: 300, maxMp: 40, stats: { def: 7 } }, 'mp')).toBe(40);
    expect(casterStat({ maxHp: 300, maxMp: 40, stats: { def: 7 } }, 'def')).toBe(7);
  });
  it('a pet shield on a hero with huge HP stays the pet-sized amount in battle', () => {
    const s = freshSave(), rng = makeRng(5);
    s.adventure.level = 30;
    givePet(s, 'little_swan');
    s.pets[s.pets.length - 1].level = 30;
    s.activePet = s.pets[s.pets.length - 1].uid;
    const b = createBattle(s, 'h_b1', rng);
    beginRound(b, rng);
    const h = heroOf(b), pet = petOf(b)!;
    h.maxHp = 50000; h.hp = 50000;
    const ev = runRound(b, { [h.key]: { kind: 'attack', target: living(b)[0].key }, [pet.key]: { kind: 'petSkill', skill: 'white_feather' } }, { me: true }, rng);
    const fx = G().common.skills.white_feather.effects[0];
    // 2026-12-11 辅助宠物: a shield-type pet's 护盾增强 makes its shields bigger (battle/support.ts)
    const want = Math.round((fx.flat! + fx.perLevel! * pet.level + fx.ratio! * pet.maxHp) * (1 + (pet.stats.shield_up ?? 0)));
    const onHero = ev.filter(e => e.k === 'shield' && e.to === h.key).map(e => (e as { amount: number }).amount);
    expect(onHero[0]).toBe(want);
    expect(want).toBeLessThan(50000 * fx.value);
  });
});
