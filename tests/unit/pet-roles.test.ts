/* 2026-12-11 宠物定位重做（GDD §8）：每一只宠物属于五大定位之一（物理攻击 / 魔法 / 防御 / 血量 / 辅助），
   再细分成连击、暴击、破防、击杀追击、治疗、护盾、加攻、加速等流派。初值形状、每级成长、物种成长率和被动
   都按流派走，所以宠物之间终于是不一样的东西，而不是同一个模子换皮。
   这里查：数据完整（每只都有定位/流派/成长率、五类都用上）、初值形状对得上定位、成长率真的差得开，
   以及新机制在战斗里生效：击杀追击、反震、减伤、再生、加速、宠物自己的魔力。 */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { G } from '../../src/core/data/content';
import { petInstStats } from '../../src/core/stats/stats';
import { growthRate, petRoleTag, ROLE_NAMES, STYLE_NAMES } from '../../src/core/progress/pets';
import { petMaxMp } from '../../src/core/progress/vitals';
import { givePet } from '../../src/core/progress/adventure';
import { dungeonBattle } from '../../src/core/progress/dungeon';
import { createBattle, beginRound, runRound, heroOf, petOf, living, type Commands } from '../../src/core/battle/battle';
import { makeRng } from '../../src/core/rng';
import { expectedDamage } from '../../src/core/battle/battle';

beforeAll(loadTestContent);

const allPets = () => Object.values(G().common.pets);
const roots = () => allPets().filter(d => !G().common.petEvolutions.some(e => e.to === d.id));

/** a pet on the field, at level `level`, with full aptitude (no roll: the table values themselves) */
function withPet(petId: string, level = 20, seed = 1) {
  const s = freshSave();
  s.adventure.level = level;
  const p = givePet(s, petId, level)!;
  s.activePet = p.uid;
  const rng = makeRng(seed), def = dungeonBattle({ mode: 'endless', floor: 1, wins: 0 }, rng);
  const b = createBattle(s, def.id, rng, [], { def, floor: 1 });
  return { s, p, b, rng };
}

describe('every pet has a role, a style and a growth rate', () => {
  it('all 331 forms carry a known role, a known style and a rate inside the design range', () => {
    for (const d of allPets()) {
      expect(Object.keys(ROLE_NAMES), d.id).toContain(d.role);
      expect(STYLE_NAMES[d.style], d.id).toBeTruthy();
      expect(d.rate, d.id).toBeGreaterThanOrEqual(0.8);
      expect(d.rate, d.id).toBeLessThanOrEqual(1.3);
    }
  });
  it('all five roles are used, and every style inside them too', () => {
    const roles = new Set(allPets().map(d => d.role));
    expect([...roles].sort()).toEqual(['defense', 'hp', 'magic', 'physical', 'support']);
    const styles = new Set(allPets().map(d => d.style));
    expect(styles.size).toBeGreaterThanOrEqual(18); // 4 physical + 4 magic + 3 defense + 3 hp + 6 support
    // the four physical styles, the six support styles the user asked for, and the two 2026-12-12 additions
    for (const st of ['combo', 'crit', 'pierce', 'chase', 'heal', 'shield', 'atk_up', 'spd_up', 'def_up', 'res_up']) expect(styles, st).toContain(st);
  });
  it('petRoleTag reads like the pet card: 定位 · 流派, a mixed pet shows both', () => {
    expect(petRoleTag(G().common.pets.ember_kit)).toBe('物理攻击 · 暴击 / 魔法 · 法术暴击');
    expect(petRoleTag(G().common.pets.brick_pig)).toBe('防御 · 每回合护盾 / 辅助 · 加防');
    expect(petRoleTag(G().common.pets.red_hood)).toBe('辅助 · 治疗 / 防御 · 每回合护盾');
    expect(petRoleTag(G().common.pets.angry_bunny)).toBe('物理攻击 · 破防'); // a single-style pet stays plain
  });
});

