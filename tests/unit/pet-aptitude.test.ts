/* The 2026-11-19 pet aptitude pass (GDD §8): a pet the child hatches rolls each starting stat at cfg.petStatRoll
   (50%–100%) of the species' table value (the table is the best possible), and one growth rate (成长率) in
   cfg.petGrowthRoll that scales both its per-level growth and what each attribute point gives it. Story friends and
   the starter keep full aptitude. The same species can be kept more than once (up to cfg.petMax pets), pets can be
   renamed, and one can be released. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { givePet, rollEgg } from '../../src/core/progress/adventure';
import { hatchCheck, hatchEgg } from '../../src/core/progress/shop';
import { petPointGain } from '../../src/core/progress/points';
import { petInstStats, curveAt } from '../../src/core/stats/stats';
import { growthRate, aptStat, petName, renamePet, releasePet, petGrade } from '../../src/core/progress/pets';
import { cfg, G } from '../../src/core/data/content';
import { makeRng, type Rng } from '../../src/core/rng';
import type { PetInstance } from '../../src/core/progress/save';

beforeAll(loadTestContent);
const lucky = { ...makeRng(1), chance: () => true, pick: <T>(a: T[]) => a[0] } as unknown as Rng;
const KEYS = ['hp', 'atk', 'def', 'spd'];

describe('starting stats roll 50%–100% of the table', () => {
  it('the ranges are data: starting stats 0.5–1.0, growth rate inside 0–1', () => {
    expect(cfg().petStatRoll).toEqual([0.5, 1]);
    const [lo, hi] = cfg().petGrowthRoll;
    expect(lo).toBeGreaterThan(0); expect(hi).toBe(1); expect(lo).toBeLessThan(hi);
  });
  it('every hatched pet\'s rolls stay inside the ranges, and they really vary', () => {
    const all: number[] = [], rates: number[] = [];
    const species = G().common.pets.ember_kit.rate; // 2026-12-11: the final rate = species rate × own aptitude
    for (let seed = 1; seed <= 150; seed++) {
      const p = givePet(freshSave(), 'ember_kit', 5, makeRng(seed))!;
      for (const k of KEYS) { const v = aptStat(p, k); expect(v).toBeGreaterThanOrEqual(0.5); expect(v).toBeLessThanOrEqual(1); all.push(v); }
      const r = growthRate(p);
      expect(r).toBeGreaterThanOrEqual(cfg().petGrowthRoll[0] * species - 0.01); expect(r).toBeLessThanOrEqual(species + 0.01);
      rates.push(r);
    }
    expect(Math.min(...all)).toBeLessThan(0.6); expect(Math.max(...all)).toBeGreaterThan(0.95);
    expect(Math.max(...rates) - Math.min(...rates)).toBeGreaterThan(0.2);
  });
  it('a level-1 pet has table × its roll; each level adds table growth × its growth rate', () => {
    const d = G().common.pets.ember_kit;
    const p: PetInstance = { uid: 'p1', base: 'ember_kit', level: 1, exp: 0, apt: { stats: { hp: 0.5, atk: 1, def: 0.8, spd: 0.6 }, rate: 0.8 } };
    expect(petInstStats(p).stats.atk).toBe(Math.round(d.stats.atk + (d.passive.atk ?? 0)));
    const at1 = petInstStats(p).stats.hp;
    // 体力 × cfg.petBulk at the pet's level (2026-12-15)
    expect(at1).toBe(Math.round(d.stats.hp * 0.5 * curveAt(cfg().petBulk, 1)));
    const p11 = { ...p, level: 11 }, rate = growthRate(p);
    expect(petInstStats(p11).stats.hp).toBe(Math.round((d.stats.hp * 0.5 + d.growth.hp * rate * 10) * curveAt(cfg().petBulk, 11)));
  });
  it('story friends and the starter keep full aptitude: their aptitude is 1, the species rate still applies', () => {
    const s = freshSave(), p = givePet(s, 'red_hood', 5)!;
    expect(aptStat(p, 'hp')).toBe(1); expect(growthRate(p)).toBe(G().common.pets.red_hood.rate);
  });
  it('the grade reads the whole roll: all full is the best grade, all lowest the worst', () => {
    expect(petGrade({ stats: { hp: 1, atk: 1, def: 1, spd: 1 }, rate: 1 })).not.toBe(petGrade({ stats: { hp: 0.5, atk: 0.5, def: 0.5, spd: 0.5 }, rate: cfg().petGrowthRoll[0] }));
  });
});

describe('the growth rate also sizes what an attribute point gives', () => {
  it('a pet with growth rate 0.7 gets 70% of what the same pet at 1.0 gets per point', () => {
    const st = { hp: 0.9, atk: 0.9, def: 0.9, spd: 0.9 };
    const a = petPointGain({ uid: 'a', base: 'ember_kit', level: 5, exp: 0, apt: { stats: st, rate: 1 } });
    const b = petPointGain({ uid: 'b', base: 'ember_kit', level: 5, exp: 0, apt: { stats: st, rate: 0.7 } });
    expect(b.atk.patk / a.atk.patk).toBeCloseTo(0.7, 1);
    expect(b.hp.hp / a.hp.hp).toBeCloseTo(0.7, 1);
  });
});

describe('old saves', () => {
  it('a pet rolled under the old rules (multipliers 0.9–1.1 per stat and per growth) reads inside the new ranges', () => {
    const p = { uid: 'o', base: 'ember_kit', level: 5, exp: 0, apt: { stats: { hp: 1.08, atk: 0.92, def: 1, spd: 1 }, growth: { hp: 0.9, atk: 1.1, def: 1, spd: 1 } } } as unknown as PetInstance;
    expect(aptStat(p, 'hp')).toBe(1); expect(aptStat(p, 'atk')).toBe(0.92);
    expect(growthRate(p)).toBe(G().common.pets.ember_kit.rate); // mean 1.0 of the aptitude × the species rate
  });
});

describe('more than one of a species', () => {
  it('a second egg of a pet you already have hatches into a second pet with its own roll', () => {
    const s = freshSave(); s.inventory.items.egg_ember = 1;
    givePet(s, 'ember_kit', 3, makeRng(7));
    expect(hatchCheck(s, 'egg_ember').ok).toBe(true);
    expect(hatchEgg(s, 'egg_ember', true, makeRng(8)).ok).toBe(true);
    const two = s.pets.filter(p => p.base === 'ember_kit');
    expect(two).toHaveLength(2);
    expect(two[0].uid).not.toBe(two[1].uid);
    expect(JSON.stringify(two[0].apt)).not.toBe(JSON.stringify(two[1].apt));
  });
  it('a monster still drops its egg when you already have that pet (only not while one is in the bag)', () => {
    const s = freshSave(); givePet(s, 'angry_bunny', 3, makeRng(1));
    expect(rollEgg(s, 'angry_bunny', false, lucky)).toBe('egg_angry_bunny');
    s.inventory.items.egg_angry_bunny = 1;
    expect(rollEgg(s, 'angry_bunny', false, lucky)).toBeNull();
  });
  it('story friends are still given only once', () => {
    const s = freshSave(); givePet(s, 'red_hood', 5);
    expect(givePet(s, 'red_hood', 5)).toBeNull();
  });
  it('no more hatching once cfg.petMax pets are kept', () => {
    const s = freshSave(); s.inventory.items.egg_ember = 1;
    for (let i = 0; i < cfg().petMax; i++) givePet(s, 'angry_bunny', 1, makeRng(i + 1));
    expect(s.pets).toHaveLength(cfg().petMax);
    expect(hatchCheck(s, 'egg_ember').ok).toBe(false);
  });
});

describe('renaming and releasing', () => {
  it('a pet can be renamed (trimmed, at most 8 characters); an empty name goes back to the species name', () => {
    const s = freshSave(), p = givePet(s, 'ember_kit', 3, makeRng(1))!;
    expect(petName(p)).toBe(G().common.pets.ember_kit.name);
    expect(renamePet(s, p.uid, '  小火苗  ').ok).toBe(true);
    expect(petName(p)).toBe('小火苗');
    renamePet(s, p.uid, '一二三四五六七八九十');
    expect(petName(p)).toBe('一二三四五六七八');
    renamePet(s, p.uid, '   ');
    expect(petName(p)).toBe(G().common.pets.ember_kit.name);
  });
  it('a pet can be released, but not the one going first, not a story friend, and not the last one', () => {
    const s = freshSave();
    const a = givePet(s, 'ember_kit', 3, makeRng(1))!; // becomes the active pet
    expect(releasePet(s, a.uid).ok).toBe(false); // the last one, and going first
    const b = givePet(s, 'angry_bunny', 3, makeRng(2))!, tale = givePet(s, 'red_hood', 3)!;
    expect(releasePet(s, tale.uid).ok).toBe(false);
    expect(releasePet(s, a.uid).ok).toBe(false);
    expect(releasePet(s, b.uid).ok).toBe(true);
    expect(s.pets.some(p => p.uid === b.uid)).toBe(false);
  });
});
