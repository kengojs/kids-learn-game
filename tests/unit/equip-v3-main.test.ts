/* Equipment 3.0 step 4, second pass (user 2026-12-14; design/skills-equipment-v3.md §5, §11-4, GDD §7.0.1):
   主属性 are attribute points and 体力 / 魔力, more rows for better colours and higher levels; the old series sets are gone
   and their pieces come back as orange plain pieces (save migration 16); 晨风分光弓 follows 普通攻击, 重击 and 连击;
   every book has a 手 and a 饰品 base. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { cfg, G } from '../../src/core/data/content';
import { newEquip, plainBaseFor, pieceLevel } from '../../src/core/forge/forge';
import { equipStats, heroStats, mainCount, pieceBase, pointStatsOf, physAtk, magicAtk } from '../../src/core/stats/stats';
import { heroPointGain } from '../../src/core/progress/points';
import { createBattle, beginRound, runRound, heroOf, living, type Commands } from '../../src/core/battle/battle';
import { dungeonBattle } from '../../src/core/progress/dungeon';
import { migrate, SAVE_VERSION, type EquipInstance } from '../../src/core/progress/save';
import { makeRng } from '../../src/core/rng';

beforeAll(loadTestContent);

describe('主属性 rows (§5)', () => {
  it('a piece shows more rows for a better colour: white 2, blue 3, orange 4, red 5', () => {
    expect([mainCount('white', 1), mainCount('blue', 1), mainCount('orange', 1), mainCount('red', 1)]).toEqual([2, 3, 4, 5]);
    const s = freshSave();
    expect(Object.keys(pieceBase(newEquip(s, 'straw_hat', 'white', makeRng(1))))).toEqual(cfg().mainTemplate.head.slice(0, 2));
    expect(Object.keys(pieceBase(newEquip(s, 'straw_hat', 'red', makeRng(1))))).toEqual(cfg().mainTemplate.head);
  });
  it('and one more from level 40, never above 5', () => {
    expect(mainCount('purple', 39)).toBe(3);
    expect(mainCount('purple', 40)).toBe(4);
    expect(mainCount('red', 60)).toBe(5);
    const e = newEquip(freshSave(), 'straw_hat', 'purple', makeRng(1), { level: 45 });
    expect(pieceLevel(e)).toBe(45);
    expect(Object.keys(pieceBase(e))).toHaveLength(4);
  });
  it('a better colour also makes each row bigger', () => {
    const s = freshSave();
    const w = equipStats(newEquip(s, 'straw_hat', 'white', makeRng(1), { plain: true }));
    const r = equipStats(newEquip(s, 'straw_hat', 'red', makeRng(1), { plain: true }));
    expect(r.pt_hp).toBeGreaterThan(w.pt_hp * 3);
  });
  it('relics keep all their own stats', () => {
    const relic = Object.values(G().common.equipment).find(e => e.effectId)!;
    expect(pieceBase(newEquip(freshSave(), relic.id, 'orange', makeRng(1)))).toEqual(relic.stats);
  });
});

describe('attribute points on gear count as allocated points', () => {
  it('攻击点 gives 物理攻击, 魔力点 gives 魔力 and 魔法攻击, 体力点 gives 体力 (heroPointStats)', () => {
    const got = pointStatsOf({ pt_atk: 3, pt_mp: 2, pt_hp: 1 });
    expect(got.patk).toBeCloseTo(3 * heroPointGain('atk').patk);
    expect(got.matk).toBeCloseTo(2 * heroPointGain('mp').matk);
    expect(got.mp).toBeCloseTo(2 * heroPointGain('mp').mp);
    expect(got.hp).toBeCloseTo(heroPointGain('hp').hp);
  });
  it('a sword leads with 攻击点 and a staff with 魔力点; neither gives the other path\'s point (A plan, 2026-12-15)', () => {
    const sword = freshSave(), b1 = heroStats(sword);
    const e = newEquip(sword, 'wood_sword', 'blue', makeRng(3), { plain: true });
    sword.inventory.equipment.push(e); sword.inventory.equipped.weapon = e.uid;
    const a1 = heroStats(sword), st = equipStats(e);
    expect(Object.keys(pieceBase(e))[0]).toBe('pt_atk');
    expect(st.pt_mp ?? 0).toBe(0);
    expect(physAtk(a1) - physAtk(b1)).toBeCloseTo(Math.round(st.pt_atk * heroPointGain('atk').patk), -1);
    expect(a1.hp).toBeGreaterThan(b1.hp); // its second row is 体力点
    const staff = freshSave(), b2 = heroStats(staff);
    const w = newEquip(staff, 'wood_wand', 'blue', makeRng(3), { plain: true });
    staff.inventory.equipment.push(w); staff.inventory.equipped.weapon = w.uid;
    expect(Object.keys(pieceBase(w))[0]).toBe('pt_mp');
    expect(equipStats(w).pt_atk ?? 0).toBe(0);
    expect(magicAtk(heroStats(staff))).toBeGreaterThan(magicAtk(b2));
  });
});

describe('bases (§5)', () => {
  it('every book has a 手 and a 饰品 base of its own', () => {
    for (const r of G().regions) {
      const own = Object.values(G().common.equipment).filter(e => e.region === r.id && e.quality === 'white');
      expect(own.some(e => e.slot === 'hands'), r.id).toBe(true);
      expect(own.some(e => e.slot === 'acc'), r.id).toBe(true);
    }
  });
  it('the old series sets are gone; 草原新手套, 虹光套装 and the PvP sets stay', () => {
    expect(Object.values(G().common.equipment).some(e => e.quality === 'set')).toBe(false);
    expect(Object.keys(G().common.sets).sort()).toEqual(['meadow_set', 'pvp_set_1', 'pvp_set_2', 'pvp_set_3', 'pvp_set_4', 'rv_set']);
    expect(Object.keys(G().common.legacySetPieces)).toHaveLength(450);
  });
});

describe('save migration 16: an old set piece comes back as an orange plain piece', () => {
  it('same uid, slot and level, worn, +N and gems kept, with a line and affixes; the same on every read', () => {
    const s = freshSave(); s.skills.owned.w_heavy1 = 1; s.skills.loadout = ['w_heavy1'];
    const old = 'set_03_sword_body', meta = G().common.legacySetPieces[old];
    const piece = { uid: 'e_set', base: old, quality: 'set', enhance: 4, affixes: [], rerolls: [], sockets: ['gear_gem_ruby_1'] } as unknown as EquipInstance;
    const env = () => ({ ...JSON.parse(JSON.stringify(s)), version: 16, inventory: { items: {}, equipment: [JSON.parse(JSON.stringify(piece))], equipped: { body: 'e_set' } } });
    const a = migrate(env()), b = migrate(env());
    expect(a.version).toBe(SAVE_VERSION);
    const e = a.inventory.equipment[0];
    expect(e.uid).toBe('e_set'); expect(a.inventory.equipped.body).toBe('e_set');
    expect(e.quality).toBe('orange'); expect(e.base).toBe(plainBaseFor('body', meta.level));
    expect(G().common.equipment[e.base].slot).toBe('body');
    expect(pieceLevel(e)).toBe(meta.level);
    expect(e.enhance).toBe(4); expect(e.sockets).toEqual(['gear_gem_ruby_1']);
    expect(e.dir).toBeTruthy(); expect(e.affixes.length).toBeGreaterThan(0);
    expect(JSON.stringify(a.inventory.equipment)).toBe(JSON.stringify(b.inventory.equipment));
  });
  it('a piece on a removed 方向线 (暴溅) gets a new one', () => {
    const s = freshSave();
    const e = { ...newEquip(s, 'straw_hat', 'blue', makeRng(2)), dir: { id: 'crit_splash', rows: [{ attr: 'crit_rate', value: 0.03 }] } };
    const m = migrate({ ...JSON.parse(JSON.stringify(s)), version: 16, inventory: { items: {}, equipment: [e], equipped: {} } });
    expect(G().common.dirLines[m.inventory.equipment[0].dir!.id]).toBeTruthy();
  });
});

describe('晨风分光弓 (sun_split) follows single-target physical hits', () => {
  function fight(cmd: (t: string) => Commands[string]) {
    const s = freshSave(), rng = makeRng(5);
    s.adventure.level = 30; s.skills.owned.w_heavy1 = 1; s.skills.loadout.push('w_heavy1');
    const bow = newEquip(s, 'legend_meadow_sun', 'orange', rng); s.inventory.equipment.push(bow); s.inventory.equipped.weapon = bow.uid;
    const def = dungeonBattle({ mode: 'climb', floor: 3, wins: 0 }, rng);
    const b = createBattle(s, def.id, rng, [], { def, floor: 3 });
    const hero = heroOf(b); hero.mp = 999;
    beginRound(b, rng);
    const t = living(b).find(x => x.key !== hero.key && x.side !== hero.side)!;
    return runRound(b, { [hero.key]: cmd(t.key) } as Commands, { me: true }, rng);
  }
  const split = (ev: { k: string; skill?: string; element?: string }[]) => ev.filter(x => x.k === 'hit' && x.skill === 'legendary_split');
  it('a plain attack and 重击 each split a wind arrow onto another enemy', () => {
    for (const cmd of [(t: string) => ({ kind: 'attack', target: t }), (t: string) => ({ kind: 'skill', skill: 'w_heavy1', target: t })]) {
      const arrows = split(fight(cmd as never) as never);
      expect(arrows.length).toBe(1);
      expect(arrows[0].element).toBe('wind');
    }
  });
});
