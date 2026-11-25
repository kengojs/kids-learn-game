/* act on the device (online-server-spec §2.1, §2.7): one queue with the uploads, the server's save put into the live one
   in place, and what a 409, a dropped connection or a kick do to an action. */
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { ActionError, AuthError, ConflictError, OfflineError, type Api } from '../../src/core/api/api';
import { createMockApi, memoryKV } from '../../src/core/api/mock';
import { createHttpApi } from '../../src/core/api/http';
import { commit, setSave, S, SAVE_VERSION } from '../../src/core/progress/save';
import { OnlineSession } from '../../src/core/progress/online';
import { act, actFailText, setActor } from '../../src/core/progress/act';

beforeAll(loadTestContent);

const T0 = Date.UTC(2026, 10, 25, 4);
const tick = (ms = 5) => new Promise<void>(r => setTimeout(r, ms));
function deferred() { let resolve!: () => void; const p = new Promise<void>(r => { resolve = r; }); return { p, resolve }; }

let session: OnlineSession | null = null;
afterEach(() => { session?.stop(); session = null; setActor(null); });

/** the mock backend (the same runAction as the server) with a log of calls, and hooks to hold or fail them */
function setup(o: { dev?: boolean } = {}) {
  const inner = createMockApi({ kv: memoryKV(), now: () => T0, latency: [0, 0], trialDays: 7, devCheats: o.dev ?? true });
  const log: string[] = [];
  const hooks: { holdPut?: Promise<void>; holdAct?: Promise<void>; failAct?: () => unknown } = {};
  const api: Api = {
    ...inner,
    putSave: async (baseRev, data) => {
      log.push(`put@${baseRev}`);
      if (hooks.holdPut) await hooks.holdPut;
      return inner.putSave(baseRev, data);
    },
    act: async (name, args, baseRev) => {
      log.push(`act:${name}@${baseRev}`);
      if (hooks.holdAct) await hooks.holdAct;
      const e = hooks.failAct?.();
      if (e) throw e;
      return inner.act(name, args, baseRev);
    },
  };
  const conflicts: unknown[] = [];
  const s = freshSave();
  s.profile!.createdAt = T0;
  setSave(s);
  session = new OnlineSession({ api, baseRev: 0, pingMs: 1e9, retryMs: [1e9], onConflict: d => conflicts.push(d) });
  session.start();
  setActor(session);
  return { inner, api, log, hooks, conflicts, session };
}
/** first upload so the server has this save at rev 1 */
async function uploaded(x: ReturnType<typeof setup>) { commit(); await x.session.flush(); expect(x.log).toEqual(['put@0']); }

