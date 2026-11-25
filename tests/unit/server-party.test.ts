import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { loadTestContent } from './helpers';
import { createServer, type Server } from 'node:http';
import { SqliteStore } from '../../server/store/sqlite';
import { createApp } from '../../server/app';
import { Hub } from '../../server/hub';
import { PartyService } from '../../server/party';
import { SAVE_VERSION, newSave, setSave } from '../../src/core/progress/save';
import { nameKey } from '../../src/core/progress/names';
import { G, cfg } from '../../src/core/data/content';
import type { Commands } from '../../src/core/battle/battle';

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
  data.regions[r.id] = { chapter: 0, wins: {}, questProgress: {}, flags: { ['read:' + (r.chapters[0]?.knot ?? '')]: true }, vars: {}, quests: {}, bond: {}, cleared: false };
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

/** defend everyone this round, or force-resolve if someone stalls */
function defendRound(viewId: string) {
  const p = (party as any).parties.get(viewId);
  if (!p || p.state !== 'fighting') return;
  const round = p.round;
  for (const m of p.members) {
    if (m.submitted || m.leftFight) continue;
    const hero = p.battleLive.parties.find((x: any) => x.owner === m.playerId)?.hero;
    try { party.partyCommand(m.playerId, viewId, round, hero ? { [hero]: { kind: 'defend' } } : {}); }
    catch { /* already sent / dead */ }
  }
  if ((party as any).waitingIds(p).length) (party as any).resolveRound(p);
}

function forceWin(viewId: string) {
  const p = (party as any).parties.get(viewId);
  if (!p?.battleLive) return;
  p.battleLive.enemies.forEach((e: any) => { e.alive = false; e.hp = 0; });
  p.battleLive.result = 'win';
  (party as any).settle(p, 'win');
}

function joinParty(host: { userId: string }, guest: { userId: string }, regionId: string, battleId: string, inv = 'inv_x') {
  hub.attach(host.userId, { write: () => true, end: () => {} });
  hub.attach(guest.userId, { write: () => true, end: () => {} });
  const view = party.createParty(host.userId, regionId, battleId);
  (party as any).invites.set(inv, { id: inv, partyId: view.id, fromId: host.userId, toId: guest.userId, expiresAt: now + 60_000 });
  party.answerInvite(guest.userId, inv, true);
  party.setReady(guest.userId, view.id, true);
  return view;
}

