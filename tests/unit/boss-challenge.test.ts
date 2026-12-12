/* 首领挑战 (GDD §10.1.1, design/boss-challenge-spec.md): four tiers per storybook boss, opened one after another;
   harder tiers lift the boss and give the helpers tricks; a party meets more helpers; rewards rise with the tier. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { runAction, type ActCtx } from '../../src/core/actions';
import { makeRng } from '../../src/core/rng';
import { dayOf, type SaveData } from '../../src/core/progress/save';
import {
  challengeBosses, challengeBattle, tierOpen, tierOf, tierCount, helperMechs, bossCfg, recordTierWin, callsThisRound,
} from '../../src/core/battle/challenge';
import { createBattle, beginRound, runRound, heroOf, living, type BEvent } from '../../src/core/battle/battle';
import { battleRewards } from '../../src/core/progress/adventure';

beforeAll(loadTestContent);

const T0 = Date.UTC(2026, 11, 12, 4);
const ctx = (now = T0): ActCtx => ({ rng: makeRng(7), now, day: dayOf(now), dev: false });
function run<R = any>(s: SaveData, name: string, args: unknown, c: ActCtx = ctx()) {
  const out = runAction(s, name, args, c);
  return { s: out.save, r: out.result as R };
}
/** a save that has beaten the first book's boss in the story */
function beaten() {
  const s = freshSave(), c = challengeBosses()[0];
  s.adventure.level = 40;
  s.regions[c.region.id] = { chapter: 99, quests: {}, questProgress: {}, bond: {}, cleared: true, flags: {}, wins: { [c.battle.id]: 1 } };
  return { s, c };
}

