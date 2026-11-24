/* The 5-second clear animation (GDD §10.7): its cast comes from the region's data. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { clearCast } from '../../src/story/story';
import { region } from '../../src/core/data/content';
import { heroAvatar } from '../../src/core/progress/save';

beforeAll(loadTestContent);

describe('clear animation cast', () => {
  it('Little Red Riding Hood: the hero first, then the companions, then the story pet last', () => {
    const s = freshSave(), cast = clearCast('xinxin_meadow', s).map(c => c.id);
    expect(cast[0]).toBe(heroAvatar(s));
    expect(cast).toContain('lulu');
    expect(cast[cast.length - 1]).toBe('red_hood');
  });
  it('every region gets a cast of at least the hero, and only companions as NPCs', () => {
    for (const id of ['xinxin_meadow', 'three_pigs', 'jack_beanstalk']) {
      const r = region(id), cast = clearCast(id, freshSave());
      expect(cast.length).toBeGreaterThanOrEqual(1);
      for (const c of cast.slice(1)) if (r.npcs[c.id]) expect(r.npcs[c.id].companion).toBe(true);
    }
  });
});
