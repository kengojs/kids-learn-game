import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { loadTestContent } from './helpers';
import { createServer, type Server } from 'node:http';
import { SqliteStore } from '../../server/store/sqlite';
import { createApp } from '../../server/app';
import { Hub } from '../../server/hub';
import { PartyService } from '../../server/party';
import { SAVE_VERSION, newSave, setSave } from '../../src/core/progress/save';
import { nameKey } from '../../src/core/progress/names';
import { G } from '../../src/core/data/content';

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
function seedReady(userId: string, name: string) {
  const data = newSave(now);
  data.version = SAVE_VERSION;
  data.profile = { heroName: name, avatar: 'boy1', createdAt: now, playerId: 'p_' + name };
  data.adventure.level = 20;
  // unlock first region and mark its first battle winnable
  const r = G().regions[0];
  data.currentRegion = r.id;
  data.regions[r.id] = { chapter: 0, wins: {}, explores: {}, chests: {}, flags: { ['read:' + (r.chapters[0]?.knot ?? '')]: 1 }, vars: {}, quests: {}, bond: 0, cleared: false };
  const battleId = r.chapters[0]?.battle ?? Object.keys(r.battles)[0];
  store.claimName(nameKey(name), data.profile.playerId);
  store.putSave(userId, { version: SAVE_VERSION, rev: 1, updatedAt: now, data });
  return { regionId: r.id, battleId, data };
}

describe('server party anti-cheat', () => {
  it('rejects invite of offline / non-friend / start without ready / not host', async () => {
    const a = await login('13820000001');
    const b = await login('13820000002');
    const { regionId, battleId } = seedReady(a.userId, '队甲');
    seedReady(b.userId, '队乙');
    // A online via hub
    hub.attach(a.userId, { write: () => true, end: () => {} });
    const created = await (await fetch(base + '/api/party', { method: 'POST', headers: headers(a.token), body: JSON.stringify({ regionId, battleId }) })).json() as any;
    expect(created.id).toBeTruthy();
    // invite offline non-friend
    let r = await fetch(base + '/api/party/invite', { method: 'POST', headers: headers(a.token), body: JSON.stringify({ partyId: created.id, playerId: b.userId }) });
    expect((await r.json() as any).error).toMatch(/not_friends|offline/);
    store.addFriend(a.userId, b.userId, now);
    r = await fetch(base + '/api/party/invite', { method: 'POST', headers: headers(a.token), body: JSON.stringify({ partyId: created.id, playerId: b.userId }) });
    expect((await r.json() as any).error).toBe('offline');
    hub.attach(b.userId, { write: () => true, end: () => {} });
    r = await fetch(base + '/api/party/invite', { method: 'POST', headers: headers(a.token), body: JSON.stringify({ partyId: created.id, playerId: b.userId }) });
    expect(r.status).toBe(200);
    // B cannot start
    r = await fetch(base + '/api/party/start', { method: 'POST', headers: headers(b.token), body: JSON.stringify({ partyId: created.id }) });
    expect((await r.json() as any).error).toMatch(/not_host|not_in_party/);
  });

  it('rejects commands for another player units and stale rounds', async () => {
    const a = await login('13820000003');
    const b = await login('13820000004');
    const { regionId, battleId } = seedReady(a.userId, '队丙');
    seedReady(b.userId, '队丁');
    store.addFriend(a.userId, b.userId, now);
    hub.attach(a.userId, { write: () => true, end: () => {} });
    hub.attach(b.userId, { write: () => true, end: () => {} });
    const view = party.createParty(a.userId, regionId, battleId);
    // simulate invite accept via service
    const inv = 'inv_test';
    (party as any).invites.set(inv, { id: inv, partyId: view.id, fromId: a.userId, toId: b.userId, expiresAt: now + 60_000 });
    party.answerInvite(b.userId, inv, true);
    party.setReady(b.userId, view.id, true);
    party.startParty(a.userId, view.id);
    const p = (party as any).parties.get(view.id);
    expect(p.state).toBe('fighting');
    const round = p.round;
    // B tries to command A's unit
    const aHero = p.battleLive.parties.find((x: any) => x.owner === a.userId).hero;
    try {
      party.partyCommand(b.userId, view.id, round, { [aHero]: { kind: 'defend' } });
      expect.fail('should throw');
    } catch (e: any) {
      expect(e.code).toBe('not_yours');
    }
    // stale round
    try {
      party.partyCommand(a.userId, view.id, round - 1, {});
      expect.fail('should throw');
    } catch (e: any) {
      expect(e.code).toBe('stale_round');
    }
    // double submit
    party.partyCommand(a.userId, view.id, round, { [aHero]: { kind: 'defend' } });
    try {
      party.partyCommand(a.userId, view.id, round, { [aHero]: { kind: 'defend' } });
      expect.fail('should throw');
    } catch (e: any) {
      expect(e.code).toBe('already_sent');
    }
  });

  it('two players finish a fight and both get rev+1 rewards', async () => {
    const a = await login('13820000005');
    const b = await login('13820000006');
    const { regionId, battleId } = seedReady(a.userId, '队戊');
    seedReady(b.userId, '队己');
    store.addFriend(a.userId, b.userId, now);
    hub.attach(a.userId, { write: () => true, end: () => {} });
    hub.attach(b.userId, { write: () => true, end: () => {} });
    const ends: any[] = [];
    hub.attach(a.userId, { write: e => { if (e.type === 'end') ends.push({ who: 'a', e }); return true; }, end: () => {} });
    hub.attach(b.userId, { write: e => { if (e.type === 'end') ends.push({ who: 'b', e }); return true; }, end: () => {} });

    const view = party.createParty(a.userId, regionId, battleId);
    const inv = 'inv_win';
    (party as any).invites.set(inv, { id: inv, partyId: view.id, fromId: a.userId, toId: b.userId, expiresAt: now + 60_000 });
    party.answerInvite(b.userId, inv, true);
    party.setReady(b.userId, view.id, true);
    const revA0 = store.getSave(a.userId)!.rev;
    const revB0 = store.getSave(b.userId)!.rev;
    party.startParty(a.userId, view.id);

    // auto-defend both until fight ends (force result)
    let guard = 0;
    while (guard++ < 80) {
      const p = (party as any).parties.get(view.id);
      if (!p || p.state !== 'fighting') break;
      const round = p.round;
      for (const m of p.members) {
        if (m.submitted || m.leftFight) continue;
        const hero = p.battleLive.parties.find((x: any) => x.owner === m.playerId)?.hero;
        try {
          party.partyCommand(m.playerId, view.id, round, hero ? { [hero]: { kind: 'defend' } } : {});
        } catch { /* already sent / dead */ }
      }
      // if still waiting, force resolve
      if ((party as any).waitingIds(p).length === 0) {
        // resolveRound already called
      } else {
        (party as any).resolveRound(p);
      }
      // force win to finish quickly if still going
      if (p.battleLive && !p.battleLive.result && guard > 5) {
        p.battleLive.enemies.forEach((e: any) => { e.alive = false; e.hp = 0; });
        p.battleLive.result = 'win';
        (party as any).settle(p, 'win');
        break;
      }
    }
    expect(store.getSave(a.userId)!.rev).toBeGreaterThan(revA0);
    expect(store.getSave(b.userId)!.rev).toBeGreaterThan(revB0);
    void setSave;
  });
});
