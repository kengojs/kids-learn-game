/* Admin console stage B (design §5.1–5.2, review reply-01 §4–§5): admin sign-in kept apart from players, the address
   check, login limits, audit, and the read-only pages over what stage A records. */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { createServer, type Server } from 'node:http';
import { SqliteStore } from '../../server/store/sqlite';
import { createApp, type ServerConfig } from '../../server/app';
import { createAdminAccount, ipAllowed, maskPhone } from '../../server/admin/auth';
import { loadTestContent, freshSave } from './helpers';
import { SAVE_VERSION, dayOf, type SaveData } from '../../src/core/progress/save';
import { queue } from '../../src/core/learn/engine';

beforeAll(loadTestContent);

const PW = 'correct horse battery';
let store: SqliteStore, server: Server | null = null, base = '', now = 0, token = '', userId = '';
const phone = '13812345678';

async function boot(config: ServerConfig = {}) {
  store = new SqliteStore(':memory:');
  now = 1_800_000_000_000;
  server = createServer(createApp({ store, clock: () => now, rng: () => 0.5, sms: { send: async () => {} }, config: { devSmsCode: true, trialDays: 7, minClientVersion: 7, skipRankBackfill: true, pvpTick: false, ...config } }));
  await new Promise<void>(resolve => server!.listen(0, '::1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('no address');
  base = `http://[::1]:${address.port}`;
  const { devCode } = await (await post('/api/auth/send-code', { phone })).json() as any;
  ({ token, userId } = await (await post('/api/auth/login', { phone, code: devCode })).json() as any);
  await createAdminAccount(store, 'boss', PW, 'admin', now);
  await createAdminAccount(store, 'peek', PW, 'viewer', now);
}
beforeEach(() => boot());
afterEach(async () => {
  if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
  server = null;
  store.close();
});

const post = (path: string, body: unknown, h: Record<string, string> = { authorization: `Bearer ${token}`, 'x-client-version': '7' }) =>
  fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(body) });
/** an admin request: no client version header, the admin's own token */
const aget = (path: string, t: string) => fetch(base + '/api/admin' + path, { headers: { authorization: `Bearer ${t}` } });
const apost = (path: string, body: unknown, t = '') => fetch(base + '/api/admin' + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: JSON.stringify(body) });
async function adminLogin(username = 'boss', password = PW) { const r = await apost('/auth/login', { username, password }); return { status: r.status, body: await r.json() as any }; }
const rev = () => store.getSave(userId)?.rev ?? 0;
async function act(name: string, args: unknown = {}) { const r = await post('/api/act', { name, args, baseRev: rev() }); return { status: r.status, body: await r.json() as any }; }

