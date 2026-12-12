/* The 2026-11-18 pass over five systems (GDD §2.2 等级, §5.5 武器与技能, §6.1 属性点, §7.2–7.5 锻造, §8 宠物):
   level milestones, attribute points and rebirth, weapon types gating skills, enhance without breaking,
   salvage / synthesis / reroll fixes, the slower pet curve and the guard-gem refund. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave, openFeatures } from './helpers';
import { gainExp, expNeed, rebirth, petNeed, petGainExp, givePet, newEquip } from '../../src/core/progress/adventure';
import { heroPointsFree, heroPointsTotal, allocHero, allocPet, petPointGain, petPointsFree, resetPoints } from '../../src/core/progress/points';
import { enhance, failLevel, salvage, shardsFor, reroll, synthBases, synthLost } from '../../src/core/forge/forge';
import { heroStats, petInstStats, weaponType, enhanceMul } from '../../src/core/stats/stats';
import { createBattle, canUse, partyOf, weaponOk, expectedDamage } from '../../src/core/battle/battle';
import { migrate } from '../../src/core/progress/save';
import { cfg, G } from '../../src/core/data/content';
import { makeRng } from '../../src/core/rng';

beforeAll(loadTestContent);
const toLevel = (s: ReturnType<typeof freshSave>, lv: number) => { while (s.adventure.level < lv) gainExp(s, expNeed(s.adventure.level, s.adventure.rebirth)); };
const wear = (s: ReturnType<typeof freshSave>, base: string) => {
  const e = newEquip(s, base, 'white', makeRng(1)); s.inventory.equipment.push(e); s.inventory.equipped.weapon = e.uid; return e;
};

describe('level milestones (§2.2)', () => {
  it('every 5 levels gives the table reward; skills stay at their levels', () => {
    const s = freshSave(), gold0 = s.currencies.gold;
    toLevel(s, 20);
    const want: Record<string, number> = {}; let gold = 0;
    for (const r of G().common.levelRewards) if (r.level <= 20) { for (const [k, n] of Object.entries(r.items)) want[k] = (want[k] ?? 0) + n; gold += r.gold; }
    for (const [k, n] of Object.entries(want)) expect(s.inventory.items[k]).toBe(n);
    expect(s.currencies.gold - gold0).toBe(gold);
    expect(G().common.levelRewards.filter(r => r.level % 5 === 0 && r.level >= 5).length).toBe(20); // 5, 10 … 100
    expect(Object.keys(s.skills.owned)).toEqual(['strike']); // level rewards give no skills since the 2026-11-21 class pass (GDD §5)
  });
  it('a level-up reports its items, gold and points', () => {
    const s = freshSave(); toLevel(s, 4);
    const lu = gainExp(s, expNeed(4, 0))!;
    expect(lu.to).toBe(5);
    // the table's items, plus the every-5-levels elite egg (monster-eggs.test.ts)
    expect(lu.items).toEqual({ ...G().common.levelRewards.find(r => r.level === 5)!.items, egg_guard_goose: 1 });
    expect(lu.points).toBe(cfg().pointsPerLevel);
  });
});

describe('attribute points (§6.1)', () => {
  it('4 points per level (2026-12-12), each adds cfg.heroPointStats; old saves get theirs from the level', () => {
    const s = freshSave(); s.adventure.level = 12;
    expect(heroPointsFree(s)).toBe(11 * cfg().pointsPerLevel);
    const before = heroStats(s), hp = cfg().heroPointStats!;
    expect(allocHero(s, 'atk', 3)).toBe(true);
    expect(allocHero(s, 'mp')).toBe(true);
    const after = heroStats(s);
    // 攻击 points raise 物理攻击 only, 魔力 points raise 魔力 and 魔法攻击 (2026-12-03); the shared 攻击 stays
    expect(after.atk).toBe(before.atk);
    expect((after.patk ?? 0) - (before.patk ?? 0)).toBe(3 * hp.atk.patk);
    expect(after.mp - before.mp).toBe(hp.mp.mp);
    expect((after.matk ?? 0) - (before.matk ?? 0)).toBe(hp.mp.matk);
    expect(heroPointsFree(s)).toBe(11 * cfg().pointsPerLevel - 4);
    expect(allocHero(s, 'crit_rate')).toBe(false);   // not a point stat
    expect(allocHero(s, 'hp', 99)).toBe(false);      // not enough points
  });
  it('物理攻击 makes the plain attack hit harder but not a spell; 魔法攻击 the other way round', () => {
    const base = { atk: 50, def: 0 }, foe = { stats: { hp: 999, def: 20 }, element: 'none' as const };
    const dmg = (extra: Record<string, number>, spell: boolean) => expectedDamage({ stats: { ...base, ...extra }, element: 'none' }, foe, 1, spell ? 'fire' : 'none', 0, spell).lo;
    expect(dmg({ patk: 10 }, false)).toBeGreaterThan(dmg({}, false));
    expect(dmg({ patk: 10 }, true)).toBe(dmg({}, true));
    expect(dmg({ matk: 10 }, true)).toBeGreaterThan(dmg({}, true));
    expect(dmg({ matk: 10 }, false)).toBe(dmg({}, false));
  });
  it('a reset frees every point (its cost is tested in evolve-sets-drops)', () => {
    const s = freshSave(); s.adventure.level = 6; allocHero(s, 'def', 5);
    s.currencies.gold = 1e6; s.currencies.points = 1e6; s.inventory.items.forget_glass = 1;
    expect(resetPoints(s, null).ok).toBe(true);
    expect(heroPointsFree(s)).toBe(5 * cfg().pointsPerLevel);
  });
  it('rebirth clears the points and keeps 30% (rounded down) as extra points', () => {
    const s = freshSave(); s.adventure.level = 100; allocHero(s, 'hp', 50);
    expect(rebirth(s, 'fire')).toBe(true);
    const keep = Math.floor(99 * cfg().pointsPerLevel * cfg().rebirthPointKeep);
    expect(s.adventure.kept).toBe(keep);
    expect(s.adventure.alloc).toEqual({});
    expect(heroPointsTotal(s)).toBe(keep);           // level 1 again, only the kept points
    s.adventure.level = 101 - 100 + 10;
    expect(heroPointsFree(s)).toBe(keep + 10 * cfg().pointsPerLevel);
  });
  it('pets get their own points', () => {
    const s = freshSave(); s.adventure.level = 10;
    const p = givePet(s, 'sprout_bunny', 6)!;
    expect(petPointsFree(p)).toBe(5 * cfg().petPointsPerLevel);
    const atk0 = petInstStats(p).stats.patk ?? 0;
    expect(allocPet(p, 'atk', 2)).toBe(true);   // 攻击 points give a pet 物理攻击, as they do the hero
    expect(petInstStats(p).stats.patk - atk0).toBe(Math.round(2 * petPointGain(p).atk.patk));
    s.currencies.gold = 1e6; s.currencies.points = 1e6; s.inventory.items.forget_glass = 1;
    expect(resetPoints(s, p.uid).ok).toBe(true);
    expect(petPointsFree(p)).toBe(5 * cfg().petPointsPerLevel);
  });
});

describe('weapon types (§5.5, §7.1)', () => {
  it('every weapon has a type; no weapon worn = staff', () => {
    for (const e of Object.values(G().common.equipment)) if (e.slot === 'weapon') expect(['staff', 'sword', 'blade', 'hammer', 'bow']).toContain(e.wtype);
    const types = new Set(Object.values(G().common.equipment).filter(e => e.slot === 'weapon').map(e => e.wtype));
    expect(types.size).toBe(5);
    expect(weaponType(freshSave())).toBe('staff');
  });
  it('skills no longer need a matching weapon (2026-12-12); the worn weapon type is still read', () => {
    const s = freshSave(); s.adventure.level = 12; s.skills.schools = ['sword', 'blade', 'hammer', 'bow'];
    s.skills.owned.w_sword1 = 1; s.skills.owned.fireball = 1; s.skills.loadout = ['w_sword1', 'fireball'];
    let b = createBattle(s, 'f_grass', makeRng(1));
    const slash = G().common.skills.w_sword1, fire = G().common.skills.fireball;
    expect(weaponOk(b, slash)).toBe(true); expect(canUse(b, slash)).toBe(true); expect(canUse(b, fire)).toBe(true);
    wear(s, 'wood_sword');
    b = createBattle(s, 'f_grass', makeRng(1));
    expect(partyOf(b).weapon).toBe('sword');
    expect(canUse(b, slash)).toBe(true); expect(canUse(b, fire)).toBe(true);
  });
});

describe('forge (§7.2–7.5)', () => {
  it('a failed enhance keeps the level up to +safe, then drops; never breaks', () => {
    const safe = cfg().enhanceSafeLevel;
    expect(failLevel(0)).toBe(0);
    expect(failLevel(safe - 1)).toBe(safe - 1);
    expect(failLevel(safe)).toBe(safe - cfg().enhanceFailDrop);
    const s = openFeatures(freshSave()), rng = makeRng(3); s.adventure.bestLevel = 20; s.currencies.gold = 1e9; s.inventory.items.forge_stone = 9999;
    const e = newEquip(s, 'wood_wand', 'white', rng); e.enhance = 20; s.inventory.equipment.push(e);
    for (let i = 0; i < 200; i++) { const r = enhance(s, e.uid, rng); expect(r.ok).toBe(true); }
    expect(s.inventory.equipment).toContain(e);
  });
  it('enhance multiplier comes from the config', () => {
    expect(enhanceMul(10)).toBeCloseTo(1 + cfg().enhanceLinear * 10 + cfg().enhanceSquare * 100);
  });
  it('salvage gives shards; a worn piece cannot be salvaged', () => {
    const s = freshSave(), e = newEquip(s, 'straw_hat', 'blue', makeRng(2)); e.enhance = 7; s.inventory.equipment.push(e);
    const n = shardsFor(e);
    expect(n).toBe(G().common.qualities.find(q => q.id === 'blue')!.shards); // the colour's base at level 1, whatever its +N
    s.inventory.equipped.head = e.uid;
    expect(salvage(s, e.uid).ok).toBe(false);
    delete s.inventory.equipped.head;
    expect(salvage(s, e.uid)).toMatchObject({ ok: true, shards: n });
    expect(s.inventory.items.shard_blue).toBe(n);
  });
  it('synthesis never makes a legendary base, gives a rolled piece, and works for every slot', () => {
    for (const slot of ['weapon', 'head', 'body', 'hands', 'feet', 'acc'] as const) {
      const bases = synthBases(slot);
      expect(bases.length).toBeGreaterThan(0);
      expect(bases.every(b => !Object.keys(b.special).length)).toBe(true);
    }
    expect(synthLost()).toBe(1);
  });
  it('reroll never gives two affixes of the same attribute', () => {
    const s = openFeatures(freshSave()), rng = makeRng(11); s.adventure.bestLevel = 20; s.currencies.gold = 1e9; s.inventory.items.reroll_stone = 9999;
    const e = newEquip(s, 'fox_ring', 'red', rng); s.inventory.equipment.push(e);
    e.affixes[0].locked = true;
    for (let i = 0; i < 200; i++) { reroll(s, e.uid, rng); expect(new Set(e.affixes.map(a => a.attr)).size).toBe(e.affixes.length); }
  });
});

describe('pets (§8)', () => {
  it('pet exp curve comes from the config: about 8 same-level monsters a level', () => {
    for (const L of [5, 12, 30]) {
      const monster = 6 * L * L + 4, kills = petNeed(L) / (monster * cfg().petExpRate);
      expect(kills).toBeGreaterThan(6.5); expect(kills).toBeLessThan(9);
    }
  });
  it('a pet stays at most petLevelLead above the hero', () => {
    const s = freshSave(); s.adventure.level = 3;
    const p = givePet(s, 'sprout_bunny', 3)!;
    petGainExp(s, p.uid, 1e9);
    expect(p.level).toBe(3 + cfg().petLevelLead);
  });
});

describe('equipment v2 resets old saves', () => {
  it('does not carry old inventory or currencies into a fresh save', () => {
    const s = migrate({ version: 1, currencies: { gold: 10, points: 0 }, inventory: { items: { gem_1: 2, gem_4: 1, potion_s: 3 }, equipment: [], equipped: {} } });
    expect(s.currencies.gold).toBe(cfg().startGold);
    expect(s.inventory.items).toEqual({});
    expect(Object.values(G().common.items).some(i => i.id.startsWith('gem_'))).toBe(false);
  });
});
