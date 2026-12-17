/* Admin console tables and read-only queries (stage B; design §5.1–5.2, review reply-01 §3–§4): the admins, their
   sessions (token hashes only), the audit log and failed-login counts, plus the reads the admin pages need over the
   game's own tables. Every write the admin makes to player data goes through the game's rules (stage C), not here. */
import type { DatabaseSync } from 'node:sqlite';

export type AdminRole = 'admin' | 'viewer';
export interface AdminRow { id: string; username: string; passwordHash: string; role: AdminRole; disabled: boolean; createdAt: number; lastLoginAt: number | null }
export interface AuditRow { id: number; adminId: string; username: string | null; action: string; targetType: string | null; targetId: string | null; summary: Record<string, unknown>; at: number; ip: string | null }
export interface FeedbackAdminRow { id: string; userId: string; kind: string; text: string; context: Record<string, unknown>; images: number; at: number; status: string;
  /** the sender's hero now (from their save), when they have one */
  heroName: string | null; level: number | null }
/** the feedback list's filters: status, bug / idea, one player, words in the text, a time window */
export interface FeedbackFilter { status?: string; kind?: string; userId?: string; text?: string; from?: number; to?: number }

const DDL = `
CREATE TABLE IF NOT EXISTS admins(id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin', disabled INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, last_login_at INTEGER);
CREATE TABLE IF NOT EXISTS admin_sessions(token_hash TEXT PRIMARY KEY, admin_id TEXT NOT NULL, created_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL, expires_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS admin_sessions_admin ON admin_sessions(admin_id);
CREATE TABLE IF NOT EXISTS admin_audit(id INTEGER PRIMARY KEY AUTOINCREMENT, admin_id TEXT NOT NULL, action TEXT NOT NULL,
  target_type TEXT, target_id TEXT, summary TEXT NOT NULL, at INTEGER NOT NULL, ip TEXT);
CREATE INDEX IF NOT EXISTS admin_audit_at ON admin_audit(at);
CREATE TABLE IF NOT EXISTS admin_login_fails(kind TEXT NOT NULL, who TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS admin_login_fails_who ON admin_login_fails(kind, who, at);
`;
const parse = (s: unknown) => { try { return s ? JSON.parse(String(s)) : {}; } catch { return {}; } };
const toAdmin = (r: any): AdminRow => ({ id: r.id, username: r.username, passwordHash: r.password_hash, role: r.role, disabled: !!r.disabled, createdAt: r.created_at, lastLoginAt: r.last_login_at });

/** The admin tables and admin reads over the game's database handle (SqliteStore.admin()). */
export class AdminDb {
  constructor(private db: DatabaseSync) { db.exec(DDL); }

  /* ---- admins ---- */
  createAdmin(a: { id: string; username: string; passwordHash: string; role: AdminRole; createdAt: number }): void {
    this.db.prepare('INSERT INTO admins(id,username,password_hash,role,created_at) VALUES(?,?,?,?,?)').run(a.id, a.username, a.passwordHash, a.role, a.createdAt);
  }
  adminByName(username: string): AdminRow | undefined { const r = this.db.prepare('SELECT * FROM admins WHERE username=?').get(username); return r ? toAdmin(r) : undefined; }
  adminById(id: string): AdminRow | undefined { const r = this.db.prepare('SELECT * FROM admins WHERE id=?').get(id); return r ? toAdmin(r) : undefined; }
  listAdmins(): AdminRow[] { return (this.db.prepare('SELECT * FROM admins ORDER BY created_at').all() as any[]).map(toAdmin); }
  setAdminPassword(id: string, hash: string): void { this.db.prepare('UPDATE admins SET password_hash=? WHERE id=?').run(hash, id); }
  setAdminDisabled(id: string, disabled: boolean): void { this.db.prepare('UPDATE admins SET disabled=? WHERE id=?').run(disabled ? 1 : 0, id); }
  setAdminRole(id: string, role: AdminRole): void { this.db.prepare('UPDATE admins SET role=? WHERE id=?').run(role, id); }
  touchLogin(id: string, at: number): void { this.db.prepare('UPDATE admins SET last_login_at=? WHERE id=?').run(at, id); }

