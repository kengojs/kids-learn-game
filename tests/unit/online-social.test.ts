import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { parseSseChunk, createHttpApi } from '../../src/core/api/http';
import { OnlineSession, RETRY_MS } from '../../src/core/progress/online';
import { createMockApi, memoryKV } from '../../src/core/api/mock';
import { setSave, S, SAVE_VERSION, commit } from '../../src/core/progress/save';
import type { Api, ServerEvent } from '../../src/core/api/api';
import { OfflineError } from '../../src/core/api/api';

beforeAll(loadTestContent);

describe('SSE parseSseChunk', () => {
  it('parses a full event', () => {
    const got: ServerEvent[] = [];
    const rest = parseSseChunk('event: hello\ndata: {"type":"hello","serverTime":1}\n\n', e => got.push(e));
    expect(rest).toBe('');
    expect(got).toEqual([{ type: 'hello', serverTime: 1 }]);
  });
  it('handles a message split across chunks', () => {
    const got: ServerEvent[] = [];
    let buf = parseSseChunk('event: hello\ndata: {"type":"hel', e => got.push(e));
    expect(got).toEqual([]);
    buf = parseSseChunk(buf + 'lo","serverTime":2}\n\n', e => got.push(e));
    expect(got).toEqual([{ type: 'hello', serverTime: 2 }]);
    expect(buf).toBe('');
  });
  it('handles multiple messages in one chunk', () => {
    const got: ServerEvent[] = [];
    parseSseChunk(
      'event: hello\ndata: {"type":"hello","serverTime":1}\n\nevent: friends\ndata: {"type":"friends","list":{"friends":[],"incoming":[],"outgoing":[]}}\n\n',
      e => got.push(e),
    );
    expect(got.map(e => e.type)).toEqual(['hello', 'friends']);
  });
  it('ignores comment ping lines', () => {
    const got: ServerEvent[] = [];
    parseSseChunk(': ping\n\nevent: hello\ndata: {"type":"hello","serverTime":3}\n\n', e => got.push(e));
    expect(got).toEqual([{ type: 'hello', serverTime: 3 }]);
  });
});

