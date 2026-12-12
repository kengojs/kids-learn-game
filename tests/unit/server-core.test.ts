import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { loadTestContent } from './helpers';
import { createServer, type Server, type IncomingMessage } from 'node:http';
import { PassThrough } from 'node:stream';
import { SqliteStore } from '../../server/store/sqlite';
import { createApp } from '../../server/app';
import { readBody } from '../../server/http';
import { restoreRevision } from '../../server/store/restore';

beforeAll(loadTestContent);

class MemoryStore extends SqliteStore { constructor() { super(':memory:'); } }
let store: MemoryStore;
let server: Server;
let base: string;
let now: number;
const phone = '13812345678';

beforeEach(async () => {
  store = new MemoryStore();
  now = 1_800_000_000_000;
  server = createServer(createApp({ store, clock: () => now, rng: () => 0.123456, sms: { send: async () => {} }, config: { devSmsCode: true, trialDays: 7, minClientVersion: 7 } }));
  await new Promise<void>(resolve => server.listen(0, '::1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('server address unavailable');
  base = `http://[::1]:${address.port}`;
});
afterEach(async () => {
  await new Promise<void>(resolve => server.close(() => resolve()));
  store.close?.();
});
const request = (path: string, init: RequestInit = {}) => fetch(base + path, init);
const post = (path: string, body: unknown, headers: Record<string, string> = {}) => request(path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
const headers = (token: string, version = '7') => ({ authorization: `Bearer ${token}`, 'x-client-version': version, 'content-type': 'application/json' });
async function sendCode(targetPhone = phone) { const response = await post('/api/auth/send-code', { phone: targetPhone }, { 'x-client-version': '7' }); return response.json() as Promise<{ devCode: string }> }
async function login(targetPhone = phone) { const { devCode } = await sendCode(targetPhone); const response = await post('/api/auth/login', { phone: targetPhone, code: devCode }, { 'x-client-version': '7' }); return response.json() as Promise<{ userId: string; token: string; phone: string }> }
async function putSave(token: string, data: unknown, baseRev = 0) { return request('/api/save', { method: 'PUT', headers: headers(token), body: JSON.stringify({ baseRev, data }) }); }

describe('server authentication', () => {
  it('rejects an invalid phone number', async () => { expect((await post('/api/auth/send-code', { phone: '123' }, { 'x-client-version': '7' })).status).toBe(400); });
  it('returns a six digit development code for a valid phone', async () => { expect((await sendCode()).devCode).toMatch(/^\d{6}$/); });
  it('rejects send-code when the client version is missing', async () => { expect((await post('/api/auth/send-code', { phone })).status).toBe(426); });
  it('rejects login when the client version is too old', async () => { expect((await post('/api/auth/login', { phone, code: '123456' }, { 'x-client-version': '6' })).status).toBe(426); });
  it('enforces the sixty second resend cooldown', async () => { await sendCode(); const response = await post('/api/auth/send-code', { phone }, { 'x-client-version': '7' }); expect(response.status).toBe(429); expect((await response.json() as any).retryAfterMs).toBe(60_000); });
  it('enforces the ten code daily phone limit', async () => { for (let index = 0; index < 10; index++) { await sendCode(); now += 60_000; } expect((await post('/api/auth/send-code', { phone }, { 'x-client-version': '7' })).status).toBe(429); });
  it('enforces the thirty code hourly IP limit', async () => { for (let index = 0; index < 30; index++) { await sendCode(`138${String(index).padStart(8, '0')}`); now += 60_000; } expect((await post('/api/auth/send-code', { phone: '13912345678' }, { 'x-client-version': '7' })).status).toBe(429); });
  it('rejects a wrong code', async () => { await sendCode(); expect((await post('/api/auth/login', { phone, code: '000000' }, { 'x-client-version': '7' })).status).toBe(400); });
  it('locks a code after five wrong attempts', async () => { await sendCode(); for (let attempt = 0; attempt < 4; attempt++) await post('/api/auth/login', { phone, code: '000000' }, { 'x-client-version': '7' }); const response = await post('/api/auth/login', { phone, code: '000000' }, { 'x-client-version': '7' }); expect(response.status).toBe(429); expect((await response.json() as any).error).toBe('too_many_attempts'); });
  it('rejects an expired verification code', async () => { const { devCode } = await sendCode(); now += 5 * 60_000; const response = await post('/api/auth/login', { phone, code: devCode }, { 'x-client-version': '7' }); expect((await response.json() as any).error).toBe('expired_code'); });
  it('creates an account on first successful login', async () => { const result = await login(); expect(result.userId).toBeTruthy(); expect(result.phone).toBe('138****5678'); });
  it('kicks the old token when the same phone logs in again', async () => { const first = await login(); const second = await login(); const response = await request('/api/session/ping', { headers: headers(first.token) }); expect((await response.json() as any).error).toBe('kicked'); expect(second.userId).toBe(first.userId); });
  it('invalidates a token after logout', async () => { const session = await login(); await request('/api/auth/logout', { method: 'POST', headers: headers(session.token) }); const response = await request('/api/session/ping', { headers: headers(session.token) }); expect(response.status).toBe(401); expect((await response.json() as any).error).toBe('invalid'); });
  it('expires an unused token after thirty days', async () => { const session = await login(); now += 30 * 86_400_000; const response = await request('/api/session/ping', { headers: headers(session.token) }); expect((await response.json() as any).error).toBe('expired'); });
  it('resumes a valid token', async () => { const session = await login(); const response = await request('/api/auth/resume', { method: 'POST', headers: headers(session.token) }); expect((await response.json() as any).token).toBe(session.token); });
});

describe('server password login', () => {
  const v = { 'x-client-version': '7' };
  const setPw = (token: string, password: unknown) => request('/api/auth/password', { method: 'POST', headers: headers(token), body: JSON.stringify({ password }) });
  const pwLogin = (password: string, targetPhone = phone) => post('/api/auth/password-login', { phone: targetPhone, password }, v);

  it('answers no_password for an account without one and for an unknown phone alike', async () => {
    await login();
    expect((await (await pwLogin('secret12')).json() as any).error).toBe('no_password');
    expect((await (await pwLogin('secret12', '13900000000')).json() as any).error).toBe('no_password');
  });
  it('sets a password after a code login and logs in with it, kicking the old session', async () => {
    const first = await login();
    expect(first.phone).toBe('138****5678');
    expect((await setPw(first.token, 'secret12')).status).toBe(200);
    const resumed = await (await request('/api/auth/resume', { method: 'POST', headers: headers(first.token) })).json() as any;
    expect(resumed.hasPassword).toBe(true);
    const response = await pwLogin('secret12');
    expect(response.status).toBe(200);
    const second = await response.json() as any;
    expect(second.userId).toBe(first.userId);
    expect(second.hasPassword).toBe(true);
    expect((await (await request('/api/session/ping', { headers: headers(first.token) })).json() as any).error).toBe('kicked');
  });
  it('stores a salted hash, never the password', async () => {
    const session = await login();
    await setPw(session.token, 'secret12');
    const stored = store.getPassword(session.userId)!.hash;
    expect(stored).not.toContain('secret12');
    expect(stored.startsWith('scrypt$')).toBe(true);
  });
  it('refuses a weak password and needs a session to set one', async () => {
    const session = await login();
    const weak = await setPw(session.token, '12345');
    expect(weak.status).toBe(422);
    expect((await weak.json() as any).error).toBe('weak_password');
    expect((await setPw(session.token, 12345678)).status).toBe(422);
    expect((await request('/api/auth/password', { method: 'POST', headers: { ...v, 'content-type': 'application/json' }, body: JSON.stringify({ password: 'secret12' }) })).status).toBe(401);
  });
  it('locks password login for 15 minutes after five wrong tries, then opens again', async () => {
    const session = await login();
    await setPw(session.token, 'secret12');
    const first = await (await pwLogin('wrong-1')).json() as any;
    expect(first).toMatchObject({ error: 'bad_password', triesLeft: 4 });
    for (let attempt = 0; attempt < 3; attempt++) await pwLogin('wrong-1');
    const locked = await pwLogin('wrong-1');
    expect(locked.status).toBe(429);
    expect(await locked.json()).toMatchObject({ error: 'locked', retryAfterMs: 15 * 60_000 });
    expect((await (await pwLogin('secret12')).json() as any).error).toBe('locked');
    now += 15 * 60_000;
    expect((await pwLogin('secret12')).status).toBe(200);
  });
  it('a code login still works while the password is locked, and a new password clears the lock', async () => {
    const session = await login();
    await setPw(session.token, 'secret12');
    for (let attempt = 0; attempt < 5; attempt++) await pwLogin('wrong-1');
    now += 60_000;
    const fresh = await login();
    expect(fresh.token).toBeTruthy();
    await setPw(fresh.token, 'newpass12');
    expect((await pwLogin('newpass12')).status).toBe(200);
  });
});

describe('server save routes', () => {
  it('returns no-content when a user has no save', async () => { const session = await login(); expect((await request('/api/save', { headers: headers(session.token) })).status).toBe(204); });
  it('stores and returns a save', async () => { const session = await login(); const data = { version: 12, profile: { heroName: '小明' } }; expect((await putSave(session.token, data)).status).toBe(200); expect((await (await request('/api/save', { headers: headers(session.token) })).json() as any).data.profile.heroName).toBe('小明'); });
  it('returns a conflict with the current server save', async () => { const session = await login(); const data = { version: 12, profile: null }; await putSave(session.token, data); const response = await putSave(session.token, { version: 12, profile: { heroName: '��һ��' } }); expect(response.status).toBe(409); expect((await response.json() as any).server.data.profile).toBeNull(); });
  it('rejects a save larger than one mebibyte', async () => { const session = await login(); expect((await putSave(session.token, { version: 12, large: 'x'.repeat(1024 * 1024) })).status).toBe(413); });
  it('rejects a save from a newer version', async () => { const session = await login(); expect((await putSave(session.token, { version: 1199 })).status).toBe(422); });
  it('rejects a save older than version six without writing it', async () => { const session = await login(); const response = await putSave(session.token, { version: 5, profile: { heroName: '保留进度' } }); expect(response.status).toBe(422); expect((await response.json() as any).error).toBe('bad_save'); expect(store.getSave(session.userId)).toBeUndefined(); });
  it('restores a selected revision as a new write', async () => { const session = await login(); const old = { version: 12, rev: 1, updatedAt: now, data: { version: 12 } }; store.putSave(session.userId, old); store.addSaveHistory(session.userId, old, now); const restored = restoreRevision(store, session.userId, 1, now); expect(restored.rev).toBe(2); expect(store.getSave(session.userId)?.rev).toBe(2); });
  it('reads a Chinese hero name when UTF-8 bytes arrive in separate chunks', async () => {
    const session = await login();
    const source = JSON.stringify({ baseRev: 0, data: { version: 12, profile: { heroName: '小勇者' } } });
    const req = new PassThrough() as PassThrough & IncomingMessage;
    const result = readBody(req, 10_000);
    for (const byte of Buffer.from(source, 'utf8')) req.write(Buffer.from([byte]));
    req.end();
    const parsed = await result;
    expect((await putSave(session.token, parsed.data)).status).toBe(200);
    const saved = await request('/api/save', { headers: headers(session.token) });
    expect((await saved.json() as any).data.profile.heroName).toBe('小勇者');
  });
});
