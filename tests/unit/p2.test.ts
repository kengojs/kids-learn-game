/* P2 done-criterion (GDD §13): the 3 teaching battles and the Boss can be won; mashing random skills
   at the Boss loses. Simulated with an 85%-accurate child commanding hero + pet each round. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import {
  createBattle, beginRound, runRound, canUse, petSkillReady, heroOf, petOf, partyOf, bench, canSummon, living, unit, expectedDamage,
  type Battle, type Commands, type Command,
} from '../../src/core/battle/battle';
import { counter } from '../../src/core/stats/stats';
import { isSpell } from '../../src/core/battle/battle';
import { makeRng, type Rng } from '../../src/core/rng';
import { G } from '../../src/core/data/content';
import { givePet, newEquip } from '../../src/core/progress/adventure';
import { allocHero, heroPointsFree } from '../../src/core/progress/points';
import type { SaveData } from '../../src/core/progress/save';

beforeAll(loadTestContent);

function hero(level: number, skills: string[], opts: { pet?: number; pets?: string[]; potions?: number; gear?: string[]; points?: string } = {}): SaveData {
  const s = freshSave(), rng = makeRng(level);
  s.adventure.level = level;
  skills.forEach(k => { s.skills.owned[k] = 1; });
  s.skills.loadout = skills;
  if (opts.pet) for (const id of opts.pets ?? ['sprout_bunny']) { givePet(s, id); s.pets[s.pets.length - 1].level = opts.pet; }
  (opts.gear ?? []).forEach(g => { const e = newEquip(s, g, G().common.equipment[g].quality, rng, { plain: true }); s.inventory.equipment.push(e); const slot = G().common.equipment[g].slot; s.inventory.equipped[slot === 'acc' ? 'acc1' : slot] = e.uid; });
  if (opts.potions) s.inventory.items.potion_s = opts.potions;
  // a player spends the level-up points: a staff hero puts them into 魔力 (魔力 + 魔法攻击)
  if (opts.points) allocHero(s, opts.points, heroPointsFree(s));
  return s;
}

type Policy = (b: Battle, rng: Rng) => Commands;
const smart: Policy = (b) => {
  const h = heroOf(b), pet = petOf(b), party = partyOf(b), out: Commands = {};
  const foes = living(b);
  // a big hit coming: a heavy attack or a one-target skill attack (💥) aimed at this one
  const heavyOn = (key?: string) => foes.some(e => (e.intent?.skill === 'heavy' || (e.intent?.kind === 'skill' && !e.intent.all)) && e.aim === key);
  // focus the strongest enemy unless a weak one is about to fall
  const byHp = [...foes].sort((x, y) => x.hp - y.hp);
  const target = byHp[0].hp <= h.stats.atk * 1.2 ? byHp[0] : [...foes].sort((x, y) => y.maxHp - x.maxHp)[0];
  // hero
  let hc: Command | undefined;
  if (h.hp < h.maxHp * 0.4 && (party.items.potion_s ?? 0) > 0) hc = { kind: 'item', item: 'potion_s', target: h.key };
  else if ((!pet || !pet.alive) && canSummon(b)) hc = { kind: 'summon', pet: bench(b)[0].uid! };
  else {
    const shield = party.skills.find(s => s.effects.some(f => f.kind === 'shield'));
    if (heavyOn(h.key) && shield && canUse(b, shield) && h.shield === 0) hc = { kind: 'skill', skill: shield.id };
  }
  if (!hc) {
    let best: Command = { kind: 'skill', skill: 'strike', target: target.key }, bestV = 0;
    for (const s of party.skills) {
      if (!canUse(b, s) || s.target === 'self' || s.target === 'ally' || s.power <= 0) continue;
      const ts = s.target === 'all' ? foes : [target];
      const pierce = s.effects.some(f => f.kind === 'pierce');
      // a thoughtful player weighs the skill by the attack it uses: staff spells hit with 魔攻, swings with 物攻
      const atkOf = h.stats.atk + ((isSpell(s) ? h.stats.matk : h.stats.patk) ?? 0);
      const v = ts.reduce((sum, t) => sum + atkOf * s.power * counter(s.element, t.element) * (t.defUp ? (pierce ? 1.5 : 0.6) : 1), 0);
      if (v > bestV) { bestV = v; best = { kind: 'skill', skill: s.id, target: target.key }; }
    }
    hc = best;
  }
  out[h.key] = hc;
  // pet
  if (pet?.alive) {
    let pc: Command = { kind: 'attack', target: target.key };
    if (pet.hp < pet.maxHp * 0.3 && canSummon(b)) pc = { kind: 'summon', pet: bench(b)[0].uid! };
    else if (heavyOn(pet.key)) pc = { kind: 'defend' };
    else if (petSkillReady(pet) && pet.skill!.power * counter(pet.skill!.element, target.element) > 1) pc = { kind: 'petSkill', target: target.key };
    else if (petSkillReady(pet) && pet.skill!.target === 'ally') pc = { kind: 'petSkill', target: heavyOn(h.key) ? h.key : pet.key };
    out[pet.key] = pc;
  }
  return out;
};
const mash: Policy = (b, rng) => {
  const h = heroOf(b), pet = petOf(b), party = partyOf(b), out: Commands = {};
  if (h.hp < h.maxHp * 0.25 && (party.items.potion_s ?? 0) > 0) out[h.key] = { kind: 'item', item: 'potion_s' };
  else out[h.key] = { kind: 'skill', skill: rng.pick(party.skills.filter(s => canUse(b, s))).id, target: rng.pick(living(b)).key };
  if (pet?.alive) out[pet.key] = rng.chance(0.5) && petSkillReady(pet) ? { kind: 'petSkill', target: rng.pick(living(b)).key } : { kind: 'attack', target: rng.pick(living(b)).key };
  return out;
};

function run(save: SaveData, battleId: string, policy: Policy, seed: number, accuracy = 0.85) {
  const rng = makeRng(seed), kid = makeRng(seed * 7 + 1);
  const b = createBattle(save, battleId, rng);
  while (!b.result && b.round < 80) {
    beginRound(b, rng);
    if (b.result) break;
    runRound(b, policy(b, rng), { me: kid.chance(accuracy) }, rng);
  }
  return b;
}
function rate(mk: () => SaveData, id: string, p: Policy, n = 300) {
  let wins = 0, rounds = 0, petDown = 0;
  for (let i = 0; i < n; i++) {
    const b = run(mk(), id, p, i + 1);
    if (b.result === 'win') wins++;
    rounds += b.round;
    petDown += Object.values(partyOf(b).pets).filter(x => !x.alive).length;
  }
  return { win: wins / n, rounds: rounds / n, petDown: petDown / n };
}

const STARTER_GEAR = ['wood_wand', 'straw_hat', 'cloth_robe']; // what the meadow smith sells (standard pieces: hero() makes them plain)
describe('team battle rules', () => {
  it('everyone acts once per round in speed order', () => {
    const s = hero(5, ['strike'], { pet: 5 }), rng = makeRng(1);
    const b = createBattle(s, 'f_grass', rng);
    beginRound(b, rng);
    const spd = b.order.map(k => unit(b, k)!.stats.spd);
    expect(b.order.length).toBe(b.allies.length + b.enemies.length);
    // the wobble is ±10%, so a unit at least 25% faster always goes first
    for (let i = 0; i < spd.length; i++) for (let j = i + 1; j < spd.length; j++) expect(spd[j]).toBeLessThan(spd[i] * 1.25);
  });
  it('a wrong answer fizzles the spell and hero and pet only defend', () => {
    const s = hero(5, ['strike'], { pet: 5 }), rng = makeRng(2);
    const b = createBattle(s, 'f_grass', rng);
    beginRound(b, rng);
    const t = living(b)[0], pet = petOf(b)!, h = heroOf(b);
    for (const e of living(b)) e.stats.counter_rate = 0;
    pet.stats.counter_rate = 0; h.stats.counter_rate = 0; // a counter is not a chosen action
    const hpBefore = living(b).map(e => e.hp);
    const ev = runRound(b, { [h.key]: { kind: 'skill', skill: 'strike', target: t.key }, [pet.key]: { kind: 'attack', target: t.key } }, { me: false }, rng);
    expect(ev.some(e => e.k === 'fizzle')).toBe(true);
    expect(ev.filter(e => e.k === 'status' && e.what === 'defend').map(e => (e as { to: string }).to).sort()).toEqual([h.key, pet.key].sort());
    expect(ev.some(e => (e.k === 'hit' || e.k === 'cast' || e.k === 'turn') && 'who' in e && (e.who === h.key || e.who === pet.key))).toBe(false);
    expect(ev.some(e => e.k === 'hit' && (e.from === h.key || e.from === pet.key))).toBe(false);
    expect(b.enemies.map(e => e.hp)).toEqual(hpBefore); // nobody on our side hit anything
    expect(b.answered).toBe(1); expect(b.correct).toBe(0);
  });
  it('the damage shown before a hit is the damage dealt (no crit, no combo)', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const s = hero(4, ['strike', 'fireball'], { pet: 3 }), rng = makeRng(seed);
      const b = createBattle(s, 'f_hill', rng);
      beginRound(b, rng);
      const h = heroOf(b), t = living(b)[0];
      Object.assign(h.stats, { crit_rate: 0, combo_rate: 0, pierce_rate: 0, lifesteal: 0, spell_crit_rate: 0, spell_combo_rate: 0 });
      for (const e of living(b)) e.stats.counter_rate = 0;
      const fb = partyOf(b).skills.find(k => k.id === 'fireball')!;
      const want = expectedDamage(h, t, fb.power, fb.element);
      const ev = runRound(b, { [h.key]: { kind: 'skill', skill: 'fireball', target: t.key } }, { me: true }, rng);
      const got = ev.find(e => e.k === 'hit' && e.from === h.key) as { amount: number; absorbed: number } | undefined;
      if (got) expect(got.amount + got.absorbed).toBeGreaterThanOrEqual(want.lo - 1);
      if (got) expect(got.amount + got.absorbed).toBeLessThanOrEqual(want.hi + 1);
    }
  });
  it('a right answer lets the pet act as told', () => {
    const s = hero(5, ['strike'], { pet: 5 }), rng = makeRng(2);
    const b = createBattle(s, 'f_grass', rng);
    beginRound(b, rng);
    const t = living(b)[0], pet = petOf(b)!;
    const ev = runRound(b, { [heroOf(b).key]: { kind: 'skill', skill: 'strike', target: t.key }, [pet.key]: { kind: 'attack', target: t.key } }, { me: true }, rng);
    expect(ev.some(e => e.k === 'hit' && e.from === pet.key)).toBe(true);
  });
  it('the pet can swap in a bench pet; a fainted pet is replaced by the hero', () => {
    const s = hero(8, ['strike'], { pet: 8, pets: ['sprout_bunny', 'ember_kit'] }), rng = makeRng(3);
    const b = createBattle(s, 'f_grass', rng);
    beginRound(b, rng);
    const first = petOf(b)!, next = bench(b)[0];
    runRound(b, { [first.key]: { kind: 'summon', pet: next.uid! } }, { me: true }, rng);
    expect(petOf(b)!.key).toBe(next.key);
    expect(b.allies.includes(first)).toBe(false);
    expect(partyOf(b).entered.length).toBe(2);
    // the new pet faints: the hero calls the first one back
    if (!b.result) {
      beginRound(b, rng);
      petOf(b)!.hp = 0; petOf(b)!.alive = false;
      runRound(b, { [heroOf(b).key]: { kind: 'summon', pet: first.uid! } }, { me: true }, rng);
      expect(petOf(b)!.key).toBe(first.key);
    }
  });
  it('defend halves the damage a guarded pet takes', () => {
    const s = hero(5, ['strike'], { pet: 5 });
    const dmg = (guard: boolean) => {
      let total = 0;
      for (let i = 0; i < 200; i++) {
        const rng = makeRng(100 + i), b = createBattle(s, 'f_hill', rng);
        beginRound(b, rng);
        const pet = petOf(b)!;
        for (const e of living(b)) { e.aim = pet.key; e.intent = { kind: 'attack', power: 1, weight: 1 }; e.stats.counter_rate = 0; }
        pet.stats.counter_rate = 0;
        const hp0 = pet.hp;
        runRound(b, guard ? { [pet.key]: { kind: 'defend' } } : { [pet.key]: { kind: 'attack' } }, { me: true }, rng);
        total += hp0 - pet.hp;
      }
      return total;
    };
    expect(dmg(true)).toBeLessThan(dmg(false) * 0.85);
  });
  it('a defending hero takes less damage, asks no question and does not attack', () => {
    const s = hero(5, ['strike'], { pet: 5 });
    const run = (guard: boolean) => {
      let total = 0, asked = 0, heroHits = 0;
      for (let i = 0; i < 200; i++) {
        // arrange: every enemy hits the hero this round
        const rng = makeRng(300 + i), b = createBattle(s, 'f_hill', rng);
        beginRound(b, rng);
        const h = heroOf(b), pet = petOf(b)!;
        for (const e of living(b)) { e.aim = h.key; e.intent = { kind: 'attack', power: 1, weight: 1 }; e.stats.counter_rate = 0; }
        h.stats.counter_rate = 0;
        const hp0 = h.hp;
        // act
        const ev = runRound(b, { [h.key]: guard ? { kind: 'defend' } : { kind: 'skill', skill: 'strike', target: living(b)[0].key }, [pet.key]: { kind: 'defend' } }, { me: true }, rng);
        total += hp0 - h.hp; asked += b.answered;
        heroHits += ev.filter(e => e.k === 'hit' && e.from === h.key).length;
      }
      return { total, asked, heroHits };
    };
    // assert
    const guarded = run(true), open = run(false);
    expect(guarded.total).toBeLessThan(open.total * 0.85);
    expect(guarded.asked).toBe(0);
    expect(guarded.heroHits).toBe(0);
  });
  it('lifesteal heals and counters strike back', () => {
    const s = hero(5, ['strike'], { pet: 5 }), rng = makeRng(4);
    const b = createBattle(s, 'f_grass', rng);
    beginRound(b, rng);
    const h = heroOf(b); h.stats.lifesteal = 0.5; h.hp = 10;
    const t = living(b)[0]; t.stats.counter_rate = 1;
    const ev = runRound(b, { [h.key]: { kind: 'skill', skill: 'strike', target: t.key } }, { me: true }, rng);
    expect(ev.some(e => e.k === 'heal' && e.why === 'lifesteal' && e.to === h.key)).toBe(true);
    expect(ev.some(e => e.k === 'counter' && e.who === t.key)).toBe(true);
  });
});

describe('teaching battles and boss', () => {
  it('tutorial 1 (answer to attack) is winnable at level 1 with just strike', () => {
    const r = rate(() => hero(1, ['strike']), 'b_tut1', smart);
    console.log('tut1', r); expect(r.win).toBeGreaterThan(0.95);
  });
  it('tutorial 2 (element counters) at level 2 with fireball', () => {
    const r = rate(() => hero(2, ['strike', 'fireball'], { pet: 1, potions: 2 }), 'b_tut2', smart);
    console.log('tut2', r); expect(r.win).toBeGreaterThan(0.9);
  });
  it('tutorial 3 (intents and shield) at level 3', () => {
    const mk = () => hero(3, ['strike', 'fireball', 'stone_wall'], { pet: 2, potions: 2, gear: ['wood_wand'] });
    const smartR = rate(mk, 'b_tut3', smart);
    console.log('tut3', smartR); expect(smartR.win).toBeGreaterThan(0.85);
  });
  // 2026-12-11: 大灰狼 hp −30% (user request) — thoughtful play wins nearly always, mashing now wins about 2 in 3
  // but still clearly less often and slower
  it('boss at its recommended level: thoughtful play wins, mashing wins clearly less', () => {
    const lv = G().regions[0].battles.b_boss.recLevel;
    const mk = () => hero(lv, ['strike', 'stone_wall', 'light_beam'], { pet: Math.max(1, lv - 1), potions: 4, gear: STARTER_GEAR, points: 'mp' });
    const s = rate(mk, 'b_boss', smart), m = rate(mk, 'b_boss', mash);
    console.log('boss smart', s, 'mash', m);
    expect(s.win).toBeGreaterThan(0.9);
    expect(m.win).toBeLessThan(0.8);
    expect(s.win - m.win).toBeGreaterThan(0.2);
  });
  it('field battles are winnable at their recommended level', () => {
    for (const b of Object.values(G().regions[0].battles).filter(x => x.field)) {
      const lv = b.recLevel;
      const skills = ['strike', 'fireball', 'stone_wall', ...(lv >= 3 ? ['spark'] : [])];
      const r = rate(() => hero(lv, skills, { pet: Math.max(1, lv - 1), potions: 2, gear: ['wood_wand'] }), b.id, smart, 100);
      console.log(b.id, lv, r);
      expect(r.win).toBeGreaterThan(0.8);
    }
  });
});