describe('openEvents stream client', () => {
  it('does not reconnect after kicked', async () => {
    let opens = 0;
    const closes: string[] = [];
    const api = createHttpApi({
      baseUrl: '/api', getToken: () => 't', clientVersion: SAVE_VERSION,
      fetchImpl: (async () => {
        opens++;
        const enc = new TextEncoder();
        const stream = new ReadableStream({
          start(controller) {
            controller.enqueue(enc.encode('event: kicked\ndata: {"type":"kicked"}\n\n'));
            controller.close();
          },
        });
        return { ok: true, status: 200, body: stream } as unknown as Response;
      }) as typeof fetch,
    });
    await new Promise<void>(resolve => {
      api.openEvents(
        () => {},
        why => { closes.push(why); resolve(); },
      );
    });
    expect(closes).toEqual(['kicked']);
    expect(opens).toBe(1);
  });

  it('a stream that goes silent (no bytes, not even pings) past streamStaleMs is closed as an error so the session reconnects', async () => {
    let now = 0;
    let dog: (() => void) | null = null;
    const api = createHttpApi({
      baseUrl: '/api', getToken: () => 't', clientVersion: SAVE_VERSION,
      streamStaleMs: 45_000, nowImpl: () => now,
      setIntervalImpl: ((fn: () => void) => { dog = fn; return 1; }) as unknown as typeof setInterval,
      clearIntervalImpl: (() => { dog = null; }) as unknown as typeof clearInterval,
      fetchImpl: (async () => {
        const enc = new TextEncoder();
        // sends hello, then nothing ever again and never ends (a dead connection behind a proxy)
        const stream = new ReadableStream({ start(c) { c.enqueue(enc.encode('event: hello\ndata: {"type":"hello","serverTime":1}\n\n')); } });
        return { ok: true, status: 200, body: stream } as unknown as Response;
      }) as typeof fetch,
    });
    const got: string[] = [];
    const closed = new Promise<string>(resolve => { api.openEvents(e => got.push(e.type), why => resolve(why)); });
    await new Promise(r => setTimeout(r, 10));
    expect(got).toEqual(['hello']);
    now = 30_000; dog!();
    now = 46_000; dog!();
    expect(await closed).toBe('error');
    expect(dog).toBeNull();
  });

  it('reconnects after disconnect with RETRY_MS and receives party replay', async () => {
    const timers: Array<{ ms: number; fn: () => void }> = [];
    let opens = 0;
    const events: ServerEvent[] = [];
    const party = { id: 'pty1', hostId: 'u1', battle: { kind: 'region' as const, regionId: 'r', battleId: 'b', name: 'x', recLevel: 1 }, members: [], state: 'lobby' as const };
    const api: Api = {
      ...createMockApi({ kv: memoryKV(), now: () => 1, latency: [0, 0], trialDays: 7 }),
      openEvents(onEvent, onClose) {
        opens++;
        if (opens === 1) {
          queueMicrotask(() => onClose('error'));
          return { close() {} };
        }
        queueMicrotask(() => onEvent({ type: 'party', party }));
        return { close() {} };
      },
    };
    const session = new OnlineSession({
      api, baseRev: 0, pingMs: 1e9, retryMs: RETRY_MS, userId: 'u1',
      setTimeout: ((fn: () => void, ms: number) => { timers.push({ ms, fn: fn as () => void }); return 1 as any; }) as typeof setTimeout,
      clearTimeout: (() => {}) as typeof clearTimeout,
      setInterval: (() => 1) as any,
      clearInterval: (() => {}) as any,
    });
    session.onEvent(e => events.push(e));
    session.start();
    expect(opens).toBe(1);
    // onClose('error') is queued as a microtask
    await Promise.resolve();
    await Promise.resolve();
    // first retry uses RETRY_MS[0]
    expect(timers.length).toBeGreaterThan(0);
    expect(timers[0].ms).toBe(RETRY_MS[0]);
    timers[0].fn();
    await Promise.resolve();
    await Promise.resolve();
    expect(opens).toBe(2);
    expect(events.some(e => e.type === 'party' && (e as any).party?.id === 'pty1')).toBe(true);
    session.stop();
  });
});

