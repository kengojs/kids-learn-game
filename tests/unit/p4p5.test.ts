/* P4 (levels, rebirth, shop, quests) and P5 (forge probabilities, checked statistically with seeded rng). */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave, openFeatures } from './helpers';
import { expNeed, gainExp, levelCap, rebirth, rebirthCheck, newEquip, battleRewards, expMul, givePet, fieldExp } from '../../src/core/progress/adventure';
import { findMonster, cfg, G } from '../../src/core/data/content';
import { buy, equip, equipCheck } from '../../src/core/progress/shop';
import { acceptQuest, turnIn, questStatus, recordBattle, rollCommissions } from '../../src/core/progress/quests';
import { enhance, enhanceRate, reroll, rerollCost, synthesize } from '../../src/core/forge/forge';
import { createBattle } from '../../src/core/battle/battle';
import { heroStats, equipStats, petInstStats } from '../../src/core/stats/stats';
import { growthRate } from '../../src/core/progress/pets';
import { makeRng } from '../../src/core/rng';
import { regionState } from '../../src/core/progress/save';
import { region } from '../../src/core/data/content';
import { finishReading, storyBattleWon, chapterStep, StoryRun, applyTags } from '../../src/story/story';

beforeAll(loadTestContent);

describe('adventure level', () => {
  it('follows need(L) = 100 × L², ×1.5 per rebirth, halved below level 10', () => {
    expect(expNeed(1, 0)).toBe(50);
    expect(expNeed(9, 0)).toBe(4050);
    expect(expNeed(9, 1)).toBe(6075);
    expect(expNeed(10, 0)).toBe(10000);
    expect(expNeed(10, 1)).toBe(15000);
  });
  it('from level 11 needs 12.4 × L² × (6 + 3 × (L − 11)) exp, ×1.5 per rebirth', () => {
    expect(expNeed(11, 0)).toBe(9002);   // 12.4 · 121 · 6 = 9002.4
    expect(expNeed(12, 0)).toBe(16070);  // 12.4 · 144 · 9
    expect(expNeed(30, 0)).toBe(703080); // 12.4 · 900 · 63
    expect(expNeed(11, 1)).toBe(13504);
  });
  it('caps: 100 → +20 per rebirth ×3 → awakening needs Sage, then +10', () => {
    const s = freshSave();
    expect(levelCap(s.adventure)).toBe(100);
    gainExp(s, 1e12);
    expect(s.adventure.level).toBe(100);
    expect(rebirthCheck(s).ok).toBe(true);
    for (let i = 1; i <= 3; i++) { rebirth(s, 'fire'); expect(levelCap(s.adventure)).toBe(100 + 20 * i); gainExp(s, 1e13); }
    expect(s.adventure.level).toBe(160);
    expect(rebirthCheck(s)).toMatchObject({ ok: true, awakening: true, needSage: false }); // magic ranks gate nothing (2026-11-19)
    expect(rebirth(s, 'dark')).toBe(true);
    expect(s.adventure.awakened).toBe(true);
    expect(levelCap(s.adventure)).toBe(170);
    expect(s.adventure.bonus.res_fire).toBeCloseTo(0.15);
  });
  it('rebirth keeps gear, pets, knowledge and points', () => {
    const s = freshSave(); s.currencies.points = 500; s.knowledge['w:cat'] = { stage: 3 } as never;
    s.inventory.equipment.push(newEquip(s, 'wood_wand', 'white', makeRng(1)));
    gainExp(s, 1e12); rebirth(s, 'water');
    expect(s.adventure.level).toBe(1);
    expect(s.inventory.equipment.length).toBe(1);
    expect(s.currencies.points).toBe(500);
    expect(s.knowledge['w:cat']).toBeTruthy();
    expect(heroStats(s).res_water).toBeCloseTo(0.05);
  });
  it('level rewards give a skill slot at level 3 (no skill since the class pass)', () => {
    const s = freshSave();
    gainExp(s, [1, 2].reduce((t, l) => t + expNeed(l, 0), 0));
    expect(s.adventure.level).toBe(3);
    expect(s.skills.owned.spark).toBeUndefined();
    expect(s.skills.slots).toBe(4);
  });
});

