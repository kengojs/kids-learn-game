/* 实时 PK on the server (GDD §12.3.5): the 接受 PK switch, invite limits against pestering, block and report, the
   real-time round (both orders → resolved at once; the clock → defend), 挂机 and 掉线 losses, answers judged here,
   quick match with a 陪练 after 8 s (25 s at 金剑 and above) , and the HTTP refusal shape. The service runs on a fake
   clock: tick() is called by hand. */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { createServer, type Server } from 'node:http';
import { loadTestContent, openFeatures } from './helpers';
import { SqliteStore } from '../../server/store/sqlite';
import { Hub } from '../../server/hub';
import { PvpService, PvpError } from '../../server/pvp';
import { createApp } from '../../server/app';
import { SAVE_VERSION, newSave, migrate } from '../../src/core/progress/save';
import { nameKey } from '../../src/core/progress/names';
import { pvpOf } from '../../src/core/battle/pvp';
import { partyOf, canUse, type Battle } from '../../src/core/battle/battle';
import type { ServerEvent } from '../../src/core/api/api';

beforeAll(loadTestContent);

class MemoryStore extends SqliteStore { constructor() { super(':memory:'); } }
let store: MemoryStore, hub: Hub, pvp: PvpService, now: number;
let pushed: { to: string; e: ServerEvent }[];

beforeEach(() => {
  store = new MemoryStore();
  now = 1_800_000_000_000;
  hub = new Hub();
  pushed = [];
  const push = hub.push.bind(hub);
  hub.push = (to, e) => { pushed.push({ to, e }); return push(to, e); };
  const actDeps = { store, bodyMax: 2e6, clock: () => now, trialDays: 7, devCheats: true };
  pvp = new PvpService({ store, hub, clock: () => now, rng: () => 0.42, actDeps });
});
afterEach(() => store.close?.());

/** a player with PK open, online, active, and the switch at `mode` */
let phones = 0;
function player(tag: string, opts: { level?: number; rating?: number; mode?: 'off' | 'friends' | 'all'; online?: boolean } = {}) {
  const id = store.createUser('139' + String(++phones).padStart(8, '0'), now).id;
  const data = newSave(now);
  data.version = SAVE_VERSION;
  data.profile = { heroName: '勇者' + tag, avatar: 'boy1', createdAt: now, playerId: 'p_' + tag };
  data.adventure.level = opts.level ?? 30;
  openFeatures(data);
  if (opts.rating !== undefined) (data.online ??= {}).pvp = { ...pvpOf(data), rating: opts.rating };
  store.claimName(nameKey(data.profile.heroName!), data.profile.playerId);
  store.putSave(id, { version: SAVE_VERSION, rev: 1, updatedAt: now, data });
  if (opts.online !== false) hub.attach(id, { write: () => true, end: () => {} });
  pvp.touch(id);
  if (opts.mode && opts.mode !== 'off') pvp.setMode(id, opts.mode);
  return id;
}
const code = (fn: () => unknown) => { try { fn(); } catch (e) { return e instanceof PvpError ? e.code : String(e); } return 'ok'; };
const last = <T extends ServerEvent['type']>(to: string, type: T) =>
  [...pushed].reverse().find(p => p.to === to && p.e.type === type)?.e as Extract<ServerEvent, { type: T }> | undefined;
const matchOf = (id: string) => pvp.status(id).match!;
const live = (matchId: string) => (pvp as unknown as { matches: Map<string, { battle: Battle; round: number; seats: { id: string; afk: number }[] }> }).matches.get(matchId)!;
/** A invites B and B says yes: the fight starts at once */
function startFight(a: string, b: string) {
  const inv = pvp.invite(a, b);
  pvp.answerInvite(b, inv.inviteId, true);
  return matchOf(a).matchId;
}
const defend = (b: Battle, id: string) => {
  const p = partyOf(b, id), out: Record<string, unknown> = { [p.hero]: { kind: 'defend' } };
  if (p.pet) out[p.pet] = { kind: 'defend' };
  return out;
};

