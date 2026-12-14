/* Equipment 3.0, step 1 (design/skills-equipment-v3.md §3, §5, §8, §9; user 2026-12-14): six colours with fixed affix
   and reroll counts, two attribute pools, the reroll layer with a lock cap and a ×(1 + k) cost, salvage into 洗练石,
   white drops that sell themselves, no more set drops, the new resistance rules, and save migration 13. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave, openFeatures } from './helpers';
import { cfg, G } from '../../src/core/data/content';
import { newEquip, affixCap, rerollCap, lockCap, rerollCost, reroll, setLock, salvage, stonesFor, dropSetEquip, QUALITIES } from '../../src/core/forge/forge';
import { expectedDamage, createBattle } from '../../src/core/battle/battle';
import { battleRewards } from '../../src/core/progress/adventure';
import { challengeBosses, challengeBattle } from '../../src/core/battle/challenge';
import { equipStats } from '../../src/core/stats/stats';
import { migrate, SAVE_VERSION, SHARD_STONES } from '../../src/core/progress/save';
import { makeRng } from '../../src/core/rng';

beforeAll(loadTestContent);
const COLOURS = ['white', 'green', 'blue', 'purple', 'orange', 'red'] as const;
const fam = (a: string) => a.replace(/^(dmg|pen|res)_(?!all).*/, '$1');
const rich = () => { const s = openFeatures(freshSave()); s.adventure.level = s.adventure.bestLevel = 30; s.currencies.gold = 1e9; s.inventory.items.reroll_stone = 1e6; return s; };

