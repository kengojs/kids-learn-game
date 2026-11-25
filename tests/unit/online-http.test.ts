/* createHttpApi maps HTTP statuses to api.ts error classes (online-server-spec §1.1 / §1.4). */
import { describe, it, expect } from 'vitest';
import { createHttpApi } from '../../src/core/api/http';
import {
  AuthError, ClientTooOldError, ConflictError, NameTakenError, OfflineError, SmsError,
} from '../../src/core/api/api';
import { SAVE_VERSION } from '../../src/core/progress/save';

function mockFetch(handler: (url: string, init?: RequestInit) => { status: number; body?: unknown } | Promise<{ status: number; body?: unknown }>): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const r = await handler(url, init);
    return {
      ok: r.status >= 200 && r.status < 300,
      status: r.status,
      text: async () => r.body === undefined ? '' : JSON.stringify(r.body),
    } as Response;
  }) as typeof fetch;
}

describe('createHttpApi', () => {
  it('sends Authorization and X-Client-Version', async () => {
    let headers: Record<string, string> = {};
    const api = createHttpApi({
      baseUrl: '/api', getToken: () => 'tok', clientVersion: SAVE_VERSION,
      fetchImpl: mockFetch((_u, init) => {
        headers = init?.headers as Record<string, string>;
        return { status: 200, body: { serverTime: 1 } };
      }),
    });
    await api.ping();
    expect(headers.Authorization).toBe('Bearer tok');
    expect(headers['X-Client-Version']).toBe(String(SAVE_VERSION));
  });

  it('maps 401 kicked / 426 / offline / sms / 409', async () => {
    const seq: { status: number; body?: unknown }[] = [
      { status: 401, body: { error: 'kicked' } },
      { status: 426, body: { error: 'upgrade', minVersion: 9 } },
      { status: 400, body: { error: 'bad_code' } },
      { status: 409, body: { error: 'name_taken', taken: '小明' } },
      { status: 409, body: { error: 'conflict', server: { version: 7, rev: 2, updatedAt: 1, data: {} } } },
      { status: 204 },
    ];
    let i = 0;
    const api = createHttpApi({
      baseUrl: '/api', getToken: () => 't', clientVersion: 1,
      fetchImpl: mockFetch(() => seq[i++]),
    });
    await expect(api.ping()).rejects.toBeInstanceOf(AuthError);
    await expect(api.ping()).rejects.toBeInstanceOf(ClientTooOldError);
    await expect(api.login('13800000000', '000000')).rejects.toBeInstanceOf(SmsError);
    await expect(api.claimName('p1', '小明')).rejects.toBeInstanceOf(NameTakenError);
    await expect(api.putSave(0, {})).rejects.toBeInstanceOf(ConflictError);
    expect(await api.getSave()).toBeNull();
  });

  it('throws OfflineError when fetch fails', async () => {
    const api = createHttpApi({
      baseUrl: '/api', getToken: () => null, clientVersion: 1,
      fetchImpl: (async () => { throw new TypeError('Failed to fetch'); }) as typeof fetch,
    });
    await expect(api.ping()).rejects.toBeInstanceOf(OfflineError);
  });
});
