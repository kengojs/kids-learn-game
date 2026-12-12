import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { createServer, type Server } from 'node:http';
import { loadTestContent } from './helpers';
import { SqliteStore } from '../../server/store/sqlite';
import { createApp } from '../../server/app';
import { Hub } from '../../server/hub';
import { PartyService } from '../../server/party';
import { SAVE_VERSION, newSave } from '../../src/core/progress/save';
import { nameKey } from '../../src/core/progress/names';
import { G, cfg } from '../../src/core/data/content';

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

async function login(phone: string) {
  now += 61_000;
  const send = await fetch(base + '/api/auth/send-code', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-client-version': '7' },
    body: JSON.stringify({ phone }),
  });
  const { devCode } = await send.json() as { devCode: string };
  const r = await fetch(base + '/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-client-version': '7' },
    body: JSON.stringify({ phone, code: devCode }),
  });
  return r.json() as Promise<{ userId: string; token: string }>;
}

function seed(userId: string, name: string, options: { phone?: string; level?: number } = {}) {
  const data = newSave(now);
  data.version = SAVE_VERSION;
  data.profile = {
    heroName: name,
    avatar: 'boy1',
    createdAt: now,
    playerId: `p_${name}`,
    ...(options.phone ? { phone: options.phone } as any : {}),
  };
  data.adventure.level = options.level ?? 20;
  const r = G().regions[0];
  data.currentRegion = r.id;
  data.regions[r.id] = {
    chapter: 0, wins: {}, questProgress: {},
    flags: { ['read:' + (r.chapters[0]?.knot ?? '')]: true },
    vars: {}, quests: {}, bond: {}, cleared: false,
  };
  store.claimName(nameKey(name), data.profile!.playerId);
  store.putSave(userId, { version: SAVE_VERSION, rev: 1, updatedAt: now, data });
  return { regionId: r.id, battleId: r.chapters[0]?.battle ?? Object.keys(r.battles)[0], data };
}

function message(id: string, events: any[]) {
  hub.attach(id, { write: e => { events.push(e); return true; }, end: () => {} });
}

function direct(test: () => void) {
  try { test(); return null; } catch (e: any) { return e; }
}