describe('the 接受 PK switch', () => {
  it('starts off: nobody sees or invites a player who has not opened it', () => {
    const a = player('a', { mode: 'all' }), b = player('b');
    expect(pvp.status(b).mode).toBe('off');
    expect(pvp.lobby(a).map(c => c.playerId)).not.toContain(b);
    expect(code(() => pvp.invite(a, b))).toBe('not_accepting');
    expect(code(() => pvp.invite(b, a))).toBe('switch_off');
  });
  it('friends only: a stranger is turned away the same way, a friend gets through', () => {
    const a = player('a', { mode: 'all' }), b = player('b', { mode: 'friends' }), c = player('c', { mode: 'all' });
    expect(code(() => pvp.invite(a, b))).toBe('not_accepting');
    store.addFriend(c, b, now);
    expect(code(() => pvp.invite(c, b))).toBe('ok');
    expect(last(b, 'pvpInvite')?.invite.from.playerId).toBe(c);
  });
  it('lists only online, accepting players near my level in the lobby', () => {
    const a = player('a', { mode: 'all' });
    const near = player('near', { mode: 'all', level: 33 });
    player('far', { mode: 'all', level: 60 });
    player('away', { mode: 'all', online: false });
    expect(pvp.lobby(a).map(c => c.playerId)).toEqual([near]);
  });
});

describe('invites against pestering', () => {
  it('one invite out at a time, and a player being invited is busy', () => {
    const a = player('a', { mode: 'all' }), b = player('b', { mode: 'all' }), c = player('c', { mode: 'all' });
    pvp.invite(a, b);
    expect(code(() => pvp.invite(a, c))).toBe('one_invite');
    expect(code(() => pvp.invite(c, b))).toBe('busy');
  });
  it('an invite runs out after 30 s, and two refusals cool the pair down for 30 minutes', () => {
    const a = player('a', { mode: 'all' }), b = player('b', { mode: 'all' });
    pvp.invite(a, b);
    now += 31_000; pvp.tick();
    expect(last(a, 'pvpInviteGone')?.why).toBe('expired');
    const inv = pvp.invite(a, b);
    pvp.answerInvite(b, inv.inviteId, false);
    expect(code(() => pvp.invite(a, b))).toBe('cooldown');
    now += 31 * 60_000;
    expect(code(() => pvp.invite(a, b))).toBe('ok');
  });
  it('stops at 30 invites a day', () => {
    const a = player('a', { mode: 'all' }), b = player('b', { mode: 'all' });
    for (let i = 0; i < 30; i++) { pvp.invite(a, b); pvp.cancelInvite(a); }
    expect(code(() => pvp.invite(a, b))).toBe('daily_limit');
    expect(pvp.status(a).invitesLeft).toBe(0);
  });
  it('a block hides both from each other', () => {
    const a = player('a', { mode: 'all' }), b = player('b', { mode: 'all' });
    pvp.block(b, a, true);
    expect(code(() => pvp.invite(a, b))).toBe('not_accepting');
    expect(pvp.lobby(a).map(c => c.playerId)).not.toContain(b);
    expect(pvp.lobby(b).map(c => c.playerId)).not.toContain(a);
  });
  it('three different reporters turn 接受所有人 down to friends only', () => {
    const t = player('t', { mode: 'all' });
    for (const r of ['r1', 'r2', 'r3']) { player(r, { mode: 'all' }); pvp.report(r, t, 'spam'); pvp.report(r, t, 'spam'); }
    expect(pvp.status(t)).toMatchObject({ mode: 'friends', autoOff: true });
    expect(code(() => pvp.setMode(t, 'all'))).toBe('auto_off');
  });
});