describe('colours and pools (§3)', () => {
  it('each colour has the table counts: affixes 0-5, rerolls 0-4, locks 0-3, red ×4 stats', () => {
    expect(COLOURS.map(affixCap)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(COLOURS.map(rerollCap)).toEqual([0, 1, 2, 3, 4, 4]);
    expect(COLOURS.map(lockCap)).toEqual([0, 0, 1, 2, 3, 3]);
    expect(G().common.qualities.find(q => q.id === 'red')!.statMul).toBe(4);
  });
  it('a new piece gets exactly its colour\'s lines: affixes from the affix pool, rerolls from the reroll pool without repeats', () => {
    const s = freshSave(), rng = makeRng(3), affixPool = new Set(cfg().affixPool);
    const rerollIds = new Set(cfg().rerollPool.map(fam).map(x => x.replace('_*', '')));
    for (const q of COLOURS) for (let i = 0; i < 80; i++) {
      const e = newEquip(s, 'fox_ring', q, rng);
      expect(e.affixes).toHaveLength(affixCap(q));
      expect(e.rerolls).toHaveLength(rerollCap(q));
      for (const a of e.affixes) expect(affixPool.has(a.attr), a.attr).toBe(true);
      for (const a of e.rerolls!) expect(rerollIds.has(fam(a.attr)), a.attr).toBe(true);
      expect(new Set(e.rerolls!.map(a => fam(a.attr))).size).toBe(e.rerolls!.length);
    }
  });
  it('shop and starter pieces stay plain; sets, legendaries and PvP pieces get no lines', () => {
    const s = freshSave(), rng = makeRng(4);
    const plain = newEquip(s, 'fox_ring', 'blue', rng, { plain: true });
    expect(plain.affixes).toEqual([]); expect(plain.rerolls).toEqual([]);
    const legend = Object.values(G().common.equipment).find(d => d.effectId)!;
    expect(newEquip(s, legend.id, 'orange', rng).rerolls).toEqual([]);
  });
  it('trigger rates scale with level and colour: about L × 0.12% × coef, at least 3% (全抗 too); 全抗 at half', () => {
    const s = freshSave(), rng = makeRng(5), rr = cfg().rerollRate;
    const hi = Object.values(G().common.equipment).filter(d => d.slot === 'acc' && !d.effectId && !d.pvp && !d.setId).sort((a, b) => b.level - a.level)[0];
    for (let i = 0; i < 300; i++) for (const a of newEquip(s, hi.id, 'red', rng).rerolls!) {
      if (!rr.attrs.includes(a.attr) && !rr.half.includes(a.attr)) continue;
      const max = hi.level * rr.perLevel * (rr.coef.red ?? 1) * (rr.half.includes(a.attr) ? 0.5 : 1);
      expect(a.value).toBeLessThanOrEqual(Math.max(rr.min, max) + 0.001);
      expect(a.value).toBeGreaterThanOrEqual(rr.min - 1e-9);
      expect(rr.min).toBe(0.03);
    }
  });
  it('both layers count in the piece\'s stats', () => {
    const e = newEquip(freshSave(), 'fox_ring', 'red', makeRng(6));
    e.affixes = [{ attr: 'hp', value: 7 }]; e.rerolls = [{ attr: 'lifesteal', value: 0.03, locked: false }];
    const st = equipStats(e);
    expect(st.lifesteal).toBeCloseTo(0.03);
    expect(st.hp).toBeGreaterThanOrEqual(7);
  });
});

describe('the reroll layer (§3)', () => {
  it('washes only unlocked reroll lines; affixes never change', () => {
    const s = rich(), rng = makeRng(7), e = newEquip(s, 'fox_ring', 'orange', rng); s.inventory.equipment.push(e);
    const affixes = JSON.stringify(e.affixes);
    expect(setLock(s, e.uid, 1, true).ok).toBe(true);
    const kept = { ...e.rerolls![1] };
    for (let i = 0; i < 50; i++) {
      expect(reroll(s, e.uid, rng).ok).toBe(true);
      expect(e.rerolls![1]).toEqual(kept);
      expect(new Set(e.rerolls!.map(a => fam(a.attr))).size).toBe(e.rerolls!.length);
    }
    expect(JSON.stringify(e.affixes)).toBe(affixes);
  });
  it('locks stop at the colour\'s lockMax; a green piece cannot lock', () => {
    const s = rich(), rng = makeRng(8);
    const blue = newEquip(s, 'fox_ring', 'blue', rng), green = newEquip(s, 'fox_ring', 'green', rng); s.inventory.equipment.push(blue, green);
    expect(setLock(s, blue.uid, 0, true).ok).toBe(true);
    expect(setLock(s, blue.uid, 1, true).ok).toBe(false);
    expect(setLock(s, green.uid, 0, true).ok).toBe(false);
    expect(setLock(s, blue.uid, 0, false).ok).toBe(true);
    expect(setLock(s, blue.uid, 1, true).ok).toBe(true);
  });
  it('the cost grows linearly with locks: × (1 + k)', () => {
    const s = rich(), e = newEquip(s, 'fox_ring', 'red', makeRng(9)), base = rerollCost(e);
    for (let k = 1; k <= 3; k++) { e.rerolls![k - 1].locked = true; expect(rerollCost(e).gold).toBe(Math.round(base.gold * (1 + k))); }
  });
  it('a white piece has nothing to wash', () => {
    const s = rich(), e = newEquip(s, 'fox_ring', 'white', makeRng(10)); s.inventory.equipment.push(e);
    expect(reroll(s, e.uid, makeRng(1)).ok).toBe(false);
  });
});

describe('salvage and white drops (§8)', () => {
  it('a green or better piece gives max(1, ⌈(1 + 1% × (L − 1)) × colour × 2⌉) 洗练石; white gives none', () => {
    const c = cfg().salvageStones, d = Object.values(G().common.equipment).filter(x => !x.effectId && !x.pvp).sort((a, b) => b.level - a.level)[0];
    for (const q of COLOURS) {
      const want = q === 'white' ? 0 : Math.max(1, Math.ceil((1 + c.perLevel * (d.level - 1)) * (c.quality[q] ?? 0) * c.base - 1e-9));
      expect(stonesFor({ base: d.id, quality: q })).toBe(want);
    }
    expect(stonesFor({ base: 'wood_wand', quality: 'green' })).toBe(2);
  });
  it('salvage pays the stones, returns gems and refuses white and worn pieces', () => {
    const s = rich(), gem = Object.keys(G().common.gems)[0];
    const e = newEquip(s, 'fox_ring', 'purple', makeRng(11)); e.sockets = [gem]; s.inventory.equipment.push(e);
    const w = newEquip(s, 'fox_ring', 'white', makeRng(12)); s.inventory.equipment.push(w);
    const before = s.inventory.items.reroll_stone ?? 0, n = stonesFor(e);
    expect(salvage(s, w.uid).ok).toBe(false);
    expect(salvage(s, e.uid)).toMatchObject({ ok: true, stones: n });
    expect(s.inventory.items.reroll_stone).toBe(before + n);
    expect(s.inventory.items[gem]).toBe(1);
  });
  it('white pieces a monster drops sell themselves: never in the bag, their gold in the gains', () => {
    const r = G().regions.find(x => x.id === 'xinxin_meadow')!;
    const bt = Object.values(r.battles).find(x => x.waves.flat().every(id => r.monsters[id] && !r.monsters[id].boss))!, mid = bt.waves.flat()[0];
    let sold = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s = freshSave();
      const b = createBattle(s, bt.id, makeRng(seed));
      b.kills = { [mid]: 30 };
      const gold0 = s.currencies.gold, g = battleRewards(s, b, makeRng(seed));
      expect(g.equip.every(e => e.quality !== 'white')).toBe(true);
      expect(s.inventory.equipment.every(e => e.quality !== 'white')).toBe(true);
      expect(s.currencies.gold - gold0).toBe(g.gold);
      if (g.sold) { sold += g.sold.count; expect(g.sold.gold).toBeGreaterThan(0); }
    }
    expect(sold).toBeGreaterThan(0);
  });
  it('bosses drop no white pieces at all (§4: the boss colours start at green)', () => {
    const c = challengeBosses()[0];
    expect(cfg().bossDropQuality.white ?? 0).toBe(0);
    for (let seed = 1; seed <= 20; seed++) {
      const s = freshSave(); s.adventure.level = 40;
      s.regions[c.region.id] = { chapter: 99, quests: {}, questProgress: {}, bond: {}, cleared: true, flags: {}, wins: { [c.battle.id]: 1 } };
      const b = createBattle(s, c.battle.id, makeRng(seed), [], undefined, undefined, challengeBattle(c.battle.id, { tier: 0, size: 1 }));
      b.kills = { [c.boss.id]: 1 };
      const g = battleRewards(s, b, makeRng(seed));
      expect(g.sold).toBeUndefined();
      expect(g.equip.every(e => e.quality !== 'white')).toBe(true);
    }
  });
  it('the old sets no longer drop', () => {
    const s = freshSave();
    for (let seed = 1; seed < 300; seed++) expect(dropSetEquip(s, 23, 'weapon', makeRng(seed), seed % 2 === 0)).toBeNull();
  });
});

