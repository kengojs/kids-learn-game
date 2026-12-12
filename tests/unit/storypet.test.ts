/* A finished fairy tale gives its own pet: once, also to saves that finished it earlier, and it can fight. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { grantStoryPet, storyPetRegion } from '../../src/story/story';
import { G, region } from '../../src/core/data/content';
import { regionState } from '../../src/core/progress/save';

beforeAll(loadTestContent);
const R = 'xinxin_meadow';

describe('story pets', () => {
  it('every story pet is a real pet with a skill, and Little Red Riding Hood gives one', () => {
    const id = region(R).storyPet;
    expect(id).toBe('red_hood');
    const d = G().common.pets[id];
    expect(G().common.skills[d.skill]).toBeTruthy();
    expect(d.require).toBeFalsy();               // only the story gives it
    expect(storyPetRegion(id)?.id).toBe(R);
    expect(storyPetRegion('sprout_bunny')).toBeNull();
  });
  it('comes only once the tale is finished, only once, at level 1 whatever the hero\'s level', () => {
    const s = freshSave();
    s.adventure.level = 7;
    expect(grantStoryPet(s, R)).toBeNull();      // not finished yet
    regionState(R).cleared = true;               // also how an older save that finished the tale looks
    const p = grantStoryPet(s, R)!;
    expect(p.base).toBe('red_hood');
    expect(p.level).toBe(1);
    expect(p.exp).toBe(0);
    expect(s.pets.filter(x => x.base === 'red_hood')).toHaveLength(1);
    expect(grantStoryPet(s, R)).toBeNull();      // not twice
    expect(s.pets.filter(x => x.base === 'red_hood')).toHaveLength(1);
  });
  it('a hero with no pet yet gets it as the first pet', () => {
    const s = freshSave();
    s.pets = []; s.activePet = null;
    regionState(R).cleared = true;
    const p = grantStoryPet(s, R)!;
    expect(s.activePet).toBe(p.uid);
  });
  it('a region without a story pet gives nothing', () => {
    const s = freshSave(), r = region('three_pigs'), keep = r.storyPet;
    r.storyPet = '';
    try {
      regionState('three_pigs').cleared = true;
      expect(grantStoryPet(s, 'three_pigs')).toBeNull();
    } finally { r.storyPet = keep; }
  });
});
