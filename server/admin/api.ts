/* /api/admin/* (stage B; design §5.2): sign-in and the read-only pages. Handled before the client-version check and the
   player sign-in (app.ts); answers only from allowed addresses (anything else gets a plain 404); its own CORS list.
   Sensitive reads (a user's page, a full phone number, feedback text) and every sign-in are written to the audit log. */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { checkPassword, hashPassword } from '../routes/auth';
import { clientIp, fail, json, readBody } from '../http';
import type { Store } from '../store/types';
import type { Telemetry } from '../analytics/telemetry';
import type { AdminRow } from './db';
import { ADMIN_AUTH, DEFAULT_ADMIN_NETS, adminPasswordProblem, ipAllowed, newAdminToken, tokenHash } from './auth';
import * as Q from './queries';

export interface AdminConfig {
  /** ADMIN_ALLOW_NETS: CIDRs the admin API answers from (default: this machine, private LANs, Tailscale) */
  allowNets?: string[];
  /** ADMIN_CORS_ORIGINS: web origins of the admin front end when it is served from another origin */
  corsOrigins?: string[];
  trustProxy?: boolean;
}
export interface AdminDeps {
  store: Store; clock: () => number; telemetry: Telemetry; config: AdminConfig;
  onlineIds: () => string[];
}
interface Ctx { admin: AdminRow; token: string; ip: string; now: number }

const LIMIT_MAX = 200;
const num = (q: URLSearchParams, k: string, d: number, max = Number.MAX_SAFE_INTEGER) => { const s = q.get(k); if (s === null || s === '') return d; const n = Number(s); return Number.isFinite(n) && n >= 0 ? Math.min(Math.floor(n), max) : d; };
const optNum = (q: URLSearchParams, k: string) => { const s = q.get(k); if (s === null || s === '') return undefined; const n = Number(s); return Number.isFinite(n) ? n : undefined; };
const adminView = (a: AdminRow) => ({ id: a.id, username: a.username, role: a.role, lastLoginAt: a.lastLoginAt });

function cors(req: IncomingMessage, res: ServerResponse, origins: readonly string[]): boolean {
  const origin = String(req.headers.origin ?? ''), allowed = !!origin && origins.includes(origin);
  if (allowed) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Max-Age', '600');
  }
  if (req.method !== 'OPTIONS') return false;
  res.statusCode = allowed ? 204 : 403;
  res.end();
  return true;
}

