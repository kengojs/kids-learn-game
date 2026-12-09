/* 实时 PK rules without the server (GDD §12.3.5): rating and tiers, settling a fight (honor caps, same opponent,
   陪练 daily count, rating floor, gear taken off after a tier drop), the honor shop's gates, PvP-only stats, the
   two-sided round and the 陪练's fixed script. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, openFeatures, freshSave } from './helpers';
import { setSave, type SaveData } from '../../src/core/progress/save';
import {
  eloDelta, tierOf, tierIndex, pvpCfg, pvpOf, settlePvp, aiPkHonor, pvpBuyProblem, pvpBuy, pvpUpgradeProblem, pvpUpgrade,
  pvpBattle, flipBattle, judgeByHp, makeBot, takeOffOverTier,
} from '../../src/core/battle/pvp';
import { runRound, beginRound, pvpStat, heroOf, unit, type Commands } from '../../src/core/battle/battle';
import { equipCheck, equip } from '../../src/core/progress/shop';
import { reroll, synthCheck } from '../../src/core/forge/forge';
import { makeRng } from '../../src/core/rng';

beforeAll(loadTestContent);

const DAY = 20_000;
function hero(level = 40, name = '甲'): SaveData {
  const s = freshSave();
  openFeatures(s);
  s.adventure.level = level;
  s.profile!.heroName = name;
  setSave(s);
  return s;
}
function record(s: SaveData, patch: Partial<ReturnType<typeof pvpOf>>) { (s.online ??= {}).pvp = { ...pvpOf(s), day: DAY, ...patch }; }

describe('rating and tiers', () => {
  it('uses Elo with K 32: an even fight moves 16, an upset more', () => {
    expect(eloDelta(1000, 1000, 1)).toBe(16);
    expect(eloDelta(1000, 1000, 0)).toBe(-16);
    expect(eloDelta(1000, 1000, 0.5)).toBe(0);
    expect(eloDelta(1000, 1200, 1)).toBe(24);
  });
  it('reads the tier from the current rating only', () => {
    expect(tierOf(0).id).toBe('wood');
    expect(tierOf(1099).id).toBe('wood');
    expect(tierOf(1100).id).toBe('bronze');
    expect(tierOf(1250).id).toBe('silver');
    expect(tierOf(1400).id).toBe('gold');
    expect(tierOf(1600).id).toBe('star');
    expect(tierOf(1800).id).toBe('rainbow');
    expect(tierIndex('gold')).toBeGreaterThan(tierIndex('silver'));
  });
});

describe('settling a fight', () => {
  it('gives 30 / 5 / 10 honor and moves the rating', () => {
    const s = hero();
    const w = settlePvp(s, 'win', { id: 'u2', rating: 1000, level: 40 }, DAY);
    expect(w).toMatchObject({ honor: 30, ratingBefore: 1000, rating: 1016, scored: true });
    const l = settlePvp(s, 'lose', { id: 'u3', rating: 1016, level: 40 }, DAY);
    expect(l.honor).toBe(5);
    expect(l.rating).toBeLessThan(1016);
    const d = settlePvp(s, 'draw', { id: 'u4', rating: 1000, level: 40 }, DAY);
    expect(d.honor).toBe(10);
    expect(pvpOf(s)).toMatchObject({ honor: 45, wins: 1, losses: 1, draws: 1 });
  });
  it('stops counting the same opponent after 3 fights a day', () => {
    const s = hero();
    for (let i = 0; i < 3; i++) expect(settlePvp(s, 'win', { id: 'u2', rating: 1000, level: 40 }, DAY).scored).toBe(true);
    const fourth = settlePvp(s, 'win', { id: 'u2', rating: 1000, level: 40 }, DAY);
    expect(fourth).toMatchObject({ scored: false, why: 'same_foe', honor: 0 });
    expect(pvpOf(s).wins).toBe(4); // the win itself is still a win
    // a new day: counts again
    expect(settlePvp(s, 'win', { id: 'u2', rating: 1000, level: 40 }, DAY + 1).scored).toBe(true);
  });
  it('counts only 5 陪练 fights a day', () => {
    const s = hero();
    for (let i = 0; i < 5; i++) expect(settlePvp(s, 'win', { id: 'bot:' + i, rating: 950, level: 40, bot: true }, DAY).scored).toBe(true);
    expect(settlePvp(s, 'win', { id: 'bot:9', rating: 950, level: 40, bot: true }, DAY)).toMatchObject({ scored: false, why: 'bot_daily' });
  });
  it('caps honor at 300 a day, with no cap on what is kept', () => {
    const s = hero();
    record(s, { honor: 50_000, honorToday: 290 });
    const r = settlePvp(s, 'win', { id: 'u2', rating: 1000, level: 40 }, DAY);
    expect(r.honor).toBe(10);
    expect(settlePvp(s, 'win', { id: 'u3', rating: 1000, level: 40 }, DAY)).toMatchObject({ honor: 0, why: 'day_cap' });
    expect(pvpOf(s).honor).toBe(50_010);
  });
  it('never takes the rating below 0', () => {
    const s = hero();
    record(s, { rating: 5 });
    expect(settlePvp(s, 'lose', { id: 'u2', rating: 5, level: 40 }, DAY).rating).toBe(0);
  });
  it('gives half honor and no rating for beating a much lower player', () => {
    const s = hero(40);
    const r = settlePvp(s, 'win', { id: 'u2', rating: 1000, level: 20 }, DAY);
    expect(r).toMatchObject({ honor: 15, rating: 1000 });
  });
  it('the PK 挑战榜 gives 5 honor a win, 30 a day at most', () => {
    const s = hero();
    let total = 0;
    for (let i = 0; i < 10; i++) total += aiPkHonor(s, DAY);
    expect(total).toBe(30);
    expect(pvpOf(s).honorToday).toBe(0); // its own daily count
  });
});

describe('the honor shop', () => {
  it('gates a series on level, the current tier, wins and honor', () => {
    const s = hero(4);
    expect(pvpBuyProblem(s, 'pvp1_head')).toMatch(/冒险等级 5/);
    s.adventure.level = 40;
    expect(pvpBuyProblem(s, 'pvp1_head')).toMatch(/荣誉不够/);
    record(s, { honor: 99_999 });
    expect(pvpBuyProblem(s, 'pvp1_head')).toBeNull();
    // series 2: level 35, 银剑 and 30 wins
    expect(pvpBuyProblem(s, 'pvp2_head')).toMatch(/段位/);
    record(s, { rating: 1300 });
    expect(pvpBuyProblem(s, 'pvp2_head')).toMatch(/赢 30 场/);
    record(s, { wins: 30 });
    expect(pvpBuyProblem(s, 'pvp2_head')).toBeNull();
  });
  it('sells an orange piece with the fixed affixes and the honor goes', () => {
    const s = hero(40);
    record(s, { honor: 2500 });
    const e = pvpBuy(s, 'pvp1_head');
    expect(e.quality).toBe('orange');
    expect(e.affixes.map(a => a.attr)).toEqual(expect.arrayContaining(['resil', 'pvp_dmg']));
    expect(pvpOf(s).honor).toBe(500);
    // fixed: no reroll, no synthesis
    expect(reroll(s, e.uid, makeRng(1))).toMatchObject({ ok: false, why: expect.stringMatching(/固定/) });
    expect(synthCheck(s, [e.uid]).ok).toBe(false);
  });
  it('cannot be worn without the tier, and comes off when the tier drops', () => {
    const s = hero(40);
    record(s, { honor: 99_999, rating: 1300, wins: 30 });
    const e = pvpBuy(s, 'pvp2_head');
    expect(equipCheck(s, e.uid).ok).toBe(true);
    equip(s, e.uid);
    expect(s.inventory.equipped.head).toBe(e.uid);
    record(s, { rating: 1200 }); // down to 铜剑
    expect(equipCheck(s, e.uid).ok).toBe(false);
    expect(takeOffOverTier(s)).toEqual([e.uid]);
    expect(s.inventory.equipped.head).toBeUndefined();
    // and settlePvp does it by itself after a loss
    record(s, { rating: 1260 });
    equip(s, e.uid);
    const r = settlePvp(s, 'lose', { id: 'u9', rating: 1260, level: 40 }, DAY);
    expect(r.tier).toBe('bronze');
    expect(r.removed).toEqual([e.uid]);
  });
  it('turns pieces red only from series 3, with the red tier', () => {
    const s = hero(70);
    record(s, { honor: 999_999, rating: 1450, wins: 60 });
    const one = pvpBuy(s, 'pvp1_head');
    expect(pvpUpgradeProblem(s, one.uid)).toMatch(/不能升红/);
    const three = pvpBuy(s, 'pvp3_head');
    expect(pvpUpgradeProblem(s, three.uid)).toMatch(/星剑/);
    record(s, { rating: 1650 });
    expect(pvpUpgradeProblem(s, three.uid)).toBeNull();
    const before = three.affixes.length;
    pvpUpgrade(s, three.uid);
    expect(three.quality).toBe('red');
    expect(three.affixes.length).toBe(before + 1);
  });
});

describe('the fight', () => {
  it('puts the two players on opposite sides at full HP, and side B sees it flipped', () => {
    const a = hero(30, '甲'), b = hero(30, '乙');
    const fight = pvpBattle({ save: a, id: 'A' }, { save: b, id: 'B' }, makeRng(3));
    expect(fight.pvp).toEqual({ a: 'A', b: 'B' });
    expect(fight.allies.every(u => u.owner === 'A')).toBe(true);
    expect(fight.enemies.every(u => u.owner === 'B')).toBe(true);
    for (const u of [...fight.allies, ...fight.enemies]) expect(u.hp).toBe(u.maxHp);
    expect(fight.parties.every(p => Object.keys(p.items).length === 0)).toBe(true); // no potions
    const seen = flipBattle(fight);
    expect(seen.allies.every(u => u.owner === 'B' && u.side === 'ally')).toBe(true);
    expect(seen.enemies.every(u => u.owner === 'A' && u.side === 'enemy')).toBe(true);
  });
  it('runs both players orders in one round', () => {
    const a = hero(30, '甲'), b = hero(30, '乙');
    const fight = pvpBattle({ save: a, id: 'A' }, { save: b, id: 'B' }, makeRng(3));
    beginRound(fight, makeRng(4));
    const ha = heroOf(fight, 'A'), hb = heroOf(fight, 'B');
    const cmds: Commands = { [ha.key]: { kind: 'attack', target: hb.key }, [hb.key]: { kind: 'attack', target: ha.key } };
    for (const p of fight.parties) if (p.pet) cmds[p.pet] = { kind: 'defend' };
    const ev = runRound(fight, cmds, { A: true, B: true }, makeRng(5));
    expect(ev.some(e => e.k === 'hit' && e.to === hb.key)).toBe(true);
    expect(ev.some(e => e.k === 'hit' && e.to === ha.key)).toBe(true);
    expect(unit(fight, ha.key)!.hp).toBeLessThan(ha.maxHp);
  });
  it('counts 韧性 and PK 伤害 only inside a PK', () => {
    const a = hero(30, '甲'), b = hero(30, '乙');
    const fight = pvpBattle({ save: a, id: 'A' }, { save: b, id: 'B' }, makeRng(3));
    const ha = heroOf(fight, 'A');
    ha.stats.resil = 0.2;
    expect(pvpStat(fight, ha, 'resil')).toBe(0.2);
    const pet = fight.allies.find(u => u.role === 'pet');
    if (pet) expect(pvpStat(fight, pet, 'resil')).toBe(0.2); // a pet uses its hero's
  });
  it('judges a fight that ran out of rounds by the HP left', () => {
    const a = hero(30, '甲'), b = hero(30, '乙');
    const fight = pvpBattle({ save: a, id: 'A' }, { save: b, id: 'B' }, makeRng(3));
    expect(judgeByHp(fight)).toBe('draw');
    heroOf(fight, 'B').hp = 1;
    expect(judgeByHp(fight)).toBe('win');
  });
  it('a 陪练 follows its fixed script and looks like a player', () => {
    const a = hero(30, '甲');
    const bot = makeBot(30, 1000, makeRng(7));
    expect(bot.id.startsWith('bot:')).toBe(true);
    expect(bot.level).toBeGreaterThanOrEqual(30 + pvpCfg().botLevelMin);
    expect(bot.level).toBeLessThanOrEqual(30 + pvpCfg().botLevelMax);
    expect(bot.rating).toBeLessThan(1000);
    const fight = pvpBattle({ save: a, id: 'A' }, { bot }, makeRng(3));
    const moves: string[] = [];
    for (let r = 0; r < 4; r++) {
      beginRound(fight, makeRng(10 + r));
      const h = fight.enemies.find(u => u.key === 'bot:hero')!;
      moves.push(h.intent?.kind ?? '');
      const me = heroOf(fight, 'A');
      const cmds: Commands = { [me.key]: { kind: 'defend' } };
      const pet = fight.allies.find(u => u.role === 'pet'); if (pet) cmds[pet.key] = { kind: 'defend' };
      runRound(fight, cmds, { A: true }, makeRng(20 + r));
      if (fight.result) break;
    }
    const script = bot.hero.script.map(i => i.kind);
    expect(moves).toEqual(moves.map((_, i) => script[i % script.length]));
  });
});