describe('the starting stats follow the role', () => {
  it('physical pets hit harder than they defend; defensive ones the other way round', () => {
    for (const d of roots()) {
      if (d.role === 'physical') expect(d.stats.atk, d.id).toBeGreaterThan(d.stats.def * 1.15);
      if (d.role === 'defense') expect(d.stats.def, d.id).toBeGreaterThan(d.stats.atk * 1.25);
    }
  });
  it('health pets have the most HP; magic pets are frail but carry 魔法攻击 and extra 魔力', () => {
    const hpRole = roots().filter(d => d.role === 'hp'), others = roots().filter(d => d.role !== 'hp');
    const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    expect(avg(hpRole.map(d => d.stats.hp))).toBeGreaterThan(avg(others.map(d => d.stats.hp)) * 1.2);
    for (const d of roots()) {
      if (d.role === 'magic') {
        expect(d.stats.matk, d.id).toBeGreaterThan(0);
        expect(d.stats.mp, d.id).toBeGreaterThan(17);
        expect(d.stats.hp, d.id).toBeLessThan(90 * (d.rate > 1 ? d.rate : 1) + 30);
      }
    }
  });
  it('support pets barely attack, but heal or shield or speed their team up', () => {
    for (const d of roots()) {
      if (d.role !== 'support') continue;
      expect(d.stats.atk, d.id).toBeLessThan(10);
      expect(Object.keys(d.passive).some(k => ['heal_bonus', 'shield_up', 'mp_regen', 'spd'].includes(k)), d.id).toBe(true);
    }
  });
  it('the species growth rates really differ: a chase wolf grows faster than a bulwark turtle', () => {
    const rates = roots().map(d => d.rate);
    expect(new Set(rates).size).toBeGreaterThan(6);
    expect(G().common.pets.little_wolf.rate).toBeGreaterThan(G().common.pets.crack_turtle.rate);
  });
});

describe('the final growth rate is the species rate × the pet\'s own aptitude', () => {
  it('a hatched pet and a full-aptitude pet differ by exactly their aptitude', () => {
    const s = freshSave(), rolled = givePet(s, 'sprout_bunny', 5, makeRng(3))!, full = givePet(freshSave(), 'sprout_bunny', 5)!;
    const rate = G().common.pets.sprout_bunny.rate;
    expect(growthRate(full)).toBeCloseTo(rate, 2);
    expect(growthRate(rolled)).toBeCloseTo(rate * rolled.apt!.rate!, 2);
  });
});

describe('a pet\'s 魔力 comes from its own row now', () => {
  it('a magic pet has more MP than the old flat formula; a physical one keeps the old amount', () => {
    const s = freshSave();
    const wizard = givePet(s, 'sun_lizard', 10)!, brawler = givePet(s, 'little_wolf', 10)!;
    expect(petMaxMp(wizard)).toBeGreaterThan(20 + 2 * 9);
    expect(petMaxMp(brawler)).toBe(20 + 2 * 9);
  });
});