describe('首领挑战', () => {
  it('lists every storybook boss once, in book order', () => {
    const list = challengeBosses();
    expect(list.length).toBeGreaterThanOrEqual(10);
    expect(new Set(list.map(c => c.battle.id)).size).toBe(list.length);
    expect(list.every(c => c.boss.boss)).toBe(true);
  });

  it('opens the tiers one after another, and only after the story boss is beaten', () => {
    const s = freshSave(), c = challengeBosses()[0];
    expect(tierOpen(s, c.battle.id, 0)).toBe(false);
    const { s: b } = beaten();
    expect(tierOpen(b, c.battle.id, 0)).toBe(true);
    expect(tierOpen(b, c.battle.id, 1)).toBe(false);
    expect(recordTierWin(b, c.battle.id, 0)).toBe(true);
    expect(recordTierWin(b, c.battle.id, 0)).toBe(false); // a second win of the same tier is no first win
    expect(tierOpen(b, c.battle.id, 1)).toBe(true);
    expect(tierOpen(b, c.battle.id, 3)).toBe(false);
  });

  it('makes each tier harder than the one before: boss HP, attack, resistance, more calls', () => {
    const { s, c } = beaten();
    let last = { hp: 0, atk: 0, res: -1 };
    for (let t = 0; t < tierCount(); t++) {
      const b = createBattle(s, c.battle.id, makeRng(3), [], undefined, undefined, challengeBattle(c.battle.id, { tier: t, size: 1 }));
      const boss = b.enemies.find(e => e.monster?.boss)!;
      expect(boss.maxHp).toBeGreaterThan(last.hp);
      expect(boss.stats.atk).toBeGreaterThan(last.atk);
      expect(boss.stats.res_all ?? 0).toBeGreaterThanOrEqual(last.res);
      last = { hp: boss.maxHp, atk: boss.stats.atk, res: boss.stats.res_all ?? 0 };
    }
    expect(callsThisRound({ tier: 0, size: 1 }, 5)).toBe(false); // 普通: only the story's half-HP call
    expect(callsThisRound({ tier: tierCount() - 1, size: 1 }, 3)).toBe(true);
  });

  it('gives helpers tricks at the harder tiers, none at 普通', () => {
    const c = challengeBosses()[0];
    expect(helperMechs(c.boss.id, 0, 1)).toEqual([]);
    expect(helperMechs(c.boss.id, 1, 1)).toHaveLength(1);
    expect(helperMechs(c.boss.id, tierCount() - 1, 1).length).toBe(tierOf(tierCount() - 1).mechs);
  });

  it('keeps the boss the same in a party but brings more helpers', () => {
    const { s, c } = beaten();
    if (!c.helper) return;
    const solo = challengeBattle(c.battle.id, { tier: 2, size: 1 }), party = challengeBattle(c.battle.id, { tier: 2, size: 3 });
    expect(party.waves[0].length).toBe(solo.waves[0].length + 2);
    const a = createBattle(s, c.battle.id, makeRng(5), [], undefined, undefined, solo);
    const b = createBattle(s, c.battle.id, makeRng(5), [], undefined, undefined, party);
    const bossA = a.enemies.find(e => e.monster?.boss)!, bossB = b.enemies.find(e => e.monster?.boss)!;
    expect(bossB.monster!.stats).toEqual(bossA.monster!.stats);
    expect(party.waves[0].length).toBeLessThanOrEqual(bossCfg().partyEnemyMax);
  });

  it('runs a 地狱 fight: the boss brings its helpers at the start, calls none later, never more than the cap stand', () => {
    const { s, c } = beaten();
    const top = tierCount() - 1, rng = makeRng(11);
    const b = createBattle(s, c.battle.id, rng, [], undefined, undefined, challengeBattle(c.battle.id, { tier: top, size: 1 }));
    const h = heroOf(b); h.hp = h.maxHp = 1e9;
    if (c.helper) expect(b.enemies.length).toBeGreaterThan(1);
    expect(b.enemies.length).toBeLessThanOrEqual(bossCfg().enemyMax);
    const start = b.enemies.length;
    const ev: BEvent[] = [];
    for (let r = 0; r < 8 && !b.result; r++) {
      ev.push(...beginRound(b, rng));
      ev.push(...runRound(b, { [h.key]: { kind: 'defend' } }, {}, rng));
      expect(living(b).length).toBeLessThanOrEqual(bossCfg().enemyMax);
    }
    expect(ev.filter(e => e.k === 'summon').length).toBe(0);
    expect(b.enemies.length).toBe(start);
    expect(b.enemies.some(e => e.mechs?.length)).toBe(true);
  });

  it('pays more at a harder tier for the same kills', () => {
    const { c } = beaten();
    const pay = (tier: number) => {
      const { s } = beaten();
      const b = createBattle(s, c.battle.id, makeRng(9), [], undefined, undefined, challengeBattle(c.battle.id, { tier, size: 1 }));
      b.kills = { [c.boss.id]: 1 };
      const g = battleRewards(s, b, makeRng(9));
      return g.expFull! + g.gold;
    };
    expect(pay(3)).toBeGreaterThan(pay(0));
  });

  it('battle.start refuses a locked tier; a won fight records the tier, gives its first gift once and opens the next', () => {
    const { s: s0, c } = beaten();
    expect(() => run(s0, 'battle.start', { kind: 'boss', battleId: c.battle.id, tier: 1 })).toThrow();
    const { s: s1, r: start } = run(s0, 'battle.start', { kind: 'boss', battleId: c.battle.id, tier: 0 });
    expect(start.def.challenge).toEqual({ tier: 0, size: 1 });
    s1.stats.answered += 5;
    const gold0 = s1.currencies.gold;
    const { s: s2, r } = run(s1, 'battle.finish', { ticketId: start.ticket.id, won: true, vit: { hp: 50, mp: 5 }, potions: {}, pets: [] }, ctx(T0 + 120000));
    expect(r.boss).toEqual({ tier: 0, first: true, nextOpen: true });
    expect(s2.bossChallenge?.[c.battle.id]).toBe(0);
    expect(s2.currencies.gold - gold0).toBeGreaterThanOrEqual(tierOf(0).first.gold ?? 0);
    expect(r.advanced).toBe(false);
    expect(s2.regions[c.region.id].wins[c.battle.id]).toBe(1); // the story record is untouched
    const { s: s3, r: again } = run(s2, 'battle.start', { kind: 'boss', battleId: c.battle.id, tier: 0 }, ctx(T0 + 200000));
    s3.stats.answered += 5;
    const { r: r2 } = run(s3, 'battle.finish', { ticketId: again.ticket.id, won: true, vit: { hp: 50, mp: 5 }, potions: {}, pets: [] }, ctx(T0 + 320000));
    expect(r2.boss.first).toBe(false);
    expect(() => run(s2, 'battle.start', { kind: 'boss', battleId: c.battle.id, tier: 1 })).not.toThrow();
  });
});