describe('the real-time fight', () => {
  it('starts on a yes, and each side sees itself on the left', () => {
    const a = player('a', { mode: 'all' }), b = player('b', { mode: 'all' });
    const id = startFight(a, b);
    const ra = last(a, 'pvpRound')!, rb = last(b, 'pvpRound')!;
    expect(ra.matchId).toBe(id);
    expect((ra.battle as Battle).allies.every(u => u.owner === a)).toBe(true);
    expect((rb.battle as Battle).allies.every(u => u.owner === b)).toBe(true);
    expect(ra.deadline - now).toBe(60_000);
  });
  it('resolves the round as soon as both have sent orders', () => {
    const a = player('a', { mode: 'all' }), b = player('b', { mode: 'all' });
    const id = startFight(a, b), m = live(id);
    pvp.command(a, id, m.round, defend(m.battle, a));
    expect(last(b, 'pvpSubmitted')?.foeDone).toBe(true);
    expect(last(a, 'pvpEvents')).toBeUndefined();
    pvp.command(b, id, m.round, defend(m.battle, b));
    expect(last(a, 'pvpEvents')?.matchId).toBe(id);
    expect(last(a, 'pvpRound')?.round).toBe(2);
  });
  it('refuses orders for the other side, potions, and a second order in a round', () => {
    const a = player('a', { mode: 'all' }), b = player('b', { mode: 'all' });
    const id = startFight(a, b), m = live(id);
    expect(code(() => pvp.command(a, id, m.round, defend(m.battle, b)))).toBe('not_yours');
    expect(code(() => pvp.command(a, id, m.round, { [partyOf(m.battle, a).hero]: { kind: 'item', item: 'potion_s' } }))).toBe('bad_command');
    pvp.command(a, id, m.round, defend(m.battle, a));
    expect(code(() => pvp.command(a, id, m.round, defend(m.battle, a)))).toBe('already_sent');
  });
  it('a player who sends nothing defends when the clock runs out, and loses after 3 such rounds', () => {
    const a = player('a', { mode: 'all' }), b = player('b', { mode: 'all' });
    const id = startFight(a, b);
    for (let r = 0; r < 3; r++) {
      const m = live(id);
      pvp.command(b, id, m.round, defend(m.battle, b));
      now += 60_000; pvp.tick();
    }
    const endA = last(a, 'pvpEnd')!, endB = last(b, 'pvpEnd')!;
    expect(endA).toMatchObject({ result: 'lose', why: 'afk' });
    expect(endB.result).toBe('win');
    expect(endB.settle?.honor).toBe(30);
    expect(pvpOf(migrate(store.getSave(b)!.data)).wins).toBe(1);
  });
  it('a player who drops and is not back within 60 s loses', () => {
    const a = player('a', { mode: 'all' }), b = player('b', { mode: 'all' });
    startFight(a, b);
    pvp.onDrop(a);
    now += 30_000; pvp.tick();
    expect(last(a, 'pvpEnd')).toBeUndefined();
    now += 31_000; pvp.tick();
    expect(last(b, 'pvpEnd')).toMatchObject({ result: 'win', why: 'drop' });
  });
  it('leaving in the middle is a loss', () => {
    const a = player('a', { mode: 'all' }), b = player('b', { mode: 'all' });
    const id = startFight(a, b);
    pvp.leave(a, id);
    expect(last(a, 'pvpEnd')).toMatchObject({ result: 'lose', why: 'leave' });
    expect(pvp.status(a).match).toBeNull();
  });
  it('asks the question here, never sends its answer, and judges the pick', () => {
    const a = player('a', { mode: 'all' }), b = player('b', { mode: 'all' });
    const id = startFight(a, b), m = live(id);
    const party = partyOf(m.battle, a), sk = party.skills.find(s => canUse(m.battle, s, a))!;
    const foe = partyOf(m.battle, b).hero;
    const cmds = { [party.hero]: { kind: 'skill', skill: sk.id, target: foe } };
    const q = pvp.question(a, id, m.round);
    expect(q).not.toBeNull();
    expect('answer' in q!).toBe(false);
    expect('reveal' in q!).toBe(false);
    expect(code(() => pvp.command(a, id, m.round, cmds))).toBe('need_answer');
    const r = pvp.command(a, id, m.round, cmds, '#not-the-answer#');
    expect(r.judge).toMatchObject({ correct: false });
    expect(r.judge!.answer.length).toBeGreaterThan(0);
  });
});

