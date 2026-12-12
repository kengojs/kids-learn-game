/* Random gear (GDD §7.1, 2026-12-11): the quality curve (白 1, +0.5 a colour), a random base-stat shape that keeps the
   piece's budget, affixes from any slot (off-slot ones rarer), elite affixes from purple up, and 10 + 10 name words
   per attribute. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { newEquip, rollAffix, QUALITIES } from '../../src/core/forge/forge';
import { pieceBase, equipStats } from '../../src/core/stats/stats';
import { cfg, G } from '../../src/core/data/content';
import { makeRng } from '../../src/core/rng';

beforeAll(loadTestContent);

/** the budget of a piece's main base stats, in equipShapeWeights points */
const budget = (s: Record<string, number>) => Object.entries(s).reduce((sum, [k, v]) => sum + v * (cfg().equipShapeWeights[k] ?? 0), 0);

describe('quality curve', () => {
  it('white 1, each colour +0.5; the set between purple and orange', () => {
    const mul = (id: string) => G().common.qualities.find(q => q.id === id)!.statMul;
    expect(['white', 'green', 'blue', 'purple', 'orange', 'red'].map(mul)).toEqual([1, 1.5, 2, 2.5, 3, 3.5]);
    expect(mul('set')).toBeGreaterThan(mul('purple'));
    expect(mul('set')).toBeLessThan(mul('orange'));
  });
});

describe('random base-stat shape', () => {
  it('moves equipShapeCut of the main budget into 1–2 other stats; the budget stays (rounding aside), nothing negative', () => {
    const s = freshSave(), rng = makeRng(11), [lo, hi] = cfg().equipShapeCut;
    const counts: Record<number, number> = {}, kinds = new Set<string>();
    for (let i = 0; i < 600; i++) {
      const e = newEquip(s, 'straw_hat', 'blue', rng);
      expect(e.cut).toBeGreaterThanOrEqual(lo); expect(e.cut).toBeLessThanOrEqual(hi);
      const extra = Object.keys(e.extra ?? {});
      counts[extra.length] = (counts[extra.length] ?? 0) + 1;
      extra.forEach(k => kinds.add(k));
      for (const k of extra) expect(G().common.equipment.straw_hat.stats[k]).toBeUndefined();
      expect(extra.includes('patk') && extra.includes('matk')).toBe(false); // one kind of attack at most
      const own = pieceBase(e), plain = Object.fromEntries(Object.entries(G().common.equipment.straw_hat.stats).map(([k, v]) => [k, v * (e.roll?.[k] ?? 1)]));
      for (const v of Object.values(own)) expect(v).toBeGreaterThan(0);
      expect(Math.abs(budget(own) - budget(plain))).toBeLessThanOrEqual(2 * cfg().equipShapeWeights.spd); // rounding (and the 1-point floor) of at most 2 extras
    }
    expect(counts[1]).toBeGreaterThan(200); expect(counts[2]).toBeGreaterThan(200);
    expect(kinds.size).toBeGreaterThanOrEqual(4); // 体力 / 魔力 / 攻击 / 速度 … all turn up
  });
  it('a staff never gets 物理攻击 as an extra, other weapons never 魔法攻击', () => {
    const s = freshSave(), rng = makeRng(3);
    for (let i = 0; i < 300; i++) {
      expect(newEquip(s, 'wood_wand', 'white', rng).extra?.patk).toBeUndefined();
      expect(newEquip(s, 'wood_sword', 'white', rng).extra?.matk).toBeUndefined();
    }
  });
  it('sets, relics, starter weapons and shop pieces keep the base shape', () => {
    const s = freshSave(), rng = makeRng(4);
    expect(newEquip(s, 'set_01_sword_head', 'set', rng).extra).toBeUndefined();
    expect(newEquip(s, 'legend_pig_moon', 'orange', rng).extra).toBeUndefined();
    const plain = newEquip(s, 'wood_sword', 'white', rng, { plain: true });
    expect(plain.extra).toBeUndefined(); expect(plain.affixes).toEqual([]);
  });
  it('the shape counts in the piece total: extra × quality × enhance', () => {
    const s = freshSave(), e = newEquip(s, 'straw_hat', 'red', makeRng(9));
    const [k, v] = Object.entries(e.extra!)[0];
    const fromAffix = e.affixes.filter(a => a.attr === k).reduce((sum, a) => sum + a.value, 0);
    expect(equipStats(e)[k] - fromAffix).toBeCloseTo((pieceBase(e)[k]) * 3.5);
    expect(pieceBase(e)[k]).toBeGreaterThanOrEqual(v);
  });
});