  /* ---- sessions ---- */
  putSession(tokenHash: string, adminId: string, now: number, expiresAt: number): void {
    this.db.prepare('DELETE FROM admin_sessions WHERE expires_at<=?').run(now);
    this.db.prepare('INSERT INTO admin_sessions VALUES(?,?,?,?,?)').run(tokenHash, adminId, now, now, expiresAt);
  }
  session(tokenHash: string): { adminId: string; expiresAt: number; lastSeen: number } | undefined {
    const r = this.db.prepare('SELECT * FROM admin_sessions WHERE token_hash=?').get(tokenHash) as any;
    return r && { adminId: r.admin_id, expiresAt: r.expires_at, lastSeen: r.last_seen };
  }
  touchSession(tokenHash: string, now: number): void { this.db.prepare('UPDATE admin_sessions SET last_seen=? WHERE token_hash=?').run(now, tokenHash); }
  deleteSession(tokenHash: string): void { this.db.prepare('DELETE FROM admin_sessions WHERE token_hash=?').run(tokenHash); }
  deleteSessionsOf(adminId: string, except?: string): void {
    this.db.prepare('DELETE FROM admin_sessions WHERE admin_id=? AND token_hash<>?').run(adminId, except ?? '');
  }

  /* ---- failed logins (by user name and by address) ---- */
  addLoginFail(kind: 'user' | 'ip', who: string, at: number): void {
    this.db.prepare('DELETE FROM admin_login_fails WHERE at<?').run(at - 86_400_000);
    this.db.prepare('INSERT INTO admin_login_fails VALUES(?,?,?)').run(kind, who, at);
  }
  loginFails(kind: 'user' | 'ip', who: string, since: number): number {
    return Number((this.db.prepare('SELECT count(*) n FROM admin_login_fails WHERE kind=? AND who=? AND at>=?').get(kind, who, since) as any).n);
  }
  clearLoginFails(kind: 'user' | 'ip', who: string): void { this.db.prepare('DELETE FROM admin_login_fails WHERE kind=? AND who=?').run(kind, who); }

  /* ---- audit ---- */
  audit(e: { adminId: string; action: string; targetType?: string | null; targetId?: string | null; summary?: Record<string, unknown>; at: number; ip?: string | null }): void {
    this.db.prepare('INSERT INTO admin_audit(admin_id,action,target_type,target_id,summary,at,ip) VALUES(?,?,?,?,?,?,?)')
      .run(e.adminId, e.action, e.targetType ?? null, e.targetId ?? null, JSON.stringify(e.summary ?? {}), e.at, e.ip ?? null);
  }
  auditList(f: { adminId?: string; action?: string; from?: number; to?: number; limit: number; offset: number }): { rows: AuditRow[]; total: number } {
    const where: string[] = [], p: (string | number)[] = [];
    if (f.adminId) { where.push('a.admin_id=?'); p.push(f.adminId); }
    if (f.action) { where.push('a.action=?'); p.push(f.action); }
    if (f.from != null) { where.push('a.at>=?'); p.push(f.from); }
    if (f.to != null) { where.push('a.at<?'); p.push(f.to); }
    const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = Number((this.db.prepare(`SELECT count(*) n FROM admin_audit a ${w}`).get(...p) as any).n);
    const rows = (this.db.prepare(`SELECT a.*, m.username FROM admin_audit a LEFT JOIN admins m ON m.id=a.admin_id ${w} ORDER BY a.id DESC LIMIT ? OFFSET ?`).all(...p, f.limit, f.offset) as any[])
      .map(r => ({ id: r.id, adminId: r.admin_id, username: r.username, action: r.action, targetType: r.target_type, targetId: r.target_id, summary: parse(r.summary), at: r.at, ip: r.ip }));
    return { rows, total };
  }