/** Handle one /api/admin request; false when the path is not the admin API. */
export async function handleAdmin(req: IncomingMessage, res: ServerResponse, url: URL, deps: AdminDeps): Promise<boolean> {
  const path = url.pathname;
  if (path !== '/api/admin' && !path.startsWith('/api/admin/')) return false;
  const ip = clientIp(req, deps.config.trustProxy);
  // not on the LAN / Tailscale: the admin API does not exist (reply-01 §4)
  if (!ipAllowed(ip, deps.config.allowNets?.length ? deps.config.allowNets : DEFAULT_ADMIN_NETS)) { fail(res, 404, 'not_found'); return true; }
  if (cors(req, res, deps.config.corsOrigins ?? [])) return true;
  const sub = path.slice('/api/admin'.length) || '/', now = deps.clock(), adm = deps.store.admin();

  if (req.method === 'POST' && sub === '/auth/login') { await login(req, res, deps, ip, now); return true; }

  // every other route needs an admin session
  const token = String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
  const sess = token ? adm.session(tokenHash(token)) : undefined;
  const admin = sess && sess.expiresAt > now ? adm.adminById(sess.adminId) : undefined;
  if (!admin || admin.disabled) { fail(res, 401, 'unauthorized'); return true; }
  adm.touchSession(tokenHash(token), now);
  const ctx: Ctx = { admin, token, ip, now };
  const audit = (action: string, targetType: string | null, targetId: string | null, summary: Record<string, unknown> = {}) =>
    adm.audit({ adminId: admin.id, action, targetType, targetId, summary, at: now, ip });
  const qd: Q.QueryDeps = { store: deps.store, clock: deps.clock, onlineNow: () => deps.onlineIds().length };
  const q = url.searchParams;
  const range = () => Q.dayRange(q, now);
  const live = () => deps.telemetry.refreshToday();

  if (req.method === 'POST' && sub === '/auth/logout') { adm.deleteSession(tokenHash(token)); audit('logout', null, null); json(res, 200, { ok: true }); return true; }
  if (req.method === 'GET' && sub === '/me') { json(res, 200, { admin: adminView(admin), sessionHours: ADMIN_AUTH.sessionHours, feedbackNew: adm.feedbackCounts().new ?? 0 }); return true; }
  if (req.method === 'POST' && sub === '/auth/password') { await changePassword(req, res, deps, ctx, audit); return true; }

  if (req.method !== 'GET') { fail(res, 404, 'not_found'); return true; }
  // ---- read-only pages ----
  if (sub === '/overview') { live(); json(res, 200, Q.overview(qd)); return true; }
  if (sub === '/metrics/online') {
    const from = optNum(q, 'from') ?? now - 86_400_000, to = optNum(q, 'to') ?? now + 1;
    json(res, 200, { now: deps.onlineIds().length, samples: deps.store.analytics().onlineSamples(from, Math.min(to, from + 31 * 86_400_000)) }); return true;
  }
  if (sub === '/metrics/series') {
    live();
    const metrics = (q.get('metrics') ?? 'users.dau').split(',').filter(m => /^[a-z0-9_.]+$/i.test(m)).slice(0, 8);
    const [from, to] = range(); json(res, 200, { from, to, rows: Q.series(deps.store, metrics, from, to) }); return true;
  }
  if (sub === '/metrics/daily') {
    live();
    const prefix = q.get('prefix') ?? '';
    if (!/^[a-z0-9_.]{2,40}$/i.test(prefix)) { fail(res, 422, 'bad_prefix'); return true; }
    const [from, to] = range(); json(res, 200, { from, to, rows: Q.dailyCells(qd, prefix, from, to) }); return true;
  }
  if (sub === '/metrics/retention') { live(); const [from, to] = range(); json(res, 200, { from, to, rows: Q.retention(qd, from, to) }); return true; }
  if (sub === '/metrics/battles') { live(); const [from, to] = range(); json(res, 200, Q.battles(qd, from, to)); return true; }
  if (sub === '/metrics/learning') { live(); const [from, to] = range(); json(res, 200, { from, to, rows: Q.learning(qd, from, to) }); return true; }
  if (sub === '/metrics/progress') { json(res, 200, Q.progress(qd)); return true; }
  if (sub === '/metrics/funnel') { const [from, to] = range(); json(res, 200, Q.funnel(qd, from, to)); return true; }
  if (sub === '/metrics/errors') {
    const from = optNum(q, 'from') ?? now - 7 * 86_400_000, to = optNum(q, 'to') ?? now + 1;
    json(res, 200, { from, to, rows: Q.errors(qd, from, to) }); return true;
  }
  const errM = /^\/errors\/([0-9a-f]{16})$/.exec(sub);
  if (errM) { json(res, 200, { fingerprint: errM[1], samples: adm.errorSamples(errM[1], 20) }); return true; }

  if (sub === '/users') {
    const query = (q.get('query') ?? '').slice(0, 64);
    if (query) audit('user.search', null, null, { query: /^1\d{10}$/.test(query) ? `${query.slice(0, 3)}****${query.slice(-4)}` : query });
    json(res, 200, Q.searchUsers(qd, query, num(q, 'limit', 50, LIMIT_MAX), num(q, 'offset', 0))); return true;
  }
  const userM = /^\/users\/(u_[0-9a-f]{6,64})$/.exec(sub);
  if (userM) {
    // the full number only for the admin role, and always audited (design §4.7, reply-01 §4)
    const reveal = q.get('reveal') === '1' && admin.role === 'admin';
    const d = Q.userDetail(qd, userM[1], reveal, id => deps.onlineIds().includes(id));
    if (!d) { fail(res, 404, 'not_found'); return true; }
    audit(reveal ? 'user.phone.reveal' : 'user.view', 'user', userM[1]);
    json(res, 200, d); return true;
  }

  // 反馈 (GDD §12.3.4): what players sent from the game's 意见反馈 window — read-only here (status changes: stage C)
  const fbFilter = () => ({ status: q.get('status') || undefined, kind: q.get('kind') || undefined, userId: q.get('userId') || undefined,
    text: (q.get('text') ?? '').trim().slice(0, 50) || undefined, from: optNum(q, 'from'), to: optNum(q, 'to') });
  if (sub === '/feedback') {
    json(res, 200, { counts: adm.feedbackCounts(), kinds: adm.feedbackKinds(), ...adm.feedbackList({ ...fbFilter(), limit: num(q, 'limit', 50, LIMIT_MAX), offset: num(q, 'offset', 0) }) });
    return true;
  }
  const fbM = /^\/feedback\/([\w-]{6,64})$/.exec(sub);
  if (fbM) {
    const f = adm.feedbackById(fbM[1]);
    if (!f) { fail(res, 404, 'not_found'); return true; }
    const images = deps.store.feedbackImages(f.id).map(im => ({ type: im.type, width: im.width, height: im.height, dataUrl: `data:image/${im.type};base64,${im.bytes.toString('base64')}` }));
    audit('feedback.view', 'feedback', f.id);
    json(res, 200, { ...f, imageList: images, ...adm.feedbackNeighbours(f.id, fbFilter()), fromUser: adm.feedbackList({ userId: f.userId, limit: 1, offset: 0 }).total });
    return true;
  }
  if (sub === '/audit') {
    json(res, 200, adm.auditList({ adminId: q.get('adminId') || undefined, action: q.get('action') || undefined, from: optNum(q, 'from'), to: optNum(q, 'to'), limit: num(q, 'limit', 50, LIMIT_MAX), offset: num(q, 'offset', 0) }));
    return true;
  }
  if (sub === '/admins') { json(res, 200, { rows: adm.listAdmins().map(a => ({ ...adminView(a), disabled: a.disabled, createdAt: a.createdAt })) }); return true; }
  fail(res, 404, 'not_found');
  return true;
}

