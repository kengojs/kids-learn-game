/* 组队挑战地宫 — server (party-dungeon-spec §2 / §5): three fights per floor. */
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
import { dungeonOf, topFloor } from '../../src/core/progress/dungeon';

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

function forceLose(viewId: string) {
  const p = (party as any).parties.get(viewId);
  if (!p?.battleLive) return;
  p.battleLive.allies.forEach((a: any) => { a.alive = false; a.hp = 0; });
  p.battleLive.result = 'lose';
  (party as any).settle(p, 'lose');
}

/** fire the next-fight timer (longest pending that matches nextSec) */
function fireNextFight() {
  const nextSec = (cfg().dungeon.party?.nextSec ?? 8) * 1000;
  const i = timers.findIndex(t => t.ms === nextSec);
  expect(i).toBeGreaterThanOrEqual(0);
  const t = timers.splice(i, 1)[0];
  t.fn();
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
      expect(e.detail).toMatch(/还没开放地宫/);
    }
    seedPlayer(a.userId, '高甲', { level: cfg().dungeon.unlockLevel + 5 });
    const view = party.createDungeonParty(a.userId);
    (party as any).invites.set('inv_lock', { id: 'inv_lock', partyId: view.id, fromId: a.userId, toId: b.userId, expiresAt: now + 60_000 });
    try {
      party.answerInvite(b.userId, 'inv_lock', true);
      expect.fail('guest locked');
    } catch (e: any) {
      expect(e.code).toBe('dungeon_locked');
    }
    seedPlayer(b.userId, '高乙', { level: cfg().dungeon.unlockLevel + 5 });
    (party as any).invites.set('inv_ok', { id: 'inv_ok', partyId: view.id, fromId: a.userId, toId: b.userId, expiresAt: now + 60_000 });
    party.answerInvite(b.userId, 'inv_ok', true);
    party.setReady(b.userId, view.id, true);
    const bEnv = store.getSave(b.userId)!;
    bEnv.data.adventure.level = cfg().dungeon.unlockLevel - 1; bEnv.data.features = [];
    store.putSave(b.userId, bEnv);
    try {
      party.startParty(a.userId, view.id);
      expect.fail('start locked');
    } catch (e: any) {
      expect(e.code).toBe('dungeon_locked');
    }
  });

  it('chosen floor defaults to maxFloor; clamps down on join; does not auto-raise on leave', async () => {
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
      expect(view.battle.maxFloor).toBe(view.battle.floor);
      expect(view.battle.fight).toBe(0);
      expect(view.battle.fights).toBe(3);
      expect(view.battle.name).toContain(`第 ${view.battle.floor} 层`);
    }
    (party as any).invites.set('inv_f1', { id: 'inv_f1', partyId: view.id, fromId: a.userId, toId: b.userId, expiresAt: now + 60_000 });
    const withB = party.answerInvite(b.userId, 'inv_f1', true)!;
    expect(withB.battle.kind).toBe('dungeon');
    if (withB.battle.kind === 'dungeon') {
      expect(withB.battle.maxFloor).toBe(4);
      expect(withB.battle.floor).toBe(4); // clamped from 11
    }
    (party as any).invites.set('inv_f2', { id: 'inv_f2', partyId: view.id, fromId: a.userId, toId: c.userId, expiresAt: now + 60_000 });
    const withC = party.answerInvite(c.userId, 'inv_f2', true)!;
    if (withC.battle.kind === 'dungeon') {
      expect(withC.battle.maxFloor).toBe(4);
      expect(withC.battle.floor).toBe(4);
    }
    party.leave(b.userId, view.id);
    const after = party.currentOf(a.userId).party!;
    if (after.battle.kind === 'dungeon') {
      expect(after.battle.maxFloor).toBe(8); // min(11, 8)
      expect(after.battle.floor).toBe(4); // chosen stays — does not auto-raise
    }
  });

  it('host can setPartyFloor in lobby; guest / out-of-range / fighting refused', async () => {
    const a = await login('13830000033');
    const b = await login('13830000034');
    seedPlayer(a.userId, '选甲', { cleared: 9 }); // topFloor 10
    seedPlayer(b.userId, '选乙', { cleared: 9 });
    store.addFriend(a.userId, b.userId, now);
    const view = joinDungeon(a, [b]);
    expect(view.battle.kind).toBe('dungeon');
    if (view.battle.kind === 'dungeon') {
      expect(view.battle.floor).toBe(10);
      expect(view.battle.maxFloor).toBe(10);
    }
    const picked = party.setPartyFloor(a.userId, view.id, 3);
    if (picked.battle.kind === 'dungeon') expect(picked.battle.floor).toBe(3);
    try {
      party.setPartyFloor(b.userId, view.id, 5);
      expect.fail('guest');
    } catch (e: any) {
      expect(e.code).toBe('not_host');
      expect(e.status).toBe(403);
    }
    try {
      party.setPartyFloor(a.userId, view.id, 0);
      expect.fail('zero');
    } catch (e: any) {
      expect(e.code).toBe('bad_floor');
    }
    try {
      party.setPartyFloor(a.userId, view.id, 11);
      expect.fail('over');
    } catch (e: any) {
      expect(e.code).toBe('bad_floor');
    }
    party.startParty(a.userId, view.id);
    const live = (party as any).parties.get(view.id);
    expect(live.fightFloor).toBe(3);
    expect(live.battleLive.dungeon.floor).toBe(3);
    try {
      party.setPartyFloor(a.userId, view.id, 2);
      expect.fail('fighting');
    } catch (e: any) {
      expect(e.code).toBe('not_lobby');
      expect(e.status).toBe(409);
    }
  });

  it('beating a lower floor gives fight rewards but no clear / floorReward; lobby resets to maxFloor', async () => {
    const a = await login('13830000037');
    const b = await login('13830000038');
    seedPlayer(a.userId, '低层甲', { cleared: 5 }); // topFloor 6
    seedPlayer(b.userId, '低层乙', { cleared: 5 });
    store.addFriend(a.userId, b.userId, now);
    const view = joinDungeon(a, [b]);
    party.setPartyFloor(a.userId, view.id, 2);
    const ends: any[] = [];
    hub.attach(a.userId, { write: e => { if (e.type === 'end') ends.push(e); return true; }, end: () => {} });
    hub.attach(b.userId, { write: () => true, end: () => {} });
    const exp0 = store.getSave(a.userId)!.data.adventure.exp;
    party.startParty(a.userId, view.id);
    forceWin(view.id);
    fireNextFight();
    forceWin(view.id);
    fireNextFight();
    forceWin(view.id);
    const end = ends[ends.length - 1];
    expect(end.mine.result.gains).toBeTruthy();
    expect(store.getSave(a.userId)!.data.adventure.exp).toBeGreaterThan(exp0);
    expect(end.mine.result.floorReward).toBeNull();
    expect(dungeonOf(store.getSave(a.userId)!.data).cleared).toBe(5); // already past 2
    const lobby = party.currentOf(a.userId).party!;
    expect(lobby.state).toBe('lobby');
    if (lobby.battle.kind === 'dungeon') {
      expect(lobby.battle.maxFloor).toBe(6);
      expect(lobby.battle.floor).toBe(6); // reset to maxFloor on return
    }
  });

  it('HTTP create makes an open team (统一组队); the host then targets the dungeon and picks a floor', async () => {
    const a = await login('13830000071');
    seedPlayer(a.userId, '网选', { cleared: 4 });
    hub.attach(a.userId, { write: () => true, end: () => {} });
    const empty = await fetch(base + '/api/party', {
      method: 'POST', headers: headers(a.token), body: JSON.stringify({ regionId: G().regions[0].id, battleId: 'x' }),
    });
    expect(empty.status).toBe(200);
    const open = await empty.json() as any;
    expect(open.battle.kind).toBe('open');

    const targeted = await fetch(base + '/api/party/target', {
      method: 'POST', headers: headers(a.token), body: JSON.stringify({ partyId: open.id, target: { kind: 'dungeon' } }),
    });
    expect(targeted.status).toBe(200);
    const created = await targeted.json() as any;
    expect(created.battle.kind).toBe('dungeon');
    expect(created.battle.floor).toBe(5);
    expect(created.battle.maxFloor).toBe(5);

    const floorR = await fetch(base + '/api/party/floor', {
      method: 'POST', headers: headers(a.token),
      body: JSON.stringify({ partyId: created.id, floor: 2 }),
    });
    expect(floorR.status).toBe(200);
    const floored = await floorR.json() as any;
    expect(floored.battle.floor).toBe(2);
  });

  it('three-fight flow: win 1 stays fighting, nextSec opens fight 2; lose on 2 → lobby, cleared unchanged', async () => {
    const a = await login('13830000035');
    const b = await login('13830000036');
    seedPlayer(a.userId, '连甲', { cleared: 2 });
    seedPlayer(b.userId, '连乙', { cleared: 2 });
    store.addFriend(a.userId, b.userId, now);
    const view = joinDungeon(a, [b]);
    const ends: any[] = [];
    hub.attach(a.userId, { write: e => { if (e.type === 'end') ends.push(e); return true; }, end: () => {} });
    hub.attach(b.userId, { write: () => true, end: () => {} });
    party.startParty(a.userId, view.id);
    let p = (party as any).parties.get(view.id);
    expect(p.state).toBe('fighting');
    expect(p.fightIndex).toBe(1);
    expect(p.battleLive.def.name).toMatch(/第 1\/3 战/);
    expect(p.battleLive.def.name).not.toMatch(/Boss/);

    const exp0 = store.getSave(a.userId)!.data.adventure.exp;
    forceWin(view.id);
    p = (party as any).parties.get(view.id);
    expect(p.state).toBe('fighting'); // not lobby
    expect(p.battleLive).toBeNull();
    expect(dungeonOf(store.getSave(a.userId)!.data).cleared).toBe(2); // not cleared yet
    const end1 = ends[ends.length - 1];
    expect(end1.mine.result.next).toEqual({ fight: 2, fights: 3 });
    expect(end1.mine.result.fight).toBe(1);
    expect(end1.mine.result.floorReward).toBeNull();
    expect(end1.mine.result.gains).toBeTruthy();
    // fight 1 rewards already on the save that the next fight will load
    expect(store.getSave(a.userId)!.data.adventure.exp).toBeGreaterThan(exp0);

    fireNextFight();
    p = (party as any).parties.get(view.id);
    expect(p.fightIndex).toBe(2);
    expect(p.battleLive).toBeTruthy();
    expect(p.battleLive.def.name).toMatch(/第 2\/3 战/);

    forceLose(view.id);
    p = (party as any).parties.get(view.id);
    expect(p.state).toBe('lobby');
    expect(dungeonOf(store.getSave(a.userId)!.data).cleared).toBe(2);
    expect(dungeonOf(store.getSave(b.userId)!.data).cleared).toBe(2);
  });

  it('everyone dropping between fights calls the floor off and cancels the next-fight timer', async () => {
    const a = await login('13830000045');
    const b = await login('13830000046');
    seedPlayer(a.userId, '断甲', { cleared: 1 });
    seedPlayer(b.userId, '断乙', { cleared: 1 });
    store.addFriend(a.userId, b.userId, now);
    const view = joinDungeon(a, [b]);
    party.startParty(a.userId, view.id);
    forceWin(view.id);
    const nextMs = (cfg().dungeon.party?.nextSec ?? 8) * 1000;
    expect(timers.some(t => t.ms === nextMs)).toBe(true);
    party.onStreamDrop(a.userId);
    party.onStreamDrop(b.userId);
    now += ((cfg().partyDropSec ?? 30) + 1) * 1000;
    const grace = timers.filter(t => t.ms !== nextMs);
    grace.forEach(t => t.fn());
    expect((party as any).parties.get(view.id)).toBeUndefined();
    expect(timers.some(t => t.ms === nextMs)).toBe(false);
    expect(dungeonOf(store.getSave(a.userId)!.data).cleared).toBe(1);
  });

  it('three wins clear the floor; leavers skip later fights and get nothing; first-clear reward only once; story stays put', async () => {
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
    hub.attach(a.userId, { write: e => { if (e.type === 'end') ends.push({ who: 'a', e }); return true; }, end: () => {} });
    hub.attach(b.userId, { write: e => { if (e.type === 'end') ends.push({ who: 'b', e }); return true; }, end: () => {} });
    hub.attach(c.userId, { write: e => { if (e.type === 'end') ends.push({ who: 'c', e }); return true; }, end: () => {} });
    const chapA = store.getSave(a.userId)!.data.regions[G().regions[0].id].chapter;
    const goldC0 = store.getSave(c.userId)!.data.currencies.gold;
    const expC0 = store.getSave(c.userId)!.data.adventure.exp;
    party.startParty(a.userId, view.id);
    const p0 = (party as any).parties.get(view.id);
    expect(p0.battleLive.dungeon.floor).toBe(5);
    expect(p0.battleLive.enemies.length).toBeGreaterThanOrEqual(4);
    // C leaves mid fight 1 → no rewards this fight, no later fights, no clear
    party.leave(c.userId, view.id);
    forceWin(view.id);
    const endC1 = ends.filter(x => x.who === 'c').pop()?.e.mine.result;
    expect(endC1?.gains ?? null).toBeNull();
    expect(party.currentOf(c.userId).party).toBeNull();

    fireNextFight();
    let p = (party as any).parties.get(view.id);
    expect(p.fightIndex).toBe(2);
    expect(p.battleLive.parties.map((x: any) => x.owner)).not.toContain(c.userId);
    forceWin(view.id);
    fireNextFight();
    p = (party as any).parties.get(view.id);
    expect(p.fightIndex).toBe(3);
    expect(p.battleLive.def.name).toMatch(/Boss/);
    forceWin(view.id);

    const aSave = store.getSave(a.userId)!.data;
    const bSave = store.getSave(b.userId)!.data;
    const cSave = store.getSave(c.userId)!.data;
    expect(dungeonOf(aSave).cleared).toBeGreaterThanOrEqual(5);
    expect(dungeonOf(bSave).cleared).toBe(10);
    expect(dungeonOf(cSave).cleared).toBe(4);
    expect(aSave.regions[G().regions[0].id].chapter).toBe(chapA);
    expect(cSave.currencies.gold).toBe(goldC0);
    expect(cSave.adventure.exp).toBe(expC0);

    const endA = ends.filter(x => x.who === 'a').pop()?.e.mine.result;
    const endB = ends.filter(x => x.who === 'b').pop()?.e.mine.result;
    expect(endA?.floor).toBe(5);
    expect(endA?.fight).toBe(3);
    expect(endA?.next).toBeUndefined();
    expect(endA?.floorReward).toBeTruthy();
    expect(endA?.gains).toBeTruthy();
    expect(endB?.floor).toBe(5);
    expect(endB?.floorReward).toBeNull();
    expect(endB?.gains).toBeTruthy();
    expect(p.state).toBe('lobby');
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
      forceWin(view.id); // fight 1 rewards only — enough to compare counts
      const exp1 = store.getSave(host.userId)!.data.adventure.exp;
      return { n, gained: exp1 - exp0 };
    };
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
    expect(view.battle.maxFloor).toBe(1);
    expect(view.battle.fight).toBe(0);
    expect(view.battle.fights).toBe(3);
    expect(view.battle.name).toMatch(/组队地宫/);
  });
});
