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
  it('an old save that played the forest loads without its progress and keeps its gear', () => {
    const s = migrate({
      version: 2, currentRegion: 'misty_forest',
      regions: { misty_forest: { chapter: 2, quests: {}, questProgress: {}, bond: {}, cleared: false, flags: {}, wins: {} } },
      daily: { day: 5, commissions: [{ id: 'c_shroom', target: 'mist_shroom', n: 3, done: 0, claimed: false }, { id: 'c_bunny', target: 'angry_bunny', n: 3, done: 1, claimed: false }] },
      inventory: { items: {}, equipment: [{ uid: 'e_1', base: 'owl_staff', quality: 'white', enhance: 3, affixes: [] }], equipped: { weapon: 'e_1' } },
    });
    expect(s.regions.misty_forest).toBeUndefined();
    expect(s.currentRegion).toBe('xinxin_meadow');
    expect(s.daily.commissions.map(c => c.id)).toEqual(['c_bunny']);
    expect(s.inventory.equipped.weapon).toBe('e_1');
    expect(G().common.equipment.owl_staff).toBeDefined();
  });
  it('every forest piece still exists: the plain white ones are sold by the mason, the set pieces drop in 三只小猪', () => {
    for (const id of FOREST_GEAR) expect(G().common.equipment[id], id).toBeDefined();
    const mason = region('three_pigs').npcs.mason.shop, sets = new Set(Object.values(G().common.sets).flatMap(x => x.pieces));
    const drops = new Set(Object.values(region('three_pigs').monsters).flatMap(m => m.drops.map(d => d.item)));
    for (const id of FOREST_GEAR.filter(x => G().common.equipment[x].quality === 'white'))
      expect(sets.has(id) ? drops : mason, id).toContain('equip:' + id);
  });
  it('the forest ranger\'s potions are sold by the farmer', () => {
    const farmer = region('three_pigs').npcs.farmer.shop;
    expect(farmer).toContain('revive_bell');
    expect(farmer).toContain('rainbow_potion');
  });
});