describe('quick match', () => {
  it('pairs two waiting players near each other', () => {
    const a = player('a', { mode: 'all' }), b = player('b', { mode: 'all', level: 32 });
    pvp.setQueue(a, true); pvp.setQueue(b, true);
    expect(matchOf(a)).toMatchObject({ state: 'found', foe: { playerId: b } });
    pvp.ready(a, matchOf(a).matchId);
    pvp.ready(b, matchOf(b).matchId);
    expect(matchOf(a).state).toBe('fighting');
  });
  it('brings in a 陪练 after 8 s that looks like any player and plays by itself', () => {
    const a = player('a', { mode: 'all' });
    pvp.setQueue(a, true);
    now += 7_000; pvp.tick();
    expect(pvp.status(a).match).toBeNull();
    now += 2_000; pvp.tick();
    const m = matchOf(a);
    expect(m).toMatchObject({ state: 'found', foeReady: true }); // a 开始 step like any match; the 陪练 is ready at once
    expect(m.foe.playerId.startsWith('bot')).toBe(false);
    pvp.ready(a, m.matchId);
    const fight = live(m.matchId);
    pvp.command(a, m.matchId, fight.round, defend(fight.battle, a));
    now += 16_000; pvp.tick(); // the 陪练 sends its scripted orders within its think time
    expect(last(a, 'pvpEvents')?.matchId).toBe(m.matchId);
    const seen = last(a, 'pvpRound')!.battle as Battle;
    expect(seen.enemies.every(u => !u.script && !u.intent)).toBe(true); // its next move is hidden
  });
  it('at 金剑 and above waits 25 s for a real player before a 陪练 comes', () => {
    const a = player('a', { mode: 'all', rating: 1400 });
    pvp.setQueue(a, true);
    now += 24_000; pvp.tick();
    expect(pvp.status(a)).toMatchObject({ match: null, queued: true });
    now += 2_000; pvp.tick();
    expect(matchOf(a).state).toBe('found');
  });
  it('widens the rating band after 10 s', () => {
    const a = player('a', { mode: 'all', rating: 1000 }), b = player('b', { mode: 'all', rating: 1200 });
    pvp.setQueue(a, true); pvp.setQueue(b, true);
    expect(pvp.status(a).match).toBeNull(); // 200 apart: more than the first band
    now += 5_000; pvp.tick();
    expect(pvp.status(a).match).toBeNull();
    now += 5_000; pvp.tick();
    expect(matchOf(a)).toMatchObject({ state: 'found', foe: { playerId: b } });
  });
  it('a player put back after the other did not press 开始 keeps their place in the queue', () => {
    const a = player('a', { mode: 'all' }), b = player('b', { mode: 'all' });
    pvp.setQueue(a, true); now += 3_000; pvp.setQueue(b, true);
    const m = matchOf(a);
    pvp.ready(a, m.matchId);
    now += 11_000; pvp.tick(); // b never pressed 开始
    // a has waited 14 s in all, past the 陪练's 8 s: one comes at once (a fresh place would wait 8 s more)
    expect(matchOf(a)).toMatchObject({ state: 'found', foeReady: true });
    expect(matchOf(a).foe.playerId).not.toBe(b);
  });
  it('needs the switch at 所有人', () => {
    const a = player('a', { mode: 'friends' });
    expect(code(() => pvp.setQueue(a, true))).toBe('switch_all');
  });
});

describe('HTTP', () => {
  let server: Server, base: string;
  beforeEach(async () => {
    server = createServer(createApp({
      store, hub, pvp, clock: () => now, rng: () => 0.42, sms: { send: async () => {} },
      config: { devSmsCode: true, trialDays: 7, minClientVersion: 7, skipRankBackfill: true, devCheats: true, pvpTick: false },
    }));
    await new Promise<void>(r => server.listen(0, '::1', r));
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('no addr');
    base = `http://[::1]:${addr.port}`;
  });
  afterEach(async () => { await new Promise<void>(r => server.close(() => r())); });

  it('refuses with 422 and a child-readable detail', async () => {
    now += 61_000;
    const h = { 'content-type': 'application/json', 'x-client-version': '7' };
    const { devCode } = await (await fetch(base + '/api/auth/send-code', { method: 'POST', headers: h, body: JSON.stringify({ phone: '13830000001' }) })).json() as { devCode: string };
    const { userId, token } = await (await fetch(base + '/api/auth/login', { method: 'POST', headers: h, body: JSON.stringify({ phone: '13830000001', code: devCode }) })).json() as { userId: string; token: string };
    const auth = { ...h, authorization: `Bearer ${token}` };
    const st = await (await fetch(base + '/api/pvp/status', { headers: auth })).json() as { mode: string };
    expect(st.mode).toBe('off');
    // no save yet: PK is not open
    const r = await fetch(base + '/api/pvp/mode', { method: 'POST', headers: auth, body: JSON.stringify({ mode: 'all' }) });
    expect(r.status).toBe(422);
    const body = await r.json() as { error: string; detail: string };
    expect(body.error).toBe('pk_locked');
    expect(body.detail.length).toBeGreaterThan(0);
    void userId;
  });
});