async function login(req: IncomingMessage, res: ServerResponse, deps: AdminDeps, ip: string, now: number) {
  const adm = deps.store.admin(), body = await readBody(req, 4096);
  const username = typeof body.username === 'string' ? body.username.trim().slice(0, 64) : '', password = typeof body.password === 'string' ? body.password : '';
  const since = now - ADMIN_AUTH.failWindowMs;
  // counted by name and by address (reply-01 §5); a locked name or address gets the same answer whatever the password
  if (adm.loginFails('user', username.toLowerCase(), since) >= ADMIN_AUTH.userFails || adm.loginFails('ip', ip, since) >= ADMIN_AUTH.ipFails) {
    fail(res, 429, 'locked', 'too many tries', { retryAfterMs: ADMIN_AUTH.failWindowMs }); return;
  }
  const admin = username ? adm.adminByName(username) : undefined;
  const ok = !!admin && !admin.disabled && await checkPassword(password, admin.passwordHash);
  if (!ok) {
    adm.addLoginFail('user', username.toLowerCase(), now);
    adm.addLoginFail('ip', ip, now);
    if (admin) adm.audit({ adminId: admin.id, action: 'login.fail', summary: {}, at: now, ip });
    fail(res, 401, 'bad_login'); return;
  }
  adm.clearLoginFails('user', username.toLowerCase());
  const token = newAdminToken();
  adm.putSession(tokenHash(token), admin!.id, now, now + ADMIN_AUTH.sessionHours * 3_600_000);
  adm.touchLogin(admin!.id, now);
  adm.audit({ adminId: admin!.id, action: 'login', summary: {}, at: now, ip });
  json(res, 200, { token, admin: adminView(admin!), expiresAt: now + ADMIN_AUTH.sessionHours * 3_600_000 });
}

async function changePassword(req: IncomingMessage, res: ServerResponse, deps: AdminDeps, ctx: Ctx, audit: (a: string, t: string | null, id: string | null, s?: Record<string, unknown>) => void) {
  const body = await readBody(req, 4096), adm = deps.store.admin();
  if (!(await checkPassword(String(body.old ?? ''), ctx.admin.passwordHash))) { fail(res, 403, 'bad_password'); return; }
  const problem = adminPasswordProblem(body.new);
  if (problem) { fail(res, 422, problem, problem, { min: ADMIN_AUTH.minPassword }); return; }
  adm.setAdminPassword(ctx.admin.id, await hashPassword(body.new));
  // other sessions of this admin end; this one stays
  adm.deleteSessionsOf(ctx.admin.id, tokenHash(ctx.token));
  audit('password.change', 'admin', ctx.admin.id);
  json(res, 200, { ok: true });
}
