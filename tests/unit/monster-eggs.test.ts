/* The 2026-11-19 monster egg pass (GDD §8): every battle monster, bosses too, is also a pet species with its own
   egg. A beaten monster now and then drops its own egg (bosses more rarely). Every cfg.levelEggEvery levels the hero
   is given an egg of an elite (strongest non-boss) monster of the map the next levels lead to. Every pet line,
   monsters and story pets alike, has at least 3 forms. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { rollEgg, givePet, gainExp, expNeed, levelEggFor, eggFor } from '../../src/core/progress/adventure';
import { hatchEgg } from '../../src/core/progress/shop';
import { petRoot } from '../../src/core/progress/evolve';
import { cfg, G, region } from '../../src/core/data/content';
import { makeRng, type Rng } from '../../src/core/rng';

beforeAll(loadTestContent);
const REGIONS = ['xinxin_meadow', 'three_pigs', 'jack_beanstalk'];
const monsters = () => REGIONS.flatMap(id => Object.values(region(id).monsters));
const lucky = { ...makeRng(1), chance: () => true, pick: <T>(a: T[]) => a[0] } as unknown as Rng;
const unlucky = { ...makeRng(1), chance: () => false } as unknown as Rng;
/** the longest chain of forms from a pet (counting itself) */
const depth = (id: string): number => 1 + Math.max(0, ...G().common.petEvolutions.filter(e => e.from === id).map(e => depth(e.to)));

describe('every monster is a pet with its own egg', () => {
  it('each monster, bosses too, has a pet of the same id, element and name, and an egg that hatches it', () => {
    for (const m of monsters()) {
      const p = G().common.pets[m.id];
      expect(p, m.id).toBeTruthy();
      expect(p.element).toBe(m.element);
      expect(p.name).toBe(m.name);
      expect(eggFor(m.id)).toBe('egg_' + m.id);
      expect(G().common.items['egg_' + m.id]).toMatchObject({ kind: 'egg', value: { pet: m.id } });
    }
  });
  it('a monster pet only has an ordinary skill of the skill table (no calling helpers)', () => {
    for (const m of monsters()) {
      const sk = G().common.skills[G().common.pets[m.id].skill];
      expect(sk, m.id).toBeTruthy();
      expect(sk.weapon || '').toBe('');
    }
  });
  it('a boss pet starts a little stronger than an ordinary one from the same map, never a boss-sized monster', () => {
    const wolf = G().common.pets.faded_wolf, cub = G().common.pets.little_wolf;
    expect(wolf.stats.hp).toBeLessThan(400);
    expect(wolf.stats.hp + wolf.stats.atk * 5).toBeGreaterThan(cub.stats.hp + cub.stats.atk * 5);
  });
});

describe('a beaten monster drops its own egg', () => {
  it('a lucky kill drops that monster\'s egg', () => {
    for (const m of monsters()) expect(rollEgg(freshSave(), m.id, m.boss, lucky), m.id).toBe('egg_' + m.id);
  });
  it('most kills drop nothing, and bosses drop their egg more rarely than ordinary monsters', () => {
    expect(rollEgg(freshSave(), 'angry_bunny', false, unlucky)).toBeNull();
    expect(cfg().eggDropRateBoss).toBeLessThan(cfg().eggDropRate);
    expect(cfg().eggDropRateBoss).toBeGreaterThan(0);
  });
  it('no egg while that egg is in the bag (owning the pet does not stop drops: pet-aptitude.test.ts)', () => {
    const s = freshSave();
    s.inventory.items.egg_angry_bunny = 1;
    expect(rollEgg(s, 'angry_bunny', false, lucky)).toBeNull();
  });
  it('the old map egg list is gone: 火花狐 and friends no longer drop from maps', () => {
    for (const id of REGIONS) expect(region(id).eggs ?? []).toEqual([]);
  });
  it('hatching a monster egg gives that monster as a pet', () => {
    const s = freshSave(); s.inventory.items.egg_thunder_bull = 1;
    expect(hatchEgg(s, 'egg_thunder_bull', true, makeRng(3)).ok).toBe(true);
    expect(s.pets.some(p => p.base === 'thunder_bull')).toBe(true);
  });
});

describe('every 5 levels: an elite egg from the map ahead', () => {
  it('rewards come every cfg.levelEggEvery levels only', () => {
    expect(cfg().levelEggEvery).toBe(5);
    expect(levelEggFor(freshSave(), 4)).toBeNull();
    expect(levelEggFor(freshSave(), 7)).toBeNull();
  });
  it('level 5 (in 三只小猪, 4–6) gives an egg of the strongest ordinary monster of the next map (杰克与魔豆, 7+)', () => {
    expect(levelEggFor(freshSave(), 5)).toBe('egg_guard_goose');
  });
  it('level 10 looks ahead to the first book starting above 10 (the last book when there is none)', () => {
    const e = levelEggFor(freshSave(), 10)!;
    const m = G().common.items[e].value.pet as string;
    const byStart = [...G().regions].sort((a, b) => a.recLevel[0] - b.recLevel[0]);
    const ahead = byStart.find(r => r.recLevel[0] > 10) ?? byStart[byStart.length - 1];
    expect(Object.keys(ahead.monsters)).toContain(m);
    expect(ahead.monsters[m].boss).toBe(false);
  });
  it('never a boss, and the next elite when the child already has the first', () => {
    const s = freshSave(); givePet(s, 'guard_goose', 3);
    const e = levelEggFor(s, 5)!;
    expect(e).not.toBe('egg_guard_goose');
    expect(region('jack_beanstalk').monsters[G().common.items[e].value.pet as string].boss).toBe(false);
  });
  it('levelling up to 5 puts the egg in the bag', () => {
    const s = freshSave(); s.adventure.level = 4; s.adventure.exp = 0;
    const up = gainExp(s, expNeed(4, 0));
    expect(up?.items.egg_guard_goose).toBe(1);
    expect(s.inventory.items.egg_guard_goose).toBe(1);
  });
  it('火花狐, 泡泡蛙 and 雾翅蛾 eggs are still given at 5-level rewards', () => {
    for (const egg of ['egg_ember', 'egg_puddle', 'egg_moth']) {
      const r = G().common.levelRewards.find(x => x.items?.[egg]);
      expect(r, egg).toBeTruthy();
      expect(r!.level % 5).toBe(0);
    }
  });
});

describe('evolution lines', () => {
  it('every pet line, monsters and story pets alike, has at least 3 forms', () => {
    const roots = Object.values(G().common.pets).filter(p => petRoot(p.id) === p.id);
    for (const r of roots) expect(depth(r.id), r.id).toBeGreaterThanOrEqual(3);
    for (const id of ['red_hood', 'brick_pig', 'gold_hen', 'angry_bunny', 'sky_giant']) expect(depth(id), id).toBeGreaterThanOrEqual(3);
  });
  it('each evolved form is stronger than the form before it', () => {
    for (const e of G().common.petEvolutions) {
      const a = G().common.pets[e.from], b = G().common.pets[e.to];
      expect(b.stats.hp, e.id).toBeGreaterThan(a.stats.hp);
      expect(b.growth.atk, e.id).toBeGreaterThanOrEqual(a.growth.atk);
    }
  });
});
