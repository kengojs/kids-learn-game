import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { parseSseChunk } from '../../src/core/api/http';
import { OnlineSession } from '../../src/core/progress/online';
import { createMockApi, memoryKV } from '../../src/core/api/mock';
import { setSave, S, SAVE_VERSION } from '../../src/core/progress/save';
import type { ServerEvent } from '../../src/core/api/api';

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
  it('ignores comment ping lines', () => {
    const got: ServerEvent[] = [];
    parseSseChunk(': ping\n\nevent: hello\ndata: {"type":"hello","serverTime":3}\n\n', e => got.push(e));
    expect(got).toEqual([{ type: 'hello', serverTime: 3 }]);
  });
});

describe('OnlineSession social pushes', () => {
  it('applies save and end pushes to rev and live save', async () => {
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
});
