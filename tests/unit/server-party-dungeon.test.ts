/* 组队挑战地宫 — server (party-dungeon-spec §2 / §5). */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { loadTestContent } from './helpers';
import { createServer, type Server } from 'node:http';
import { SqliteStore } from '../../server/store/sqlite';
import { createApp } from '../../server/app';
import { Hub } from '../../server/hub';
import { PartyService } from '../../server/party';
import { SAVE_VERSION, newSave } from '../../src/core/progress/save';
import { nameKey } from '../../src/core/progress/names';
import { G, cfg } from '../../src/core/data/content';
import { dungeonOf, topFloor } from '../../src/core/progress/dungeon';

beforeAll(loadTestContent);

class MemoryStore extends SqliteStore { constructor() { super(':memory:'); } }
let store: MemoryStore;
let server: Server;
let base: string;
let now: number;
let hub: Hub;
let party: PartyService;

beforeEach(async () => {
  store = new MemoryStore();
  now = 1_800_000_000_000;
  hub = new Hub();
  const actDeps = { store, bodyMax: 2e6, clock: () => now, trialDays: 7, devCheats: true };
  party = new PartyService({
    store, hub, clock: () => now, rng: () => 0.42, actDeps,
    setTimeout: (() => 0) as unknown as typeof setTimeout,
    clearTimeout: (() => {}) as unknown as typeof clearTimeout,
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

const headers = (token: string) => ({ authorization: `Bearer ${token}`, 'x-client-version': '7', 'content-type': 'application/json' });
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

function joinDungeon(host: { userId: string }, guests: { userId: string }[]) {
  attach(host.userId, ...guests.map(g => g.userId));
  const view = party.createDungeonParty(host.userId);
  guests.forEach((g, i) => {
    const inv = 'inv_dg_' + i;
    (party as any).invites.set(inv, { id: inv, partyId: view.id, fromId: host.userId, toId: g.userId, expiresAt: now + 60_000 });
    party.answerInvite(g.userId, inv, true);
    party.setReady(g.userId, view.id, true);
  });
  return view;
}

function forceWin(viewId: string) {
  const p = (party as any).parties.get(viewId);
  if (!p?.battleLive) return;
  p.battleLive.enemies.forEach((e: any) => { e.alive = false; e.hp = 0; });
  p.battleLive.result = 'win';
  (party as any).settle(p, 'win');
}

describe('server party dungeon', () => {
  it('partyMax is 5; the 6th invitee is refused', async () => {
    expect(cfg().partyMax).toBe(5);
    const host = await login('13830000001');
    const others = [];
    for (let i = 0; i < 5; i++) others.push(await login(`1383000001${i}`));
    seedPlayer(host.userId, '宫队');
    others.forEach((u, i) => seedPlayer(u.userId, '宫员' + i));
    for (const u of [host, ...others]) store.addFriend(host.userId, u.userId, now);
    attach(host.userId, ...others.map(u => u.userId));
    const view = party.createDungeonParty(host.userId);
    for (let i = 0; i < 4; i++) {
      const inv = 'inv_full_' + i;
      (party as any).invites.set(inv, { id: inv, partyId: view.id, fromId: host.userId, toId: others[i].userId, expiresAt: now + 60_000 });
      party.answerInvite(others[i].userId, inv, true);
    }
    expect(party.currentOf(host.userId).party!.members).toHaveLength(5);
    try {
      party.invite(host.userId, view.id, others[4].userId);
      expect.fail('should be full');
    } catch (e: any) {
      expect(e.code).toBe('party_full');
    }
  });

  it('create / join / start refuse dungeon_locked when under unlock level', async () => {
    const a = await login('13830000020');
    const b = await login('13830000021');
    seedPlayer(a.userId, '低甲', { level: cfg().dungeon.unlockLevel - 1 });
    seedPlayer(b.userId, '低乙', { level: cfg().dungeon.unlockLevel - 1 });
    store.addFriend(a.userId, b.userId, now);
    attach(a.userId, b.userId);
    try {
      party.createDungeonParty(a.userId);
      expect.fail('host locked');
    } catch (e: any) {
      expect(e.code).toBe('dungeon_locked');
      expect(e.detail).toMatch(/还没到/);
    }
    // host unlocked, guest locked
    seedPlayer(a.userId, '高甲', { level: cfg().dungeon.unlockLevel + 5 });
    const view = party.createDungeonParty(a.userId);
    (party as any).invites.set('inv_lock', { id: 'inv_lock', partyId: view.id, fromId: a.userId, toId: b.userId, expiresAt: now + 60_000 });
    try {
      party.answerInvite(b.userId, 'inv_lock', true);
      expect.fail('guest locked');
    } catch (e: any) {
      expect(e.code).toBe('dungeon_locked');
    }
    // both unlocked then guest level drops before start
    seedPlayer(b.userId, '高乙', { level: cfg().dungeon.unlockLevel + 5 });
    (party as any).invites.set('inv_ok', { id: 'inv_ok', partyId: view.id, fromId: a.userId, toId: b.userId, expiresAt: now + 60_000 });
    party.answerInvite(b.userId, 'inv_ok', true);
    party.setReady(b.userId, view.id, true);
    const bEnv = store.getSave(b.userId)!;
    bEnv.data.adventure.level = cfg().dungeon.unlockLevel - 1;
    store.putSave(b.userId, bEnv);
    try {
      party.startParty(a.userId, view.id);
      expect.fail('start locked');
    } catch (e: any) {
      expect(e.code).toBe('dungeon_locked');
    }
  });

  it('party floor is the lowest topFloor; recomputes when members join or leave', async () => {
    const a = await login('13830000030');
    const b = await login('13830000031');
    const c = await login('13830000032');
    seedPlayer(a.userId, '层甲', { cleared: 10 }); // topFloor 11
    seedPlayer(b.userId, '层乙', { cleared: 3 });  // topFloor 4
    seedPlayer(c.userId, '层丙', { cleared: 7 });  // topFloor 8
    store.addFriend(a.userId, b.userId, now);
    store.addFriend(a.userId, c.userId, now);
    attach(a.userId, b.userId, c.userId);
    const view = party.createDungeonParty(a.userId);
    expect(view.battle.kind).toBe('dungeon');
    if (view.battle.kind === 'dungeon') {
      expect(view.battle.floor).toBe(topFloor(store.getSave(a.userId)!.data));
      expect(view.battle.name).toContain(`第 ${view.battle.floor} 层`);
    }
    (party as any).invites.set('inv_f1', { id: 'inv_f1', partyId: view.id, fromId: a.userId, toId: b.userId, expiresAt: now + 60_000 });
    const withB = party.answerInvite(b.userId, 'inv_f1', true)!;
    expect(withB.battle.kind).toBe('dungeon');
    if (withB.battle.kind === 'dungeon') expect(withB.battle.floor).toBe(4);
    (party as any).invites.set('inv_f2', { id: 'inv_f2', partyId: view.id, fromId: a.userId, toId: c.userId, expiresAt: now + 60_000 });
    const withC = party.answerInvite(c.userId, 'inv_f2', true)!;
    if (withC.battle.kind === 'dungeon') expect(withC.battle.floor).toBe(4);
    party.leave(b.userId, view.id);
    const after = party.currentOf(a.userId).party!;
    if (after.battle.kind === 'dungeon') expect(after.battle.floor).toBe(8); // min(11, 8)
  });

  it('win settles: everyone clears the floor; first-clear only gets floorReward; leavers get nothing; story stays put', async () => {
    const a = await login('13830000040');
    const b = await login('13830000041');
    const c = await login('13830000042');
    seedPlayer(a.userId, '奖甲', { cleared: 4 }); // first clear of 5
    seedPlayer(b.userId, '奖乙', { cleared: 10 }); // already past 5
    seedPlayer(c.userId, '奖丙', { cleared: 4 });
    store.addFriend(a.userId, b.userId, now);
    store.addFriend(a.userId, c.userId, now);
    const view = joinDungeon(a, [b, c]);
    if (view.battle.kind === 'dungeon') expect(view.battle.floor).toBe(5);
    const ends: any[] = [];
    // attach after joinDungeon — Hub.attach replaces the previous writer
    hub.attach(a.userId, { write: e => { if (e.type === 'end') ends.push({ who: 'a', e }); return true; }, end: () => {} });
    hub.attach(b.userId, { write: e => { if (e.type === 'end') ends.push({ who: 'b', e }); return true; }, end: () => {} });
    hub.attach(c.userId, { write: e => { if (e.type === 'end') ends.push({ who: 'c', e }); return true; }, end: () => {} });
    const chapA = store.getSave(a.userId)!.data.regions[G().regions[0].id].chapter;
    const goldC0 = store.getSave(c.userId)!.data.currencies.gold;
    const expC0 = store.getSave(c.userId)!.data.adventure.exp;
    party.startParty(a.userId, view.id);
    const p = (party as any).parties.get(view.id);
    expect(p.battleLive.dungeon.floor).toBe(5);
    expect(p.battleLive.enemies.length).toBeGreaterThanOrEqual(4);
    // C leaves mid-fight → no rewards, no clear
    party.leave(c.userId, view.id);
    forceWin(view.id);

    const aSave = store.getSave(a.userId)!.data;
    const bSave = store.getSave(b.userId)!.data;
    const cSave = store.getSave(c.userId)!.data;
    expect(dungeonOf(aSave).cleared).toBeGreaterThanOrEqual(5);
    expect(dungeonOf(bSave).cleared).toBe(10); // unchanged higher
    expect(dungeonOf(cSave).cleared).toBe(4); // left: no clear
    expect(aSave.regions[G().regions[0].id].chapter).toBe(chapA); // story not advanced
    expect(cSave.currencies.gold).toBe(goldC0);
    expect(cSave.adventure.exp).toBe(expC0);

    const endA = ends.find(x => x.who === 'a')?.e.mine.result;
    const endB = ends.find(x => x.who === 'b')?.e.mine.result;
    const endC = ends.find(x => x.who === 'c')?.e.mine.result;
    expect(endA?.floor).toBe(5);
    expect(endA?.floorReward).toBeTruthy();
    expect(endA?.gains).toBeTruthy();
    expect(endB?.floor).toBe(5);
    expect(endB?.floorReward).toBeNull();
    expect(endB?.gains).toBeTruthy();
    expect(endC?.gains ?? null).toBeNull();
  });

  it('more monsters → more exp for every reward-earning member (not split)', async () => {
    const make = async (phone: string, name: string, size: number) => {
      const host = await login(phone);
      const guests = [];
      for (let i = 1; i < size; i++) guests.push(await login(phone.slice(0, -1) + String(Number(phone.slice(-1)) + i)));
      seedPlayer(host.userId, name);
      guests.forEach((g, i) => seedPlayer(g.userId, name + i));
      for (const g of guests) store.addFriend(host.userId, g.userId, now);
      const view = joinDungeon(host, guests);
      party.startParty(host.userId, view.id);
      const p = (party as any).parties.get(view.id);
      const n = p.battleLive.enemies.length;
      const exp0 = store.getSave(host.userId)!.data.adventure.exp;
      forceWin(view.id);
      const exp1 = store.getSave(host.userId)!.data.adventure.exp;
      return { n, gained: exp1 - exp0 };
    };
    // fixed rng → deterministic counts; 2-player vs 4-player
    const small = await make('13830000050', '经少', 2);
    const big = await make('13830000060', '经多', 4);
    expect(big.n).toBeGreaterThan(small.n);
    expect(big.gained).toBeGreaterThan(small.gained);
  });

  it('HTTP POST /api/party { kind: dungeon } creates a dungeon party', async () => {
    const a = await login('13830000070');
    seedPlayer(a.userId, '网甲');
    hub.attach(a.userId, { write: () => true, end: () => {} });
    const r = await fetch(base + '/api/party', { method: 'POST', headers: headers(a.token), body: JSON.stringify({ kind: 'dungeon' }) });
    expect(r.status).toBe(200);
    const view = await r.json() as any;
    expect(view.battle.kind).toBe('dungeon');
    expect(view.battle.floor).toBe(1);
    expect(view.battle.name).toMatch(/组队地宫/);
  });
});
