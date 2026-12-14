/* Story 001: 迷雾森林 is retired. Old saves that went there still load, its gear stays usable and on sale in 三只小猪,
   and the potions only its ranger sold are sold by 李伯伯. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent } from './helpers';
import { migrate } from '../../src/core/progress/save';
import { G, region } from '../../src/core/data/content';

beforeAll(loadTestContent);

const FOREST_GEAR = ['owl_staff', 'moss_hood', 'bat_cloak', 'shell_boots', 'mist_lantern', 'moss_sword', 'night_dagger'];

describe('retired misty forest', () => {
  it('is gone from the built content', () => {
    expect(G().regions.map(r => r.id)).not.toContain('misty_forest');
  });
  it('an old save from any prior version starts from a clean character', () => {
    const s = migrate({
      version: 2, currentRegion: 'misty_forest',
      regions: { misty_forest: { chapter: 2, quests: {}, questProgress: {}, bond: {}, cleared: false, flags: {}, wins: {} } },
      daily: { day: 5, commissions: [{ id: 'c_shroom', target: 'mist_shroom', n: 3, done: 0, claimed: false }, { id: 'c_bunny', target: 'angry_bunny', n: 3, done: 1, claimed: false }] },
      inventory: { items: {}, equipment: [{ uid: 'e_1', base: 'owl_staff', quality: 'white', enhance: 3, affixes: [] }], equipped: { weapon: 'e_1' } },
    });
    expect(s.profile).toBeNull();
    expect(s.adventure.level).toBe(1);
    expect(s.inventory.equipment).toEqual([]);
  });
  it('retired forest gear remains available as ordinary gear; new sets use their own pieces', () => {
    for (const id of FOREST_GEAR) expect(G().common.equipment[id], id).toBeDefined();
    expect(Object.keys(G().common.sets).filter(id => !id.startsWith('pvp_set_'))).toHaveLength(1); // only 草原新手套: the 90 series sets are gone (equipment 3.0, 2026-12-14; the 荣誉商店's PvP sets aside)
    expect(new Set(Object.values(G().common.sets).filter(x => !x.id.startsWith('pvp_set_')).flatMap(x => x.pieces)).size).toBe(4);
  });
  it('the forest ranger\'s potions are sold by the farmer', () => {
    const farmer = region('three_pigs').npcs.farmer.shop;
    expect(farmer).toContain('rainbow_potion');
  });
});
