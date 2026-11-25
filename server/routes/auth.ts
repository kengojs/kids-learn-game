import { createHash, randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { SAVE_VERSION } from '../../src/core/progress/save';
import type { SmsSender } from '../sms/types';
import type { Store } from '../store/types';
import { fail, json, readBody } from '../http';

const DAY = 86_400_000;
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const maskPhone = (phone: string) => `${phone.slice(0, 3)}****${phone.slice(-4)}`;

export interface AuthConfig { tokenDays?: number; devSmsCode?: boolean; minClientVersion?: number; trialDays?: number }
export interface AuthDeps {
  store: Store; clock: () => number; rng: () => number; sms: SmsSender; config: AuthConfig; bodyMax: number;
  /** fired when a new login replaces this account's session (kick the old push stream) */
  onSessionReplace?: (userId: string) => void;
}
export interface AuthenticatedUser { userId: string; phone: string; token: string; time: number }

/** Handle code delivery and login, which are gated by client version but do not require a session. */
export async function handlePublicAuth(req: IncomingMessage, res: ServerResponse, path: string, deps: AuthDeps): Promise<boolean> {
  const { store, clock, rng, sms, config } = deps;
  if (req.method === 'POST' && path === '/api/auth/send-code') {
    const body = await readBody(req, deps.bodyMax);
    const phone = String(body.phone ?? '');
    if (!/^1[3-9]\d{9}$/.test(phone)) { fail(res, 400, 'bad_phone'); return true; }
    const time = clock();
    const lastSent = store.getCode(phone)?.sentAt ?? 0;
    if (lastSent && time - lastSent < 60_000) {
      fail(res, 429, 'rate_limited', 'rate limited', { retryAfterMs: 60_000 - (time - lastSent) }); return true;
    }
    if (store.countCodesSince(phone, time - DAY) >= 10) {
      fail(res, 429, 'rate_limited', 'rate limited', { retryAfterMs: Math.max(1, DAY - (time - (store.getCode(phone)?.sentAt ?? time))) }); return true;
    }
    const ip = req.socket.remoteAddress ?? 'unknown';
    if (store.countIpCodesSince(ip, time - 3_600_000) >= 30) { fail(res, 429, 'rate_limited', 'rate limited', { retryAfterMs: 3_600_000 }); return true; }
    const code = String(100_000 + Math.floor(rng() * 900_000));
    await sms.send(phone, code);
    store.putCode({ phone, hash: hash(code), expiresAt: time + 5 * 60_000, attempts: 0, sentAt: time });
    store.recordCodeSent(phone, time);
    store.recordIpCode(ip, time);
    json(res, 200, { retryAfterMs: 60_000, ...(config.devSmsCode ? { devCode: code } : {}) });
    return true;
  }
  if (req.method === 'POST' && path === '/api/auth/login') {
    const body = await readBody(req, deps.bodyMax);
    const phone = String(body.phone ?? '');
    const code = String(body.code ?? '');
    if (!/^1[3-9]\d{9}$/.test(phone) || !/^\d{6}$/.test(code)) { fail(res, 400, 'bad_code'); return true; }
    const record = store.getCode(phone);
    const time = clock();
    if (!record || record.expiresAt <= time) { store.deleteCode(phone); fail(res, 400, record ? 'expired_code' : 'bad_code'); return true; }
    if (record.attempts >= 5) { store.deleteCode(phone); fail(res, 429, 'too_many_attempts'); return true; }
    if (record.hash !== hash(code)) {
      record.attempts++;
      store.putCode(record);
      if (record.attempts >= 5) store.deleteCode(phone);
      fail(res, record.attempts >= 5 ? 429 : 400, record.attempts >= 5 ? 'too_many_attempts' : 'bad_code');
      return true;
    }
    store.deleteCode(phone);
    const user = store.userByPhone(phone) ?? store.createUser(phone, time);
    const token = randomBytes(32).toString('hex');
    const tokenDays = config.tokenDays ?? 30;
    store.replaceSession(user.id, hash(token), time + tokenDays * DAY, time);
    deps.onSessionReplace?.(user.id);
    const trialEndsAt = time + (config.trialDays ?? 7) * DAY;
    store.initSubscription(user.id, { status: 'trial', trialEndsAt, expiresAt: null, plan: null });
    json(res, 200, { userId: user.id, token, phone: maskPhone(phone) });
    return true;
  }
  return false;
}

/** Validate a bearer token and refresh its sliding expiration. */
export function authenticate(req: IncomingMessage, res: ServerResponse, deps: AuthDeps): AuthenticatedUser | null {
  const bearer = /^Bearer (.+)$/.exec(String(req.headers.authorization ?? ''));
  if (!bearer) { fail(res, 401, 'invalid'); return null; }
  const tokenHash = hash(bearer[1]);
  const session = deps.store.sessionByToken(tokenHash);
  const time = deps.clock();
  if (!session) { fail(res, 401, deps.store.wasKicked(tokenHash) ? 'kicked' : 'invalid'); return null; }
  const active = deps.store.getSession(session.user.id);
  if (!active || active.tokenHash !== tokenHash) { fail(res, 401, 'kicked'); return null; }
  if (active.expiresAt <= time) { fail(res, 401, 'expired'); return null; }
  deps.store.touchSession(session.user.id, time + (deps.config.tokenDays ?? 30) * DAY, time);
  return { userId: session.user.id, phone: session.user.phone, token: bearer[1], time };
}

/** Handle authenticated resume, logout, and session ping endpoints. */
export function handleSession(req: IncomingMessage, res: ServerResponse, path: string, user: AuthenticatedUser): boolean {
  if (req.method === 'POST' && path === '/api/auth/resume') {
    json(res, 200, { userId: user.userId, token: user.token, phone: maskPhone(user.phone) }); return true;
  }
  if (req.method === 'POST' && path === '/api/auth/logout') {
    // Session deletion is performed by the caller, which owns the Store dependency.
    json(res, 200, { ok: true }); return true;
  }
  if (req.method === 'GET' && path === '/api/session/ping') { json(res, 200, { serverTime: user.time }); return true; }
  return false;
}

/** Apply the minimum supported client version to an API request. */
export function checkClientVersion(req: IncomingMessage, res: ServerResponse, minVersion = SAVE_VERSION): boolean {
  const version = Number(req.headers['x-client-version']);
  if (Number.isFinite(version) && version >= minVersion) return true;
  fail(res, 426, 'client_too_old', 'client too old', { minVersion });
  return false;
}
