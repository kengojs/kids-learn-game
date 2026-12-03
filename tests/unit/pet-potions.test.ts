/* Pets use potions in battle like the hero (GDD §5, 2026-11-24): the pet's command can be a potion from the shared
   bag, it asks the round's one question, a wrong answer keeps the potion and the party guards. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { createBattle, beginRound, runRound, heroOf, petOf, partyOf, roundAsks, potionsLeft } from '../../src/core/battle/battle';
import { makeRng } from '../../src/core/rng';
import { givePet } from '../../src/core/progress/adventure';
import { G } from '../../src/core/data/content';

beforeAll(loadTestContent);

const setup = (level = 12) => { const s = freshSave(); s.adventure.level = level; givePet(s, 'sprout_bunny', level); return s; };

describe('pet potions', () => {
  it('a pet heals the hero with a potion: the round asks, the bag loses one', () => {
    const rng = makeRng(11), b = createBattle(setup(), 'f_grass', rng);
    partyOf(b).items.potion_s = 2;
    beginRound(b, rng);
    const h = heroOf(b), pet = petOf(b)!;
    h.hp = 1;
    const cmds = { [h.key]: { kind: 'defend' as const }, [pet.key]: { kind: 'item' as const, item: 'potion_s', target: h.key } };
    expect(roundAsks(b, cmds)).toBe(true);
    const ev = runRound(b, cmds, { me: true }, rng);
    expect(ev.some(e => e.k === 'item' && e.to === h.key)).toBe(true);
    expect(ev.some(e => e.k === 'heal' && e.to === h.key)).toBe(true);
    expect(partyOf(b).items.potion_s).toBe(1);
    expect(b.answered).toBe(1);
  });
  it('a wrong answer keeps the pet potion in the bag and both guard', () => {
    const rng = makeRng(12), b = createBattle(setup(), 'f_grass', rng);
    partyOf(b).items.potion_s = 1;
    beginRound(b, rng);
    const h = heroOf(b), pet = petOf(b)!;
    const ev = runRound(b, { [pet.key]: { kind: 'item', item: 'potion_s', target: pet.key } }, { me: false }, rng);
    expect(ev.some(e => e.k === 'fizzle' && e.who === pet.key && e.item === 'potion_s')).toBe(true);
    expect(ev.filter(e => e.k === 'status' && e.what === 'defend').map(e => (e as { to: string }).to).sort()).toEqual([h.key, pet.key].sort());
    expect(partyOf(b).items.potion_s).toBe(1);
  });
  it('hero skill + pet potion ask one question only', () => {
    const rng = makeRng(13), b = createBattle(setup(), 'f_grass', rng);
    partyOf(b).items.potion_s = 1;
    beginRound(b, rng);
    const h = heroOf(b), pet = petOf(b)!;
    runRound(b, { [h.key]: { kind: 'skill', skill: partyOf(b).skills[0].id }, [pet.key]: { kind: 'item', item: 'potion_s', target: pet.key } }, { me: true }, rng);
    expect(b.answered).toBe(1);
  });
  it('the last potion taken by the hero is not offered to the pet', () => {
    const rng = makeRng(14), b = createBattle(setup(), 'f_grass', rng);
    partyOf(b).items.potion_s = 1;
    beginRound(b, rng);
    const h = heroOf(b), pet = petOf(b)!;
    const cmds = { [h.key]: { kind: 'item' as const, item: 'potion_s', target: h.key } };
    expect(potionsLeft(b, cmds, 'potion_s', undefined, pet.key)).toBe(0);
    expect(potionsLeft(b, cmds, 'potion_s', undefined, h.key)).toBe(1); // the hero's own page still shows its pick
  });
  it('a pet wakes the fallen hero with a 回复药, at that share of max HP', () => {
    const s = setup();
    const rng = makeRng(15), b = createBattle(s, 'f_grass', rng);
    partyOf(b).items.potion_m = 1;
    beginRound(b, rng);
    const pet = petOf(b)!, h = heroOf(b);
    h.alive = false; h.hp = 0;
    const ev = runRound(b, { [pet.key]: { kind: 'item', item: 'potion_m', target: h.key } }, { me: true }, rng);
    const rev = ev.find(e => e.k === 'revive' && e.to === h.key) as { amount: number } | undefined;
    expect(rev?.amount).toBe(Math.round(h.maxHp * (G().common.items.potion_m.value.heal as number)));
    expect(partyOf(b).items.potion_m).toBe(0);
  });
  it('a fallen pet cannot be brought back in the fight: no potion targets it, the hero summons another', () => {
    const s = setup(); givePet(s, 'ember_kit', 10);
    const rng = makeRng(15), b = createBattle(s, 'f_grass', rng);
    partyOf(b).items.potion_l = 1;
    beginRound(b, rng);
    const pet = petOf(b)!, h = heroOf(b), other = Object.values(partyOf(b).pets).find(p => p.key !== pet.key)!;
    other.alive = false; other.hp = 0;
    const ev = runRound(b, { [h.key]: { kind: 'item', item: 'potion_l', target: other.key } }, { me: true }, rng);
    expect(ev.some(e => e.k === 'revive')).toBe(false);
    expect(other.alive).toBe(false);
    expect(G().common.items.revive_bell).toBeUndefined();
  });
});