describe('economy and quests', () => {
  it('buys with gold or points and refuses what it cannot pay', () => {
    const s = freshSave(), rng = makeRng(2);
    // a class skill taught through the shop entry form (no NPC teaches one now, but the entry still works)
    s.adventure.level = 10; s.skills.schools = ['sword', 'blade', 'hammer', 'bow'];
    s.currencies.gold = 400; s.currencies.points = G().common.skills.w_sword1.learnPoints;
    expect(buy(s, 'skill:w_sword1', 'points', rng).ok).toBe(true);
    expect(s.currencies.points).toBe(0);
    expect(buy(s, 'skill:w_sword1', 'points', rng).ok).toBe(false);
    expect(buy(s, 'potion_s', 'gold', rng).ok).toBe(true);
    expect(s.inventory.items.potion_s).toBe(1);
    expect(buy(s, 'skill:w_blade1', 'gold', rng).ok).toBe(false); // skills are points only
  });
  it('equipment needs an adventure level, not a magic rank', () => {
    const s = freshSave();
    const e = newEquip(s, 'wood_wand', 'purple', makeRng(3)); s.inventory.equipment.push(e);
    expect(e.affixes.length).toBe(3);
    expect(s.rank).toBe(0);
    expect(equip(s, e.uid).ok).toBe(true);           // level 1 gear: any quality, no rank needed
    const h = newEquip(s, 'brick_helm', 'white', makeRng(4)); s.inventory.equipment.push(h);
    const need = G().common.equipment.brick_helm.level;
    expect(need).toBeGreaterThan(1);
    s.adventure.level = need - 1;
    expect(equipCheck(s, h.uid).ok).toBe(false);     // brick_helm needs its own level
    s.adventure.level = need;
    expect(equip(s, h.uid).ok).toBe(true);
  });
  it('each piece rolls its base stats inside cfg.equipRoll; old pieces without a roll stay standard', () => {
    const s = freshSave(), rng = makeRng(11), [lo, hi] = cfg().equipRoll;
    const seen = new Set<number>();
    for (let i = 0; i < 60; i++) {
      const e = newEquip(s, 'hay_vest', 'white', rng, { plain: true }); // no random shape or affix: the roll alone
      for (const k of ['def', 'hp', 'res_wind']) { const m = e.roll![k]; expect(m).toBeGreaterThanOrEqual(lo); expect(m).toBeLessThanOrEqual(hi); seen.add(m); }
      expect(equipStats(e).hp).toBeCloseTo(G().common.equipment.hay_vest.stats.hp * e.roll!.hp);
    }
    expect(seen.size).toBeGreaterThan(10);
    expect(equipStats({ uid: 'x', base: 'hay_vest', quality: 'white', enhance: 0, affixes: [] }).hp).toBe(G().common.equipment.hay_vest.stats.hp);
  });
  it('hatched pets roll their own start and growth; story pets keep the standard', () => {
    const s = freshSave(), [glo, ghi] = cfg().petGrowthRoll, [slo, shi] = cfg().petStatRoll;
    const egg = givePet(s, 'sprout_bunny', 5, makeRng(21))!;
    expect(egg.apt).toBeTruthy();
    expect(egg.apt!.rate).toBeGreaterThanOrEqual(glo); expect(egg.apt!.rate).toBeLessThanOrEqual(ghi); // one growth rate (pet-aptitude.test.ts)
    for (const v of Object.values(egg.apt!.stats)) { expect(v).toBeGreaterThanOrEqual(slo); expect(v).toBeLessThanOrEqual(shi); }
    const d = G().common.pets.sprout_bunny;
    // the final 成长率 = species rate × own aptitude (GDD §8, 2026-12-11)
    expect(petInstStats(egg).stats.hp).toBe(Math.round(d.stats.hp * egg.apt!.stats.hp + d.growth.hp * growthRate(egg) * 4 + (d.passive.hp ?? 0)));
    const story = givePet(s, 'red_hood', 5)!;
    expect(story.apt).toBeUndefined();
    const r = G().common.pets.red_hood;
    expect(petInstStats(story).stats.hp).toBe(Math.round(r.stats.hp + r.growth.hp * r.rate * 4 + (r.passive.hp ?? 0)));
  });
  it('a kill quest counts kills from won battles and pays out with bond', () => {
    const s = freshSave(), rng = makeRng(4), rid = 'xinxin_meadow';
    regionState(rid).chapter = 5;
    expect(acceptQuest(s, rid, 'q_chief_pigs')).toBe(true);
    for (let i = 0; i < 2; i++) { const b = createBattle(s, 'f_mud', rng); b.kills = { mud_pig: 2 }; b.result = 'win'; recordBattle(s, b); }
    expect(questStatus(s, rid, region(rid).quests.q_chief_pigs)).toBe('ready');
    const g = turnIn(s, rid, 'q_chief_pigs', rng)!;
    expect(g.gold).toBe(region(rid).quests.q_chief_pigs.reward.gold);
    expect(regionState(rid).quests.q_chief_pigs).toBe('done');
  });
  it('commissions are stable within a day and change the next day', () => {
    const s = freshSave();
    const a = rollCommissions(s, 100).map(c => c.id + c.n).join();
    expect(rollCommissions(s, 100).map(c => c.id + c.n).join()).toBe(a);
    s.daily.day = -1;
    expect(rollCommissions(s, 100).map(c => c.id + c.n).join()).toBe(a);
    const days = new Set([101, 102, 103, 104].map(d => rollCommissions(s, d).map(c => c.id + c.n).join()));
    expect(days.size).toBeGreaterThan(1);
  });
  it('battle rewards: first clear, monster exp, drops, pet exp', () => {
    const s = freshSave(), rng = makeRng(5);
    const b = createBattle(s, 'b_tut1', rng); b.kills = { angry_bunny: 1 }; b.result = 'win';
    const g = battleRewards(s, b, rng);
    expect(g.first).toBe(true);
    expect(g.exp).toBe(40 + findMonster('angry_bunny').exp);
    expect(s.inventory.items.potion_s).toBe(2);
    const g2 = battleRewards(s, b, rng);
    expect(g2.first).toBe(false);
  });
});

