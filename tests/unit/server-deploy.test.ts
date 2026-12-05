/* Deployment switches (online-server-spec §1.6): CORS for the packaged app, the client address behind a proxy,
   the free mock purchase off by default, and the client's configurable API address. */
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { createServer, type Server, type IncomingMessage } from 'node:http';
import { loadTestContent } from './helpers';
import { SqliteStore } from '../../server/store/sqlite';
import { createApp, type ServerConfig } from '../../server/app';
import { clientIp } from '../../server/http';
import { apiBase } from '../../src/app';

beforeAll(loadTestContent);

let server: Server | null = null;
let store: SqliteStore | null = null;
afterEach(async () => {
  if (server) await new Promise<void>(r => server!.close(() => r()));
  store?.close?.();
  server = null; store = null;
});

/** a fresh in-memory server with `config`; returns its base URL */
async function boot(config: ServerConfig = {}): Promise<string> {
  store = new SqliteStore(':memory:');
  server = createServer(createApp({ store, clock: () => 1_800_000_000_000, rng: () => 0.5, sms: { send: async () => {} },
    config: { devSmsCode: true, minClientVersion: 7, skipRankBackfill: true, ...config } }));
  await new Promise<void>(r => server!.listen(0, '::1', r));
  const a = server.address();
  if (!a || typeof a === 'string') throw new Error('no address');
  return `http://[::1]:${a.port}`;
}
const v = { 'x-client-version': '7', 'content-type': 'application/json' };
async function login(base: string, phone = '13812345678') {
  const { devCode } = await (await fetch(base + '/api/auth/send-code', { method: 'POST', headers: v, body: JSON.stringify({ phone }) })).json() as { devCode: string };
  return (await (await fetch(base + '/api/auth/login', { method: 'POST', headers: v, body: JSON.stringify({ phone, code: devCode }) })).json()) as { token: string };
}

describe('CORS for the packaged app', () => {
  it('answers the Android app preflight and echoes its origin', async () => {
    const base = await boot();
    const r = await fetch(base + '/api/auth/login', { method: 'OPTIONS', headers: { origin: 'https://localhost', 'access-control-request-method': 'POST' } });
    expect(r.status).toBe(204);
    expect(r.headers.get('access-control-allow-origin')).toBe('https://localhost');
    expect(r.headers.get('access-control-allow-headers')).toContain('x-client-version');
  });
  it('adds the header to normal replies too, errors included', async () => {
    const base = await boot();
    const r = await fetch(base + '/api/auth/send-code', { method: 'POST', headers: { ...v, origin: 'https://localhost' }, body: JSON.stringify({ phone: '1' }) });
    expect(r.status).toBe(400);
    expect(r.headers.get('access-control-allow-origin')).toBe('https://localhost');
  });
  it('refuses an origin that is not listed, and allows one from CORS_ORIGINS', async () => {
    const base = await boot({ corsOrigins: ['https://game.example.com'] });
    const bad = await fetch(base + '/api/auth/login', { method: 'OPTIONS', headers: { origin: 'https://evil.example.com' } });
    expect(bad.status).toBe(403);
    expect(bad.headers.get('access-control-allow-origin')).toBeNull();
    const ok = await fetch(base + '/api/auth/login', { method: 'OPTIONS', headers: { origin: 'https://game.example.com' } });
    expect(ok.headers.get('access-control-allow-origin')).toBe('https://game.example.com');
  });
});

describe('health check', () => {
  it('answers without a session or client version', async () => {
    const base = await boot();
    const r = await fetch(base + '/api/health');
    expect(r.status).toBe(200);
    expect((await r.json() as { ok: boolean }).ok).toBe(true);
  });
});

describe('client address behind a reverse proxy', () => {
  const req = (xff?: string) => ({ headers: xff ? { 'x-forwarded-for': xff } : {}, socket: { remoteAddress: '10.0.0.2' } }) as unknown as IncomingMessage;
  it('uses the socket address unless the proxy is trusted', () => {
    expect(clientIp(req('1.2.3.4'))).toBe('10.0.0.2');
  });
  it('takes the address our proxy added (the last one), not a forged first one', () => {
    expect(clientIp(req('6.6.6.6, 1.2.3.4'), true)).toBe('1.2.3.4');
    expect(clientIp(req(), true)).toBe('10.0.0.2');
  });
});

describe('mock purchase', () => {
  it('is refused unless switched on, so nobody gives themselves VIP', async () => {
    const base = await boot();
    const { token } = await login(base);
    const r = await fetch(base + '/api/purchase', { method: 'POST', headers: { ...v, authorization: `Bearer ${token}` }, body: JSON.stringify({ plan: 'month', days: 30 }) });
    expect(r.status).toBe(403);
    expect((await r.json() as { error: string }).error).toBe('purchase_disabled');
  });
  it('grants the plan when MOCK_PURCHASE is on', async () => {
    const base = await boot({ mockPurchase: true });
    const { token } = await login(base);
    const r = await fetch(base + '/api/purchase', { method: 'POST', headers: { ...v, authorization: `Bearer ${token}` }, body: JSON.stringify({ plan: 'month', days: 30 }) });
    expect((await r.json() as { status: string }).status).toBe('active');
  });
});

describe('client API address', () => {
  it('is api next to the page on the web (so /game/ pages call /game/api)', () => {
    expect(apiBase(undefined)).toBe('api');
    expect(apiBase('  ')).toBe('api');
    expect(new URL(apiBase() + '/auth/login', 'https://example.com/game/').pathname).toBe('/game/api/auth/login');
  });
  it('turns a server address into its /api', () => {
    expect(apiBase('https://game.example.com')).toBe('https://game.example.com/api');
    expect(apiBase('https://game.example.com/')).toBe('https://game.example.com/api');
    expect(apiBase('https://game.example.com/api/')).toBe('https://game.example.com/api');
  });
});
