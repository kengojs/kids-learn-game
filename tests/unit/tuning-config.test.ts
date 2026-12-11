/* The 2026-11-24 data-driven pass: gameplay numbers that were in the code now come from common.xlsx › config and
   › checkin, with the same values (nothing plays differently), and the rules really read them. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { G, cfg } from '../../src/core/data/content';
import { newSave } from '../../src/core/progress/save';
import { bondLevel } from '../../src/core/progress/quests';
import { sellPrice, equipSellPrice } from '../../src/core/progress/shop';
import { checkinDays } from '../../src/core/progress/checkin';
import { startPlacement, placementAnswer, placementPer } from '../../src/core/learn/placement';
import { createBattle, spreadOf } from '../../src/core/battle/battle';
import { speakVerdict } from '../../src/story/stage';
import { makeRng } from '../../src/core/rng';

beforeAll(loadTestContent);

describe('config keeps the values the code had', () => {
  it('has every moved value, unchanged', () => {
    const c = cfg();
    expect({ startGold: c.startGold, spreadMin: c.spreadMin, pierceCap: c.pierceCap, enemyMax: c.enemyMax, atkDownDefault: c.atkDownDefault,
      atkDownTurns: c.atkDownTurns, drainDefault: c.drainDefault, checkEvery: c.checkEvery, shortMasteredMul: c.shortMasteredMul,
      placementPer: c.placementPer, placementPass: c.placementPass, fsrsRetention: c.fsrsRetention, fsrsMaxDays: c.fsrsMaxDays,
      sellRate: c.sellRate, sellEnhanceStep: c.sellEnhanceStep, trialRounds: c.trialRounds, exploreHintAfter: c.exploreHintAfter,
      speakPass: c.speakPass, speakTries: c.speakTries, dodgeMs: c.dodgeMs, dodgeGreen: c.dodgeGreen }).toEqual({
      startGold: 50, spreadMin: 0.05, pierceCap: 0.95, enemyMax: 3, atkDownDefault: 0.2, atkDownTurns: 2, drainDefault: 0.5, checkEvery: 3,
      shortMasteredMul: 0.4, placementPer: 5, placementPass: 4, fsrsRetention: 0.9, fsrsMaxDays: 365, sellRate: 0.3, sellEnhanceStep: 0.2,
      trialRounds: 8, exploreHintAfter: 2, speakPass: 0.5, speakTries: 2, dodgeMs: 1700, dodgeGreen: 0.72 });
    expect(c.bondLevels).toEqual([10, 30, 60, 100]);
    expect(c.monsterBaseStats).toEqual({ crit_rate: 0.05, crit_dmg: 1.5, combo_rate: 0, combo_count: 1, pierce_rate: 0, pierce_depth: 0 });
  });
  it('reads the sign-in calendar (2026-12-11 month table, patch-checkin-month.mjs)', () => {
    expect(checkinDays().slice(0, 7)).toEqual([
      { gold: 50 }, { items: { potion_s: 2 } }, { items: { ether: 2 } }, { points: 30 }, { items: { forge_stone: 1 } }, { gold: 80 },
      { gold: 100, items: { forge_stone: 2 } }]);
    expect(cfg().checkinMakeupGold).toEqual([100, 150, 200]);
  });
});

describe('the rules read the table', () => {
  it('a new save starts with startGold', () => { expect(newSave(0).currencies.gold).toBe(cfg().startGold); });
  it('bond levels follow bondLevels', () => {
    const [l1, l2, , l4] = cfg().bondLevels;
    expect([bondLevel(0), bondLevel(l1 - 1), bondLevel(l1), bondLevel(l2), bondLevel(l4), bondLevel(l4 + 500)]).toEqual([0, 0, 1, 2, 4, 4]);
  });
  it('sell price = max(price × sellRate, sellBase + sellPerLevel × level) × sellQualityMul × (1 + enhance × sellEnhanceStep)', () => {
    const s = freshSave(), base = Object.keys(G().common.equipment)[0], c = cfg(), def = G().common.equipment[base];
    s.inventory.equipment.push({ uid: 'e_t', base, quality: 'green', enhance: 2, affixes: [] });
    const b = Math.max(def.price * c.sellRate, c.sellBase + c.sellPerLevel * def.level);
    expect(sellPrice(s, 'e_t')).toBe(Math.max(1, Math.round(b * c.sellQualityMul.green * (1 + 2 * c.sellEnhanceStep))));
  });
  it('gear sells for more the higher its level, quality and enhance', () => {
    const eq = Object.values(G().common.equipment).filter(e => !e.price);
    const lo = eq.reduce((a, e) => e.level < a.level ? e : a), hi = eq.reduce((a, e) => e.level > a.level ? e : a);
    expect(lo.level).toBeLessThan(hi.level);
    const p = (base: string, quality: string, enhance = 0) => equipSellPrice({ base, quality, enhance });
    expect(p(lo.id, 'white')).toBeGreaterThan(0); // no gear with a level sells for nothing
    expect(p(hi.id, 'white')).toBeGreaterThan(p(lo.id, 'white'));
    const order = ['white', 'green', 'blue', 'purple', 'orange', 'red'];
    for (let i = 1; i < order.length; i++) expect(p(hi.id, order[i])).toBeGreaterThan(p(hi.id, order[i - 1]));
    expect(p(hi.id, 'blue', 3)).toBeGreaterThan(p(hi.id, 'blue', 2));
  });
  it('the placement test moves on after placementPer answers and passes at placementPass', () => {
    const p = startPlacement('p1');
    for (let i = 0; i < placementPer() - 1; i++) placementAnswer(p, true);
    expect(p.tested).toHaveLength(0);
    placementAnswer(p, true);
    expect(p.tested[0].right).toBe(placementPer());
    expect(p.dir).toBe(1); // all right ≥ placementPass: the band is known, try the next one up
  });
  it('monsters start from monsterBaseStats and every hit swings at least spreadMin', () => {
    const s = freshSave(), r = G().regions[0], id = Object.keys(r.battles)[0];
    const b = createBattle(s, id, makeRng(3));
    for (const e of b.enemies) expect(e.stats.crit_dmg).toBe(e.monster?.stats.crit_dmg ?? cfg().monsterBaseStats.crit_dmg);
    expect(spreadOf({})).toBe(cfg().spreadMin);
  });
  it('read-aloud uses the tuning it is given', () => {
    expect(speakVerdict('apple banana cherry dates', ['apple banana'], 1, { speakPass: 0.5, speakTries: 2 })).toBe('ok');
    expect(speakVerdict('apple banana cherry dates', ['apple banana'], 1, { speakPass: 0.75, speakTries: 2 })).toBe('retry');
    expect(speakVerdict('apple banana cherry dates', [], 1, { speakPass: 0.75, speakTries: 1 })).toBe('pass');
  });
});