describe('OnlineSession social pushes', () => {
  it('a listener that throws (a scene already gone) does not keep the push from the other listeners', () => {
    const api = createMockApi({ kv: memoryKV(), now: () => 1, latency: [0, 0], trialDays: 7 });
    const session = new OnlineSession({ api, baseRev: 0, pingMs: 1e9, retryMs: [1e9], userId: 'u1' });
    const got: string[] = [];
    const quiet = console.error;
    console.error = () => {};
    try {
      session.onEvent(() => { throw new Error('dead scene'); });
      session.onEvent(e => got.push(e.type));
      session.handleServerEvent({ type: 'round', partyId: 'p', round: 2, battle: {}, deadline: 9, waiting: [] });
    } finally { console.error = quiet; }
    expect(got).toEqual(['round']);
  });
  it('applies save and end pushes to rev and live save via replaceSave', async () => {
    const api = createMockApi({ kv: memoryKV(), now: () => 1, latency: [0, 0], trialDays: 7 });
    const s = freshSave();
    setSave(s);
    const session = new OnlineSession({ api, baseRev: 3, pingMs: 1e9, retryMs: [1e9], userId: 'u1' });
    session.start();
    const next = JSON.parse(JSON.stringify(s));
    next.currencies.gold = 9999;
    session.handleServerEvent({ type: 'save', rev: 4, updatedAt: 2, save: next });
    expect(session.getBaseRev()).toBe(4);
    expect(S().currencies.gold).toBe(9999);
    const endSave = JSON.parse(JSON.stringify(S()));
    endSave.currencies.gold = 42;
    session.handleServerEvent({
      type: 'end', partyId: 'p1', result: 'win',
      mine: { rev: 5, updatedAt: 3, save: endSave, result: { won: true } },
    });
    expect(session.getBaseRev()).toBe(5);
    expect(S().currencies.gold).toBe(42);
    session.stop();
    void SAVE_VERSION;
  });

  it('party lock skips putSave and refuses act', async () => {
    let puts = 0;
    const base = createMockApi({ kv: memoryKV(), now: () => 1, latency: [0, 0], trialDays: 7 });
    const api: Api = {
      ...base,
      putSave: async (rev, data) => { puts++; return base.putSave(rev, data); },
      openEvents: (onEvent, _onClose) => { queueMicrotask(() => onEvent({ type: 'hello', serverTime: 1 })); return { close() {} }; },
    };
    const s = freshSave();
    setSave(s);
    const session = new OnlineSession({ api, baseRev: 0, pingMs: 1e9, retryMs: [1e9], userId: 'u1' });
    session.start();
    await api.putSave(0, s); // seed so the mock has a save
    puts = 0;
    session.setPartyLocked(true);
    S().currencies.gold = 123;
    commit();
    await session.flush();
    expect(puts).toBe(0);
    await expect(session.act('shop.buy', {})).rejects.toBeInstanceOf(OfflineError);
    session.setPartyLocked(false);
    session.stop();
  });

  it('partyLocked follows fighting party pushes (null / lobby unlocks)', async () => {
    const api = createMockApi({ kv: memoryKV(), now: () => 1, latency: [0, 0], trialDays: 7 });
    const session = new OnlineSession({ api, baseRev: 0, pingMs: 1e9, retryMs: [1e9], userId: 'u1' });
    session.start();
    const fighting = {
      id: 'pty1', hostId: 'u1',
      battle: { kind: 'region' as const, regionId: 'r', battleId: 'b', name: 'x', recLevel: 1 },
      members: [], state: 'fighting' as const,
    };
    session.handleServerEvent({ type: 'party', party: fighting });
    await expect(session.act('shop.buy', {})).rejects.toBeInstanceOf(OfflineError);
    session.handleServerEvent({ type: 'party', party: { ...fighting, state: 'lobby' } });
    // lobby unlocks — act may still fail for other reasons, but not OfflineError('party')
    try { await session.act('shop.buy', {}); } catch (e) {
      expect(e).not.toBeInstanceOf(OfflineError);
    }
    session.handleServerEvent({ type: 'party', party: fighting });
    await expect(session.act('shop.buy', {})).rejects.toBeInstanceOf(OfflineError);
    session.handleServerEvent({ type: 'party', party: null });
    try { await session.act('shop.buy', {}); } catch (e) {
      expect(e).not.toBeInstanceOf(OfflineError);
    }
    session.stop();
  });

  it('getParty snapshot recovers a missed round for the client', async () => {
    const round = {
      type: 'round' as const, partyId: 'pty9', round: 2, battle: { parties: [] }, deadline: 9, waiting: ['u1'],
    };
    const party = {
      id: 'pty9', hostId: 'u1',
      battle: { kind: 'region' as const, regionId: 'r', battleId: 'b', name: 'x', recLevel: 1 },
      members: [], state: 'fighting' as const,
    };
    const base = createMockApi({ kv: memoryKV(), now: () => 1, latency: [0, 0], trialDays: 7 });
    const api: Api = {
      ...base,
      getParty: async () => ({ party, round }),
    };
    const snap = await api.getParty();
    expect(snap.party?.id).toBe('pty9');
    expect(snap.round?.round).toBe(2);
    const session = new OnlineSession({ api, baseRev: 0, pingMs: 1e9, retryMs: [1e9], userId: 'u1' });
    session.handleServerEvent({ type: 'party', party: snap.party });
    session.handleServerEvent(snap.round!);
    expect(session.getParty()?.state).toBe('fighting');
    await expect(session.act('shop.buy', {})).rejects.toBeInstanceOf(OfflineError);
    session.stop();
  });
});