  /* ---- reads over the game's tables ---- */
  userById(id: string): { id: string; phone: string; createdAt: number } | undefined {
    const r = this.db.prepare('SELECT id, phone, created_at FROM users WHERE id=?').get(id) as any;
    return r && { id: r.id, phone: r.phone, createdAt: r.created_at };
  }
  /** users whose save has this hero name or player id (exact) */
  userIdsBySave(value: string): string[] {
    return (this.db.prepare(`SELECT user_id FROM saves WHERE json_extract(data,'$.profile.heroName')=? OR json_extract(data,'$.profile.playerId')=? LIMIT 50`).all(value, value) as any[]).map(r => String(r.user_id));
  }
  /** newest sign-ups first (the user list without a search) */
  recentUsers(limit: number, offset: number): { rows: { id: string; phone: string; createdAt: number }[]; total: number } {
    const total = Number((this.db.prepare('SELECT count(*) n FROM users').get() as any).n);
    const rows = (this.db.prepare('SELECT id, phone, created_at FROM users ORDER BY created_at DESC LIMIT ? OFFSET ?').all(limit, offset) as any[]).map(r => ({ id: r.id, phone: r.phone, createdAt: r.created_at }));
    return { rows, total };
  }
  userCount(): number { return Number((this.db.prepare('SELECT count(*) n FROM users').get() as any).n); }
  /** every save's (user, data) for the progress scan; beta scale, cached by the caller */
  allSaves(): { userId: string; createdAt: number; rev: number; updatedAt: number; data: string }[] {
    return (this.db.prepare('SELECT s.user_id, u.created_at, s.rev, s.updated_at, s.data FROM saves s JOIN users u ON u.id=s.user_id').all() as any[])
      .map(r => ({ userId: r.user_id, createdAt: r.created_at, rev: r.rev, updatedAt: r.updated_at, data: r.data }));
  }
  /** a user's save history without the save bodies */
  historyHeads(userId: string): { rev: number; version: number; updatedAt: number; savedAt: number; bytes: number }[] {
    return (this.db.prepare('SELECT rev, version, updated_at, saved_at, length(data) bytes FROM save_history WHERE user_id=? ORDER BY rev DESC').all(userId) as any[])
      .map(r => ({ rev: r.rev, version: r.version, updatedAt: r.updated_at, savedAt: r.saved_at, bytes: r.bytes }));
  }
  lastActive(userId: string): { day: number; lastAt: number; requests: number; actions: number }[] {
    return (this.db.prepare('SELECT day, last_at, requests, actions FROM user_daily WHERE user_id=? ORDER BY day DESC LIMIT 14').all(userId) as any[])
      .map(r => ({ day: r.day, lastAt: r.last_at, requests: r.requests, actions: r.actions }));
  }
  userAttempts(userId: string, limit: number): any[] {
    return (this.db.prepare('SELECT kind, ref_id, floor, tier, rec_level, hero_level, status, reject_code, started_at, duration_ms, answers FROM battle_attempts WHERE user_id=? ORDER BY id DESC LIMIT ?').all(userId, limit) as any[]);
  }

