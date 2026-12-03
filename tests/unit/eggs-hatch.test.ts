/* The 2026-11-19 egg pass (GDD §8): which eggs drop where moved to monster-eggs.test.ts; hatching has no
   magic-rank or knowledge gate, it is a quiz of cfg.hatchQuestions questions that must all be right (a wrong answer
   keeps the egg). Magic ranks gate nothing for now. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { givePet } from '../../src/core/progress/adventure';
import { hatchCheck, hatchEgg, useItem } from '../../src/core/progress/shop';
import { cfg, G } from '../../src/core/data/content';
import { makeRng } from '../../src/core/rng';

beforeAll(loadTestContent);

// which eggs drop where: tests/unit/monster-eggs.test.ts (every monster drops its own egg)

describe('hatching is a quiz', () => {
  const egg = 'egg_ember';
  it('asks 5 questions', () => { expect(cfg().hatchQuestions).toBe(5); });
  it('tapping the egg in the bag does not hatch it by itself', () => {
    const s = freshSave(); s.inventory.items[egg] = 1;
    expect(useItem(s, egg).ok).toBe(false);
    expect(s.inventory.items[egg]).toBe(1);
  });
  it('all answers right: the pet hatches and the egg is used, with no rank or knowledge needed', () => {
    const s = freshSave(); s.inventory.items[egg] = 1; s.rank = 0;
    expect(hatchCheck(s, egg).ok).toBe(true);
    const r = hatchEgg(s, egg, true, makeRng(2));
    expect(r.ok).toBe(true);
    expect(s.pets.some(p => p.base === 'ember_kit')).toBe(true);
    expect(s.inventory.items[egg] ?? 0).toBe(0);
  });
  it("a hatched pet always starts at level 1, whatever the hero's level (2026-12-04)", () => {
    const s = freshSave(); s.adventure.level = 40; s.inventory.items[egg] = 1;
    expect(hatchEgg(s, egg, true, makeRng(2)).ok).toBe(true);
    expect(s.pets.find(p => p.base === 'ember_kit')?.level).toBe(1);
  });
  it('a wrong answer keeps the egg so the child can try again', () => {
    const s = freshSave(); s.inventory.items[egg] = 1;
    expect(hatchEgg(s, egg, false, makeRng(2)).ok).toBe(false);
    expect(s.inventory.items[egg]).toBe(1);
    expect(s.pets.some(p => p.base === 'ember_kit')).toBe(false);
    expect(hatchCheck(s, egg).ok).toBe(true);
  });
  it('an egg of a pet you already have hatches a second one (pet-aptitude.test.ts)', () => {
    const s = freshSave(); s.inventory.items[egg] = 1; givePet(s, 'ember_kit', 3);
    expect(hatchCheck(s, egg).ok).toBe(true);
  });
  it('egg pets have no knowledge gate any more', () => {
    for (const e of Object.values(G().common.items).filter(i => i.kind === 'egg')) expect(G().common.pets[String(e.value.pet)].require).toBeFalsy();
  });
});