async function request(method: string, url: string, token = '', body?: unknown) {
  const res = await fetch(base + url, {
    method,
    headers: {
      'x-client-version': '7',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const raw = await res.text();
  let parsed: any;
  try { parsed = JSON.parse(raw); } catch { parsed = raw; }
  return { status: res.status, body: parsed, raw };
}

describe('server social abuse checks', () => {
  it('blocks friend request to self', async () => {
    const a = await login('13830000001'); seed(a.userId, '自测甲');
    expect((await request('POST', '/api/friends/request', a.token, { name: '自测甲' })).body.error).toBe('self');
  });
  it('blocks friend request to nonexistent name', async () => {
    const a = await login('13830000002');
    expect((await request('POST', '/api/friends/request', a.token, { name: '根本不存在' })).body.error).toBe('no_player');
  });
  it('enforces daily friend request quota', async () => {
    const a = await login('13830000003'); const b = await login('13830000004');
    seed(a.userId, '限额甲'); seed(b.userId, '限额乙');
    for (let i = 0; i < (cfg().friendReqPerDay ?? 20); i++) store.putRequest(a.userId, `ghost_${i}`, now);
    expect((await request('POST', '/api/friends/request', a.token, { name: '限额乙' })).body.error).toBe('too_many_requests');
  });
  it('rejects request when recipient friend list is full', async () => {
    const a = await login('13830000005'); const b = await login('13830000006');
    seed(a.userId, '满员甲'); seed(b.userId, '满员乙');
    for (let i = 0; i < (cfg().friendMax ?? 50); i++) store.addFriend(b.userId, `ghost_${i}`, now);
    expect((await request('POST', '/api/friends/request', a.token, { name: '满员乙' })).body.error).toBe('friend_full');
  });
  it('does not accept a friend request that was never received', async () => {
    const a = await login('13830000007'); const b = await login('13830000008');
    expect((await request('POST', '/api/friends/respond', b.token, { playerId: a.userId, accept: true })).body.error).toBe('no_request');
  });
  it('does not remove a non-friend', async () => {
    const a = await login('13830000009'); const b = await login('13830000010');
    expect((await request('DELETE', `/api/friends/${b.userId}`, a.token)).body.error).toBe('not_friends');
  });
  it('friend and rank cards expose no private save fields', async () => {
    const a = await login('13830000011'); const b = await login('13830000012');
    seed(a.userId, '隐私甲', { phone: '13830000011' }); seed(b.userId, '隐私乙', { phone: '13830000012' });
    store.addFriend(a.userId, b.userId, now);
    const friends = await request('GET', '/api/friends', a.token);
    const rank = await request('GET', '/api/rank?board=dungeon&period=all&scope=all', a.token);
    expect(JSON.stringify([friends.body, rank.body])).not.toMatch(/1383000001[12]|phone|token|save/i);
  });
  it('does not reveal a non-friend online presence through ranking or party pushes', async () => {
    const a = await login('13830000013'); const b = await login('13830000014');
    const { regionId, battleId } = seed(a.userId, '在线甲'); seed(b.userId, '陌生乙');
    const events: any[] = []; message(a.userId, events); message(b.userId, []);
    const page = await request('GET', '/api/rank?board=dungeon&period=all&scope=all', a.token);
    const stranger = page.body.rows.find((x: any) => x.player.playerId === b.userId);
    expect(stranger?.player.online).toBeUndefined();
    expect(JSON.stringify(events)).not.toContain(b.userId);
    const p = party.createParty(a.userId, regionId, battleId);
    expect(JSON.stringify(p)).not.toContain('phone');
  });
  it('rejects events stream without a bearer token', async () => {
    expect((await request('GET', '/api/events')).status).toBe(401);
  });
  it('rejects old token after login replaces the session', async () => {
    const a = await login('13830000015');
    const replacement = await login('13830000015');
    expect((await request('GET', '/api/events', a.token)).status).toBe(401);
    expect(replacement.token).not.toBe(a.token);
  });
  it('closes the previous stream when the same account opens another', () => {
    const ends: number[] = [];
    hub.attach('u', { write: () => true, end: () => ends.push(1) });
    hub.attach('u', { write: () => true, end: () => ends.push(2) });
    expect(ends).toEqual([1]);
  });
  it('rejects invites to non-friends and offline friends', async () => {
    const a = await login('13830000016'); const b = await login('13830000017');
    const { regionId, battleId } = seed(a.userId, '邀请甲'); seed(b.userId, '邀请乙');
    message(a.userId, []);
    const p = party.createParty(a.userId, regionId, battleId);
    expect(direct(() => party.invite(a.userId, p.id, b.userId))?.code).toBe('not_friends');
    store.addFriend(a.userId, b.userId, now);
    expect(direct(() => party.invite(a.userId, p.id, b.userId))?.code).toBe('offline');
  });
  it('rejects expired, foreign, and fabricated invite ids', async () => {
    const a = await login('13830000018'); const b = await login('13830000019'); const c = await login('13830000020');
    const { regionId, battleId } = seed(a.userId, '邀请码甲'); seed(b.userId, '邀请码乙'); seed(c.userId, '邀请码丙');
    const p = party.createParty(a.userId, regionId, battleId);
    (party as any).invites.set('expired', { id: 'expired', partyId: p.id, fromId: a.userId, toId: b.userId, expiresAt: now - 1 });
    expect(direct(() => party.answerInvite(b.userId, 'expired', true))?.code).toBe('invite_expired');
    (party as any).invites.set('foreign', { id: 'foreign', partyId: p.id, fromId: a.userId, toId: b.userId, expiresAt: now + 60_000 });
    expect(direct(() => party.answerInvite(c.userId, 'foreign', true))?.code).toBe('no_invite');
    expect(direct(() => party.answerInvite(b.userId, 'invented', true))?.code).toBe('no_invite');
  });
  it('rejects join without an invite, excess members, and start or invite by a non-host', async () => {
    // partyMax 5: host + 4 guests fill the party; the 6th is refused
    const host = await login('13830000021');
    const guests: Awaited<ReturnType<typeof login>>[] = [];
    for (let i = 0; i < 5; i++) guests.push(await login(`1383000003${i}`));
    const { regionId, battleId } = seed(host.userId, '队长甲');
    guests.forEach((g, i) => seed(g.userId, '队员' + i));
    for (const x of [host, ...guests]) message(x.userId, []);
    for (const g of guests) store.addFriend(host.userId, g.userId, now);
    const p = party.createParty(host.userId, regionId, battleId);
    expect(direct(() => party.answerInvite(guests[0].userId, 'missing', true))?.code).toBe('no_invite');
    (party as any).invites.set('b', { id: 'b', partyId: p.id, fromId: host.userId, toId: guests[0].userId, expiresAt: now + 60000 });
    party.answerInvite(guests[0].userId, 'b', true);
    expect(direct(() => party.invite(guests[0].userId, p.id, guests[1].userId))?.code).toBe('not_host');
    expect(direct(() => party.startParty(guests[0].userId, p.id))?.code).toBe('not_host');
    for (let i = 1; i < 4; i++) {
      const inv = 'g' + i;
      (party as any).invites.set(inv, { id: inv, partyId: p.id, fromId: host.userId, toId: guests[i].userId, expiresAt: now + 60000 });
      party.answerInvite(guests[i].userId, inv, true);
    }
    expect(party.currentOf(host.userId).party!.members).toHaveLength(5);
    (party as any).invites.set('full', { id: 'full', partyId: p.id, fromId: host.userId, toId: guests[4].userId, expiresAt: now + 60000 });
    expect(direct(() => party.answerInvite(guests[4].userId, 'full', true))?.code).toBe('party_full');
  });
  it('a joiner is ready at once (统一组队), but one who 取消准备 holds the start', async () => {
    const a = await login('13830000025'); const b = await login('13830000026');
    const { regionId, battleId } = seed(a.userId, '准备甲'); seed(b.userId, '准备乙');
    message(a.userId, []); message(b.userId, []);
    store.addFriend(a.userId, b.userId, now);
    const p = party.createParty(a.userId, regionId, battleId);
    (party as any).invites.set('x', { id: 'x', partyId: p.id, fromId: a.userId, toId: b.userId, expiresAt: now + 60000 });
    party.answerInvite(b.userId, 'x', true);
    party.setReady(b.userId, p.id, false);
    expect(direct(() => party.startParty(a.userId, p.id))?.code).toBe('not_ready');
  });
  it('rejects other unit, stale round, duplicate command, and missing answer', async () => {
    const a = await login('13830000027'); const b = await login('13830000028');
    const { regionId, battleId } = seed(a.userId, '指令甲'); seed(b.userId, '指令乙');
    message(a.userId, []); message(b.userId, []);
    store.addFriend(a.userId, b.userId, now);
    const p = party.createParty(a.userId, regionId, battleId);
    (party as any).invites.set('x', { id: 'x', partyId: p.id, fromId: a.userId, toId: b.userId, expiresAt: now + 60000 });
    party.answerInvite(b.userId, 'x', true);
    party.setReady(b.userId, p.id, true);
    party.startParty(a.userId, p.id);
    const s = (party as any).parties.get(p.id);
    const ah = s.battleLive.parties.find((x: any) => x.owner === a.userId).hero;
    const bh = s.battleLive.parties.find((x: any) => x.owner === b.userId).hero;
    const round = s.round;
    expect(direct(() => party.partyCommand(b.userId, p.id, round, { [ah]: { kind: 'defend' } }))?.code).toBe('not_yours');
    expect(direct(() => party.partyCommand(a.userId, p.id, round - 1, {}))?.code).toBe('stale_round');
    // need_answer is for needsQuestion commands (skill / item), not plain attack — use a loadout skill
    const skillId = s.battleLive.parties.find((x: any) => x.owner === a.userId)?.skills?.[0]?.id;
    if (skillId) {
      expect(direct(() => party.partyCommand(a.userId, p.id, round, {
        [ah]: { kind: 'skill', skill: skillId, target: s.battleLive.enemies[0]?.key },
      }))?.code).toBe('need_answer');
    }
    party.partyCommand(a.userId, p.id, round, { [ah]: { kind: 'defend' } });
    expect(direct(() => party.partyCommand(a.userId, p.id, round, { [ah]: { kind: 'defend' } }))?.code).toBe('already_sent');
    // B still on the current round can submit; stale is round !== current (covered above with round-1)
    expect(direct(() => party.partyCommand(b.userId, p.id, round - 1, {}))?.code).toBe('stale_round');
    void bh;
  });
  it('ignores fake answer timing and item ids by validating learning events', async () => {
    const a = await login('13830000029');
    const { regionId, battleId } = seed(a.userId, '答题甲');
    message(a.userId, []);
    const p = party.createParty(a.userId, regionId, battleId);
    party.startParty(a.userId, p.id);
    const s = (party as any).parties.get(p.id);
    const hero = s.battleLive.parties[0].hero;
    const skill = Object.values(s.battleLive.allies.find((x: any) => x.key === hero).skills ?? {})[0] as any;
    if (skill) {
      const r = direct(() => party.partyCommand(
        a.userId, p.id, s.round,
        { [hero]: { kind: 'skill', skillId: skill.id, target: s.battleLive.enemies[0]?.key } },
        { itemId: 'bogus', source: 'party', questionType: 'x', correct: true, ms: 1 },
      ));
      expect(r).toBeNull();
    }
  });
  it('rejects commands referencing unowned potion, summon, or unlearned skill', async () => {
    const a = await login('13830000030');
    const { regionId, battleId } = seed(a.userId, '无物甲');
    message(a.userId, []);
    const p = party.createParty(a.userId, regionId, battleId);
    party.startParty(a.userId, p.id);
    const s = (party as any).parties.get(p.id);
    const hero = s.battleLive.parties[0].hero;
    const cases = [
      { kind: 'item', itemId: 'potion_s', target: hero },
      { kind: 'summon', petUid: 'other-player-pet' },
      { kind: 'skill', skillId: 'never-learned' },
    ];
    for (const cmd of cases) expect(direct(() => party.partyCommand(a.userId, p.id, s.round, { [hero]: cmd }))?.code).toBeTruthy();
  });
  it('leaving a fight forfeits reward and cannot rejoin for settlement', async () => {
    const a = await login('13830000031'); const b = await login('13830000032');
    const { regionId, battleId } = seed(a.userId, '离队甲'); seed(b.userId, '离队乙');
    message(a.userId, []); message(b.userId, []);
    store.addFriend(a.userId, b.userId, now);
    const p = party.createParty(a.userId, regionId, battleId);
    (party as any).invites.set('x', { id: 'x', partyId: p.id, fromId: a.userId, toId: b.userId, expiresAt: now + 60000 });
    party.answerInvite(b.userId, 'x', true);
    party.setReady(b.userId, p.id, true);
    party.startParty(a.userId, p.id);
    party.leave(b.userId, p.id);
    const s = (party as any).parties.get(p.id);
    expect(direct(() => party.partyCommand(b.userId, p.id, s.round, {}))?.code).toBe('not_in_party');
    expect(s.members.find((m: any) => m.playerId === b.userId).noReward).toBe(true);
  });
  it('rejects commands after settlement', async () => {
    const a = await login('13830000033');
    const { regionId, battleId } = seed(a.userId, '结束甲');
    message(a.userId, []);
    const p = party.createParty(a.userId, regionId, battleId);
    party.startParty(a.userId, p.id);
    const s = (party as any).parties.get(p.id);
    party.partyCommand(a.userId, p.id, s.round, {});
    (party as any).settle(s, 'lose');
    expect(direct(() => party.partyCommand(a.userId, p.id, 1, {}))?.code).toBe('not_fighting');
  });
  it('settles each player once, deducts their own potion, and gives no reward to departed members', async () => {
    const a = await login('13830000034'); const b = await login('13830000035');
    const { regionId, battleId } = seed(a.userId, '结算甲'); seed(b.userId, '结算乙');
    message(a.userId, []); message(b.userId, []);
    store.addFriend(a.userId, b.userId, now);
    const ea = store.getSave(a.userId)!, eb = store.getSave(b.userId)!;
    ea.data.inventory.items.potion_s = 2; eb.data.inventory.items.potion_s = 1;
    store.putSave(a.userId, ea); store.putSave(b.userId, eb);
    const p = party.createParty(a.userId, regionId, battleId);
    (party as any).invites.set('x', { id: 'x', partyId: p.id, fromId: a.userId, toId: b.userId, expiresAt: now + 60000 });
    party.answerInvite(b.userId, 'x', true);
    party.setReady(b.userId, p.id, true);
    party.startParty(a.userId, p.id);
    const s = (party as any).parties.get(p.id);
    const aBag = s.battleLive.parties.find((x: any) => x.owner === a.userId);
    aBag.items.potion_s = 1;
    const revA = ea.rev, revB = eb.rev;
    // lose: afterBattle + potion deduct only (win loot can grant potions and obscure the deduction)
    (party as any).settle(s, 'lose');
    expect(store.getSave(a.userId)!.rev).toBe(revA + 1);
    expect(store.getSave(b.userId)!.rev).toBe(revB + 1);
    expect(store.getSave(a.userId)!.data.inventory.items.potion_s).toBe(1);
    expect(store.getSave(b.userId)!.data.inventory.items.potion_s).toBe(1);
  });
  it('does not advance another player main story chapter', async () => {
    const a = await login('13830000036'); const b = await login('13830000037');
    const { regionId, battleId } = seed(a.userId, '章节甲');
    const sb = seed(b.userId, '章节乙');
    // B has not read the chapter knot → storyBattleWon must not advance them
    sb.data.regions[regionId] = { chapter: 0, wins: {}, questProgress: {}, flags: {}, vars: {}, quests: {}, bond: {}, cleared: false };
    store.putSave(b.userId, { version: SAVE_VERSION, rev: 1, updatedAt: now, data: sb.data });
    message(a.userId, []); message(b.userId, []);
    store.addFriend(a.userId, b.userId, now);
    const p = party.createParty(a.userId, regionId, battleId);
    (party as any).invites.set('x', { id: 'x', partyId: p.id, fromId: a.userId, toId: b.userId, expiresAt: now + 60000 });
    party.answerInvite(b.userId, 'x', true);
    party.setReady(b.userId, p.id, true);
    party.startParty(a.userId, p.id);
    const s = (party as any).parties.get(p.id);
    const before = store.getSave(b.userId)!.data.regions[regionId]!.chapter;
    (party as any).settle(s, 'win');
    expect(store.getSave(b.userId)!.data.regions[regionId]!.chapter).toBe(before);
  });
  it('does not create ranks from client submitted dungeon scores', async () => {
    const a = await login('13830000038');
    const { data } = seed(a.userId, '伪榜甲');
    data.dungeon!.cleared = 999;
    data.dungeon!.endlessBest = 999;
    await request('PUT', '/api/save', a.token, { baseRev: 1, data });
    const rows = await request('GET', '/api/rank?board=dungeon&period=all&scope=all', a.token);
    expect(rows.body.rows.some((x: any) => x.player.playerId === a.userId)).toBe(false);
  });
  it('an open push stream keeps the player online, and closing it takes them offline', async () => {
    const a = await login('13800000071');
    // like the Vite dev proxy forwards it: a GET with an empty, fully read body
    const { request: httpRequest } = await import('node:http');
    const url = new URL(base + '/api/events');
    const req = httpRequest({ host: '::1', port: url.port, path: url.pathname, method: 'GET', headers: { authorization: 'Bearer ' + a.token, 'x-client-version': '7', 'content-length': '0' } });
    await new Promise<void>(resolve => { req.on('response', res => { res.once('data', () => resolve()); }); req.end(); });
    await new Promise(r => setTimeout(r, 100));
    expect(hub.online(a.userId)).toBe(true);
    req.destroy();
    await new Promise(r => setTimeout(r, 100));
    expect(hub.online(a.userId)).toBe(false);
  });
});
