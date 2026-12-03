/* The bag shows the best quality first, for equipment and items (GDD §7.1 背包排序). */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent } from './helpers';
import { sortEquip, sortItems } from '../../src/core/progress/bag';
import { G } from '../../src/core/data/content';
import type { EquipInstance } from '../../src/core/progress/save';
import type { Quality } from '../../src/core/data/types';

beforeAll(loadTestContent);

const piece = (uid: string, base: string, quality: Quality, enhance = 0): EquipInstance => ({ uid, base, quality, enhance, affixes: [] });

describe('bag order', () => {
  it('puts equipment of a better quality first, then the higher +N', () => {
    const base = Object.keys(G().common.equipment)[0];
    const list = [piece('a', base, 'white', 5), piece('b', base, 'red'), piece('c', base, 'blue', 1), piece('d', base, 'blue', 3), piece('e', base, 'green')];
    expect(sortEquip(list).map(e => e.uid)).toEqual(['b', 'd', 'c', 'e', 'a']);
    expect(list.map(e => e.uid)).toEqual(['a', 'b', 'c', 'd', 'e']); // the save's own list is not reordered
  });
  it('puts items of a better quality first; every item has a quality from the table', () => {
    for (const i of Object.values(G().common.items)) expect(['white', 'green', 'blue', 'purple', 'orange', 'red'], i.id).toContain(i.quality);
    const out = sortItems(['potion_s', 'shard_red', 'evo_stone', 'egg_ember', 'shard_white', 'reroll_stone', 'book_hammer_quake']);
    expect(out).toEqual(['shard_red', 'evo_stone', 'egg_ember', 'book_hammer_quake', 'reroll_stone', 'potion_s', 'shard_white']);
  });
});