describe('admin sign-in', () => {
  it('logs in without a client version and answers /me; a wrong password is 401', async () => {
    expect((await adminLogin('boss', 'nope nope nope')).status).toBe(401);
    const { status, body } = await adminLogin();
    expect(status).toBe(200);
    expect(body.token).toMatch(/^[\w-]{40,}$/);
    const me = await (await aget('/me', body.token)).json() as any;
    expect(me.admin).toMatchObject({ username: 'boss', role: 'admin' });
  });
  it('keeps players and admins apart: a player token cannot use the admin API, an admin token cannot play', async () => {
    expect((await aget('/overview', token)).status).toBe(401);
    const { body } = await adminLogin();
    const r = await fetch(base + '/api/session/ping', { headers: { authorization: `Bearer ${body.token}`, 'x-client-version': '7' } });
    expect(r.status).toBe(401);
  });
  it('locks a name after five wrong passwords in 15 minutes, even with the right one', async () => {
    for (let i = 0; i < 5; i++) expect((await adminLogin('boss', 'wrong password!')).status).toBe(401);
    expect((await adminLogin()).status).toBe(429);
    now += 15 * 60_000 + 1;
    expect((await adminLogin()).status).toBe(200);
  });
  it('answers 404 from an address outside the allowed networks', async () => {
    await new Promise<void>(resolve => server!.close(() => resolve()));
    store.close();
    await boot({ admin: { allowNets: ['10.0.0.0/8'] } });
    expect((await apost('/auth/login', { username: 'boss', password: PW })).status).toBe(404);
  });
  it('a password change ends the admin\'s other sessions; logout ends this one', async () => {
    const a = (await adminLogin()).body.token, b = (await adminLogin()).body.token;
    expect((await apost('/auth/password', { old: PW, new: 'short' }, a)).status).toBe(422);
    expect((await apost('/auth/password', { old: PW, new: 'a much longer password' }, a)).status).toBe(200);
    expect((await aget('/me', b)).status).toBe(401);
    expect((await aget('/me', a)).status).toBe(200);
    await apost('/auth/logout', {}, a);
    expect((await aget('/me', a)).status).toBe(401);
  });
  it('ipAllowed knows CIDRs for IPv4, IPv6 and IPv4-mapped addresses', () => {
    expect(ipAllowed('100.116.191.63', ['100.64.0.0/10'])).toBe(true);
    expect(ipAllowed('100.128.0.1', ['100.64.0.0/10'])).toBe(false);
    expect(ipAllowed('::ffff:192.168.1.5', ['192.168.0.0/16'])).toBe(true);
    expect(ipAllowed('::1', ['::1/128'])).toBe(true);
    expect(ipAllowed('fd7a:115c:a1e0::1', ['fc00::/7'])).toBe(true);
    expect(ipAllowed('8.8.8.8', ['10.0.0.0/8', '192.168.0.0/16'])).toBe(false);
    expect(ipAllowed('garbage', ['0.0.0.0/0'])).toBe(false);
  });
});

