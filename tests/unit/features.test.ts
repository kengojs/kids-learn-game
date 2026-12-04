/* 功能按书开放 (GDD §2.4, 2026-12-04): 伙伴 after book 1, 地宫 / 组队 / PK after book 2, 锻造 after book 3, 宝石镶嵌 after
   book 4; saves from before keep what they had (save migration 10 → 11). */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { cfg } from '../../src/core/data/content';
import { makeRng } from '../../src/core/rng';
import { migrate, newSave, SAVE_VERSION, type SaveData } from '../../src/core/progress/save';
import { FEATURES, featureBook, featureOpen, featureLockText, featuresToAnnounce } from '../../src/core/progress/features';
import { enhance, newEquip, socketGem } from '../../src/core/forge/forge';
import { dungeonUnlocked } from '../../src/core/progress/dungeon';
import { pkOpen } from '../../src/core/battle/pk';

beforeAll(loadTestContent);

/** mark a storybook as finished */
const finish = (s: SaveData, id: string) => { s.regions[id] = { chapter: 0, quests: {}, questProgress: {}, bond: {}, cleared: true, flags: {}, wins: {} }; };

describe('features open with the storybooks', () => {
  it('reads the opening book of every feature from the config table', () => {
    expect(cfg().features).toEqual({ social: 'xinxin_meadow', dungeon: 'three_pigs', pk: 'three_pigs', forge: 'jack_beanstalk', socket: 'billy_goats' });
    for (const id of FEATURES) expect(featureBook(id)).not.toBe('');
  });
  it('a new hero has none of them, however high the level; each opens when its book is finished', () => {
    const s = freshSave();
    s.adventure.level = s.adventure.bestLevel = 40;
    for (const id of FEATURES) expect(featureOpen(s, id), id).toBe(false);
    finish(s, 'xinxin_meadow');
    expect(FEATURES.filter(id => featureOpen(s, id))).toEqual(['social']);
    finish(s, 'three_pigs');
    expect(FEATURES.filter(id => featureOpen(s, id))).toEqual(['social', 'dungeon', 'pk']);
    expect(dungeonUnlocked(s) && pkOpen(s)).toBe(true);
    finish(s, 'jack_beanstalk');
    expect(featureOpen(s, 'forge') && !featureOpen(s, 'socket')).toBe(true);
    finish(s, 'billy_goats');
    expect(featureOpen(s, 'socket')).toBe(true);
  });
  it('names the book in the lock text', () => {
    expect(featureLockText('forge')).toBe('读完第 3 本《杰克与魔豆》的故事，就能用锻造了');
    expect(featureLockText('socket')).toContain('第 4 本《三只山羊过桥》');
  });
  it('the forge and gem actions refuse until their book is finished', () => {
    const s = freshSave();
    s.adventure.level = s.adventure.bestLevel = 20; s.currencies.gold = 1e6; s.inventory.items.forge_stone = 9;
    const e = newEquip(s, 'grass_wand', 'blue', makeRng(1)); s.inventory.equipment.push(e); e.sockets = [null];
    s.inventory.items.gear_gem_ruby_1 = 1;
    expect(enhance(s, e.uid, makeRng(2))).toEqual({ ok: false, why: featureLockText('forge') });
    expect(socketGem(s, e.uid, 0, 'gear_gem_ruby_1')).toEqual({ ok: false, why: featureLockText('socket') });
    finish(s, 'jack_beanstalk');
    expect(enhance(s, e.uid, makeRng(2)).ok).toBe(true);
    expect(socketGem(s, e.uid, 0, 'gear_gem_ruby_1').ok).toBe(false);
    finish(s, 'billy_goats');
    expect(socketGem(s, e.uid, 0, 'gear_gem_ruby_1').ok).toBe(true);
  });
  it('announces each opened feature once, in opening order', () => {
    const s = freshSave(), seen = new Set<string>();
    finish(s, 'xinxin_meadow'); finish(s, 'three_pigs');
    expect(featuresToAnnounce(s, id => seen.has(id))).toEqual(['social', 'dungeon', 'pk']);
    seen.add('feature:social'); seen.add('feature:dungeon');
    expect(featuresToAnnounce(s, id => seen.has(id))).toEqual(['pk']);
  });
});

describe('save migration 10 → 11 keeps what an older save had', () => {
  /** a version-10 save at this level */
  const old = (level: number, edit: (d: Record<string, any>) => void = () => {}) => {
    const d = JSON.parse(JSON.stringify(newSave(0))) as Record<string, any>;
    d.version = 10; d.profile = { heroName: '老玩家', avatar: 'avatar_01', createdAt: 0, playerId: 'p_old' };
    d.adventure.level = d.adventure.bestLevel = level;
    edit(d);
    return migrate(d);
  };
  it('a level-3 save keeps 伙伴 only', () => {
    const s = old(3);
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.features).toEqual(['social']);
    expect(FEATURES.filter(id => featureOpen(s, id))).toEqual(['social']);
  });
  it('a level-6 save keeps 地宫 and PK; a level-12 save everything; none of it is announced again', () => {
    expect(old(6).features).toEqual(['social', 'dungeon', 'pk']);
    const s = old(12);
    expect(FEATURES.every(id => featureOpen(s, id))).toBe(true);
    expect(featuresToAnnounce(s, id => (s.settings.guides ?? []).includes(id))).toEqual([]);
  });
  it('a rebirth keeps the forge even at a low level; a save with no hero gets nothing', () => {
    expect(old(2, d => { d.adventure.rebirth = 1; }).features).toContain('forge');
    const blank = JSON.parse(JSON.stringify(newSave(0))); blank.version = 10;
    expect(migrate(blank).features ?? []).toEqual([]);
  });
});