  private feedbackWhere(f: FeedbackFilter): [string, (string | number)[]] {
    const where: string[] = [], p: (string | number)[] = [];
    if (f.status) { where.push('f.status=?'); p.push(f.status); }
    if (f.kind) { where.push('f.kind=?'); p.push(f.kind); }
    if (f.userId) { where.push('f.user_id=?'); p.push(f.userId); }
    // words in the text; % _ and \ are taken literally
    if (f.text) { where.push("f.text LIKE ? ESCAPE '\\'"); p.push(`%${f.text.replace(/[\\%_]/g, c => '\\' + c)}%`); }
    if (f.from != null) { where.push('f.at>=?'); p.push(f.from); }
    if (f.to != null) { where.push('f.at<?'); p.push(f.to); }
    return [where.length ? `WHERE ${where.join(' AND ')}` : '', p];
  }
  private static FEEDBACK_COLS = `f.*, json_extract(s.data,'$.profile.heroName') hero_name, json_extract(s.data,'$.adventure.level') hero_level
    FROM feedback f LEFT JOIN saves s ON s.user_id=f.user_id`;
  feedbackList(f: FeedbackFilter & { limit: number; offset: number }): { rows: FeedbackAdminRow[]; total: number } {
    const [w, p] = this.feedbackWhere(f);
    const total = Number((this.db.prepare(`SELECT count(*) n FROM feedback f ${w}`).get(...p) as any).n);
    const rows = (this.db.prepare(`SELECT ${AdminDb.FEEDBACK_COLS} ${w} ORDER BY f.at DESC, f.id DESC LIMIT ? OFFSET ?`).all(...p, f.limit, f.offset) as any[]).map(toFeedback);
    return { rows, total };
  }
  feedbackById(id: string): FeedbackAdminRow | undefined { const r = this.db.prepare(`SELECT ${AdminDb.FEEDBACK_COLS} WHERE f.id=?`).get(id); return r ? toFeedback(r) : undefined; }
  /** the newer and older neighbours of one feedback in the same filtered list (for 上一条 / 下一条) */
  feedbackNeighbours(id: string, f: FeedbackFilter): { newer: string | null; older: string | null } {
    const me = this.db.prepare('SELECT at FROM feedback WHERE id=?').get(id) as any;
    if (!me) return { newer: null, older: null };
    const [w, p] = this.feedbackWhere(f), and = w ? `${w} AND` : 'WHERE';
    const newer = this.db.prepare(`SELECT f.id FROM feedback f ${and} (f.at>? OR (f.at=? AND f.id>?)) ORDER BY f.at ASC, f.id ASC LIMIT 1`).get(...p, me.at, me.at, id) as any;
    const older = this.db.prepare(`SELECT f.id FROM feedback f ${and} (f.at<? OR (f.at=? AND f.id<?)) ORDER BY f.at DESC, f.id DESC LIMIT 1`).get(...p, me.at, me.at, id) as any;
    return { newer: newer?.id ?? null, older: older?.id ?? null };
  }
  feedbackKinds(): Record<string, number> {
    return Object.fromEntries((this.db.prepare('SELECT kind, count(*) n FROM feedback GROUP BY kind').all() as any[]).map(r => [r.kind, r.n]));
  }
  feedbackCounts(): Record<string, number> {
    return Object.fromEntries((this.db.prepare('SELECT status, count(*) n FROM feedback GROUP BY status').all() as any[]).map(r => [r.status, r.n]));
  }
  /** the newest samples of one error fingerprint */
  errorSamples(fp: string, limit: number): any[] {
    return this.db.prepare('SELECT source, user_id, message, stack, context, client_version, platform, at FROM error_events WHERE fingerprint=? ORDER BY id DESC LIMIT ?').all(fp, limit) as any[];
  }
  /** first and newest message of each fingerprint seen in [from, to) */
  errorHeads(from: number, to: number): { fingerprint: string; source: string; message: string; context: string | null; first: number; last: number; n: number; users: number }[] {
    return (this.db.prepare(`SELECT fingerprint, source, max(message) message, max(context) context, min(at) first, max(at) last, count(*) n, count(DISTINCT user_id) users
      FROM error_events WHERE at>=? AND at<? GROUP BY fingerprint, source ORDER BY n DESC LIMIT 200`).all(from, to) as any[]);
  }
  attemptCounts(from: number, to: number): Record<string, number> {
    return Object.fromEntries((this.db.prepare('SELECT status, count(*) n FROM battle_attempts WHERE started_at>=? AND started_at<? GROUP BY status').all(from, to) as any[]).map(r => [r.status, r.n]));
  }
}

function toFeedback(r: any): FeedbackAdminRow {
  return { id: r.id, userId: r.user_id, kind: r.kind, text: r.text, context: parse(r.context), images: r.images, at: r.at, status: r.status,
    heroName: r.hero_name ?? null, level: r.hero_level ?? null };
}
