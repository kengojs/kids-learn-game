/* 地宫 floor-clear rewards (GDD §5.8) and the lose rule (GDD §5.1): a battle is lost only when the hero AND the pet
   on the field are both down. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { cfg, G } from '../../src/core/data/content';
import { makeRng } from '../../src/core/rng';
import { floorReward, claimFloorReward, floorLevel } from '../../src/core/progress/dungeon';
import { createBattle, beginRound, runRound, heroOf, petOf, living } from '../../src/core/battle/battle';
import { givePet } from '../../src/core/progress/adventure';

beforeAll(loadTestContent);

describe('dungeon floor-clear rewards', () => {
  it('gives the small reward on ordinary floors, the medium one every 5 floors and the big one every 10', () => {
    const tiers = (f: number) => floorReward(f)!.tier.every;
    expect([1, 2, 3, 4, 6, 9, 11].map(tiers)).toEqual([1, 1, 1, 1, 1, 1, 1]);
    expect([5, 15, 25, 995].map(tiers)).toEqual([5, 5, 5, 5]);
    expect([10, 20, 100, 990].map(tiers)).toEqual([10, 10, 10, 10]);
  });
  it('grows the gold with the floor, and a bigger tier gives more than the floors around it', () => {
    expect(floorReward(30)!.gold).toBeGreaterThan(floorReward(20)!.gold);
    expect(floorReward(5)!.gold).toBeGreaterThan(floorReward(6)!.gold);
    expect(floorReward(10)!.gold).toBeGreaterThan(floorReward(11)!.gold);
  });
  it('puts the gold, the items and an equipment of the tier quality into the save', () => {
    for (const f of [7, 15, 40]) {
      const s = freshSave(), rng = makeRng(f), r = floorReward(f)!, gold = s.currencies.gold, gear = s.inventory.equipment.length;
      const got = claimFloorReward(s, f, rng)!;
      expect(got.name).toBe(r.tier.name);
      expect(s.currencies.gold - gold).toBe(r.gold);
      for (const [id, n] of Object.entries(r.items)) expect(got.gains.items[id]).toBe(n);
      if (r.equip) {
        expect(s.inventory.equipment.length).toBe(gear + 1);
        const e = got.gains.equip[0];
        // every 10th floor rolls the boss colours (equipment 3.0 §4); the others give their tier's colour
        if (r.equip === 'boss') expect(Object.keys(cfg().bossDropQuality).filter(q => (cfg().bossDropQuality as Record<string, number>)[q] > 0)).toContain(e.quality);
        else expect(e.quality).toBe(r.equip);
        expect(G().common.equipment[e.base].level).toBeLessThanOrEqual(Math.max(floorLevel(f), Math.min(...Object.values(G().common.equipment).map(x => x.level))));
      } else expect(got.gains.equip.length).toBe(0);
    }
    expect(cfg().dungeon.floorRewards.find(t => t.every === 10)!.equip).toBe('boss');
  });
});

describe('a fallen hero is not a lost battle', () => {
  const setup = () => {
    const s = freshSave(); s.adventure.level = 6; givePet(s, 'sprout_bunny', 6);
    const rng = makeRng(4), b = createBattle(s, 'f_grass', rng);
    beginRound(b, rng);
    return { b, rng, h: heroOf(b), pet: petOf(b)! };
  };
  it('keeps going while the pet stands, and the pet can still win it', () => {
    const { b, rng, h, pet } = setup();
    h.hp = 1; h.stats.def = 0;
    for (const e of living(b)) { e.intent = { kind: 'skill', name: '重击', power: 50, weight: 1 }; e.aim = h.key; }
    pet.stats.atk = 99999; pet.maxHp = pet.hp = 99999;
    runRound(b, { [pet.key]: { kind: 'attack', target: living(b)[0]?.key } }, { me: true }, rng);
    expect(h.alive).toBe(false);
    expect(b.result === 'lose').toBe(false);
    for (let i = 0; i < 10 && !b.result; i++) { beginRound(b, rng); runRound(b, { [pet.key]: { kind: 'attack', target: living(b)[0]?.key } }, { me: true }, rng); }
    expect(b.result).toBe('win');
  });
  it('is lost once the hero and the pet are both down', () => {
    const { b, rng, h, pet } = setup();
    h.alive = false; h.hp = 0;
    pet.hp = 1; pet.stats.def = 0;
    for (const e of living(b)) { e.intent = { kind: 'skill', name: '重击', power: 50, weight: 1 }; e.aim = pet.key; e.stats.spd = 999; }
    runRound(b, {}, { me: true }, rng);
    expect(pet.alive).toBe(false);
    expect(b.result).toBe('lose');
  });
});
