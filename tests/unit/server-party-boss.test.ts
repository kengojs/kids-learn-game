/* 首领挑战组队 — server (GDD §10.1.1, design/boss-challenge-spec.md): every member needs the tier open; the boss is the
   same as alone but a party meets more helpers; a win records the tier and gives its first gift once per member. */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { loadTestContent, openFeatures } from './helpers';
import { createServer, type Server } from 'node:http';
import { SqliteStore } from '../../server/store/sqlite';
import { createApp } from '../../server/app';
import { Hub } from '../../server/hub';
import { PartyService } from '../../server/party';
import { SAVE_VERSION, newSave } from '../../src/core/progress/save';
import { nameKey } from '../../src/core/progress/names';
import { G, cfg } from '../../src/core/data/content';
import { challengeBosses, tierOf } from '../../src/core/battle/challenge';

beforeAll(loadTestContent);

class MemoryStore extends SqliteStore { constructor() { super(':memory:'); } }
let store: MemoryStore;
let server: Server;
let base: string;
let now: number;
let hub: Hub;
let party: PartyService;
/** captured setTimeout callbacks (next-fight / round / idle) so tests can fire them */
let timers: { fn: () => void; ms: number; id: number }[];
let timerSeq: number;

beforeEach(async () => {
  store = new MemoryStore();
  now = 1_800_000_000_000;
  hub = new Hub();
  timers = [];
  timerSeq = 1;
  const actDeps = { store, bodyMax: 2e6, clock: () => now, trialDays: 7, devCheats: true };
  party = new PartyService({
    store, hub, clock: () => now, rng: () => 0.42, actDeps,
    setTimeout: ((fn: () => void, ms?: number) => {
      const id = timerSeq++;
      timers.push({ fn, ms: ms ?? 0, id });
      return id as unknown as ReturnType<typeof setTimeout>;
    }) as unknown as typeof setTimeout,
    clearTimeout: ((id: ReturnType<typeof setTimeout>) => {
      timers = timers.filter(t => t.id !== (id as unknown as number));
    }) as unknown as typeof clearTimeout,
  });
  server = createServer(createApp({
    store, hub, party, clock: () => now, rng: () => 0.42,
    sms: { send: async () => {} },
    config: { devSmsCode: true, trialDays: 7, minClientVersion: 7, skipRankBackfill: true, devCheats: true },
  }));
  await new Promise<void>(resolve => server.listen(0, '::1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('no addr');
  base = `http://[::1]:${address.port}`;
});
afterEach(async () => {
  await new Promise<void>(resolve => server.close(() => resolve()));
  store.close?.();
});

async function login(phone: string) {
  now += 61_000;
  const send = await fetch(base + '/api/auth/send-code', { method: 'POST', headers: { 'content-type': 'application/json', 'x-client-version': '7' }, body: JSON.stringify({ phone }) });
  const { devCode } = await send.json() as { devCode: string };
  const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-client-version': '7' }, body: JSON.stringify({ phone, code: devCode }) });
  return r.json() as Promise<{ userId: string; token: string }>;
}

function seedPlayer(userId: string, name: string, opts: { level?: number; cleared?: number } = {}) {
  const data = newSave(now);
  data.version = SAVE_VERSION;
  data.profile = { heroName: name, avatar: 'boy1', createdAt: now, playerId: 'p_' + name };
  data.adventure.level = opts.level ?? Math.max(20, cfg().dungeon.unlockLevel);
  if (data.adventure.level >= cfg().dungeon.unlockLevel) openFeatures(data); // as if 《三只小猪》 were read (GDD §2.4)
  data.dungeon = { cleared: opts.cleared ?? 0, endlessBest: 0, endlessFloor: 0 };
  const r = G().regions[0];
  data.currentRegion = r.id;
  data.regions[r.id] = {
    chapter: 0, wins: {}, questProgress: {},
    flags: { ['read:' + (r.chapters[0]?.knot ?? '')]: true },
    vars: {}, quests: {}, bond: {}, cleared: false,
  };
  store.claimName(nameKey(name), data.profile.playerId);
  store.putSave(userId, { version: SAVE_VERSION, rev: 1, updatedAt: now, data });
  return data;
}

function attach(...ids: string[]) {
  for (const id of ids) hub.attach(id, { write: () => true, end: () => {} });
}

/** the player has beaten the first book's boss in the story and won tiers 0..best of the challenge */
function beatBoss(userId: string, best: number) {
  const env = store.getSave(userId)!, c = challengeBosses()[0];
  env.data.regions[c.region.id] = { chapter: 99, quests: {}, questProgress: {}, bond: {}, cleared: true, flags: {}, wins: { [c.battle.id]: 1 } } as any;
  if (best >= 0) env.data.bossChallenge = { [c.battle.id]: best };
  store.putSave(userId, env);
  return c;
}
function invite(viewId: string, host: string, guest: string, n: number) {
  const inv = 'inv_bc_' + n;
  (party as any).invites.set(inv, { id: inv, partyId: viewId, fromId: host, toId: guest, expiresAt: now + 60_000 });
  return party.answerInvite(guest, inv, true);
}

describe('server boss challenge party', () => {
  it('needs the tier open for the host and for every guest', async () => {
    const a = await login('13840000001'), b = await login('13840000002');
    seedPlayer(a.userId, '首甲'); seedPlayer(b.userId, '首乙');
    attach(a.userId, b.userId);
    const c = beatBoss(a.userId, -1);
    expect(() => party.createBossParty(a.userId, c.battle.id, 1)).toThrow(/普通/);
    beatBoss(a.userId, 0);
    const view = party.createBossParty(a.userId, c.battle.id, 1);
    expect(view.battle).toMatchObject({ kind: 'boss', battleId: c.battle.id, tier: 1 });
    expect(() => invite(view.id, a.userId, b.userId, 1)).toThrow(/首乙/); // 首乙 has not even beaten the story boss
  });

  it('fights the same boss with more helpers for the extra player, and records the tier for everyone on a win', async () => {
    const a = await login('13840000011'), b = await login('13840000012');
    seedPlayer(a.userId, '首丙'); seedPlayer(b.userId, '首丁');
    attach(a.userId, b.userId);
    const c = beatBoss(a.userId, 0); beatBoss(b.userId, 0);
    const view = party.createBossParty(a.userId, c.battle.id, 1);
    invite(view.id, a.userId, b.userId, 2);
    party.setReady(b.userId, view.id, true);
    party.startParty(a.userId, view.id);
    const p = (party as any).parties.get(view.id);
    const live = p.battleLive;
    expect(live.challenge).toEqual({ tier: 1, size: 2 });
    expect(live.enemies.filter((e: any) => e.monster?.boss)).toHaveLength(1);
    // 2026-12-12: helpers stand from the start (tier steps + extra players), never past the party cap
    if (c.helper) expect(live.enemies.length).toBeGreaterThan(c.battle.waves.flat().length + 1);
    expect(live.enemies.length).toBeLessThanOrEqual(Math.max(cfg().bossChallenge.partyEnemyMax, cfg().bossChallenge.enemyMax));
    const gold0 = store.getSave(a.userId)!.data.currencies.gold;
    live.enemies.forEach((e: any) => { e.alive = false; e.hp = 0; });
    live.result = 'win';
    (party as any).settle(p, 'win');
    for (const id of [a.userId, b.userId]) expect(store.getSave(id)!.data.bossChallenge?.[c.battle.id]).toBe(1);
    expect(store.getSave(a.userId)!.data.currencies.gold - gold0).toBeGreaterThanOrEqual(tierOf(1).first.gold ?? 0);
    expect(p.state).toBe('lobby');
    expect(cfg().bossChallenge.partyEnemyMax).toBeGreaterThanOrEqual(cfg().bossChallenge.enemyMax);
  });

  it('ends the fight in the same push when a burn fells the last enemy at the next round start (2026-12-13)', async () => {
    const a = await login('13840000021'), b = await login('13840000022');
    seedPlayer(a.userId, '首戊'); seedPlayer(b.userId, '首己');
    attach(a.userId, b.userId);
    const c = beatBoss(a.userId, 0); beatBoss(b.userId, 0);
    const view = party.createBossParty(a.userId, c.battle.id, 0);
    invite(view.id, a.userId, b.userId, 3);
    party.setReady(b.userId, view.id, true);
    party.startParty(a.userId, view.id);
    const p = (party as any).parties.get(view.id), live = p.battleLive;
    for (const u of live.allies) { u.hp = u.maxHp = 1e9; }
    // only the boss stands, on 1 HP and burning: our side guards, the round start's burn fells it
    live.enemies.forEach((e: any, i: number) => { if (i) { e.alive = false; e.hp = 0; } else { e.hp = 1; e.burn = 0.5; e.burnTurns = 2; e.mechs = []; } });
    for (const m of p.members) { m.submitted = true; m.cmds = {}; }
    for (const m of p.members) m.cmds = (party as any).defendCmds(p, m.playerId);
    (party as any).resolveRound(p);
    expect(live.result).toBe('win');
    expect(p.state).toBe('lobby'); // settled now, not after one more round of commands
  });
});
