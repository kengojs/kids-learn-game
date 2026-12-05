import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { SAVE_VERSION } from '../../src/core/progress/save';
import type { SmsSender } from '../sms/types';
import type { Store, User } from '../store/types';
import { passwordProblem, PASSWORD_LOCK_MS, PASSWORD_MAX_FAILS } from '../../src/core/api/password';
import { clientIp, fail, json, readBody } from '../http';

const DAY = 86_400_000;
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const maskPhone = (phone: string) => `${phone.slice(0, 3)}****${phone.slice(-4)}`;
const scrypt = promisify(scryptCb) as (pw: string, salt: string, len: number) => Promise<Buffer>;

/** a password's stored form: `scrypt$<16-byte salt hex>$<64-byte key hex>` (never the password itself) */
export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  return `scrypt$${salt}$${(await scrypt(pw.normalize('NFC'), salt, 64)).toString('hex')}`;
}
/** does `pw` match a stored hash from hashPassword (constant-time compare) */
export async function checkPassword(pw: string, stored: string): Promise<boolean> {
  const [kind, salt, key] = stored.split('$');
  if (kind !== 'scrypt' || !salt || !key) return false;
  const want = Buffer.from(key, 'hex'), got = await scrypt(pw.normalize('NFC'), salt, want.length);
  return got.length === want.length && timingSafeEqual(got, want);
}

export interface AuthConfig { tokenDays?: number; devSmsCode?: boolean; minClientVersion?: number; trialDays?: number; trustProxy?: boolean }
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
    const ip = clientIp(req, config.trustProxy);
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
    json(res, 200, startSession(user, time, deps));
    return true;
  }
  // phone + password (optional; set on the hero page after a code login). Unknown phone and no password both answer
  // no_password, so the reply never says whether a number has an account; 5 wrong in a row lock it for 15 minutes
  if (req.method === 'POST' && path === '/api/auth/password-login') {
    const body = await readBody(req, deps.bodyMax);
    const phone = String(body.phone ?? '');
    const password = String(body.password ?? '');
    if (!/^1[3-9]\d{9}$/.test(phone)) { fail(res, 400, 'bad_phone'); return true; }
    const time = clock();
    const user = store.userByPhone(phone);
    const record = user && store.getPassword(user.id);
    if (!user || !record) { fail(res, 400, 'no_password'); return true; }
    if (record.lockedUntil > time) { fail(res, 429, 'locked', 'locked', { retryAfterMs: record.lockedUntil - time }); return true; }
    if (!password || !(await checkPassword(password, record.hash))) {
      const fails = record.fails + 1;
      if (fails >= PASSWORD_MAX_FAILS) {
        store.putPasswordFails(user.id, 0, time + PASSWORD_LOCK_MS);
        fail(res, 429, 'locked', 'locked', { retryAfterMs: PASSWORD_LOCK_MS });
      } else {
        store.putPasswordFails(user.id, fails, 0);
        fail(res, 400, 'bad_password', 'bad password', { triesLeft: PASSWORD_MAX_FAILS - fails });
      }
      return true;
    }
    store.putPasswordFails(user.id, 0, 0);
    json(res, 200, startSession(user, time, deps));
    return true;
  }
  return false;
}

/** a new session for a logged-in user (either way of logging in): the old session is kicked, the trial starts the
    first time, and the reply is the client's Session */
function startSession(user: User, time: number, deps: AuthDeps) {
  const { store, config } = deps;
  const token = randomBytes(32).toString('hex');
  store.replaceSession(user.id, hash(token), time + (config.tokenDays ?? 30) * DAY, time);
  deps.onSessionReplace?.(user.id);
  store.initSubscription(user.id, { status: 'trial', trialEndsAt: time + (config.trialDays ?? 7) * DAY, expiresAt: null, plan: null });
  return { userId: user.id, token, phone: maskPhone(user.phone), hasPassword: !!store.getPassword(user.id) };
}

/** set or change the logged-in account's password (POST /api/auth/password {password}). No old password is asked:
    the session already proves the phone, and a forgotten password is replaced this way after a code login. */
export async function handlePassword(req: IncomingMessage, res: ServerResponse, path: string, user: AuthenticatedUser, deps: { store: Store; bodyMax: number }): Promise<boolean> {
  if (req.method !== 'POST' || path !== '/api/auth/password') return false;
  const body = await readBody(req, deps.bodyMax);
  const password = typeof body.password === 'string' ? body.password : '';
  const problem = passwordProblem(password);
  if (problem) { fail(res, 422, 'weak_password', problem); return true; }
  deps.store.setPassword(user.userId, await hashPassword(password));
  json(res, 200, { ok: true });
  return true;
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
export function handleSession(req: IncomingMessage, res: ServerResponse, path: string, user: AuthenticatedUser, store?: Store): boolean {
  if (req.method === 'POST' && path === '/api/auth/resume') {
    json(res, 200, { userId: user.userId, token: user.token, phone: maskPhone(user.phone), hasPassword: !!store?.getPassword(user.userId) }); return true;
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