describe('the new traits work in battle', () => {
  it('击杀追击: a chasing pet that brings one enemy down hits another one for 70%', () => {
    const { b, rng } = withPet('little_wolf', 20);
    const pet = petOf(b)!, hero = heroOf(b);
    pet.stats.atk = 99999; pet.hp = pet.maxHp = 1e6; hero.hp = hero.maxHp = 1e6;
    for (const e of living(b)) { e.hp = 1; e.maxHp = 1; }
    expect(living(b).length).toBeGreaterThan(1);
    beginRound(b, rng);
    const ev = runRound(b, { [pet.key]: { kind: 'attack', target: living(b)[0].key } } as Commands, {}, rng);
    const chase = ev.filter(e => e.k === 'hit' && (e as { skill: string }).skill === 'chase');
    expect(chase.length).toBeGreaterThan(0);
    expect(pet.alive).toBe(true);
  });
  it('反震: a thorny pet hurts back whoever hit it', () => {
    const { b, rng } = withPet('spark_hog', 20);
    const pet = petOf(b)!, enemy = living(b)[0];
    pet.hp = pet.maxHp = 1e6;
    expect(petInstStats({ uid: 'x', base: 'spark_hog', level: 20, exp: 0 }).stats.thorns).toBeGreaterThan(0);
    enemy.intent = { kind: 'attack', power: 1, weight: 1 }; enemy.aim = pet.key;
    beginRound(b, rng);
    const ev = runRound(b, { [pet.key]: { kind: 'defend' } }, {}, rng);
    expect(ev.filter(e => e.k === 'hit' && (e as { skill: string }).skill === 'thorns').length).toBeGreaterThan(0);
  });
  it('减伤: a defensive pet takes a smaller share of the same blow', () => {
    const { b, rng } = withPet('river_crab', 20);
    const pet = petOf(b)!, enemy = living(b)[0];
    const dr = petInstStats({ uid: 'x', base: 'river_crab', level: 20, exp: 0 }).stats.dmg_reduce;
    expect(dr).toBeGreaterThan(0);
    pet.hp = pet.maxHp = 1e6;
    enemy.intent = { kind: 'attack', power: 1, weight: 1 }; enemy.aim = pet.key;
    beginRound(b, rng);
    const ev = runRound(b, { [pet.key]: { kind: 'defend' } }, {}, rng);
    const hits = ev.filter(e => e.k === 'hit' && (e as { to: string }).to === pet.key);
    expect(hits.length).toBeGreaterThan(0);
    const amount = (hits[0] as { amount: number }).amount;
    const plain = expectedDamage({ stats: enemy.stats, element: enemy.element }, { stats: pet.stats, element: pet.element }, 1, enemy.element);
    expect(amount).toBeLessThanOrEqual(Math.round(plain.hi * (1 - dr)) + 2);
  });
  it('再生: a health pet gets HP back at the start of every round after the first', () => {
    const { b, rng } = withPet('river_sprite', 20);
    const pet = petOf(b)!, regen = petInstStats({ uid: 'x', base: 'river_sprite', level: 20, exp: 0 }).stats.regen;
    expect(regen).toBeGreaterThan(0);
    beginRound(b, rng); // round 1: no regen yet
    pet.hp = Math.max(1, pet.maxHp - 1000);
    const before = pet.hp;
    const ev = beginRound(b, rng);
    const heal = ev.find(e => e.k === 'heal' && (e as { to: string }).to === pet.key);
    expect(heal).toBeTruthy();
    expect(pet.hp - before).toBe(Math.round(pet.maxHp * regen));
  });
  it('加防: 铁壁号令 (tier 1, one teammate) raises the chosen teammate\'s defence for a few rounds', () => {
    const { b, rng } = withPet('guard_goose', 20);
    const pet = petOf(b)!, hero = heroOf(b);
    pet.mp = pet.maxMp;
    beginRound(b, rng);
    const ev = runRound(b, { [pet.key]: { kind: 'petSkill', skill: 'pet_defup_1', target: hero.key } } as Commands, {}, rng);
    expect(ev.some(e => e.k === 'status' && (e as { what: string }).what === 'defUp')).toBe(true);
    expect(hero.defUp).toBeGreaterThan(0);
    expect(pet.defUp).toBe(0);
    for (let i = 0; i < 4; i++) beginRound(b, rng);
    expect(hero.defUp).toBe(0);
  });
  it('加抗性: 抗性祝福 (tier 1, one teammate) raises the chosen teammate\'s element resistance and wears off', () => {
    const { b, rng } = withPet('gem_beetle', 20);
    const pet = petOf(b)!, hero = heroOf(b);
    pet.mp = pet.maxMp;
    beginRound(b, rng);
    const ev = runRound(b, { [pet.key]: { kind: 'petSkill', skill: 'pet_resup_1', target: hero.key } } as Commands, {}, rng);
    expect(ev.some(e => e.k === 'status' && (e as { what: string }).what === 'resUp')).toBe(true);
    expect(hero.resUp).toBeGreaterThan(0);
    expect(pet.resUp).toBe(0);
    for (let i = 0; i < 4; i++) beginRound(b, rng);
    expect(hero.resUp).toBe(0);
  });
  it('加速: 轻风 (tier 1, one teammate) raises the chosen teammate\'s speed for a few rounds', () => {
    const { b, rng } = withPet('dizzy_sheep', 20);
    const pet = petOf(b)!, hero = heroOf(b);
    pet.mp = pet.maxMp;
    beginRound(b, rng);
    const ev = runRound(b, { [pet.key]: { kind: 'petSkill', skill: 'pet_haste_1', target: hero.key } }, {}, rng);
    expect(ev.filter(e => e.k === 'status' && (e as { what: string }).what === 'spdUp').length).toBe(1);
    expect(hero.spdUp).toBeGreaterThan(0);
    expect(pet.spdUp).toBe(0);
    // and it wears off
    for (let i = 0; i < 4; i++) beginRound(b, rng);
    expect(hero.spdUp).toBe(0);
  });
});