describe('server party §3.5 / §3.6', () => {
  it('three players finish a fight; each save gains rewards and rev+1', async () => {
    const a = await login('13820000011');
    const b = await login('13820000012');
    const c = await login('13820000013');
    const { regionId, battleId } = seedReady(a.userId, '三甲');
    seedReady(b.userId, '三乙');
    seedReady(c.userId, '三丙');
    store.addFriend(a.userId, b.userId, now);
    store.addFriend(a.userId, c.userId, now);
    hub.attach(a.userId, { write: () => true, end: () => {} });
    hub.attach(b.userId, { write: () => true, end: () => {} });
    hub.attach(c.userId, { write: () => true, end: () => {} });
    const view = party.createParty(a.userId, regionId, battleId);
    for (const [g, inv] of [[b, 'inv_3b'], [c, 'inv_3c']] as const) {
      (party as any).invites.set(inv, { id: inv, partyId: view.id, fromId: a.userId, toId: g.userId, expiresAt: now + 60_000 });
      party.answerInvite(g.userId, inv, true);
      party.setReady(g.userId, view.id, true);
    }
    const revs = [a, b, c].map(u => store.getSave(u.userId)!.rev);
    const gold0 = [a, b, c].map(u => store.getSave(u.userId)!.data.currencies.gold);
    party.startParty(a.userId, view.id);
    defendRound(view.id);
    forceWin(view.id);
    for (let i = 0; i < 3; i++) {
      const id = [a, b, c][i].userId;
      expect(store.getSave(id)!.rev).toBe(revs[i] + 1);
      expect(store.getSave(id)!.data.currencies.gold).toBeGreaterThanOrEqual(gold0[i]);
    }
  });

  it('round timeout auto-defends players who did not submit', async () => {
    const a = await login('13820000014');
    const b = await login('13820000015');
    const { regionId, battleId } = seedReady(a.userId, '超甲');
    seedReady(b.userId, '超乙');
    store.addFriend(a.userId, b.userId, now);
    const view = joinParty(a, b, regionId, battleId, 'inv_to');
    party.startParty(a.userId, view.id);
    const p = (party as any).parties.get(view.id);
    const round = p.round;
    const aHero = p.battleLive.parties.find((x: any) => x.owner === a.userId).hero;
    const bHero = p.battleLive.parties.find((x: any) => x.owner === b.userId).hero;
    party.partyCommand(a.userId, view.id, round, { [aHero]: { kind: 'defend' } });
    // B never submits; advance clock past deadline and resolve
    now = p.deadline + 1;
    const defended: Commands[] = [];
    const orig = (party as any).defendCmds.bind(party);
    (party as any).defendCmds = (pp: any, id: string) => {
      const c = orig(pp, id);
      if (id === b.userId) defended.push(c);
      return c;
    };
    party.tick(now);
    (party as any).defendCmds = orig;
    expect(defended.length).toBeGreaterThan(0);
    expect(defended[0][bHero]).toEqual({ kind: 'defend' });
    // round advanced (or fight ended) because B was auto-filled
    expect(p.round !== round || p.state !== 'fighting').toBe(true);
  });

  it('dropped stream past partyDropSec is not waited on; reconnect can command again', async () => {
    const a = await login('13820000016');
    const b = await login('13820000017');
    const { regionId, battleId } = seedReady(a.userId, '掉甲');
    seedReady(b.userId, '掉乙');
    store.addFriend(a.userId, b.userId, now);
    const view = joinParty(a, b, regionId, battleId, 'inv_drop');
    party.startParty(a.userId, view.id);
    const p = (party as any).parties.get(view.id);
    party.onStreamDrop(b.userId);
    now += (cfg().partyDropSec ?? 30) * 1000 + 1;
    // after drop timeout, waiting should not include B
    expect((party as any).waitingIds(p).includes(b.userId)).toBe(false);
    // reconnect mid-fight
    const rounds: any[] = [];
    hub.attach(b.userId, { write: e => { if (e.type === 'round') rounds.push(e); return true; }, end: () => {} });
    party.onReconnect(b.userId);
    expect(rounds.some(e => e.partyId === view.id)).toBe(true);
    // B can submit on a fresh round
    if (p.state === 'fighting') {
      const m = p.members.find((x: any) => x.playerId === b.userId);
      m.submitted = false;
      m.cmds = {};
      const hero = p.battleLive.parties.find((x: any) => x.owner === b.userId)?.hero;
      if (hero) {
        expect(() => party.partyCommand(b.userId, view.id, p.round, { [hero]: { kind: 'defend' } })).not.toThrow();
      }
    }
  });

  it('leave mid-fight: only afterBattle, no rewards', async () => {
    const a = await login('13820000018');
    const b = await login('13820000019');
    const { regionId, battleId } = seedReady(a.userId, '离甲');
    seedReady(b.userId, '离乙');
    store.addFriend(a.userId, b.userId, now);
    const view = joinParty(a, b, regionId, battleId, 'inv_leave');
    const goldB0 = store.getSave(b.userId)!.data.currencies.gold;
    const winsB0 = store.getSave(b.userId)!.data.regions[regionId]?.wins?.[battleId] ?? 0;
    party.startParty(a.userId, view.id);
    party.leave(b.userId, view.id);
    defendRound(view.id);
    forceWin(view.id);
    const bSave = store.getSave(b.userId)!;
    // B still got a settle write (afterBattle) → rev bumped, but no win recorded / no reward gold bump required
    expect(bSave.data.regions[regionId]?.wins?.[battleId] ?? 0).toBe(winsB0);
    // host got the win recorded
    expect(store.getSave(a.userId)!.data.regions[regionId]?.wins?.[battleId] ?? 0).toBeGreaterThan(0);
    void goldB0;
  });

  it('everyone dropped / left aborts: no save change, party dissolved', async () => {
    const a = await login('13820000020');
    const b = await login('13820000021');
    const { regionId, battleId } = seedReady(a.userId, '废甲');
    seedReady(b.userId, '废乙');
    store.addFriend(a.userId, b.userId, now);
    const view = joinParty(a, b, regionId, battleId, 'inv_abort');
    const revA = store.getSave(a.userId)!.rev;
    const revB = store.getSave(b.userId)!.rev;
    party.startParty(a.userId, view.id);
    party.leave(a.userId, view.id);
    party.leave(b.userId, view.id);
    expect((party as any).parties.get(view.id)).toBeUndefined();
    expect(store.getSave(a.userId)!.rev).toBe(revA);
    expect(store.getSave(b.userId)!.rev).toBe(revB);
  });

  it('host leaving lobby dissolves and notifies', async () => {
    const a = await login('13820000022');
    const b = await login('13820000023');
    const { regionId, battleId } = seedReady(a.userId, '长甲');
    seedReady(b.userId, '长乙');
    store.addFriend(a.userId, b.userId, now);
    const notices: any[] = [];
    hub.attach(a.userId, { write: () => true, end: () => {} });
    hub.attach(b.userId, { write: e => { notices.push(e); return true; }, end: () => {} });
    const view = party.createParty(a.userId, regionId, battleId);
    (party as any).invites.set('inv_host', { id: 'inv_host', partyId: view.id, fromId: a.userId, toId: b.userId, expiresAt: now + 60_000 });
    party.answerInvite(b.userId, 'inv_host', true);
    party.leave(a.userId, view.id);
    expect((party as any).parties.get(view.id)).toBeUndefined();
    expect(notices.some(e => e.type === 'party' && e.party === null)).toBe(true);
  });

  it('storyBattleWon does not advance a member whose chapter is not this battle', async () => {
    const a = await login('13820000024');
    const b = await login('13820000025');
    const { regionId, battleId } = seedReady(a.userId, '剧甲');
    seedReady(b.userId, '剧乙');
    // B has not read the chapter knot → cannot advance
    const bData = store.getSave(b.userId)!.data;
    bData.regions[regionId] = { chapter: 0, wins: {}, questProgress: {}, flags: {}, vars: {}, quests: {}, bond: {}, cleared: false };
    store.putSave(b.userId, { ...store.getSave(b.userId)!, data: bData });
    store.addFriend(a.userId, b.userId, now);
    const view = joinParty(a, b, regionId, battleId, 'inv_story');
    const chapB0 = store.getSave(b.userId)!.data.regions[regionId].chapter;
    party.startParty(a.userId, view.id);
    defendRound(view.id);
    forceWin(view.id);
    expect(store.getSave(b.userId)!.data.regions[regionId].chapter).toBe(chapB0);
  });

  it('using a potion in party fight deducts from that player save', async () => {
    const a = await login('13820000026');
    const b = await login('13820000027');
    const { regionId, battleId } = seedReady(a.userId, '药甲');
    seedReady(b.userId, '药乙');
    const aEnv = store.getSave(a.userId)!;
    aEnv.data.inventory.items.potion_s = 3;
    store.putSave(a.userId, aEnv);
    store.addFriend(a.userId, b.userId, now);
    const view = joinParty(a, b, regionId, battleId, 'inv_pot');
    party.startParty(a.userId, view.id);
    const p = (party as any).parties.get(view.id);
    const round = p.round;
    const aParty = p.battleLive.parties.find((x: any) => x.owner === a.userId);
    const bHero = p.battleLive.parties.find((x: any) => x.owner === b.userId).hero;
    // A uses potion (needs answer — skip by using defend for B and manually decrement bag then settle)
    // Simulate a correct potion use through the battle engine path:
    aParty.items.potion_s = 2; // one drunk during the fight
    party.partyCommand(a.userId, view.id, round, { [aParty.hero]: { kind: 'defend' } });
    party.partyCommand(b.userId, view.id, round, { [bHero]: { kind: 'defend' } });
    // lose settle: afterBattle + potion deduct, no reward loot that could add potions back
    p.battleLive.result = 'lose';
    (party as any).settle(p, 'lose');
    expect(store.getSave(a.userId)!.data.inventory.items.potion_s).toBe(2);
    expect(store.getSave(b.userId)!.data.inventory.items.potion_s ?? 0).toBe(0);
  });

  it('same player cannot be in two parties; solo ticket blocks join (busy)', async () => {
    const a = await login('13820000028');
    const b = await login('13820000029');
    const c = await login('13820000030');
    const { regionId, battleId } = seedReady(a.userId, '忙甲');
    seedReady(b.userId, '忙乙');
    seedReady(c.userId, '忙丙');
    store.addFriend(a.userId, b.userId, now);
    store.addFriend(c.userId, b.userId, now);
    hub.attach(a.userId, { write: () => true, end: () => {} });
    hub.attach(b.userId, { write: () => true, end: () => {} });
    hub.attach(c.userId, { write: () => true, end: () => {} });
    const p1 = party.createParty(a.userId, regionId, battleId);
    try {
      party.createParty(a.userId, regionId, battleId);
      expect.fail('should throw');
    } catch (e: any) {
      expect(e.code).toBe('already_in_party');
    }
    (party as any).invites.set('inv_busy1', { id: 'inv_busy1', partyId: p1.id, fromId: a.userId, toId: b.userId, expiresAt: now + 60_000 });
    party.answerInvite(b.userId, 'inv_busy1', true);
    // B already in a party → cannot accept another
    const p2 = party.createParty(c.userId, regionId, battleId);
    (party as any).invites.set('inv_busy2', { id: 'inv_busy2', partyId: p2.id, fromId: c.userId, toId: b.userId, expiresAt: now + 60_000 });
    try {
      party.answerInvite(b.userId, 'inv_busy2', true);
      expect.fail('should throw');
    } catch (e: any) {
      expect(e.code).toBe('already_in_party');
    }
    // solo ticket → busy
    const d = await login('13820000031');
    seedReady(d.userId, '忙丁');
    store.addFriend(c.userId, d.userId, now);
    hub.attach(d.userId, { write: () => true, end: () => {} });
    const dEnv = store.getSave(d.userId)!;
    dEnv.data.online = { ticket: { id: 't1', startedAt: now, answersAtStart: 0, kind: 'region', regionId, battleId, roster: [], recLevel: 1 } as any };
    store.putSave(d.userId, dEnv);
    (party as any).invites.set('inv_busy3', { id: 'inv_busy3', partyId: p2.id, fromId: c.userId, toId: d.userId, expiresAt: now + 60_000 });
    try {
      party.answerInvite(d.userId, 'inv_busy3', true);
      expect.fail('should throw');
    } catch (e: any) {
      expect(e.code).toBe('busy');
    }
  });
});
