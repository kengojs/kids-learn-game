import { beforeAll, it, expect } from 'vitest';
import { loadTestContent, freshSave, openFeatures } from './helpers';
import { cfg, G } from '../../src/core/data/content';
import { runAction, ActError } from '../../src/core/actions';
import { makeRng } from '../../src/core/rng';
import { lineRange, newEquip, rollLine, stonesFor } from '../../src/core/forge/forge';
import { pieceBase, clampStats, compareGear, heroStats } from '../../src/core/stats/stats';
import { dayOf, type SaveData } from '../../src/core/progress/save';

beforeAll(loadTestContent);
const now = Date.UTC(2026, 11, 15);
const run = (s: SaveData, name: string, args: unknown) =>
  runAction(s, name, args, { rng: makeRng(42), now, day: dayOf(now), dev: false }).save;

it('quality and level affect new rates, including resistance and the shown intervals', () => {
  const s = freshSave(), rng = makeRng(2);
  for (const id of [...cfg().rerollRate.attrs, ...cfg().rerollRate.half]) {
    let previous = 0;
    for (const quality of ['green','blue','purple','orange','red'] as const) {
      const first = rollLine(id, quality, 1, rng)!.value;
      expect(first).toBeGreaterThan(previous);
      previous = first;
      const item = newEquip(s, 'wood_wand', quality, rng, { level: 25 });
      const [lo, hi] = lineRange(item, id);
      const rolled = rollLine(id, quality, 25, rng)!.value;
      expect(rolled).toBeGreaterThan(first);
      expect(rolled).toBeGreaterThanOrEqual(lo);
      expect(rolled).toBeLessThanOrEqual(hi);
    }
  }
});

it('slot-specific preview predicts set loss and the actual worn stats', () => {
  const s = freshSave(), rng = makeRng(3);
  s.adventure.level = 50;
  const items = ['bunny_charm', 'fox_ring', 'straw_hat', 'fox_ring'].map(id => newEquip(s, id, 'green', rng, { plain: true }));
  const [a,b,h,e] = items;
  for (const item of [b,h]) item.set = { id: 'crit', row: { attr: 'crit_rate', value: .03 } };
  s.inventory.equipment.push(...items);
  s.inventory.equipped = { acc1: a.uid, acc2: b.uid, head: h.uid };
  expect(compareGear(s, e, 'acc1').lost).toEqual([]);
  expect(compareGear(s, e, 'acc2').lost).toContain(G().common.setAffixes.crit.name + ' 2件');
  expect(() => run(s, 'equip.wear', { uid: e.uid, slot: 'head' })).toThrow(ActError);
  const next = run(s, 'equip.wear', { uid: e.uid, slot: 'acc2' });
  expect(next.inventory.equipped.acc1).toBe(a.uid);
  expect(heroStats(next)).toEqual(heroStats(s, e, 'acc2'));
});

it('rejects protected gear or duplicate ids before batch removal and pays once', () => {
  const s = freshSave(), rng = makeRng(7);
  const items = ['wood_wand','straw_hat','fox_ring'].map(id => newEquip(s, id, 'blue', rng, { plain: true }));
  s.inventory.equipment.push(...items);
  const [a,b,c] = items;
  const locked = run(s, 'equip.favorite', { uid: a.uid, favorite: true });
  for (const name of ['shop.sell','forge.salvage']) expect(() => run(locked, name, { uid: a.uid })).toThrow(ActError);
  for (const uids of [[b.uid,a.uid],[b.uid,b.uid]]) expect(() => run(locked,'equip.bulk',{mode:'sell',uids})).toThrow(ActError);
  const sold = run(locked,'equip.bulk',{mode:'sell',uids:[b.uid,c.uid]});
  expect(sold.currencies.gold).toBeGreaterThan(s.currencies.gold);
  const next = run(locked,'equip.bulk',{mode:'salvage',uids:[b.uid,c.uid]});
  expect(next.inventory.items.reroll_stone).toBe((s.inventory.items.reroll_stone ?? 0) + stonesFor(b) + stonesFor(c));
  expect(next.inventory.equipment.map(e => e.uid)).toEqual([a.uid]);
});

