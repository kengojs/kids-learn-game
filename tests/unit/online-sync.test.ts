/* Online save session (online-server-spec §1.4): immediate upload, merge, 409, offline queue, kick, 426, local upload. */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import {
  AuthError, ClientTooOldError, ConflictError, OfflineError,
  type Api, type SaveEnvelope, type SubscriptionInfo,
} from '../../src/core/api/api';
import { memoryKV } from '../../src/core/api/mock';
import { commit, SAVE_VERSION, S } from '../../src/core/progress/save';
import { startSave, UPLOADED } from '../../src/core/progress/sync';
import type { OnlineState } from '../../src/core/progress/online';

beforeAll(loadTestContent);

const tick = (ms = 20) => new Promise<void>(r => setTimeout(r, ms));

type Fake = Api & {
  saves: SaveEnvelope[];
  puts: { baseRev: number; data: unknown }[];
  failPut?: (n: number) => unknown;
  putCount: number;
  kicked?: boolean;
  tooOld?: boolean;
};

function fakeApi(opts: { save?: SaveEnvelope | null } = {}): Fake {
  let cur: SaveEnvelope | null = opts.save ?? null;
  const api: Fake = {
    saves: [],
    puts: [],
    putCount: 0,
    sendCode: async () => ({ retryAfterMs: 60000, devCode: '123456' }),
    login: async () => ({ userId: 'u1', token: 't1', phone: '138****0000' }),
    resume: async () => ({ userId: 'u1', token: 't1', phone: '138****0000' }),
    passwordLogin: async () => ({ userId: 'u1', token: 't1', phone: '138****0000', hasPassword: true }),
    setPassword: async () => ({ ok: true as const }),
    logout: async () => ({ ok: true as const }),
    ping: async () => {
      if (api.tooOld) throw new ClientTooOldError(SAVE_VERSION + 1);
      if (api.kicked) throw new AuthError('kicked');
      return { serverTime: Date.now() };
    },
    getSubscription: async () => ({ status: 'trial', trialEndsAt: 1, expiresAt: null, plan: null } as SubscriptionInfo),
    purchase: async () => ({ status: 'active', trialEndsAt: 1, expiresAt: 1, plan: 'm' }),
    getSave: async () => {
      if (api.tooOld) throw new ClientTooOldError(SAVE_VERSION + 1);
      return cur;
    },
    putSave: async (baseRev, data) => {
      api.putCount++;
      api.puts.push({ baseRev, data });
      if (api.kicked) throw new AuthError('kicked');
      if (api.tooOld) throw new ClientTooOldError(SAVE_VERSION + 1);
      if (api.failPut) {
        const e = api.failPut(api.putCount);
        if (e) throw e;
      }
      if ((cur?.rev ?? 0) !== baseRev) throw new ConflictError(cur!);
      const rev = baseRev + 1;
      cur = { version: SAVE_VERSION, rev, updatedAt: Date.now(), data };
      api.saves.push(cur);
      return { rev, updatedAt: cur.updatedAt };
    },
    getManifest: async () => ({ version: 't', regions: [], knowledgeVersion: 't' }),
    postLearnEvents: async () => ({ ok: true as const }),
    getSummary: async () => ({ minutes: 0, mastered: { words: 0, sentences: 0, grammar: 0 }, accuracy: 0 }),
    checkNames: async names => Object.fromEntries(names.map(n => [n, true])),
    claimName: async () => ({ ok: true as const }),
    act: async () => { throw new Error('not used here'); },
    getFriends: async () => ({ friends: [], incoming: [], outgoing: [] }),
    requestFriend: async () => ({ ok: true as const }),
    respondFriend: async () => ({ ok: true as const }),
    removeFriend: async () => ({ ok: true as const }),
    sendFeedback: async () => ({ ok: true as const, id: 'fb_fake' }),
    getRank: async (board, period, scope) => ({ board, period, scope, rows: [], me: null }),
    createParty: async () => { throw new Error('not used'); },
    createDungeonParty: async () => { throw new Error('not used'); },
    createBossParty: async () => { throw new Error('not used'); },
    createOpenParty: async () => { throw new Error('not used'); },
    setPartyTarget: async () => { throw new Error('not used'); },
    setPartyFloor: async () => { throw new Error('not used'); },
    inviteToParty: async () => ({ ok: true as const }),
    answerInvite: async () => null,
    leaveParty: async () => ({ ok: true as const }),
    startParty: async () => ({ ok: true as const }),
    setReady: async () => ({ ok: true as const }),
    partyCommand: async () => ({ ok: true as const }),
    getParty: async () => ({ party: null, round: null }),
    pvpStatus: async () => ({ mode: 'off' as const, autoOff: false, queued: false, queuedAt: 0, inviteOut: null, inviteIn: null, match: null, invitesLeft: 0, blocked: [] }),
    pvpSetMode: async () => { throw new Error('no pvp'); },
    pvpLobby: async () => [],
    pvpInvite: async () => { throw new Error('no pvp'); },
    pvpCancelInvite: async () => ({ ok: true as const }),
    pvpAnswerInvite: async () => { throw new Error('no pvp'); },
    pvpQueue: async () => { throw new Error('no pvp'); },
    pvpReady: async () => { throw new Error('no pvp'); },
    pvpQuestion: async () => { throw new Error('no pvp'); },
    pvpCommand: async () => { throw new Error('no pvp'); },
    pvpLeave: async () => ({ ok: true as const }),
    pvpCurrent: async () => ({ match: null, round: null }),
    pvpBlock: async () => { throw new Error('no pvp'); },
    pvpReport: async () => { throw new Error('no pvp'); },
    openEvents: (onEvent, onClose) => {
      Promise.resolve().then(() => onEvent({ type: 'hello', serverTime: Date.now() }));
      return { close: () => onClose('closed') };
    },
  };
  return api;
}