describe('resistance (§5)', () => {
  const from = { stats: { atk: 100 } as Record<string, number>, element: 'none' as const };
  it('at 100% or more a hit does 1 damage; there is no 75% cap any more', () => {
    const at = (res: number) => expectedDamage(from, { stats: { def: 0, res_fire: res }, element: 'none' }, 1, 'fire').hi;
    expect(at(1)).toBe(1);
    expect(at(1.5)).toBe(1);
    expect(at(0.9)).toBeLessThan(at(0.75));
  });
  it('全抗 stops at 60%, a single element at 1000%', () => {
    const attrs = G().common.attributes;
    expect(attrs.find(a => a.id === 'res_all')!.cap).toBe(0.6);
    expect(attrs.find(a => a.id === 'res_fire')!.cap).toBe(10);
    expect(attrs.find(a => a.id === 'res_wood')).toBeTruthy();
  });
  it('no monster or boss has a resistance of 100% or more', () => {
    for (const r of G().regions) for (const m of Object.values(r.monsters)) for (const [k, v] of Object.entries(m.res ?? {})) if (k.startsWith('res_')) expect(v, `${m.id} ${k}`).toBeLessThan(1);
    // a 首领挑战 tier adds to res_all: the hardest tier on the most resistant monster still stays below 100%
    const lift = Math.max(...cfg().bossChallenge.tiers.map(x => Math.max(x.res, x.minionRes)));
    for (const r of G().regions) for (const m of Object.values(r.monsters)) {
      const all = m.res?.res_all ?? 0;
      for (const [k, v] of Object.entries(m.res ?? {})) if (k !== 'res_all') expect(v + all + lift, `${m.id} ${k}`).toBeLessThan(1);
    }
  });
});

describe('save migration 13 (§9: 原件重生, shards → 洗练石)', () => {
  const old = () => ({
    version: 13, adventure: { level: 30, bestLevel: 30 },
    inventory: {
      equipment: [
        { uid: 'e_a', base: 'fox_ring', quality: 'purple', enhance: 7, sockets: ['x', null], roll: { hp: 1.1 }, cut: 0.1, extra: { def: 3 }, lean: 'phys', affixes: [{ attr: 'hp', value: 9, locked: true, elite: true }] },
        { uid: 'e_b', base: 'fox_ring', quality: 'white', enhance: 2, affixes: [{ attr: 'hp', value: 3, locked: false }] },
      ],
      equipped: { acc1: 'e_a' },
      items: { shard_white: 3, shard_blue: 2, shard_purple: 3, shard_orange: 1, shard_red: 1, reroll_stone: 4 },
    },
  });
  it('keeps base, colour, +N, gems and place; gives new lines by the colour; drops the old roll, shape and side', () => {
    const m = migrate(old()), a = m.inventory.equipment[0], w = m.inventory.equipment[1];
    expect(m.version).toBe(SAVE_VERSION);
    expect(a).toMatchObject({ uid: 'e_a', base: 'fox_ring', quality: 'purple', enhance: 7, sockets: ['x', null] });
    expect(a.affixes).toHaveLength(affixCap('purple'));
    expect(a.rerolls).toHaveLength(rerollCap('purple'));
    for (const k of ['roll', 'cut', 'extra', 'lean']) expect(k in a, k).toBe(false);
    expect(m.inventory.equipped.acc1).toBe('e_a');
    expect(w.affixes).toEqual([]); expect(w.rerolls).toEqual([]);
    expect(w.enhance).toBe(2);
  });
  it('gives the same lines every time an old save is read (seeded by the uid)', () => {
    expect(JSON.stringify(migrate(old()).inventory.equipment)).toBe(JSON.stringify(migrate(old()).inventory.equipment));
  });
  it('turns shards into 洗练石 by colour, rounded up per colour, and removes them', () => {
    const m = migrate(old()), items = m.inventory.items;
    const want = 4 + Math.ceil(3 * SHARD_STONES.white) + Math.ceil(2 * SHARD_STONES.blue) + Math.ceil(3 * SHARD_STONES.purple) + Math.ceil(1 * SHARD_STONES.orange) + Math.ceil(1 * SHARD_STONES.red);
    expect(items.reroll_stone).toBe(want); // 4 + 3 + 2 + 5 + 2 + 3 = 19
    expect(want).toBe(19);
    for (const q of QUALITIES) expect(items['shard_' + q], q).toBeUndefined();
  });
});
