/* Admin console stage A (design: claude-share sky-20261209rbn_yuling_admin_console_20261216.md + review reply-01): the
   server's telemetry — user_daily without heartbeats, one shared save commit for act / party / PvP, the fight life cycle
   (won / lost / fled / rejected / abandoned), client events, errors, HTTP health and the nightly rollup. */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { createServer, type Server } from 'node:http';
import { SqliteStore } from '../../server/store/sqlite';
import { createApp } from '../../server/app';
import { commitSave } from '../../server/commit';
import { Telemetry, actionSummary, dayWindow, fingerprint, gainsSummary, routeKey } from '../../server/analytics/telemetry';
import { cleanClientEvent } from '../../server/routes/telemetry';
import { loadTestContent, freshSave } from './helpers';
import { SAVE_VERSION, dayOf, type SaveData } from '../../src/core/progress/save';
import { queue } from '../../src/core/learn/engine';

beforeAll(loadTestContent);

const DAY = 86_400_000;
const T0 = 1_800_000_000_000;
let store: SqliteStore, server: Server | null = null, base = '', now = 0, token = '', userId = '';
let app: ReturnType<typeof createApp>;
const phone = '13812345678';

beforeEach(async () => {
  store = new SqliteStore(':memory:');
  now = T0;
  app = createApp({ store, clock: () => now, rng: () => 0.5, sms: { send: async () => {} }, config: { devSmsCode: true, trialDays: 7, minClientVersion: 7, skipRankBackfill: true, pvpTick: false } });
  server = createServer(app);
  await new Promise<void>(resolve => server!.listen(0, '::1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('no address');
  base = `http://[::1]:${address.port}`;
  const { devCode } = await (await post('/api/auth/send-code', { phone })).json() as any;
  ({ token, userId } = await (await post('/api/auth/login', { phone, code: devCode })).json() as any);
});
afterEach(async () => {
  if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
  server = null;
  store.close();
});

const hdrs = (extra: Record<string, string> = {}) => ({ authorization: `Bearer ${token}`, 'x-client-version': '7', 'content-type': 'application/json', ...extra });
const post = (path: string, body: unknown, extra?: Record<string, string>) => fetch(base + path, { method: 'POST', headers: hdrs(extra), body: JSON.stringify(body) });
const get = (path: string, extra?: Record<string, string>) => fetch(base + path, { headers: hdrs(extra) });
const rev = () => store.getSave(userId)?.rev ?? 0;
const stored = () => store.getSave(userId)!.data as SaveData;
const db = () => store.analytics();
function seed(edit: (s: SaveData) => void = () => {}) {
  const s = freshSave();
  s.profile!.createdAt = now;
  edit(s);
  store.putSave(userId, { version: SAVE_VERSION, rev: rev() + 1, updatedAt: now, data: s });
}
async function act(name: string, args: unknown = {}) {
  const res = await post('/api/act', { name, args, baseRev: rev() });
  return { status: res.status, body: await res.json() as any };
}
async function answer(n: number, context?: string) {
  for (let i = 0; i < n; i++) {
    now += 3000;
    const p = queue(stored(), dayOf(now), now)[0];
    expect((await act('learn.answer', { itemId: p.item.id, source: p.source, questionType: 'word.meet', correct: true, ms: 3000, context })).status).toBe(200);
  }
}
const ready = () => seed(s => { s.regions.xinxin_meadow = { chapter: 0, quests: {}, questProgress: {}, bond: {}, cleared: false, flags: { 'read:ch1': true }, wins: {} }; });
const start = async () => (await act('battle.start', { kind: 'region', regionId: 'xinxin_meadow', battleId: 'b_tut1' })).body.result.ticket;
const finish = (ticketId: string, extra: object = {}) => act('battle.finish', { ticketId, won: true, vit: { hp: 10, mp: 5 }, potions: {}, pets: [], ...extra });
const today = () => db().userDays(dayOf(now)).find(r => r.userId === userId);

describe('user_daily (reply-01 §1.2)', () => {
  it('counts signed-in requests in memory and writes them on flush; the heartbeat is not a request', async () => {
    await get('/api/session/ping');
    await get('/api/session/ping');
    app.telemetry.flush();
    expect(today()?.requests ?? 0).toBe(0);
    await post('/api/auth/resume', {});
    await post('/api/auth/resume', {});
    expect(today()?.requests ?? 0).toBe(0); // nothing written before the flush
    app.telemetry.flush();
    expect(today()).toMatchObject({ requests: 2, actions: 0, clientVersion: 7 });
    await post('/api/auth/resume', {});
    app.telemetry.flush();
    expect(today()?.requests).toBe(3); // added, not replaced
  });
  it('visible pings add foreground time, gaps over 30 s add nothing', async () => {
    await get('/api/session/ping?v=1');
    now += 10_000; await get('/api/session/ping?v=1');
    now += 10_000; await get('/api/session/ping?v=1');
    now += 120_000; await get('/api/session/ping?v=1');
    now += 10_000; await get('/api/session/ping');
    app.telemetry.flush();
    expect(today()).toMatchObject({ foregroundMs: 20_000, requests: 0 });
  });
  it('a successful action counts as playing; a refused one does not', async () => {
    seed();
    expect((await act('checkin.claim')).status).toBe(200);
    expect((await act('checkin.claim')).status).toBe(422);
    app.telemetry.flush();
    expect(today()).toMatchObject({ actions: 1 });
  });
});

describe('action events', () => {
  it('a committed action writes one summary event of whitelisted fields; learn.answer goes to learn_events with its context', async () => {
    seed();
    await act('checkin.claim');
    await answer(2, 'battle');
    await answer(1, 'nonsense');
    const ev = db().events(null, 0);
    expect(ev.map(e => e.name)).toEqual(['checkin.claim']);
    expect(ev[0]).toMatchObject({ source: 'server', userId });
    const ctx = (store as any).db.prepare('SELECT context FROM learn_events ORDER BY rowid').all().map((r: any) => r.context);
    expect(ctx).toEqual(['battle', 'battle', null]);
  });
  it('actionSummary keeps short scalars of known keys only', () => {
    expect(actionSummary({ regionId: 'r1', heroName: 'Kid', n: 2, text: 'x'.repeat(10), knot: 'y'.repeat(100) }, { cleared: true, save: {} }))
      .toEqual({ regionId: 'r1', n: 2, result: { cleared: true } });
  });
});

describe('battle_attempts (reply-01 §1.3–1.5)', () => {
  it('start → won: one row with answers, gains and drops', async () => {
    ready();
    const t = await start();
    await answer(1);
    expect((await finish(t.id)).status).toBe(200);
    const [row] = db().attempts(userId);
    expect(row).toMatchObject({ ticketId: t.id, kind: 'region', refId: 'xinxin_meadow/b_tut1', status: 'won', answers: 1 });
    expect(row.durationMs).toBeGreaterThan(0);
    expect((row.extra as any).gains.exp).toBeGreaterThan(0);
  });
  it('a loss and a retreat are told apart (fled is only a note, the settle is the same)', async () => {
    ready();
    let t = await start();
    now += 60_000;
    await finish(t.id, { won: false });
    t = await start();
    now += 60_000;
    expect((await finish(t.id, { won: false, fled: true })).status).toBe(200);
    expect(db().attempts(userId).map(a => a.status)).toEqual(['lost', 'fled']);
  });
  it('a refused settle is kept as rejected with its code; a new start gives up the open fight', async () => {
    ready();
    const t1 = await start();
    now += 60_000;
    expect((await finish(t1.id)).body.code).toBe('too_few_answers');
    const t2 = await start();
    expect(db().attempts(userId).map(a => [a.ticketId, a.status, a.rejectCode])).toEqual([[t1.id, 'rejected', 'too_few_answers'], [t2.id, 'open', null]]);
    await start();
    expect(db().attempts(userId).map(a => a.status)).toEqual(['rejected', 'abandoned', 'open']);
  });
  it('the same ticket id for two players is two rows', () => {
    const a = { ticketId: 't1', kind: 'region', refId: null, floor: null, tier: null, recLevel: 1, heroLevel: 1, startedAt: 1, extra: {} };
    db().startAttempt({ ...a, userId: 'u1' });
    db().startAttempt({ ...a, userId: 'u2' });
    expect(db().attempts('u1').length + db().attempts('u2').length).toBe(2);
  });
});

describe('shared commit (reply-01 §1.1)', () => {
  it('party and PvP writes count as actions and leave an event, and keep rev / history', () => {
    const t = new Telemetry({ store, clock: () => now });
    const s = freshSave();
    store.putSave(userId, { version: SAVE_VERSION, rev: 3, updatedAt: now, data: s });
    const next = commitSave({ store, telemetry: t }, userId, store.getSave(userId), s, now + 5, { source: 'party', name: 'battle.settle', args: { kind: 'boss', tier: 1 }, result: { won: true } });
    expect(next.rev).toBe(4);
    expect(store.saveHistory(userId)[0].rev).toBe(3);
    commitSave({ store, telemetry: t }, userId, next, s, now + 6, { source: 'pvp', name: 'match.settle', ranks: false });
    t.flush();
    expect(db().userDays(dayOf(now)).find(r => r.userId === userId)?.actions).toBe(2);
    expect(db().events(null, 0).map(e => [e.name, e.payload])).toEqual([['party.battle.settle', { kind: 'boss', tier: 1, result: { won: true } }], ['pvp.match.settle', {}]]);
  });
});

describe('client events (§4.3)', () => {
  it('takes whitelisted events only, errors go to error_events, per-minute limit', async () => {
    const r = await post('/api/telemetry/events', { platform: 'android', events: [
      { name: 'app_open', at: 5, payload: { cold: true, phone: '138' } },
      { name: 'scene_enter', payload: { scene: 'Battle' } },
      { name: 'scene_enter', payload: { scene: '<script>' } },
      { name: 'steal_gold', payload: {} },
      { name: 'error', payload: { message: 'boom 42', stack: 'Error\n at a (x.js:1:2)', scene: 'Hub' } },
    ] });
    expect(await r.json()).toEqual({ accepted: 3 });
    expect(db().events(null, 0).map(e => [e.name, e.payload, e.platform])).toEqual([['app_open', { cold: true }, 'android'], ['scene_enter', { scene: 'Battle' }, 'android']]);
    expect(db().errors(0)).toMatchObject([{ source: 'client', message: 'boom 42', context: 'Hub', clientVersion: 7 }]);
    const many = Array.from({ length: 20 }, () => ({ name: 'app_show' }));
    let accepted = 0;
    for (let i = 0; i < 7; i++) accepted += (await (await post('/api/telemetry/events', { events: many })).json() as any).accepted;
    expect(accepted).toBe(120 - 3);
    expect(cleanClientEvent({ name: 'error', payload: {} })).toBeNull();
  });
});

describe('errors and HTTP health', () => {
  it('fingerprints ignore numbers and line positions', () => {
    expect(fingerprint('server', 'POST /api/act', 'id 12 failed', 'E\n at f (a.js:1:2)')).toBe(fingerprint('server', 'POST /api/act', 'id 99 failed', 'E\n at f (a.js:7:9)'));
    expect(routeKey('GET', '/api/friends/u_1234567890abc')).toBe('GET /api/friends/:id');
  });
  it('counts statuses (426 old clients, 409 conflicts) and keeps a p95 per route and day', async () => {
    await fetch(base + '/api/session/ping', { headers: { authorization: `Bearer ${token}`, 'x-client-version': '1' } });
    seed();
    await post('/api/act', { name: 'checkin.claim', args: {}, baseRev: 0 });
    await new Promise(r => setTimeout(r, 20));
    app.telemetry.flush();
    const day = dayOf(now), cells = db().dailyStats('http.', day, day);
    expect(cells.find(c => c.metric === 'http.status.426')?.value).toBe(1);
    expect(cells.find(c => c.metric === 'http.status.409' && c.key === 'POST /api/act')?.value).toBe(1);
    expect(cells.some(c => c.metric === 'http.p95')).toBe(true);
  });
  it('a server error is recorded', () => {
    app.telemetry.serverError('POST /api/act', new Error('db gone'), userId);
    expect(db().errors(0)).toMatchObject([{ source: 'server', message: 'db gone', userId }]);
  });
});

describe('nightly rollup', () => {
  it('rolls up each finished day once: players, fights, learning, retention, balances; then purges old raw rows', async () => {
    ready();
    await post('/api/auth/resume', {});
    const t = await start();
    await answer(1, 'battle');
    await finish(t.id);
    await start(); // left open: given up by the job
    app.telemetry.sampleOnline();
    const day0 = dayOf(now);
    now += DAY;
    await post('/api/auth/resume', {}); // came back the next day
    now += DAY;
    const done = app.telemetry.runDaily();
    expect(done).toContain(day0);
    expect(done).toContain(day0 + 1);
    expect(app.telemetry.runDaily()).toEqual([]); // idempotent
    const cell = (metric: string, key = '', d = day0) => db().dailyStats(metric, d, d).find(c => c.metric === metric && c.key === key)?.value;
    expect(cell('users.registered')).toBe(1);
    expect(cell('users.dau')).toBe(1);
    expect(cell('users.playing')).toBe(1);
    expect(cell('battle.started', 'region|xinxin_meadow/b_tut1|')).toBe(2);
    expect(cell('battle.won', 'region|xinxin_meadow/b_tut1|')).toBe(1);
    expect(cell('battle.abandoned', 'region|xinxin_meadow/b_tut1|')).toBe(1);
    expect(cell('learn.answers', 'word.meet|battle')).toBe(1);
    expect(cell('retention.d1')).toBe(1);
    expect(cell('online.max')).toBe(0);
    // yesterday's players get a balance snapshot
    expect(db().progress(day0 + 1).map(p => p.userId)).toEqual([userId]);
    expect(cell('economy.players', '', day0 + 1)).toBe(1);
    // purge keeps rollups and user_daily, drops old raw rows
    now += 200 * DAY;
    app.telemetry.runDaily();
    expect(db().attempts(userId)).toEqual([]);
    expect(cell('battle.won', 'region|xinxin_meadow/b_tut1|')).toBe(1);
    expect(db().userDays(day0).length).toBe(1);
  });
  it('dayWindow matches dayOf', () => {
    const d = dayOf(T0), [from, to] = dayWindow(d);
    expect(dayOf(from)).toBe(d);
    expect(dayOf(to - 1)).toBe(d);
    expect(dayOf(to)).toBe(d + 1);
  });
  it('gainsSummary counts drops by quality, auto-sold whites included', () => {
    expect(gainsSummary({ exp: 5, gold: 2, points: 0, items: { a: 2 }, equip: [{ quality: 'orange' }, { quality: 'blue' }], sold: { count: 3, gold: 9 } }))
      .toMatchObject({ exp: 5, items: 2, drops: { orange: 1, blue: 1, white: 3 } });
  });
});