describe('battle exp by level gap', () => {
  it('full up to 3 levels above the monster, then −25% per level, never under 5%', () => {
    expect(expMul(-3)).toBe(1); expect(expMul(0)).toBe(1);
    expect(expMul(1)).toBe(1); expect(expMul(3)).toBe(1); // within cfg.expGrace levels nothing is cut
    expect(expMul(4)).toBeCloseTo(0.75); expect(expMul(7)).toBeCloseTo(0.75 ** 4);
    expect(expMul(40)).toBe(0.05);
    for (let d = 1; d < 30; d++) expect(expMul(d)).toBeLessThanOrEqual(expMul(d - 1));
  });
  it('hero and pets each get exp by their own level', () => {
    const s = freshSave(), rng = makeRng(11);
    s.adventure.level = 5;
    givePet(s, 'sprout_bunny'); s.pets[0].level = 1;
    givePet(s, 'ember_kit'); s.pets[1].level = 6;
    const b = createBattle(s, 'f_grass', rng);
    b.parties[0].entered = s.pets.map(p => p.uid); // both pets went onto the field
    b.kills = { angry_bunny: 1 }; b.result = 'win';
    regionState('xinxin_meadow').wins.f_grass = 1; // not a first clear
    const fb = region('xinxin_meadow').battles.f_grass, bonus = fb.reward.exp ?? 0;
    const m0 = findMonster('angry_bunny'), m = { ...m0, exp: fieldExp(m0.level, fb.waves.flat().length) }; // 野外: kills pay fieldExp (2026-12-13)
    const g = battleRewards(s, b, rng);
    expect(g.exp).toBe(Math.round(m.exp * expMul(5 - m.level) + bonus * expMul(5 - fb.recLevel)));
    expect(g.expFull).toBe(m.exp + bonus);
    const [low, high] = g.pets!;
    expect(low.exp).toBe(Math.round((m.exp + bonus) * cfg().petExpRate)); // level 1 = the bunny's level and under the battle's: full share
    expect(high.exp).toBe(Math.round(m.exp * cfg().petExpRate * expMul(6 - m.level) + bonus * cfg().petExpRate * expMul(6 - fb.recLevel)));
    expect(high.exp).toBeLessThan(low.exp);
  });
  it('a first clear gives its battle exp in full', () => {
    const s = freshSave(), rng = makeRng(12); s.adventure.level = 30;
    const b = createBattle(s, 'b_tut1', rng); b.kills = {}; b.result = 'win';
    expect(battleRewards(s, b, rng).exp).toBe(40);
  });
});