describe('read-only pages', () => {
  it('overview and battles show today live, users are searchable with masked phones, views are audited', async () => {
    const s = freshSave();
    s.regions.xinxin_meadow = { chapter: 0, quests: {}, questProgress: {}, bond: {}, cleared: false, flags: { 'read:ch1': true }, wins: {} };
    store.putSave(userId, { version: SAVE_VERSION, rev: 1, updatedAt: now, data: s });
    const t = (await act('battle.start', { kind: 'region', regionId: 'xinxin_meadow', battleId: 'b_tut1' })).body.result.ticket;
    now += 3000;
    const p = queue(store.getSave(userId)!.data as SaveData, dayOf(now), now)[0];
    await act('learn.answer', { itemId: p.item.id, source: p.source, questionType: 'word.meet', correct: true, ms: 3000 });
    await act('battle.finish', { ticketId: t.id, won: true, vit: { hp: 10, mp: 5 }, potions: {}, pets: [] });

    const a = (await adminLogin()).body.token;
    const ov = await (await aget('/overview', a)).json() as any;
    expect(ov.users).toMatchObject({ total: 1, registeredToday: 1, dauToday: 1, playingToday: 1 });
    expect(ov.battlesToday).toMatchObject({ won: 1 });
    expect(ov.trend).toHaveLength(30);

    const b = await (await aget('/metrics/battles', a)).json() as any;
    expect(b.rows[0]).toMatchObject({ kind: 'region', ref: 'xinxin_meadow/b_tut1', started: 1, won: 1, passRate: 1 });
    const l = await (await aget('/metrics/learning', a)).json() as any;
    expect(l.rows[0]).toMatchObject({ questionType: 'word.meet', answers: 1, rate: 1 });
    const pr = await (await aget('/metrics/progress', a)).json() as any;
    expect(pr.players).toBe(1);
    const fn = await (await aget('/metrics/funnel', a)).json() as any;
    expect(fn.steps).toMatchObject({ registered: 1, hero: 1, answered: 1, won: 1, cleared: 0 });

    const found = await (await aget(`/users?query=${phone}`, a)).json() as any;
    expect(found.rows).toHaveLength(1);
    expect(found.rows[0]).toMatchObject({ userId, phone: maskPhone(phone) });
    expect(found.rows[0].save.heroName).toBe(s.profile!.heroName);
    const byName = await (await aget(`/users?query=${encodeURIComponent(s.profile!.heroName)}`, a)).json() as any;
    expect(byName.rows.map((r: any) => r.userId)).toEqual([userId]);

    const detail = await (await aget(`/users/${userId}`, a)).json() as any;
    expect(detail.phone).toBe(maskPhone(phone));
    expect(detail.battles[0]).toMatchObject({ status: 'won' });
    expect((await (await aget(`/users/${userId}?reveal=1`, a)).json() as any).phone).toBe(phone);
    // a viewer never sees the full number
    const v = (await adminLogin('peek')).body.token;
    expect((await (await aget(`/users/${userId}?reveal=1`, v)).json() as any).phone).toBe(maskPhone(phone));

    const audit = await (await aget('/audit', a)).json() as any;
    expect(audit.rows.map((r: any) => r.action)).toEqual(['user.view', 'login', 'user.phone.reveal', 'user.view', 'user.search', 'user.search', 'login']);
    expect(JSON.stringify(audit.rows)).not.toContain(phone); // the searched phone is stored masked
  });
  it('feedback lists with status and shows one with its pictures', async () => {
    const r = await post('/api/feedback', { kind: 'bug', text: '打不开地图了', context: { scene: 'Hub' } });
    expect(r.status).toBe(200);
    const a = (await adminLogin()).body.token;
    const list = await (await aget('/feedback?status=new', a)).json() as any;
    expect(list.total).toBe(1);
    expect(list.counts).toEqual({ new: 1 });
    const one = await (await aget(`/feedback/${list.rows[0].id}`, a)).json() as any;
    expect(one).toMatchObject({ text: '打不开地图了', status: 'new', imageList: [] });
  });
  it('feedback can be searched and filtered, shows the sender\'s hero, and steps to its neighbours in the same list', async () => {
    const s = freshSave();
    store.putSave(userId, { version: SAVE_VERSION, rev: 1, updatedAt: now, data: s });
    const send = async (kind: string, text: string) => { now += 120_000; expect((await post('/api/feedback', { kind, text, context: { scene: 'Battle', device: 'Pixel 7' } })).status).toBe(200); };
    await send('bug', '战斗里卡住了 100%_done');
    await send('idea', '想要更多宠物');
    await send('bug', '地图打不开');
    const a = (await adminLogin()).body.token;
    const all = await (await aget('/feedback', a)).json() as any;
    expect(all.rows.map((r: any) => r.text)).toEqual(['地图打不开', '想要更多宠物', '战斗里卡住了 100%_done']);
    expect(all.rows[0]).toMatchObject({ heroName: s.profile!.heroName, context: { scene: 'Battle', device: 'Pixel 7', client: 7 } });
    expect(all.kinds).toEqual({ bug: 2, idea: 1 });
    const bugs = await (await aget('/feedback?kind=bug', a)).json() as any;
    expect(bugs.total).toBe(2);
    // % and _ are taken literally, not as wildcards
    expect((await (await aget(`/feedback?text=${encodeURIComponent('100%_')}`, a)).json() as any).total).toBe(1);
    expect((await (await aget(`/feedback?text=${encodeURIComponent('1%d')}`, a)).json() as any).total).toBe(0);
    // neighbours follow the filter: among bugs the newest has no newer one and the older bug next
    const newest = await (await aget(`/feedback/${bugs.rows[0].id}?kind=bug`, a)).json() as any;
    expect(newest).toMatchObject({ newer: null, older: bugs.rows[1].id, fromUser: 3 });
    const unfiltered = await (await aget(`/feedback/${bugs.rows[0].id}`, a)).json() as any;
    expect(unfiltered.older).toBe(all.rows[1].id);
    expect((await (await aget('/me', a)).json() as any).feedbackNew).toBe(3);
  });
  it('unknown admin paths and writes are 404 in stage B', async () => {
    const a = (await adminLogin()).body.token;
    expect((await aget('/nope', a)).status).toBe(404);
    expect((await apost(`/users/${userId}/ban`, {}, a)).status).toBe(404);
  });
});
