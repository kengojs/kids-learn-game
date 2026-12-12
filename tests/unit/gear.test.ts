/* Equipment detail and the new attributes (GDD §7.1, §5): rating, damage range, all-resist, splash, answer streak,
   round shield, exp / gold bonus, legendaries. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { createBattle, beginRound, runRound, heroOf, partyOf, living, expectedDamage, streakMul } from '../../src/core/battle/battle';
import { newEquip, battleRewards } from '../../src/core/progress/adventure';
import { equipScore, heroStats, equipStats, compareGear, pieceDiff } from '../../src/core/stats/stats';
import { makeRng } from '../../src/core/rng';
import { G, cfg, region } from '../../src/core/data/content';
import type { Quality } from '../../src/core/data/types';

beforeAll(loadTestContent);
const wear = (s: ReturnType<typeof freshSave>, base: string, q: Quality = 'white') => {
  const e = newEquip(s, base, q, makeRng(5)); s.inventory.equipment.push(e);
  const slot = G().common.equipment[base].slot; s.inventory.equipped[slot === 'acc' ? 'acc1' : slot] = e.uid; return e;
};

describe('equipment detail', () => {
  it('威力 grows with quality and enhance; a legendary counts its special', () => {
    const s = freshSave();
    const w = newEquip(s, 'grass_wand', 'white', makeRng(1)), p = { ...w, quality: 'purple' as const }, up = { ...w, enhance: 5 };
    expect(equipScore(p)).toBeGreaterThan(equipScore(w));
    expect(equipScore(up)).toBeGreaterThan(equipScore(w));
    const t = newEquip(s, 'brick_trowel', 'orange', makeRng(2));
    expect(equipStats(t).turn_shield).toBeCloseTo(0.05);   // the special is never scaled by quality
    expect(G().common.equipment.brick_trowel.lore).toBeTruthy();
  });
  it('a weapon widens the hit range, and trying it on changes the hero stats', () => {
    const s = freshSave(); s.adventure.level = 4;
    const m = region('xinxin_meadow').monsters.mud_pig, vs = { stats: { ...m.stats, ...m.res }, element: m.element };
    const bare = expectedDamage({ stats: heroStats(s), element: 'none' }, vs, 1, 'none');
    const wand = newEquip(s, 'grass_wand', 'white', makeRng(3)); s.inventory.equipment.push(wand);
    const st = heroStats(s, wand);
    expect(st.dmg_spread).toBeCloseTo(0.15);
    expect(st.matk).toBeGreaterThan(heroStats(s).matk ?? 0);   // a staff gives 魔法攻击 (and a little 物理攻击)
    expect(st.patk).toBeGreaterThan(heroStats(s).patk ?? 0);
    const armed = expectedDamage({ stats: st, element: 'none' }, vs, 1, 'none');
    expect((armed.hi - armed.lo) / armed.hi).toBeGreaterThan((bare.hi - bare.lo) / bare.hi);
  });
});

describe('gear comparison (compareGear)', () => {
  it('an empty slot shows only gains and names no piece to take off', () => {
    const s = freshSave(); s.adventure.level = 4;
    const wand = newEquip(s, 'grass_wand', 'white', makeRng(3)); s.inventory.equipment.push(wand);
    const d = compareGear(s, wand);
    expect(d.slot).toBe('weapon');
    expect(d.worn).toBeUndefined();
    expect(d.rows.length).toBeGreaterThan(0);
    expect(d.rows.every(r => r.better === 1 && r.after > r.now)).toBe(true);
    expect(d.rows.map(r => r.id)).toContain('matk');
  });
  it('a better piece of the same kind shows the worn one and the 威力 gap', () => {
    const s = freshSave(); s.adventure.level = 4;
    const old = wear(s, 'grass_wand');
    const loot = newEquip(s, 'grass_wand', 'purple', makeRng(3)); s.inventory.equipment.push(loot);
    const d = compareGear(s, loot);
    expect(d.worn?.uid).toBe(old.uid);
    expect(d.score).toBeGreaterThan(d.wornScore);
    expect(d.rows.find(r => r.id === 'matk')?.better).toBe(1);
  });
  it('a piece already worn reports wearing and no changes', () => {
    const s = freshSave(); s.adventure.level = 4;
    const w = wear(s, 'grass_wand');
    const d = compareGear(s, w);
    expect(d.wearing).toBe(true);
    expect(d.rows).toEqual([]);
  });
  it('a worse piece marks the lost stats as worse', () => {
    const s = freshSave(); s.adventure.level = 4;
    wear(s, 'grass_wand', 'purple');
    const loot = newEquip(s, 'grass_wand', 'white', makeRng(3)); s.inventory.equipment.push(loot);
    expect(compareGear(s, loot).rows.find(r => r.id === 'matk')?.better).toBe(-1);
  });
});

describe('per-attribute change on the card (pieceDiff)', () => {
  it('gives each attribute this piece minus the worn one', () => {
    const s = freshSave(); s.adventure.level = 4;
    const old = wear(s, 'grass_wand');
    const loot = newEquip(s, 'grass_wand', 'purple', makeRng(3)); s.inventory.equipment.push(loot);
    const d = pieceDiff(s, loot), a = equipStats(loot), b = equipStats(old);
    expect(d.matk).toBeCloseTo((a.matk ?? 0) - (b.matk ?? 0));
    expect(d.matk).toBeGreaterThan(0);
  });
  it('is empty for an empty slot and for the piece already worn', () => {
    const s = freshSave(); s.adventure.level = 4;
    const wand = newEquip(s, 'grass_wand', 'white', makeRng(3)); s.inventory.equipment.push(wand);
    expect(pieceDiff(s, wand)).toEqual({});
    const w = wear(s, 'grass_wand');
    expect(pieceDiff(s, w)).toEqual({});
  });
});

describe('new attributes in battle', () => {
  it('全抗性 lowers element damage taken', () => {
    const s = freshSave(), b = createBattle(s, 'f_grass', makeRng(1));
    const h = heroOf(b), e = living(b)[0];
    const before = expectedDamage(e, h, 1, 'fire').hi;
    h.stats.res_all = 0.2;
    expect(expectedDamage(e, h, 1, 'fire').hi).toBeLessThan(before);
  });
  it('答对连击 builds with right answers and resets on a wrong one', () => {
    const s = freshSave(); s.adventure.level = 5; s.skills.owned.strike = 1; s.skills.loadout = ['strike'];
    const rng = makeRng(3), b = createBattle(s, 'f_den', rng), h = heroOf(b);
    h.stats.streak_dmg = 0.04; h.maxHp = h.hp = 99999;
    for (const e of b.enemies) { e.maxHp = e.hp = 99999; e.stats.counter_rate = 0; }
    const cmd = () => ({ [h.key]: { kind: 'skill' as const, skill: 'strike', target: living(b)[0].key } });
    for (let i = 0; i < 3; i++) { beginRound(b, rng); runRound(b, cmd(), { me: true }, rng); }
    expect(partyOf(b).streak).toBe(3);
    expect(streakMul(b, h)).toBeCloseTo(1.12);
    beginRound(b, rng); runRound(b, cmd(), { me: false }, rng);
    expect(partyOf(b).streak).toBe(0);
    expect(streakMul(b, h)).toBe(1);
    for (let i = 0; i < 9; i++) partyOf(b).streak++;
    expect(streakMul(b, h)).toBeCloseTo(1 + 0.04 * cfg().streakMax); // capped
  });
  it('溅射 hurts the other enemies; 每回合护盾 shields at round start', () => {
    const s = freshSave(); s.adventure.level = 5; s.skills.owned.strike = 1; s.skills.loadout = ['strike'];
    const rng = makeRng(4), b = createBattle(s, 'f_den', rng), h = heroOf(b);
    h.stats.splash_rate = 1; h.stats.turn_shield = 0.1;
    for (const e of b.enemies) { e.maxHp = e.hp = 99999; e.stats.counter_rate = 0; }
    const ev0 = beginRound(b, rng);
    expect(ev0.some(e => e.k === 'shield' && e.to === h.key)).toBe(true);
    const [a, other] = living(b);
    const ev = runRound(b, { [h.key]: { kind: 'skill', skill: 'strike', target: a.key } }, { me: true }, rng);
    expect(ev.some(e => e.k === 'hit' && e.skill === 'splash_hit' && e.to === other.key)).toBe(true);
  });
  it('打怪经验 / 金币收获 raise what a won battle gives', () => {
    const run = (bonus: boolean) => {
      const s = freshSave(); s.adventure.level = 3;
      if (bonus) { const e = wear(s, 'fox_ring'); e.affixes = [{ attr: 'exp_bonus', value: 0.5, locked: false }, { attr: 'gold_bonus', value: 0.5, locked: false }]; }
      const rng = makeRng(9), b = createBattle(s, 'f_grass', rng); b.kills = { angry_bunny: 2 }; b.result = 'win';
      const r = region('xinxin_meadow');
      r.battles.f_grass.reward; // repeat reward path
      return battleRewards(s, b, rng);
    };
    const plain = run(false), more = run(true);
    expect(more.gold).toBeGreaterThan(plain.gold);
    expect(more.expFull).toBe(plain.expFull);
    expect(more.exp).toBeGreaterThan(plain.exp);
  });
  it('a boss drops its legendary as orange', () => {
    const s = freshSave(); s.adventure.level = 6;
    let found = null;
    for (let seed = 1; seed < 400 && !found; seed++) {
      const rng = makeRng(seed), b = createBattle(s, 'b_boss', rng); b.kills = { faded_wolf: 1 }; b.result = 'win';
      found = battleRewards(s, b, rng).equip.find(e => e.base === 'red_basket') ?? null;
    }
    expect(found?.quality).toBe('orange');
  });
});