describe('story chapters', () => {
  it('a chapter waits for its battle; winning it moves on; tags give rewards once', () => {
    const s = freshSave(), rng = makeRng(6), rid = 'xinxin_meadow';
    expect(chapterStep(rid)).toBe('read');
    finishReading(rid);
    expect(chapterStep(rid)).toBe('battle');
    expect(storyBattleWon(rid, 'f_grass')).toBe(false);
    expect(storyBattleWon(rid, 'b_tut1')).toBe(true);
    expect(regionState(rid).chapter).toBe(1);
    // ch2 gives the pet and fireball through tags
    const run = new StoryRun(rid, 'ch2', '小明');
    let lines = 0;
    for (let b = run.next(); b; b = run.next()) { lines++; applyTags(s, rid, b.tags, rng); if (b.kind === 'choice') run.choose(0); }
    expect(lines).toBeGreaterThan(5);
    expect(s.pets[0]?.base).toBe('sprout_bunny');
    expect(s.skills.owned.fireball).toBe(1);
    const again = new StoryRun(rid, 'ch2', '小明');
    for (let b = again.next(); b; b = again.next()) applyTags(s, rid, b.tags, rng);
    expect(s.pets.length).toBe(1);
  });
  it('the hero name reaches the story', () => {
    const run = new StoryRun('xinxin_meadow', 'ch1', '豆豆');
    const all: string[] = [];
    for (let b = run.next(); b; b = run.next()) { if (b.kind === 'line') all.push(b.text); else run.choose(0); }
    expect(all.join('\n')).toContain('豆豆');
  });
});

describe('forge probabilities', () => {
  it('rates follow the table, then −2% a level down to 5%', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 10, 12].map(enhanceRate)).toEqual([1, 1, 1, 0.9, 0.8, 0.7, 0.6, 0.3, 0.2]);
    expect(enhanceRate(13)).toBeCloseTo(0.18);
    expect(enhanceRate(40)).toBe(0.05);
  });
  it('measured success rates match the shown rates; a failure never breaks the piece', () => {
    const rng = makeRng(77), safe = cfg().enhanceSafeLevel, drop = cfg().enhanceFailDrop;
    for (const from of [3, 6, 9]) {
      let ok = 0; const n = 4000;
      for (let i = 0; i < n; i++) {
        const s = openFeatures(freshSave()); s.adventure.bestLevel = 20; s.currencies.gold = 1e9; s.inventory.items.forge_stone = 99;
        const e = newEquip(s, 'wood_wand', 'white', rng); e.enhance = from; s.inventory.equipment.push(e);
        const r = enhance(s, e.uid, rng);
        expect(s.inventory.equipment.length).toBe(1);
        if (r.ok && r.result === 'success') ok++;
        else expect(e.enhance).toBe(from + 1 <= safe ? from : from - drop);
      }
      expect(Math.abs(ok / n - enhanceRate(from + 1))).toBeLessThan(0.025);
    }
  });
  it('locked until the forge unlock level', () => {
    const s = freshSave(); s.currencies.gold = 1e6; s.inventory.items.forge_stone = 9;
    const e = newEquip(s, 'wood_wand', 'white', makeRng(1)); s.inventory.equipment.push(e);
    expect(enhance(s, e.uid, makeRng(1)).ok).toBe(false);
  });
  it('reroll keeps locked affixes and doubles the cost per lock', () => {
    const s = openFeatures(freshSave()), rng = makeRng(8); s.adventure.bestLevel = 20; s.currencies.gold = 1e6; s.inventory.items.reroll_stone = 50;
    const e = newEquip(s, 'fox_ring', 'blue', rng); s.inventory.equipment.push(e);
    const open = rerollCost(e);
    e.affixes[0].locked = true; const kept = { ...e.affixes[0] }, cost = rerollCost(e);
    expect(cost.gold).toBe(open.gold * 2);
    reroll(s, e.uid, rng);
    expect(e.affixes[0]).toEqual(kept);
    expect(s.inventory.items.reroll_stone).toBe(50 - cost.stones);
    expect(s.currencies.gold).toBe(1e6 - cost.gold);
  });
  it('synthesis: measured rate ≈ table; failure loses synthLoss of the three', () => {
    const rng = makeRng(9); let ok = 0; const n = 3000;
    for (let i = 0; i < n; i++) {
      const s = freshSave(); s.inventory.items.shard_white = 1;
      const es = [0, 1, 2].map(() => newEquip(s, 'straw_hat', 'white', rng)); s.inventory.equipment.push(...es);
      const r = synthesize(s, es.map(x => x.uid), rng);
      if (r.ok && 'success' in r && r.success) { ok++; expect(s.inventory.equipment.length).toBe(1); expect(s.inventory.equipment[0].quality).toBe('green'); }
      else expect(s.inventory.equipment.length).toBe(2);
    }
    expect(Math.abs(ok / n - 0.9)).toBeLessThan(0.02);
  });
});
