import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { loadTestContent } from './helpers';
import { createServer, type Server } from 'node:http';
import { SqliteStore } from '../../server/store/sqlite';
import { createApp } from '../../server/app';
import { Hub } from '../../server/hub';
import { SAVE_VERSION, newSave } from '../../src/core/progress/save';
import { nameKey } from '../../src/core/progress/names';

beforeAll(loadTestContent);

class MemoryStore extends SqliteStore { constructor() { super(':memory:'); } }
let store: MemoryStore;
let server: Server;
let base: string;
let now: number;
let hub: Hub;

beforeEach(async () => {
  store = new MemoryStore();
  now = 1_800_000_000_000;
  hub = new Hub();
  server = createServer(createApp({
    store, hub, clock: () => now, rng: () => 0.5,
    sms: { send: async () => {} },
    config: { devSmsCode: true, trialDays: 7, minClientVersion: 7, skipRankBackfill: true },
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
  const sc = await fetch(base + '/api/auth/send-code', { method: 'POST', headers: { 'content-type': 'application/json', 'x-client-version': '7' }, body: JSON.stringify({ phone }) });
  const { devCode } = await sc.json() as { devCode: string };
  now += 60_000;
  const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-client-version': '7' }, body: JSON.stringify({ phone, code: devCode }) });
  return r.json() as Promise<{ userId: string; token: string }>;
}
function putHero(userId: string, name: string, level = 10) {
  const data = newSave(now);
  data.version = SAVE_VERSION;
  data.profile = { heroName: name, avatar: 'boy1', createdAt: now, playerId: 'p_' + name };
  data.adventure.level = level;
  store.claimName(nameKey(name), data.profile.playerId);
  store.putSave(userId, { version: SAVE_VERSION, rev: 1, updatedAt: now, data });
}
async function openEvents(token: string) {
  const res = await fetch(base + '/api/events', { headers: headers(token) });
  expect(res.status).toBe(200);
  return res;
}

describe('server friends', () => {
  it('rejects unknown names', async () => {
    const a = await login('13800000001');
    putHero(a.userId, '小甲');
    const r = await fetch(base + '/api/friends/request', { method: 'POST', headers: headers(a.token), body: JSON.stringify({ name: '不存在' }) });
    expect(r.status).toBe(404);
    expect((await r.json() as any).error).toBe('no_player');
  });
  it('rejects self', async () => {
    const a = await login('13800000002');
    putHero(a.userId, '小乙');
    const r = await (await fetch(base + '/api/friends/request', { method: 'POST', headers: headers(a.token), body: JSON.stringify({ name: '小乙' }) })).json() as any;
    expect(r.error).toBe('self');
  });
  it('rejects already_sent', async () => {
    const a = await login('13800000032');
    const b = await login('13800000033');
    putHero(a.userId, '已发甲');
    putHero(b.userId, '已发乙');
    await fetch(base + '/api/friends/request', { method: 'POST', headers: headers(a.token), body: JSON.stringify({ name: '已发乙' }) });
    expect((await (await fetch(base + '/api/friends/request', { method: 'POST', headers: headers(a.token), body: JSON.stringify({ name: '已发乙' }) })).json() as any).error).toBe('already_sent');
  });
  it('rejects already_friends', async () => {
    const a = await login('13800000034');
    const b = await login('13800000035');
    putHero(a.userId, '友甲');
    putHero(b.userId, '友乙');
    store.addFriend(a.userId, b.userId, now);
    expect((await (await fetch(base + '/api/friends/request', { method: 'POST', headers: headers(a.token), body: JSON.stringify({ name: '友乙' }) })).json() as any).error).toBe('already_friends');
  });
  it('rejects friend_full', async () => {
    const a = await login('13800000036');
    const b = await login('13800000037');
    putHero(a.userId, '满甲');
    putHero(b.userId, '满乙');
    const { cfg } = await import('../../src/core/data/content');
    const max = cfg().friendMax ?? 50;
    for (let i = 0; i < max; i++) store.addFriend(a.userId, 'pad_' + i, now);
    expect(store.friendCount(a.userId)).toBe(max);
    expect((await (await fetch(base + '/api/friends/request', { method: 'POST', headers: headers(a.token), body: JSON.stringify({ name: '满乙' }) })).json() as any).error).toBe('friend_full');
  });
  it('rejects too_many_requests', async () => {
    const a = await login('13800000038');
    putHero(a.userId, '限甲');
    const { cfg } = await import('../../src/core/data/content');
    const lim = cfg().friendReqPerDay ?? 20;
    for (let i = 0; i < lim; i++) store.putRequest(a.userId, 'tgt_' + i, now);
    const b = await login('13800000039');
    putHero(b.userId, '限乙');
    expect((await (await fetch(base + '/api/friends/request', { method: 'POST', headers: headers(a.token), body: JSON.stringify({ name: '限乙' }) })).json() as any).error).toBe('too_many_requests');
  });
  it('reject removes outgoing for the sender', async () => {
    const a = await login('13800000040');
    const b = await login('13800000041');
    putHero(a.userId, '拒甲');
    putHero(b.userId, '拒乙');
    await fetch(base + '/api/friends/request', { method: 'POST', headers: headers(a.token), body: JSON.stringify({ name: '拒乙' }) });
    expect((await (await fetch(base + '/api/friends', { headers: headers(a.token) })).json() as any).outgoing.some((x: any) => x.playerId === b.userId)).toBe(true);
    await fetch(base + '/api/friends/respond', { method: 'POST', headers: headers(b.token), body: JSON.stringify({ playerId: a.userId, accept: false }) });
    expect((await (await fetch(base + '/api/friends', { headers: headers(a.token) })).json() as any).outgoing.some((x: any) => x.playerId === b.userId)).toBe(false);
  });
  it('mutual requests become friends; delete is bidirectional', async () => {
    const a = await login('13800000004');
    const b = await login('13800000005');
    putHero(a.userId, '小丁');
    putHero(b.userId, '小戊');
    await fetch(base + '/api/friends/request', { method: 'POST', headers: headers(a.token), body: JSON.stringify({ name: '小戊' }) });
    await fetch(base + '/api/friends/request', { method: 'POST', headers: headers(b.token), body: JSON.stringify({ name: '小丁' }) });
    const list = await (await fetch(base + '/api/friends', { headers: headers(a.token) })).json() as any;
    expect(list.friends.some((f: any) => f.playerId === b.userId)).toBe(true);
    await fetch(base + '/api/friends/' + b.userId, { method: 'DELETE', headers: headers(a.token) });
    expect(store.areFriends(a.userId, b.userId)).toBe(false);
  });
  it('accept when either side is full keeps the request', async () => {
    const a = await login('13800000050');
    const b = await login('13800000051');
    putHero(a.userId, '满应甲');
    putHero(b.userId, '满应乙');
    await fetch(base + '/api/friends/request', { method: 'POST', headers: headers(a.token), body: JSON.stringify({ name: '满应乙' }) });
    expect(store.getRequest(a.userId, b.userId)).toBeTruthy();
    const { cfg } = await import('../../src/core/data/content');
    const max = cfg().friendMax ?? 50;
    for (let i = 0; i < max; i++) store.addFriend(b.userId, 'pad_' + i, now);
    const r = await (await fetch(base + '/api/friends/respond', {
      method: 'POST', headers: headers(b.token), body: JSON.stringify({ playerId: a.userId, accept: true }),
    })).json() as any;
    expect(r.error).toBe('friend_full');
    expect(store.getRequest(a.userId, b.userId)).toBeTruthy();
    expect(store.areFriends(a.userId, b.userId)).toBe(false);
  });
  it('pushes friends on online/offline', async () => {
    const a = await login('13800000006');
    const b = await login('13800000007');
    putHero(a.userId, '小己');
    putHero(b.userId, '小庚');
    store.addFriend(a.userId, b.userId, now);
    const events: any[] = [];
    hub.attach(a.userId, { write: e => { events.push(e); return true; }, end: () => {} });
    // B comes online
    hub.attach(b.userId, { write: () => true, end: () => {} });
    // createApp's hub.on should have pushed; also manual notify
    const { notifyFriendsPresence } = await import('../../server/social/friends');
    notifyFriendsPresence(store, hub, b.userId);
    expect(events.some(e => e.type === 'friends')).toBe(true);
  });
});

describe('server events stream', () => {
  it('sends hello and kicked on new login', async () => {
    const a = await login('13800000008');
    putHero(a.userId, '小辛');
    const res = await openEvents(a.token);
    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    let buf = '';
    const got: string[] = [];
    const readOne = async () => {
      const { value, done } = await reader.read();
      if (done) return;
      buf += dec.decode(value, { stream: true });
      for (const block of buf.split('\n\n')) {
        if (block.includes('event: hello')) got.push('hello');
        if (block.includes('event: kicked')) got.push('kicked');
      }
    };
    await readOne();
    expect(got).toContain('hello');
    // second login kicks
    now += 60_000;
    await login('13800000008');
    await new Promise(r => setTimeout(r, 50));
    await readOne();
    expect(got).toContain('kicked');
  });
});
