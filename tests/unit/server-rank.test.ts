import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { loadTestContent } from './helpers';
import { createServer, type Server } from 'node:http';
import { SqliteStore } from '../../server/store/sqlite';
import { createApp } from '../../server/app';
import { Hub } from '../../server/hub';
import { SAVE_VERSION, newSave, dayOf } from '../../src/core/progress/save';
import { nameKey } from '../../src/core/progress/names';
import { updateRanksFromSave, backfillRanks, periodKeyAll, periodKeyDay } from '../../server/social/rank';

beforeAll(loadTestContent);

class MemoryStore extends SqliteStore { constructor() { super(':memory:'); } }
let store: MemoryStore;
let server: Server;
let base: string;
let now: number;

beforeEach(async () => {
  store = new MemoryStore();
  now = 1_800_000_000_000;
  server = createServer(createApp({
    store, hub: new Hub(), clock: () => now, rng: () => 0.5,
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
  await fetch(base + '/api/auth/send-code', { method: 'POST', headers: { 'content-type': 'application/json', 'x-client-version': '7' }, body: JSON.stringify({ phone }) });
  const sc = await (await fetch(base + '/api/auth/send-code', { method: 'POST', headers: { 'content-type': 'application/json', 'x-client-version': '7' }, body: JSON.stringify({ phone }) })).json().catch(() => null);
  // first may rate-limit if reused; get code from store path via login helper
  now += 61_000;
  const send = await fetch(base + '/api/auth/send-code', { method: 'POST', headers: { 'content-type': 'application/json', 'x-client-version': '7' }, body: JSON.stringify({ phone }) });
  const { devCode } = await send.json() as { devCode: string };
  const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-client-version': '7' }, body: JSON.stringify({ phone, code: devCode }) });
  void sc;
  return r.json() as Promise<{ userId: string; token: string }>;
}
function seed(userId: string, name: string, cleared: number, endless: number) {
  const data = newSave(now);
  data.version = SAVE_VERSION;
  data.profile = { heroName: name, avatar: 'boy1', createdAt: now, playerId: 'p_' + name };
  data.dungeon = { cleared, endlessBest: endless, endlessFloor: 0 };
  store.claimName(nameKey(name), data.profile.playerId);
  store.putSave(userId, { version: SAVE_VERSION, rev: 1, updatedAt: now, data });
  updateRanksFromSave(store, userId, undefined, data, now);
}

describe('server ranks', () => {
  it('writes only when score grows; day rolls over', () => {
    const id = 'u_rank1';
    store.createUser('13900000001', now);
    // hack: createUser returns user — use that id
    const u = store.userByPhone('13900000001')!;
    const a = newSave(now); a.dungeon = { cleared: 3, endlessBest: 0, endlessFloor: 0 };
    updateRanksFromSave(store, u.id, undefined, a, now);
    expect(store.getRank('dungeon', periodKeyAll(), u.id)?.value).toBe(3);
    const b = newSave(now); b.dungeon = { cleared: 2, endlessBest: 0, endlessFloor: 0 };
    updateRanksFromSave(store, u.id, a, b, now);
    expect(store.getRank('dungeon', periodKeyAll(), u.id)?.value).toBe(3); // never lower
    const c = newSave(now); c.dungeon = { cleared: 5, endlessBest: 0, endlessFloor: 0 };
    updateRanksFromSave(store, u.id, b, c, now);
    expect(store.getRank('dungeon', periodKeyAll(), u.id)?.value).toBe(5);
    expect(store.getRank('dungeon', periodKeyDay(now), u.id)?.value).toBe(5);
    // next day: day board is separate
    const later = now + 86_400_000;
    const d = newSave(later); d.dungeon = { cleared: 6, endlessBest: 0, endlessFloor: 0 };
    updateRanksFromSave(store, u.id, c, d, later);
    expect(store.getRank('dungeon', periodKeyDay(later), u.id)?.value).toBe(6);
    expect(store.getRank('dungeon', periodKeyDay(now), u.id)?.value).toBe(5);
    void id; void dayOf;
  });
  it('the 无尽 board ranks each floor on its own: floors highest first, each with its top 3 and my best floor', async () => {
    const me = await login('13810000099');
    const seedEndless = (userId: string, name: string, floors: Record<string, number>) => {
      const data = newSave(now);
      data.version = SAVE_VERSION;
      data.profile = { heroName: name, avatar: 'boy1', createdAt: now, playerId: 'p_' + name };
      data.dungeon = { cleared: 0, endlessBest: Math.max(...Object.values(floors)), endlessFloor: 0, endlessFloors: floors };
      store.claimName(nameKey(name), data.profile.playerId);
      store.putSave(userId, { version: SAVE_VERSION, rev: 1, updatedAt: now, data });
      updateRanksFromSave(store, userId, undefined, data, now);
    };
    seedEndless(me.userId, '无尽甲', { 3: 4, 8: 2 });
    for (let i = 0; i < 4; i++) seedEndless(store.createUser('1395' + String(1000000 + i).slice(0, 7), now).id, '无尽' + i, { 3: 10 - i });
    expect(store.getRank('dungeon', periodKeyAll(), me.userId)).toBeFalsy();   // no floor cleared: not on the 地宫 board
    const page = await (await fetch(base + `/api/rank?board=endless&period=all&scope=all`, { headers: headers(me.token) })).json() as any;
    expect(page.floors.map((f: any) => f.floor)).toEqual([8, 3]);
    expect(page.floors[1].rows.map((r: any) => r.value)).toEqual([10, 9, 8]);     // the top 3 of floor 3 only
    expect(page.floors[1].me).toMatchObject({ rank: 5, value: 4 });
    expect(page.meFloor).toBe(8);
    expect(page.me).toMatchObject({ rank: 1, value: 2 });
  });

  it('same value: earlier at ranks higher', async () => {
    const a = await login('13810000001');
    now += 61_000;
    const b = await login('13810000002');
    seed(a.userId, '榜甲', 10, 0);
    now += 1000;
    seed(b.userId, '榜乙', 10, 0);
    const all = await (await fetch(base + `/api/rank?board=dungeon&period=all&scope=all`, { headers: headers(a.token) })).json() as any;
    expect(all.rows[0].player.playerId).toBe(a.userId);
  });

  it('friends scope only includes me and friends', async () => {
    const a = await login('13810000011');
    now += 61_000;
    const b = await login('13810000012');
    now += 61_000;
    const c = await login('13810000013');
    seed(a.userId, '友榜甲', 20, 0);
    seed(b.userId, '友榜乙', 15, 0);
    seed(c.userId, '友榜丙', 25, 0);
    store.addFriend(a.userId, b.userId, now);
    const friends = await (await fetch(base + `/api/rank?board=dungeon&period=all&scope=friends`, { headers: headers(a.token) })).json() as any;
    const ids = friends.rows.map((r: any) => r.player.playerId);
    expect(ids).toContain(a.userId);
    expect(ids).toContain(b.userId);
    expect(ids).not.toContain(c.userId);
  });

  it('me is returned even when outside top 50', async () => {
    const me = await login('13810000014');
    seed(me.userId, '末席', 1, 0);
    for (let i = 0; i < 55; i++) {
      const u = store.createUser('1392' + String(1000000 + i).slice(0, 7), now);
      const data = newSave(now);
      data.dungeon = { cleared: 100 - i, endlessBest: 0, endlessFloor: 0 };
      data.profile = { heroName: '顶' + i, avatar: 'boy1', createdAt: now, playerId: 'p_top' + i };
      store.putSave(u.id, { version: SAVE_VERSION, rev: 1, updatedAt: now, data });
      updateRanksFromSave(store, u.id, undefined, data, now + i);
    }
    const page = await (await fetch(base + `/api/rank?board=dungeon&period=all&scope=all`, { headers: headers(me.token) })).json() as any;
    expect(page.rows.length).toBeLessThanOrEqual(50);
    expect(page.rows.every((r: any) => r.player.playerId !== me.userId)).toBe(true);
    expect(page.me).toBeTruthy();
    expect(page.me.rank).toBeGreaterThan(50);
    expect(page.me.value).toBe(1);
  });

  it('value 0 is not ranked', () => {
    const u = store.createUser('13910000099', now);
    const data = newSave(now);
    data.dungeon = { cleared: 0, endlessBest: 0, endlessFloor: 0 };
    updateRanksFromSave(store, u.id, undefined, data, now);
    expect(store.getRank('dungeon', periodKeyAll(), u.id)).toBeUndefined();
  });

  it('day board is empty after clock rolls to next day; all board remains', async () => {
    const a = await login('13810000015');
    seed(a.userId, '跨天甲', 8, 0);
    const day1 = await (await fetch(base + `/api/rank?board=dungeon&period=day&scope=all`, { headers: headers(a.token) })).json() as any;
    expect(day1.rows.some((r: any) => r.player.playerId === a.userId)).toBe(true);
    now += 86_400_000; // next server day
    const day2 = await (await fetch(base + `/api/rank?board=dungeon&period=day&scope=all`, { headers: headers(a.token) })).json() as any;
    expect(day2.rows.some((r: any) => r.player.playerId === a.userId)).toBe(false);
    expect(day2.me).toBeNull();
    const all = await (await fetch(base + `/api/rank?board=dungeon&period=all&scope=all`, { headers: headers(a.token) })).json() as any;
    expect(all.rows.some((r: any) => r.player.playerId === a.userId)).toBe(true);
  });

  it('backfill only raises scores, never lowers', () => {
    const u = store.createUser('13910000004', now);
    const high = newSave(now); high.dungeon = { cleared: 12, endlessBest: 0, endlessFloor: 0 };
    store.putSave(u.id, { version: SAVE_VERSION, rev: 1, updatedAt: now, data: high });
    updateRanksFromSave(store, u.id, undefined, high, now);
    expect(store.getRank('dungeon', 'all', u.id)?.value).toBe(12);
    const low = newSave(now); low.dungeon = { cleared: 3, endlessBest: 0, endlessFloor: 0 };
    store.putSave(u.id, { version: SAVE_VERSION, rev: 2, updatedAt: now, data: low });
    backfillRanks(store, now);
    expect(store.getRank('dungeon', 'all', u.id)?.value).toBe(12);
  });
});

describe('PK board', () => {
  it('ranks PK points first, then lists players with none yet as challengers, never me', async () => {
    const me = await login('13810000077');
    const seedPk = (userId: string, name: string, score: number) => {
      const data = newSave(now);
      data.version = SAVE_VERSION;
      data.profile = { heroName: name, avatar: 'boy1', createdAt: now, playerId: 'p_' + name };
      if (score) data.online = { pk: { score, wins: 1, losses: 0, day: 0, today: 0 } };
      store.putSave(userId, { version: SAVE_VERSION, rev: 1, updatedAt: now, data });
      updateRanksFromSave(store, userId, undefined, data, now);
    };
    seedPk(me.userId, 'PK我', 0);
    seedPk(store.createUser('13950000001', now).id, 'PK甲', 30);
    seedPk(store.createUser('13950000002', now).id, 'PK乙', 0);
    const page = await (await fetch(base + `/api/rank?board=pk&period=all&scope=all`, { headers: headers(me.token) })).json() as any;
    expect(page.rows.map((r: any) => [r.player.name, r.rank, r.value])).toEqual([['PK甲', 1, 30], ['PK乙', 0, 0]]);
    expect(page.me).toBeNull();
  });
});
