/* The 2026-11-19 mystery egg pass (GDD §8): an egg never says which pet is inside (its name and its description; the
   bag's detail text and the hatch screen are checked in the game); the pet is only shown when it hatches. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent } from './helpers';
import { petLine } from '../../src/core/progress/evolve';
import { G } from '../../src/core/data/content';

beforeAll(loadTestContent);
const eggs = () => Object.values(G().common.items).filter(i => i.kind === 'egg');
/** every name of the pet line an egg hatches into */
const names = (pet: string) => petLine(pet).map(id => G().common.pets[id].name);

describe('eggs keep their secret', () => {
  it('no egg\'s name or description names its pet or any of its forms', () => {
    expect(eggs().length).toBeGreaterThan(20);
    for (const e of eggs()) for (const n of names(String(e.value.pet))) {
      expect(e.name, e.id).not.toContain(n);
      expect(e.desc, e.id).not.toContain(n);
    }
  });
  it('a boss egg still looks special', () => {
    expect(G().common.items.egg_faded_wolf.name).not.toBe(G().common.items.egg_angry_bunny.name);
  });
});