describe('affixes', () => {
  it('any slot can roll any attribute it may use; off-slot ones come at about affixOffSlotWeight', () => {
    const rng = makeRng(21), seen = new Set<string>(), n = 20000;
    let off = 0, offW = 0, onW = 0;
    const pool = G().common.affixes.filter(a => Number(a.tier) === 1);
    // 2026-12-12: the 7 elements of one family (dmg_/res_/pen_) share affixFamilyWeight between them
    const fam = (attr: string) => /^(dmg|res|pen)_(fire|water|thunder|wind|earth|light|dark)$/.test(attr) ? attr.split('_')[0] : null;
    const famN = (f: string) => pool.filter(a => fam(a.attr) === f).length;
    const w = (a: typeof pool[number]) => a.weight * (fam(a.attr) ? (cfg().affixFamilyWeight ?? 1.5) / famN(fam(a.attr)!) : 1);
    for (const a of pool) (a.slots.includes('*') || a.slots.includes('hands') ? (onW += w(a)) : (offW += w(a) * cfg().affixOffSlotWeight));
    for (let i = 0; i < n; i++) {
      const a = rollAffix('hands', 'green', rng, [], 1)!;
      seen.add(a.attr);
      const row = pool.find(r => r.attr === a.attr)!;
      if (!(row.slots.includes('*') || row.slots.includes('hands'))) off++;
    }
    expect(seen.has('def')).toBe(true); // 手套 now rolls 防御
    expect(seen.has('mp')).toBe(true);  // the new 魔力 affix
    expect(Math.abs(off / n - offW / (onW + offW))).toBeLessThan(0.02);
  });
  it('elite affixes: only from affixEliteFrom up, about affixEliteChance, one tier above the level\'s best', () => {
    const rng = makeRng(5), n = 20000;
    for (let i = 0; i < 2000; i++) expect(rollAffix('weapon', 'blue', rng, [], 20)!.elite).toBeUndefined();
    let elite = 0;
    for (let i = 0; i < n; i++) {
      const a = rollAffix('weapon', 'purple', rng, [], 20)!; // Lv20 reaches tier 3
      if (a.elite) { elite++; expect(a.tier).toBe(4); } else expect(a.tier).toBeLessThanOrEqual(3);
    }
    expect(Math.abs(elite / n - cfg().affixEliteChance)).toBeLessThan(0.006);
  });
  it('names: every affix attribute has 10 different prefixes and suffixes, and rolls use them all', () => {
    for (const a of G().common.affixes) {
      const nm = G().common.affixNames[a.attr];
      expect(new Set(nm.prefixes).size).toBe(10); expect(new Set(nm.suffixes).size).toBe(10);
    }
    const rng = makeRng(7), pre = new Set<string>(), suf = new Set<string>();
    for (let i = 0; i < 3000; i++) { const a = rollAffix('weapon', 'green', rng, [], 1, 'wood_sword')!; if (a.attr === 'patk') { pre.add(a.prefix!); suf.add(a.suffix!); } }
    expect(pre.size).toBe(10); expect(suf.size).toBe(10);
  });
  it('QUALITIES order is unchanged (old saves keep their colours)', () => {
    expect(QUALITIES).toEqual(['white', 'green', 'blue', 'purple', 'orange', 'red', 'set']);
  });
});
