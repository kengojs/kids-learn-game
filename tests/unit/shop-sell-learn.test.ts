/* The 2026-11-19 shop pass (GDD §7.4 商店): bag items can be sold for gold, skills are learned straight from 书爷爷
   (no scroll in the bag), and set gear only drops from monsters (no shop sells it). */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { buy, priceOf, itemSellPrice, sellItem } from '../../src/core/progress/shop';
import { cfg, G, region } from '../../src/core/data/content';
import { makeRng } from '../../src/core/rng';
import { dropSetEquip } from '../../src/core/forge/forge';

beforeAll(loadTestContent);
const REGIONS = () => G().regions.map(r => r.id); // every storybook, new ones included
const shops = () => REGIONS().flatMap(id => Object.values(region(id).npcs).flatMap(n => n.shop));
const setPieces = () => new Set(Object.values(G().common.sets).filter(s => s.school).flatMap(s => s.pieces));

describe('selling bag items', () => {
  it('a shop item sells for a share of its gold price', () => {
    expect(itemSellPrice('potion_m')).toBe(Math.round(G().common.items.potion_m.price * cfg().itemSellRate));
  });
  it('an item with no gold price sells by its quality', () => {
    const it = G().common.items.reroll_stone;
    expect(itemSellPrice('reroll_stone')).toBe(cfg().itemSellByQuality[it.quality!]);
  });
  it('itemSellOverride prices come first (shards: a tenth, 2026-12-11)', () => {
    for (const [id, g] of Object.entries(cfg().itemSellOverride)) expect(itemSellPrice(id)).toBe(g);
    expect(itemSellPrice('shard_red')).toBeLessThan(cfg().itemSellByQuality.red);
  });
  it('story keepsakes, keys and eggs cannot be sold', () => {
    for (const id of ['memento_feather', 'soft_feather', 'egg_ember']) expect(itemSellPrice(id)).toBe(0);
    const s = freshSave(); s.inventory.items.memento_feather = 1; const g = s.currencies.gold;
    expect(sellItem(s, 'memento_feather', 1).ok).toBe(false);
    expect(s.inventory.items.memento_feather).toBe(1);
    expect(s.currencies.gold).toBe(g);
  });
  it('selling takes the items and pays the gold; never more than you have', () => {
    const s = freshSave(); s.inventory.items.potion_s = 3; const g = s.currencies.gold, each = itemSellPrice('potion_s');
    expect(sellItem(s, 'potion_s', 2)).toMatchObject({ ok: true, gold: each * 2 });
    expect(s.inventory.items.potion_s ?? 0).toBe(1);
    expect(s.currencies.gold).toBe(g + each * 2);
    expect(sellItem(s, 'potion_s', 5)).toMatchObject({ ok: true, gold: each }); // only the one left
    expect(s.inventory.items.potion_s ?? 0).toBe(0);
    expect(sellItem(s, 'potion_s', 1).ok).toBe(false);
  });
});

describe('learning skills from 书爷爷', () => {
  it('no shop sells a skill scroll; 书爷爷 teaches skills instead', () => {
    for (const e of shops()) expect(G().common.items[e]?.kind).not.toBe('book');
    expect(region('xinxin_meadow').npcs.chief.shop).not.toContain('skill:heal_song'); // 治愈之歌 is gone (2026-12-03)
  });
  it('learning costs study points and puts the skill on the hero, nothing in the bag', () => {
    const s = freshSave(), need = G().common.skills.w_sword1.learnPoints;
    s.adventure.level = 10; s.skills.schools = ['sword', 'blade', 'hammer', 'bow'];
    expect(priceOf('skill:w_sword1')).toEqual({ gold: 0, points: need });
    s.currencies.points = need;
    expect(buy(s, 'skill:w_sword1', 'points', makeRng(1)).ok).toBe(true);
    expect(s.skills.owned.w_sword1).toBe(1);
    expect(s.currencies.points).toBe(0);
    expect(Object.keys(s.inventory.items).some(k => k.startsWith('book_') && s.inventory.items[k] > 0)).toBe(false);
  });
  it('a skill already learned is not charged again', () => {
    const s = freshSave(); s.adventure.level = 10; s.skills.schools = ['sword', 'blade', 'hammer', 'bow']; s.skills.owned.w_sword1 = 1; s.currencies.points = 1000;
    expect(buy(s, 'skill:w_sword1', 'points', makeRng(1)).ok).toBe(false);
    expect(s.currencies.points).toBe(1000);
  });
  it('a 通用 skill can be learned at any magic rank (ranks gate nothing; class skills: skill-classes.test.ts)', () => {
    const s = freshSave(); s.currencies.points = 1000; s.rank = 0;
    for (const k of Object.values(G().common.skills).filter(x => x.learnPoints > 0 && x.cls === '')) {
      expect(buy(s, 'skill:' + k.id, 'points', makeRng(1)).ok, k.id).toBe(true);
      expect(s.skills.owned[k.id]).toBe(1);
    }
  });
});

describe('set gear comes from monsters', () => {
  it('no shop sells a piece of a set', () => {
    const sets = setPieces();
    for (const e of shops()) if (e.startsWith('equip:')) expect(sets.has(e.slice(6)), e).toBe(false);
  });
  it('generates all series and makes class-prioritized set drops', () => {
    const sets = Object.values(G().common.sets).filter(s => s.school);
    expect(sets).toHaveLength(90);
    expect(new Set(sets.flatMap(s => s.pieces)).size).toBe(450);
    const s = freshSave(); s.skills.schools = ['sword', 'blade', 'hammer', 'bow'];
    let found = null;
    for (let seed=1;seed<500&&!found;seed++) found = dropSetEquip(s, 23, 'weapon', makeRng(seed));
    expect(found).not.toBeNull();
    expect(G().common.equipment[found!.base].setId).toMatch(/^set_03_(sword|blade|hammer|bow)$/);
  });
});
