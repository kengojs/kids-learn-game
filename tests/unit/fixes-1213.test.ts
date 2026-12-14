/* 2026-12-13 fixes: the team bar reads the new team inside the push, a wrong question comes back until it is right,
   a won 首领挑战 always pays equipment (地狱 more), and 学识积分 rewards doubled. */
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { createMockApi, memoryKV } from '../../src/core/api/mock';
import { OnlineSession } from '../../src/core/progress/online';
import type { PartyView } from '../../src/core/api/api';
import { makeRng } from '../../src/core/rng';
import { setSave } from '../../src/core/progress/save';
import { nextQuestion, noteAnswer, clearRetry, pendingRetry } from '../../src/core/learn/engine';
import { cfg } from '../../src/core/data/content';
import { challengeBosses, challengeBattle, tierCount, tierOf } from '../../src/core/battle/challenge';
import { createBattle } from '../../src/core/battle/battle';
import { battleRewards } from '../../src/core/progress/adventure';

beforeAll(loadTestContent);
afterEach(() => clearRetry());

const T0 = Date.UTC(2026, 11, 13, 4);

describe('team bar after leaving and joining again', () => {
  it('a party push listener already sees the new team through getParty()', () => {
    const api = createMockApi({ kv: memoryKV(), now: () => T0, latency: [0, 0], trialDays: 7, devCheats: true });
    const session = new OnlineSession({ api, baseRev: 0, pingMs: 1e9, retryMs: [1e9] });
    const team = { id: 'p1', hostId: 'a', battle: { kind: 'open' }, state: 'lobby', members: [] } as unknown as PartyView;
    const seen: (PartyView | null)[] = [];
    session.onEvent(e => { if (e.type === 'party') seen.push(session.getParty()); });
    session.handleServerEvent({ type: 'party', party: team });   // join
    session.handleServerEvent({ type: 'party', party: null });   // leave
    session.handleServerEvent({ type: 'party', party: team });   // join again
    expect(seen).toEqual([team, null, team]);
    session.stop();
  });
});

describe('错题重出', () => {
  it('asks a wrong question again (options reshuffled) until it is answered right', () => {
    const s = freshSave(); setSave(s);
    const rng = makeRng(3), day = 20000, now = T0;
    const q = nextQuestion(s, day, now, rng)!;
    noteAnswer(q, false);
    const again = nextQuestion(s, day, now, rng, q.itemId)!; // even when the caller asks to avoid it
    expect(again.itemId).toBe(q.itemId);
    expect(again.answer).toBe(q.answer);
    expect([...(again.options ?? [])].sort()).toEqual([...(q.options ?? [])].sort());
    noteAnswer(again, false);
    expect(nextQuestion(s, day, now, rng)!.itemId).toBe(q.itemId);
    noteAnswer(again, true);
    expect(pendingRetry()).toBeNull();
  });
});

describe('首领挑战 rewards', () => {
  const beaten = () => {
    const s = freshSave(), c = challengeBosses()[0];
    s.adventure.level = 40;
    s.regions[c.region.id] = { chapter: 99, quests: {}, questProgress: {}, bond: {}, cleared: true, flags: {}, wins: { [c.battle.id]: 1 } };
    return { s, c };
  };
  it('a won fight pays at least the tier’s equipMin pieces of equipment, whatever the roll', () => {
    for (let t = 0; t < tierCount(); t++) for (let seed = 1; seed <= 15; seed++) {
      const { s, c } = beaten();
      const b = createBattle(s, c.battle.id, makeRng(seed), [], undefined, undefined, challengeBattle(c.battle.id, { tier: t, size: 1 }));
      b.kills = { [c.boss.id]: 1 };
      const g = battleRewards(s, b, makeRng(seed));
      expect(g.equip.length + (g.sold?.count ?? 0)).toBeGreaterThanOrEqual(tierOf(t).equipMin ?? 1); // white ones sell themselves
    }
  });
  it('地狱 pays clearly more than 噩梦', () => {
    const hell = tierOf(tierCount() - 1), nm = tierOf(tierCount() - 2);
    expect(hell.exp).toBeGreaterThan(nm.exp * 2);
    expect(hell.gold).toBeGreaterThan(nm.gold * 2);
    expect(hell.equipMin!).toBeGreaterThan(nm.equipMin!);
    expect(hell.first.gold!).toBeGreaterThanOrEqual(10000);
  });
});

describe('学识积分', () => {
  it('a right answer pays double the old table', () => {
    expect(cfg().points).toMatchObject({ new: 20, learning: 12, review: 8, mastered: 60 });
  });
});
