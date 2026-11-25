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
});
