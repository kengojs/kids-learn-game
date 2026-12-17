import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { SAVE_VERSION } from '../../src/core/progress/save';
import type { LearnEvent, PvpMode, RankKey, SaveEnvelope, SubscriptionInfo } from '../../src/core/api/api';
import { AnalyticsDb } from '../analytics/db';
import { AdminDb } from '../admin/db';
import type { CodeRecord, FeedbackImageRow, FeedbackRow, PasswordRecord, FriendRequestRow, FriendRow, RankEntry, Store, User } from './types';

export class SqliteStore implements Store {
  private db: DatabaseSync;
  private analyticsDb: AnalyticsDb | undefined;
  private adminDb: AdminDb | undefined;
  /** the file this store opened (':memory:' in tests); the daily job reports its size */
  readonly path: string;
  constructor(path = 'server/data/server.sqlite') {
    if (path !== ':memory:') {
      const { mkdirSync } = requireFs();
      mkdirSync(path.slice(0, Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))), { recursive: true });
    }
    this.path = path;
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, phone TEXT UNIQUE NOT NULL, created_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS codes(phone TEXT PRIMARY KEY, hash TEXT NOT NULL, expires_at INTEGER NOT NULL, attempts INTEGER NOT NULL, sent_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS phone_sends(phone TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS ip_sends(ip TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions(user_id TEXT PRIMARY KEY REFERENCES users(id), token_hash TEXT UNIQUE NOT NULL, expires_at INTEGER NOT NULL, last_seen INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS kicked_tokens(token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS saves(user_id TEXT PRIMARY KEY REFERENCES users(id), version INTEGER NOT NULL, rev INTEGER NOT NULL, updated_at INTEGER NOT NULL, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS save_history(user_id TEXT NOT NULL, rev INTEGER NOT NULL, version INTEGER NOT NULL, updated_at INTEGER NOT NULL, saved_at INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY(user_id,rev));
      CREATE TABLE IF NOT EXISTS subscriptions(user_id TEXT PRIMARY KEY, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS learn_events(user_id TEXT NOT NULL, item_id TEXT NOT NULL, question_type TEXT NOT NULL, correct INTEGER NOT NULL, ms INTEGER NOT NULL, at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS learn_events_user_at ON learn_events(user_id,at);
      CREATE TABLE IF NOT EXISTS names(name_key TEXT PRIMARY KEY, player_id TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS friends(a TEXT NOT NULL, b TEXT NOT NULL, since INTEGER NOT NULL, PRIMARY KEY(a,b));
      CREATE TABLE IF NOT EXISTS friend_requests(from_id TEXT NOT NULL, to_id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(from_id,to_id));
      CREATE INDEX IF NOT EXISTS friend_requests_to ON friend_requests(to_id,at);
      CREATE INDEX IF NOT EXISTS friend_requests_from ON friend_requests(from_id,at);
      CREATE TABLE IF NOT EXISTS ranks(board TEXT NOT NULL, period_key TEXT NOT NULL, player_id TEXT NOT NULL, value INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(board,period_key,player_id));
      CREATE INDEX IF NOT EXISTS ranks_board ON ranks(board,period_key,value DESC,at ASC);
      CREATE TABLE IF NOT EXISTS passwords(user_id TEXT PRIMARY KEY REFERENCES users(id), hash TEXT NOT NULL, fails INTEGER NOT NULL, locked_until INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS feedback(id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL, context TEXT NOT NULL, images INTEGER NOT NULL, at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'new');
      CREATE INDEX IF NOT EXISTS feedback_user_at ON feedback(user_id,at);
      CREATE INDEX IF NOT EXISTS feedback_at ON feedback(at);
      CREATE TABLE IF NOT EXISTS feedback_images(feedback_id TEXT NOT NULL, n INTEGER NOT NULL, type TEXT NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY(feedback_id,n));
      CREATE TABLE IF NOT EXISTS pvp_prefs(user_id TEXT PRIMARY KEY, mode TEXT NOT NULL, auto_off INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS pvp_blocks(user_id TEXT NOT NULL, target TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(user_id,target));
      CREATE INDEX IF NOT EXISTS pvp_blocks_target ON pvp_blocks(target);
      CREATE TABLE IF NOT EXISTS pvp_reports(reporter TEXT NOT NULL, target TEXT NOT NULL, reason TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS pvp_reports_target ON pvp_reports(target);
      CREATE INDEX IF NOT EXISTS pvp_reports_reporter ON pvp_reports(reporter,at);`);
    const historyColumns=this.db.prepare('PRAGMA table_info(save_history)').all() as {name:string}[];
    if(!historyColumns.some(c=>c.name==='version'))this.db.exec(`ALTER TABLE save_history ADD COLUMN version INTEGER NOT NULL DEFAULT ${SAVE_VERSION}`);
    this.analyticsDb = new AnalyticsDb(this.db);
    this.adminDb = new AdminDb(this.db);
  }
  analytics() { return this.analyticsDb!; }
  admin() { return this.adminDb!; }
  userByPhone(phone: string) { const r = this.db.prepare('SELECT * FROM users WHERE phone=?').get(phone) as any; return r && { id: r.id, phone: r.phone, createdAt: r.created_at } as User; }
  createUser(phone: string, now: number) { const id = `u_${randomUUID().replace(/-/g,'')}`; this.db.prepare('INSERT OR IGNORE INTO users VALUES(?,?,?)').run(id, phone, now); return this.userByPhone(phone)!; }
  getPassword(userId: string) { const r=this.db.prepare('SELECT * FROM passwords WHERE user_id=?').get(userId) as any; return r&&{hash:r.hash,fails:r.fails,lockedUntil:r.locked_until} as PasswordRecord; }
  setPassword(userId: string, hash: string) { this.db.prepare('INSERT OR REPLACE INTO passwords VALUES(?,?,0,0)').run(userId, hash); }
  putPasswordFails(userId: string, fails: number, lockedUntil: number) { this.db.prepare('UPDATE passwords SET fails=?, locked_until=? WHERE user_id=?').run(fails, lockedUntil, userId); }
  putCode(c: CodeRecord) { this.db.prepare('INSERT OR REPLACE INTO codes VALUES(?,?,?,?,?)').run(c.phone,c.hash,c.expiresAt,c.attempts,c.sentAt); }
  getCode(phone: string) { const r=this.db.prepare('SELECT * FROM codes WHERE phone=?').get(phone) as any; return r&&{phone:r.phone,hash:r.hash,expiresAt:r.expires_at,attempts:r.attempts,sentAt:r.sent_at} as CodeRecord; }
  deleteCode(phone: string) { this.db.prepare('DELETE FROM codes WHERE phone=?').run(phone); }
  countCodesSince(phone: string,since:number) { return Number((this.db.prepare('SELECT count(*) n FROM phone_sends WHERE phone=? AND at>=?').get(phone,since) as any).n); }
  recordCodeSent(phone:string,at:number) { this.db.prepare('DELETE FROM phone_sends WHERE at<?').run(at-86_400_000); this.db.prepare('DELETE FROM ip_sends WHERE at<?').run(at-86_400_000); this.db.prepare('INSERT INTO phone_sends VALUES(?,?)').run(phone,at); }
  countIpCodesSince(ip:string,since:number) { return Number((this.db.prepare('SELECT count(*) n FROM ip_sends WHERE ip=? AND at>=?').get(ip,since) as any).n); }
  recordIpCode(ip:string,at:number) { this.db.prepare('DELETE FROM phone_sends WHERE at<?').run(at-86_400_000); this.db.prepare('DELETE FROM ip_sends WHERE at<?').run(at-86_400_000); this.db.prepare('INSERT INTO ip_sends VALUES(?,?)').run(ip,at); }
  getSession(userId:string) { const r=this.db.prepare('SELECT * FROM sessions WHERE user_id=?').get(userId) as any; return r&&{tokenHash:r.token_hash,expiresAt:r.expires_at,lastSeen:r.last_seen}; }
  replaceSession(userId:string,tokenHash:string,expiresAt:number,now:number) { const old=this.getSession(userId);if(old)this.db.prepare('INSERT OR REPLACE INTO kicked_tokens VALUES(?,?)').run(old.tokenHash,expiresAt);this.db.prepare('DELETE FROM kicked_tokens WHERE expires_at<=?').run(now);this.db.prepare('INSERT OR REPLACE INTO sessions VALUES(?,?,?,?)').run(userId,tokenHash,expiresAt,now); }
  sessionByToken(tokenHash:string) { const r=this.db.prepare('SELECT s.*,u.id,u.phone,u.created_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=?').get(tokenHash) as any; return r&&{user:{id:r.id,phone:r.phone,createdAt:r.created_at},expiresAt:r.expires_at,lastSeen:r.last_seen}; }
  sessionByUser(userId:string) { return this.getSession(userId); }
  wasKicked(tokenHash:string) { return !!this.db.prepare('SELECT 1 FROM kicked_tokens WHERE token_hash=?').get(tokenHash); }
  touchSession(userId:string,expiresAt:number,now:number) { this.db.prepare('UPDATE sessions SET expires_at=?,last_seen=? WHERE user_id=?').run(expiresAt,now,userId); }
  deleteSession(userId:string) { this.db.prepare('DELETE FROM sessions WHERE user_id=?').run(userId); }
  getSave(userId:string) { const r=this.db.prepare('SELECT * FROM saves WHERE user_id=?').get(userId) as any; return r&&{version:r.version,rev:r.rev,updatedAt:r.updated_at,data:JSON.parse(r.data)} as SaveEnvelope; }
  putSave(userId:string,s:SaveEnvelope) { this.db.prepare('INSERT OR REPLACE INTO saves VALUES(?,?,?,?,?)').run(userId,s.version,s.rev,s.updatedAt,JSON.stringify(s.data)); }
  addSaveHistory(userId:string,s:SaveEnvelope,now:number) {
    this.db.prepare('INSERT OR REPLACE INTO save_history(user_id,rev,version,updated_at,saved_at,data) VALUES(?,?,?,?,?,?)').run(userId,s.rev,s.version,s.updatedAt,now,JSON.stringify(s.data));
    this.db.prepare(`DELETE FROM save_history WHERE user_id=? AND rev NOT IN (
      SELECT rev FROM save_history WHERE user_id=? ORDER BY rev DESC LIMIT 50
    ) AND rev NOT IN (
      SELECT h.rev FROM save_history h WHERE h.user_id=? AND h.saved_at>=? AND h.saved_at=(
        SELECT MAX(day_entry.saved_at) FROM save_history day_entry
        WHERE day_entry.user_id=h.user_id AND day_entry.saved_at>=?
          AND date(day_entry.saved_at/1000,'unixepoch')=date(h.saved_at/1000,'unixepoch')
      )
    )`).run(userId,userId,userId,now-30*86_400_000,now-30*86_400_000);
  }
  saveHistory(userId:string) { return (this.db.prepare('SELECT version,rev,updated_at,data FROM save_history WHERE user_id=? ORDER BY rev DESC').all(userId) as any[]).map(r=>({version:r.version,rev:r.rev,updatedAt:r.updated_at,data:JSON.parse(r.data)})); }
  initSubscription(userId:string,s:SubscriptionInfo) { this.db.prepare('INSERT OR IGNORE INTO subscriptions VALUES(?,?)').run(userId,JSON.stringify(s)); }
  getSubscription(userId:string) { const r=this.db.prepare('SELECT data FROM subscriptions WHERE user_id=?').get(userId) as any; return r&&JSON.parse(r.data) as SubscriptionInfo; }
  putSubscription(userId:string,s:SubscriptionInfo) { this.db.prepare('INSERT OR REPLACE INTO subscriptions VALUES(?,?)').run(userId,JSON.stringify(s)); }
  addLearnEvents(userId:string,events:LearnEvent[],context:string|null=null) { const ins=this.db.prepare('INSERT INTO learn_events(user_id,item_id,question_type,correct,ms,at,context) VALUES(?,?,?,?,?,?,?)'); this.db.exec('BEGIN'); try { for(const e of events) ins.run(userId,e.itemId,e.questionType,e.correct?1:0,e.ms,e.at,context); this.db.prepare('DELETE FROM learn_events WHERE rowid IN (SELECT rowid FROM learn_events WHERE user_id=? ORDER BY at DESC LIMIT -1 OFFSET 5000)').run(userId); this.db.exec('COMMIT'); } catch(e) { this.db.exec('ROLLBACK'); throw e; } }
  learnEvents(userId:string,since:number) { return (this.db.prepare('SELECT item_id,question_type,correct,ms,at FROM learn_events WHERE user_id=? AND at>=? ORDER BY at').all(userId,since) as any[]).map(r=>({itemId:r.item_id,questionType:r.question_type,correct:!!r.correct,ms:r.ms,at:r.at})); }
  claimName(key:string,playerId:string) { const q=this.db.prepare('SELECT player_id FROM names WHERE name_key=?').get(key) as any; if(q&&q.player_id!==playerId)return false; this.db.prepare('DELETE FROM names WHERE player_id=?').run(playerId); this.db.prepare('INSERT OR REPLACE INTO names VALUES(?,?)').run(key,playerId); return true; }
  namesFor(playerId:string) { return (this.db.prepare('SELECT name_key FROM names WHERE player_id=?').all(playerId) as any[]).map(r=>r.name_key); }
  nameOwner(key:string) { const r=this.db.prepare('SELECT player_id FROM names WHERE name_key=?').get(key) as any; return r?.player_id as string|undefined; }
  allUserIds() { return (this.db.prepare('SELECT id FROM users').all() as {id:string}[]).map(r => r.id); }

  private pair(a: string, b: string): [string, string] { return a < b ? [a, b] : [b, a]; }
  listFriends(playerId: string): FriendRow[] {
    return (this.db.prepare('SELECT a,b,since FROM friends WHERE a=? OR b=?').all(playerId, playerId) as any[])
      .map(r => ({ a: r.a, b: r.b, since: r.since }));
  }
  addFriend(a: string, b: string, since: number) {
    const [x, y] = this.pair(a, b);
    this.db.prepare('INSERT OR REPLACE INTO friends VALUES(?,?,?)').run(x, y, since);
    this.db.prepare('DELETE FROM friend_requests WHERE (from_id=? AND to_id=?) OR (from_id=? AND to_id=?)').run(a, b, b, a);
  }
  removeFriend(a: string, b: string) {
    const [x, y] = this.pair(a, b);
    this.db.prepare('DELETE FROM friends WHERE a=? AND b=?').run(x, y);
  }
  areFriends(a: string, b: string) {
    const [x, y] = this.pair(a, b);
    return !!this.db.prepare('SELECT 1 FROM friends WHERE a=? AND b=?').get(x, y);
  }
  friendCount(playerId: string) {
    return Number((this.db.prepare('SELECT count(*) n FROM friends WHERE a=? OR b=?').get(playerId, playerId) as any).n);
  }
  listRequestsFrom(playerId: string): FriendRequestRow[] {
    return (this.db.prepare('SELECT from_id,to_id,at FROM friend_requests WHERE from_id=? ORDER BY at').all(playerId) as any[])
      .map(r => ({ fromId: r.from_id, toId: r.to_id, at: r.at }));
  }
  listRequestsTo(playerId: string): FriendRequestRow[] {
    return (this.db.prepare('SELECT from_id,to_id,at FROM friend_requests WHERE to_id=? ORDER BY at').all(playerId) as any[])
      .map(r => ({ fromId: r.from_id, toId: r.to_id, at: r.at }));
  }
  getRequest(fromId: string, toId: string) {
    const r = this.db.prepare('SELECT from_id,to_id,at FROM friend_requests WHERE from_id=? AND to_id=?').get(fromId, toId) as any;
    return r && { fromId: r.from_id, toId: r.to_id, at: r.at } as FriendRequestRow;
  }
  putRequest(fromId: string, toId: string, at: number) {
    this.db.prepare('INSERT OR REPLACE INTO friend_requests VALUES(?,?,?)').run(fromId, toId, at);
  }
  deleteRequest(fromId: string, toId: string) {
    this.db.prepare('DELETE FROM friend_requests WHERE from_id=? AND to_id=?').run(fromId, toId);
  }
  trimIncomingRequests(toId: string, keep: number) {
    this.db.prepare(`DELETE FROM friend_requests WHERE to_id=? AND rowid NOT IN (
      SELECT rowid FROM friend_requests WHERE to_id=? ORDER BY at DESC LIMIT ?
    )`).run(toId, toId, keep);
  }
  countRequestsFromSince(fromId: string, since: number) {
    return Number((this.db.prepare('SELECT count(*) n FROM friend_requests WHERE from_id=? AND at>=?').get(fromId, since) as any).n);
  }

  putRank(board: RankKey, periodKey: string, playerId: string, value: number, at: number): boolean {
    if (value <= 0) return false;
    const cur = this.getRank(board, periodKey, playerId);
    if (cur && cur.value >= value) return false;
    this.db.prepare('INSERT OR REPLACE INTO ranks VALUES(?,?,?,?,?)').run(board, periodKey, playerId, value, at);
    return true;
  }
  getRank(board: RankKey, periodKey: string, playerId: string): RankEntry | undefined {
    const r = this.db.prepare('SELECT board,period_key,player_id,value,at FROM ranks WHERE board=? AND period_key=? AND player_id=?').get(board, periodKey, playerId) as any;
    return r && { board: r.board, periodKey: r.period_key, playerId: r.player_id, value: r.value, at: r.at };
  }
  topRanks(board: RankKey, periodKey: string, limit: number, onlyPlayerIds?: string[]): RankEntry[] {
    if (onlyPlayerIds) {
      if (!onlyPlayerIds.length) return [];
      const placeholders = onlyPlayerIds.map(() => '?').join(',');
      return (this.db.prepare(
        `SELECT board,period_key,player_id,value,at FROM ranks WHERE board=? AND period_key=? AND player_id IN (${placeholders}) ORDER BY value DESC, at ASC LIMIT ?`,
      ).all(board, periodKey, ...onlyPlayerIds, limit) as any[])
        .map(r => ({ board: r.board, periodKey: r.period_key, playerId: r.player_id, value: r.value, at: r.at }));
    }
    return (this.db.prepare(
      'SELECT board,period_key,player_id,value,at FROM ranks WHERE board=? AND period_key=? ORDER BY value DESC, at ASC LIMIT ?',
    ).all(board, periodKey, limit) as any[])
      .map(r => ({ board: r.board, periodKey: r.period_key, playerId: r.player_id, value: r.value, at: r.at }));
  }
  rankBoards(prefix: string, periodKey: string): RankKey[] {
    return (this.db.prepare('SELECT DISTINCT board FROM ranks WHERE period_key=? AND substr(board,1,?)=?').all(periodKey, prefix.length, prefix) as any[]).map(r => r.board as RankKey);
  }
  rankPlace(board: RankKey, periodKey: string, playerId: string, onlyPlayerIds?: string[]): number | null {
    const mine = this.getRank(board, periodKey, playerId);
    if (!mine || mine.value <= 0) return null;
    if (onlyPlayerIds && !onlyPlayerIds.includes(playerId)) return null;
    let ahead: number;
    if (onlyPlayerIds) {
      const placeholders = onlyPlayerIds.map(() => '?').join(',');
      ahead = Number((this.db.prepare(
        `SELECT count(*) n FROM ranks WHERE board=? AND period_key=? AND player_id IN (${placeholders}) AND (value>? OR (value=? AND at<?))`,
      ).get(board, periodKey, ...onlyPlayerIds, mine.value, mine.value, mine.at) as any).n);
    } else {
      ahead = Number((this.db.prepare(
        'SELECT count(*) n FROM ranks WHERE board=? AND period_key=? AND (value>? OR (value=? AND at<?))',
      ).get(board, periodKey, mine.value, mine.value, mine.at) as any).n);
    }
    return ahead + 1;
  }

  /* ---- 实时 PK 竞技场 (GDD §12.3.5): the 接受 PK switch, blocks and reports ---- */
  getPvpPrefs(userId: string) { const r = this.db.prepare('SELECT mode,auto_off FROM pvp_prefs WHERE user_id=?').get(userId) as any; return r ? { mode: r.mode as PvpMode, autoOff: !!r.auto_off } : undefined; }
  putPvpPrefs(userId: string, mode: PvpMode, autoOff: boolean, at: number) { this.db.prepare('INSERT OR REPLACE INTO pvp_prefs VALUES(?,?,?,?)').run(userId, mode, autoOff ? 1 : 0, at); }
  listPvpBlocks(userId: string) { return (this.db.prepare('SELECT target FROM pvp_blocks WHERE user_id=? ORDER BY at').all(userId) as any[]).map(r => String(r.target)); }
  pvpBlocked(a: string, b: string) { return !!this.db.prepare('SELECT 1 FROM pvp_blocks WHERE (user_id=? AND target=?) OR (user_id=? AND target=?)').get(a, b, b, a); }
  addPvpBlock(userId: string, target: string, at: number) { this.db.prepare('INSERT OR IGNORE INTO pvp_blocks VALUES(?,?,?)').run(userId, target, at); }
  removePvpBlock(userId: string, target: string) { this.db.prepare('DELETE FROM pvp_blocks WHERE user_id=? AND target=?').run(userId, target); }
  addPvpReport(reporter: string, target: string, reason: string, at: number) { this.db.prepare('INSERT INTO pvp_reports VALUES(?,?,?,?)').run(reporter, target, reason, at); }
  pvpReporters(target: string) { return Number((this.db.prepare('SELECT count(DISTINCT reporter) n FROM pvp_reports WHERE target=?').get(target) as any).n); }
  pvpReportsSince(reporter: string, since: number) { return Number((this.db.prepare('SELECT count(*) n FROM pvp_reports WHERE reporter=? AND at>=?').get(reporter, since) as any).n); }
  hasPvpReport(reporter: string, target: string) { return !!this.db.prepare('SELECT 1 FROM pvp_reports WHERE reporter=? AND target=?').get(reporter, target); }

  /* ---- feedback (GDD §12.3.4): text and the rebuilt pictures (server/feedback.ts), all through bound parameters ---- */
  addFeedback(f: FeedbackRow, images: FeedbackImageRow[]) {
    this.db.exec('BEGIN');
    try {
      this.db.prepare('INSERT INTO feedback(id,user_id,kind,text,context,images,at) VALUES(?,?,?,?,?,?,?)').run(f.id, f.userId, f.kind, f.text, JSON.stringify(f.context), images.length, f.at);
      const ins = this.db.prepare('INSERT INTO feedback_images VALUES(?,?,?,?,?,?)');
      images.forEach((im, n) => ins.run(f.id, n, im.type, im.width, im.height, im.bytes));
      this.db.exec('COMMIT');
    } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }
  countFeedbackSince(userId: string | null, since: number) {
    const r = userId === null
      ? this.db.prepare('SELECT count(*) n FROM feedback WHERE at>=?').get(since)
      : this.db.prepare('SELECT count(*) n FROM feedback WHERE user_id=? AND at>=?').get(userId, since);
    return Number((r as any).n);
  }
  lastFeedbackAt(userId: string) {
    const r = this.db.prepare('SELECT max(at) at FROM feedback WHERE user_id=?').get(userId) as any;
    return r?.at == null ? null : Number(r.at);
  }
  listFeedback(limit: number) {
    return (this.db.prepare('SELECT id,user_id,kind,text,context,at FROM feedback ORDER BY at DESC LIMIT ?').all(limit) as any[])
      .map(r => ({ id: r.id, userId: r.user_id, kind: r.kind, text: r.text, context: JSON.parse(r.context), at: r.at } as FeedbackRow));
  }
  feedbackImages(id: string) {
    return (this.db.prepare('SELECT type,width,height,data FROM feedback_images WHERE feedback_id=? ORDER BY n').all(id) as any[])
      .map(r => ({ type: r.type, width: r.width, height: r.height, bytes: Buffer.from(r.data) } as FeedbackImageRow));
  }

  close() { this.db.close(); }
}
function requireFs() { return { mkdirSync: (p:string,o:{recursive:boolean}) => mkdir(p,o) }; }
import { mkdirSync as mkdir } from 'node:fs';