describe('act on the device', () => {
  it('runs on the server copy, gives back the result, and an old `const s = S()` sees the new values', async () => {
    const x = setup();
    await uploaded(x);
    const s = S(), gold = s.currencies.gold;
    const r = await act('debug.grant', { gold: 1000 });
    expect(r).toBeTruthy();
    expect(s).toBe(S());
    expect(s.currencies.gold).toBe(gold + 1000);
    expect(x.log).toEqual(['put@0', 'act:debug.grant@1']);
  });
  it('waits for an upload in flight, then goes with the new rev', async () => {
    const x = setup();
    const hold = deferred();
    x.hooks.holdPut = hold.p;
    commit(); // upload starts and is held
    await tick();
    const pending = act('checkin.claim');
    await tick();
    expect(x.log).toEqual(['put@0']);
    hold.resolve();
    await pending;
    expect(x.log).toEqual(['put@0', 'act:checkin.claim@1']);
    expect(S().checkin.lastDay).toBeGreaterThan(0);
  });
  it('an upload commit()ed while an action is in flight waits for it', async () => {
    const x = setup();
    await uploaded(x);
    const hold = deferred();
    x.hooks.holdAct = hold.p;
    const p = act('checkin.claim');
    await tick();
    expect(x.session.getState().acting).toBe(true);
    S().settings.muted = true;
    commit();
    await tick();
    expect(x.log).toEqual(['put@0', 'act:checkin.claim@1']);
    hold.resolve();
    await p;
    await tick(20);
    expect(x.log).toEqual(['put@0', 'act:checkin.claim@1', 'put@2']);
  });
  it('actions go one after another', async () => {
    const x = setup();
    await uploaded(x);
    await Promise.all([act('debug.grant', { gold: 1 }), act('debug.grant', { gold: 2 })]);
    expect(x.log).toEqual(['put@0', 'act:debug.grant@1', 'act:debug.grant@2']);
  });
  it('a refused action leaves the save and rev as they were', async () => {
    const x = setup();
    await uploaded(x);
    await act('checkin.claim');
    const before = JSON.stringify(S());
    const e = await act('checkin.claim').catch(err => err);
    expect(e).toBeInstanceOf(ActionError);
    expect(e.code).toBe('already_claimed');
    expect(actFailText(e)).toBe('今天已经签到过了');
    expect(JSON.stringify(S())).toBe(before);
    expect(x.session.getState().kind).toBe('ready');
    await act('debug.grant', { gold: 1 });
    expect(x.log.at(-1)).toBe('act:debug.grant@2');
  });
  it('409: takes the server save, tells the screen, and does not send the action again', async () => {
    const x = setup();
    await uploaded(x);
    const other = freshSave();
    other.currencies.gold = 4321;
    await x.inner.putSave(1, other); // another write landed first
    const e = await act('checkin.claim').catch(err => err);
    expect(e).toBeInstanceOf(ConflictError);
    expect(actFailText(e)).toBeNull();
    expect(x.conflicts).toHaveLength(1);
    expect(S().currencies.gold).toBe(4321);
    expect(x.log.filter(l => l.startsWith('act'))).toHaveLength(1);
    await act('checkin.claim');
    expect(x.log.at(-1)).toBe('act:checkin.claim@2');
  });
  it('offline: the overlay goes up, the action fails and is not sent again', async () => {
    const x = setup();
    await uploaded(x);
    x.hooks.failAct = () => new OfflineError();
    const states: string[] = [];
    x.session.subscribe(s => states.push(s.kind));
    const e = await act('checkin.claim').catch(err => err);
    expect(e).toBeInstanceOf(OfflineError);
    expect(x.session.getState().kind).toBe('offline');
    // while offline no action leaves the device
    expect(await act('checkin.claim').catch(err => err)).toBeInstanceOf(OfflineError);
    expect(x.log.filter(l => l.startsWith('act'))).toHaveLength(1);
    expect(states).toContain('offline');
  });
  it('kicked: the session stops and later actions are refused on the device', async () => {
    const x = setup();
    await uploaded(x);
    x.hooks.failAct = () => new AuthError('kicked');
    expect(await act('checkin.claim').catch(err => err)).toBeInstanceOf(AuthError);
    expect(x.session.getState().kind).toBe('kicked');
    x.hooks.failAct = undefined;
    expect(await act('checkin.claim').catch(err => err)).toBeInstanceOf(AuthError);
    expect(x.log.filter(l => l.startsWith('act'))).toHaveLength(1);
  });
  it('shows "acting" while an action is in flight', async () => {
    const x = setup();
    await uploaded(x);
    const seen: boolean[] = [];
    x.session.subscribe(s => seen.push(!!s.acting));
    await act('checkin.claim');
    expect(seen).toContain(true);
    expect(x.session.getState().acting).toBe(false);
  });
  it('the HTTP client maps 422 bad_action and 402 to ActionError, 409 to ConflictError', async () => {
    const reply = (status: number, body: unknown) => createHttpApi({ baseUrl: '/api', getToken: () => 't', clientVersion: SAVE_VERSION,
      fetchImpl: (async () => new Response(JSON.stringify(body), { status })) as typeof fetch });
    const refused = await reply(422, { error: 'bad_action', code: 'too_fast', detail: '这场战斗打得太快，没有记上' }).act('battle.finish', {}, 3).catch(e => e);
    expect(refused).toBeInstanceOf(ActionError);
    expect(refused.code).toBe('too_fast');
    expect(actFailText(refused)).toBe('这场战斗打得太快，没有记上');
    expect((await reply(402, { error: 'locked' }).act('checkin.claim', {}, 3).catch(e => e)).code).toBe('locked');
    expect(await reply(409, { error: 'conflict', server: { version: SAVE_VERSION, rev: 4, updatedAt: 1, data: {} } }).act('checkin.claim', {}, 3).catch(e => e)).toBeInstanceOf(ConflictError);
    const ok = await reply(200, { rev: 4, updatedAt: 1, save: {}, result: { x: 1 } }).act('checkin.claim', {}, 3);
    expect(ok.result).toEqual({ x: 1 });
  });
  it('the mock refuses debug.grant without dev cheats and says locked after the trial', async () => {
    const x = setup({ dev: false });
    await uploaded(x);
    expect((await act('debug.grant', { gold: 1 }).catch(err => err)).code).toBe('not_dev');
    const late = createMockApi({ kv: memoryKV(), now: () => T0, latency: [0, 0], trialDays: -1 });
    await late.putSave(0, { ...freshSave(), version: SAVE_VERSION });
    expect((await late.act('checkin.claim', {}, 1).catch(err => err)).code).toBe('locked');
  });
});