describe('online sync', () => {
  const pendingTimers: Array<ReturnType<typeof setTimeout>> = [];
  const pendingIntervals: Array<ReturnType<typeof setInterval>> = [];
  beforeEach(() => { pendingTimers.length = 0; pendingIntervals.length = 0; });
  afterEach(() => {
    for (const id of pendingTimers) clearTimeout(id);
    for (const id of pendingIntervals) clearInterval(id);
  });
  const clock = {
    setTimeout: ((fn: (...a: unknown[]) => void, ms?: number) => {
      const id = setTimeout(fn, ms);
      pendingTimers.push(id);
      return id as unknown as ReturnType<typeof setTimeout>;
    }) as typeof setTimeout,
    clearTimeout,
    setInterval: ((fn: (...a: unknown[]) => void, ms?: number) => {
      const id = setInterval(fn, ms);
      pendingIntervals.push(id);
      return id as unknown as ReturnType<typeof setInterval>;
    }) as typeof setInterval,
    clearInterval,
  };

  it('uploads immediately on commit', async () => {
    const api = fakeApi();
    const r = await startSave(api, memoryKV(), { ...clock, pingMs: 60_000 });
    expect(r.blocked).toBe(false);
    S().adventure.level = 3;
    commit();
    await tick(40);
    expect(api.putCount).toBe(1);
    expect((api.saves[0].data as { adventure: { level: number } }).adventure.level).toBe(3);
    r.session!.stop();
  });

  it('merges commits while an upload is in flight', async () => {
    const base = fakeApi();
    let resolveFirst!: () => void;
    const firstGate = new Promise<void>(r => { resolveFirst = r; });
    let first = true;
    const slow: Fake = {
      ...base,
      get putCount() { return base.putCount; },
      get saves() { return base.saves; },
      get puts() { return base.puts; },
      putSave: async (baseRev, data) => {
        if (first) { first = false; await firstGate; }
        return base.putSave(baseRev, data);
      },
    };

    const r = await startSave(slow, memoryKV(), { ...clock, pingMs: 60_000 });
    S().adventure.level = 1; commit();
    await tick(5);
    S().adventure.level = 2; commit();
    S().adventure.level = 5; commit();
    resolveFirst();
    await tick(50);
    expect(base.putCount).toBeGreaterThanOrEqual(2);
    const last = base.saves[base.saves.length - 1].data as { adventure: { level: number } };
    expect(last.adventure.level).toBe(5);
    r.session!.stop();
  });

  it('on 409 reloads the server save and notifies', async () => {
    const serverData = freshSave();
    serverData.adventure.level = 99;
    const server: SaveEnvelope = { version: SAVE_VERSION, rev: 2, updatedAt: 9, data: serverData };
    const api = fakeApi({ save: { version: SAVE_VERSION, rev: 1, updatedAt: 1, data: freshSave() } });
    let conflictLevel = 0;
    api.failPut = () => new ConflictError(server);
    const r = await startSave(api, memoryKV(), {
      ...clock, pingMs: 60_000,
      onConflict: d => { conflictLevel = d.adventure.level; },
    });
    S().adventure.level = 1; commit();
    await tick(40);
    expect(conflictLevel).toBe(99);
    expect(S().adventure.level).toBe(99);
    r.session!.stop();
  });

  it('queues while offline and uploads after reconnect', async () => {
    let online = false;
    const api = fakeApi();
    let browserOnline: (() => void) | undefined;
    const r = await startSave(api, memoryKV(), {
      ...clock,
      pingMs: 60_000,
      retryMs: [10, 10, 10],
      isOnline: () => online,
      onBrowserOnline: fn => { browserOnline = fn; return () => { browserOnline = undefined; }; },
    });
    const states: OnlineState['kind'][] = [];
    r.session!.subscribe(s => states.push(s.kind));
    S().adventure.level = 7; commit();
    await tick(30);
    expect(states).toContain('offline');
    expect(api.saves.length).toBe(0);
    online = true;
    browserOnline?.();
    await tick(40);
    expect(api.saves.length).toBeGreaterThanOrEqual(1);
    expect((api.saves[api.saves.length - 1].data as { adventure: { level: number } }).adventure.level).toBe(7);
    expect(r.session!.getState().kind).toBe('ready');
    r.session!.stop();
  });

  it('stops uploading after being kicked', async () => {
    const api = fakeApi();
    const r = await startSave(api, memoryKV(), { ...clock, pingMs: 60_000 });
    api.kicked = true;
    S().adventure.level = 4; commit();
    await tick(40);
    expect(r.session!.getState().kind).toBe('kicked');
    const puts = api.putCount;
    S().adventure.level = 8; commit();
    await tick(40);
    expect(api.putCount).toBe(puts);
    r.session!.stop();
  });

  it('stops on 426 client too old', async () => {
    const api = fakeApi();
    api.tooOld = true;
    const r = await startSave(api, memoryKV(), { ...clock, pingMs: 60_000 });
    expect(r.clientTooOld).toBe(true);
    expect(r.session).toBeNull();
  });

  it('offers leftover local save and renames it after upload', async () => {
    const kv = memoryKV();
    const local = freshSave();
    local.adventure.level = 11;
    kv.setItem('yuling:save', JSON.stringify(local));
    const api = fakeApi();
    const r = await startSave(api, kv, {
      ...clock, pingMs: 60_000,
      offerLocal: async () => true,
    });
    expect(r.data.adventure.level).toBe(11);
    expect(kv.getItem(UPLOADED)).toBeTruthy();
    expect(api.saves.length).toBe(1);
    r.session!.stop();
  });

  it('skips leftover local save when declined', async () => {
    const kv = memoryKV();
    const local = freshSave();
    local.adventure.level = 11;
    kv.setItem('yuling:save', JSON.stringify(local));
    const api = fakeApi();
    const r = await startSave(api, kv, {
      ...clock, pingMs: 60_000,
      offerLocal: async () => false,
    });
    expect(r.data.adventure.level).toBe(1);
    expect(kv.getItem(UPLOADED)).toBeNull();
    expect(api.saves.length).toBe(0);
    r.session!.stop();
  });

  it('keeps a change made while a failed upload was in flight and uploads it after reconnect', async () => {
    const api = fakeApi();
    let release!: () => void;
    const gate = new Promise<void>(r => { release = r; });
    const realPut = api.putSave;
    let n = 0;
    api.putSave = async (baseRev, data) => {
      n++;
      if (n === 1) { await gate; throw new OfflineError(); }
      return realPut(baseRev, data);
    };
    const r = await startSave(api, memoryKV(), { ...clock, pingMs: 60_000, retryMs: [10] });
    S().adventure.level = 3; commit();
    await tick(5);
    S().adventure.level = 9; commit();
    release();
    await tick(80);
    const last = api.saves[api.saves.length - 1].data as { adventure: { level: number } };
    expect(last.adventure.level).toBe(9);
    expect(r.session!.getState().kind).toBe('ready');
    r.session!.stop();
  });

  it('asks to log in again when the token expired during an upload, and stops uploading', async () => {
    const api = fakeApi();
    const r = await startSave(api, memoryKV(), { ...clock, pingMs: 60_000, retryMs: [10] });
    api.failPut = () => new AuthError('expired');
    S().adventure.level = 2; commit();
    await tick(40);
    expect(r.session!.getState()).toMatchObject({ kind: 'kicked', authCode: 'expired' });
    const puts = api.putCount;
    S().adventure.level = 6; commit();
    await tick(40);
    expect(api.putCount).toBe(puts);
  });

  it('shows the offline state as soon as the browser goes offline', async () => {
    const api = fakeApi();
    let goOffline: (() => void) | undefined;
    const r = await startSave(api, memoryKV(), {
      ...clock, pingMs: 60_000, retryMs: [60_000],
      onBrowserOffline: fn => { goOffline = fn; return () => { goOffline = undefined; }; },
    });
    expect(r.session!.getState().kind).toBe('ready');
    goOffline?.();
    expect(r.session!.getState().kind).toBe('offline');
    r.session!.stop();
    expect(goOffline).toBeUndefined();
  });

  it('ignores a too-new leftover local save when the account already has a server save', async () => {
    const kv = memoryKV();
    const local = freshSave();
    kv.setItem('yuling:save', JSON.stringify({ ...local, version: SAVE_VERSION + 1 }));
    const server = freshSave();
    server.adventure.level = 12;
    const api = fakeApi({ save: { version: SAVE_VERSION, rev: 3, updatedAt: 1, data: server } });
    const r = await startSave(api, kv, { ...clock, pingMs: 60_000 });
    expect(r.blocked).toBe(false);
    expect(r.data.adventure.level).toBe(12);
    expect(kv.getItem('yuling:save')).toBeTruthy();
    r.session!.stop();
  });

  it('blocks on a too-new leftover local save when there is no server save', async () => {
    const kv = memoryKV();
    kv.setItem('yuling:save', JSON.stringify({ ...freshSave(), version: SAVE_VERSION + 1 }));
    const r = await startSave(fakeApi(), kv, { ...clock, pingMs: 60_000, offerLocal: async () => true });
    expect(r.blocked).toBe(true);
    expect(r.session).toBeNull();
  });
});