it('persists a paid candidate and resolves it exactly once without charging again', () => {
  const s = openFeatures(freshSave());
  s.adventure.level = s.adventure.bestLevel = cfg().forgeUnlockLevel;
  s.currencies.gold = 100000;
  s.inventory.items.reroll_stone = 100;
  const e = newEquip(s,'grass_wand','blue',makeRng(8));
  s.inventory.equipment.push(e);
  const args = { uid: e.uid, preview: true };
  const pending = run(s,'forge.reroll',args);
  const item = pending.inventory.equipment[0];
  expect(item.rerolls).toEqual(e.rerolls);
  expect(item.pendingRoll).toBeDefined();
  expect(pending.currencies.gold).toBeLessThan(s.currencies.gold);
  expect(() => run(pending,'forge.reroll',args)).toThrow(ActError);
  for (const accept of [true,false]) {
    const chosen = run(JSON.parse(JSON.stringify(pending)),'forge.choose',{uid:e.uid,accept});
    expect(chosen.inventory.equipment[0].rerolls).toEqual(accept ? item.pendingRoll : e.rerolls);
    expect(chosen.currencies.gold).toBe(pending.currencies.gold);
    expect(() => run(chosen,'forge.choose',{uid:e.uid,accept})).toThrow(ActError);
  }
});

it('preserves all seven uncapped rates without changing the two resistance limits', () => {
  const keys = ['crit_rate', 'combo_rate', 'spell_crit_rate', 'spell_combo_rate', 'pierce_rate', 'splash_rate', 'counter_rate'];
  const stats = clampStats({ ...Object.fromEntries(keys.map(k => [k, 1.75])), res_all: 1, debuff_res: 1 });
  for (const k of keys) expect(stats[k], k).toBe(1.75);
  expect(stats.res_all).toBe(.7);
  expect(stats.debuff_res).toBe(.8);
});

it.each(['', 'spell_'])('can roll simultaneous 100%% crit and combo on a level 80 red build (%s)', prefix => {
  const s = freshSave(), rng = makeRng(91);
  s.adventure.level = 80;
  const crit = prefix + 'crit_rate', combo = prefix + 'combo_rate';
  const bases = { weapon: prefix ? 'wood_wand' : 'wood_sword', head: 'straw_hat', body: 'cloth_robe',
    hands: 'leaf_gloves', feet: 'grass_boots', acc1: 'bunny_charm', acc2: 'fox_ring' };
  for (const [slot, base] of Object.entries(bases)) {
    for (let tries = 0; tries < 1500; tries++) {
      const e = newEquip(s, base, 'red', rng, { level: 80 });
      if (e.dir?.id !== prefix + 'crit_combo' || e.set || ![crit, combo].every(k => e.rerolls?.some(a => a.attr === k))) continue;
      s.inventory.equipment.push(e);
      s.inventory.equipped[slot as keyof typeof bases] = e.uid;
      break;
    }
  }
  expect(s.inventory.equipment).toHaveLength(7);
  const stats = heroStats(s);
  for (const k of [crit, combo]) {
    const total = s.inventory.equipment.reduce((n, e) => n + [...e.dir!.rows, ...e.rerolls!]
      .filter(a => a.attr === k).reduce((v, a) => v + a.value, 0), 0);
    expect(total).toBeGreaterThan(1);
    expect(stats[k]).toBeGreaterThanOrEqual(total - 1e-9);
  }
});

it('boosts starter bases without weakening a higher drop of the same base or changing late gear', () => {
  const s = freshSave(), rng = makeRng(8);
  for (const base of ['wood_sword', 'wood_wand', 'cloth_robe', 'bunny_charm']) {
    const e = newEquip(s, base, 'green', rng);
    const stats = pieceBase(e);
    for (const [id, v] of Object.entries(stats)) expect(v).toBeCloseTo(G().common.equipment[base].stats[id] * 1.12);
    expect(pieceBase({ ...e, level: 12 })).toEqual(stats);
  }
  const late = Object.values(G().common.equipment).find(d => d.quality === 'white' && d.level >= 15)!;
  expect(pieceBase(newEquip(s, late.id, 'red', rng))).toEqual(late.stats);
});
