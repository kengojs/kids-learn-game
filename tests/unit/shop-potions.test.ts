/* The 2026-11-18 shop and potion pass (GDD §6.4 药品, §7.4 商店): no forge / reroll stones in any shop, shop gear is the
   standard piece (×1, never rolled), potions scale with max HP / MP, 清心茶 clears statuses, 复苏铃 wakes a fainted pet. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { createBattle, beginRound, runRound, heroOf, petOf, partyOf, faintedPets } from '../../src/core/battle/battle';
import { makeRng } from '../../src/core/rng';
import { G, region } from '../../src/core/data/content';
import { givePet } from '../../src/core/progress/adventure';
import { heroMax, heroNow } from '../../src/core/progress/vitals';
import { buy, useItem } from '../../src/core/progress/shop';

beforeAll(loadTestContent);

const REGIONS = ['xinxin_meadow', 'three_pigs'];
const setup = (level = 12) => { const s = freshSave(); s.adventure.level = level; givePet(s, 'sprout_bunny', level); return s; };

describe('shops', () => {
  it('no shop sells forge or reroll stones, and they cannot be bought', () => {
    for (const id of REGIONS) for (const n of Object.values(region(id).npcs)) {
      expect(n.shop).not.toContain('forge_stone');
      expect(n.shop).not.toContain('reroll_stone');
    }
    const s = freshSave(); s.currencies.gold = 1e6;
    expect(buy(s, 'forge_stone', 'gold', makeRng(1)).ok).toBe(false);
    expect(buy(s, 'reroll_stone', 'gold', makeRng(1)).ok).toBe(false);
  });
  it('shop gear is the standard white piece with no roll and no affixes', () => {
    const s = freshSave(); s.currencies.gold = 1e6;
    for (let seed = 1; seed <= 5; seed++) {
      const r = buy(s, 'equip:wood_sword', 'gold', makeRng(seed));
      expect(r.ok).toBe(true);
      const e = (r as { equip: { roll?: unknown; affixes: unknown[]; shop?: boolean; quality: string } }).equip;
      expect(e.roll).toBeUndefined();
      expect(e.affixes).toEqual([]);
      expect(e.shop).toBe(true);
      expect(e.quality).toBe('white');
    }
  });
  it('buys five potions at five times the price; gear is always one', () => {
    const s = freshSave(); s.currencies.gold = 1000;
    expect(buy(s, 'potion_s', 'gold', makeRng(1), 5).ok).toBe(true);
    expect(s.inventory.items.potion_s).toBe(5);
    expect(s.currencies.gold).toBe(1000 - 5 * G().common.items.potion_s.price);
    const before = s.inventory.equipment.length, g = s.currencies.gold;
    buy(s, 'equip:wood_wand', 'gold', makeRng(1), 5);
    expect(s.inventory.equipment.length).toBe(before + 1);
    expect(s.currencies.gold).toBe(g - G().common.equipment.wood_wand.price);
  });
  it('the hunter sells gear only and 书爷爷 teaches 治愈之歌 (class skills are learnt on the skills page)', () => {
    const npcs = region('xinxin_meadow').npcs;
    expect(npcs.smith.shop.every(e => e.startsWith('equip:'))).toBe(true);
    expect(npcs.chief.shop).toEqual(['skill:heal_song']);
  });
});

describe('potions', () => {
  it('a mana potion gives back a share of max MP, not a flat number', () => {
    const s = setup(), rng = makeRng(2), b = createBattle(s, 'f_grass', rng);
    s.inventory.items.ether = 1; partyOf(b).items.ether = 1;
    beginRound(b, rng);
    const h = heroOf(b); h.mp = 0;
    runRound(b, { [h.key]: { kind: 'item', item: 'ether', target: h.key } }, { me: true }, rng);
    expect(h.mp).toBe(Math.round(h.maxMp * (G().common.items.ether.value.mp as number))); // MP regen ticks at a round start, not inside it
  });
  it('清心茶 clears burn, stun and attack-down on the target', () => {
    const s = setup(), rng = makeRng(3), b = createBattle(s, 'f_grass', rng);
    partyOf(b).items.cure_tea = 1;
    beginRound(b, rng);
    const h = heroOf(b), pet = petOf(b)!;
    pet.burn = 0.1; pet.burnTurns = 2; pet.stun = 1; pet.atkDown = 0.2; pet.atkDownTurns = 2;
    const ev = runRound(b, { [h.key]: { kind: 'item', item: 'cure_tea', target: pet.key } }, { me: true }, rng);
    expect(ev.some(e => e.k === 'cure' && e.to === pet.key)).toBe(true);
    expect([pet.burnTurns, pet.stun, pet.atkDown]).toEqual([0, 0, 0]);
    expect(partyOf(b).items.cure_tea).toBe(0);
  });
  it('复苏铃 wakes a fainted pet with half its HP, and is kept when no pet has fallen', () => {
    const s = setup(), rng = makeRng(4), b = createBattle(s, 'f_grass', rng);
    partyOf(b).items.revive_bell = 1;
    beginRound(b, rng);
    const h = heroOf(b), pet = petOf(b)!;
    // nobody down: nothing happens and the bell stays
    runRound(b, { [h.key]: { kind: 'item', item: 'revive_bell' } }, { me: true }, rng);
    expect(partyOf(b).items.revive_bell).toBe(1);
    if (b.result) return;
    beginRound(b, rng);
    pet.alive = false; pet.hp = 0;
    expect(faintedPets(b).map(p => p.key)).toEqual([pet.key]);
    const ev = runRound(b, { [h.key]: { kind: 'item', item: 'revive_bell', target: pet.key } }, { me: true }, rng);
    expect(ev.some(e => e.k === 'revive' && e.to === pet.key)).toBe(true);
    expect(partyOf(b).items.revive_bell).toBe(0);
    // it woke with half its HP (enemies may hit it later in the round, so the event holds the number)
    const rev = ev.find(e => e.k === 'revive') as { amount: number };
    expect(rev.amount).toBe(Math.round(pet.maxHp * (G().common.items.revive_bell.value.revive as number)));
  });
  it('the bag drinks HP / MP potions but refuses the battle-only ones', () => {
    const s = setup();
    s.inventory.items.cure_tea = 1; s.inventory.items.revive_bell = 1; s.inventory.items.rainbow_potion = 1;
    s.adventure.vit = { hp: 1, mp: 0 };
    expect(useItem(s, 'cure_tea').ok).toBe(false);
    expect(useItem(s, 'revive_bell').ok).toBe(false);
    expect(s.inventory.items.cure_tea).toBe(1);
    expect(useItem(s, 'rainbow_potion').ok).toBe(true);
    expect(heroNow(s)).toEqual({ hp: heroMax(s).hp, mp: heroMax(s).mp });
  });
});
