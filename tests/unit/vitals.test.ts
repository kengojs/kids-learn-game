/* HP/MP between battles (GDD §5.6): no cooldowns, MP-only skills, potions ask the question,
   state carries over, blessing below blessLevel, the gourd's shared store above it, level-ups refill. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { createBattle, beginRound, runRound, heroOf, petOf, partyOf, living, petSkillReady, canUse, needsQuestion } from '../../src/core/battle/battle';
import { makeRng } from '../../src/core/rng';
import { cfg, G } from '../../src/core/data/content';
import { gainExp, givePet, expNeed } from '../../src/core/progress/adventure';
import { afterBattle, heroMax, heroNow, petMax, petNow } from '../../src/core/progress/vitals';
import { useItem } from '../../src/core/progress/shop';

beforeAll(loadTestContent);

const setup = (level: number) => {
  const s = freshSave();
  s.adventure.level = level;
  givePet(s, 'sprout_bunny', level);
  return s;
};

describe('HP and MP between battles', () => {
  it('skills have no cooldowns; pets spend their own MP', () => {
    expect(Object.values(G().common.skills).every(k => !k.cooldown)).toBe(true);
    const s = setup(12), rng = makeRng(1), b = createBattle(s, 'f_grass', rng);
    beginRound(b, rng);
    const pet = petOf(b)!, h = heroOf(b), cost = pet.skill!.mpCost;
    expect(cost).toBeGreaterThan(0);
    expect(pet.maxMp).toBeGreaterThan(0);
    pet.mp = cost - 1;
    expect(petSkillReady(pet)).toBe(false);
    pet.mp = cost;
    expect(petSkillReady(pet)).toBe(true);
    runRound(b, { [h.key]: { kind: 'defend' }, [pet.key]: { kind: 'petSkill', target: living(b)[0].key } }, { me: true }, rng);
    expect(pet.mp).toBe(0);
    // a hero skill with enough MP can be cast again at once
    const fire = { ...G().common.skills.fireball };
    h.mp = fire.mpCost * 2;
    expect(canUse(b, fire)).toBe(true);
  });

  it('a potion asks the question; a wrong answer keeps the potion and the party defends', () => {
    const s = setup(12); s.inventory.items.potion_s = 2;
    const rng = makeRng(2), b = createBattle(s, 'f_grass', rng);
    beginRound(b, rng);
    const h = heroOf(b), pet = petOf(b)!;
    h.hp = 10;
    const cmd = { kind: 'item' as const, item: 'potion_s', target: h.key };
    expect(needsQuestion(cmd)).toBe(true);
    const ev = runRound(b, { [h.key]: cmd, [pet.key]: { kind: 'attack', target: living(b)[0].key } }, { me: false }, rng);
    expect(ev.some(e => e.k === 'fizzle' && e.item === 'potion_s')).toBe(true);
    expect(ev.some(e => e.k === 'item')).toBe(false);
    expect(partyOf(b).items.potion_s).toBe(2);
    expect(b.answered).toBe(1);
  });

  it('from blessLevel on, HP/MP carry over and are not refilled', () => {
    const s = setup(cfg().blessLevel), rng = makeRng(3), b = createBattle(s, 'f_grass', rng);
    const h = heroOf(b), pet = petOf(b)!;
    h.hp = 50; h.mp = 3; pet.hp = 20; pet.mp = 1;
    b.result = 'win';
    const r = afterBattle(s, b);
    expect(r.blessed).toBe(false);
    expect(heroNow(s)).toEqual({ hp: 50, mp: 3 });
    expect(petNow(s.pets[0])).toEqual({ hp: 20, mp: 1 });
    // the next battle starts from there
    const b2 = createBattle(s, 'f_grass', rng);
    expect(heroOf(b2).hp).toBe(50); expect(petOf(b2)!.mp).toBe(1);
  });

  it('a fallen unit wakes up with a little HP', () => {
    const s = setup(cfg().blessLevel), rng = makeRng(4), b = createBattle(s, 'f_grass', rng);
    const h = heroOf(b); h.hp = 0; h.alive = false; b.result = 'lose';
    afterBattle(s, b);
    expect(heroNow(s).hp).toBe(Math.max(1, Math.round(heroMax(s).hp * cfg().faintHp)));
  });

  it('below blessLevel everyone is refilled after a battle', () => {
    const s = setup(cfg().blessLevel - 1), rng = makeRng(5), b = createBattle(s, 'f_grass', rng);
    heroOf(b).hp = 5; petOf(b)!.mp = 0; b.result = 'lose';
    expect(afterBattle(s, b).blessed).toBe(true);
    expect(heroNow(s)).toEqual(heroMax(s));
    expect(petNow(s.pets[0])).toEqual(petMax(s.pets[0]));
  });

  it('the gourd stores a shared pool that refills hero then pets, HP before MP, until empty', () => {
    const s = setup(cfg().blessLevel + 2); s.inventory.items.life_gourd = 1;
    expect(useItem(s, 'life_gourd').ok).toBe(true);
    expect(s.adventure.pool).toBe(10000);
    s.adventure.pool = 30; // nearly empty
    const rng = makeRng(6), b = createBattle(s, 'f_grass', rng);
    const h = heroOf(b), max = heroMax(s);
    h.hp = max.hp - 20; h.mp = max.mp - 20; petOf(b)!.hp = 1;
    b.result = 'win';
    const r = afterBattle(s, b);
    expect(r.poolUsed).toBe(30); expect(s.adventure.pool).toBe(0);
    expect(heroNow(s)).toEqual({ hp: max.hp, mp: max.mp - 10 });
    expect(petNow(s.pets[0]).hp).toBe(1); // nothing left for the pet
  });

  it('a level-up fills HP and MP', () => {
    const s = setup(cfg().blessLevel);
    s.adventure.vit = { hp: 1, mp: 0 };
    gainExp(s, expNeed(s.adventure.level, 0));
    expect(heroNow(s)).toEqual(heroMax(s));
  });

  it('potions can be drunk from the bag', () => {
    const s = setup(cfg().blessLevel); s.inventory.items.potion_m = 1;
    s.adventure.vit = { hp: 1, mp: 0 };
    expect(useItem(s, 'potion_m').ok).toBe(true);
    expect(heroNow(s).hp).toBe(Math.min(heroMax(s).hp, 1 + Math.round(heroMax(s).hp * (G().common.items.potion_m.value.heal as number))));
  });
});
