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
  it('same value: earlier at ranks higher; friends scope; me; backfill', async () => {
    const a = await login('13810000001');
    now += 61_000;
    const b = await login('13810000002');
    seed(a.userId, '榜甲', 10, 0);
    now += 1000;
    seed(b.userId, '榜乙', 10, 0);
    store.addFriend(a.userId, b.userId, now);
    const all = await (await fetch(base + `/api/rank?board=dungeon&period=all&scope=all`, { headers: headers(a.token) })).json() as any;
    expect(all.rows[0].player.playerId).toBe(a.userId); // earlier at
    expect(all.me.rank).toBe(1);
    const friends = await (await fetch(base + `/api/rank?board=dungeon&period=all&scope=friends`, { headers: headers(a.token) })).json() as any;
    expect(friends.rows.length).toBe(2);
    // backfill
    const c = store.createUser('13910000003', now);
    const data = newSave(now); data.dungeon = { cleared: 7, endlessBest: 2, endlessFloor: 0 };
    store.putSave(c.id, { version: SAVE_VERSION, rev: 1, updatedAt: now, data });
    backfillRanks(store, now);
    expect(store.getRank('dungeon', 'all', c.id)?.value).toBe(7);
  });
});
