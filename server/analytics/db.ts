/* Analytics tables (admin console stage A, design: claude-share files/sky-20261209rbn_yuling_admin_console_20261216.md
   with review reply-01): raw rows the server writes while players play, and the daily rollup the admin pages read.
   Everything lives in the game's own SQLite file; only new tables (plus learn_events.context) are added. */
import type { DatabaseSync } from 'node:sqlite';

/** one user-day of activity, accumulated in memory and added on flush (requests and actions are increments) */
export interface UserDayDelta {
  userId: string; day: number; firstAt: number; lastAt: number;
  /** non-heartbeat signed-in requests */
  requests: number;
  /** successful save commits (act / party / PvP) */
  actions: number;
  /** foreground time from visible pings (stage D clients) */
  foregroundMs: number;
  clientVersion: number | null; platform: string | null;
}

/** battle_attempts.status values */
export type AttemptStatus = 'open' | 'won' | 'lost' | 'fled' | 'rejected' | 'abandoned';

export interface AttemptStart {
  userId: string; ticketId: string; kind: string; refId: string | null; floor: number | null; tier: number | null;
  recLevel: number | null; heroLevel: number; startedAt: number; extra: Record<string, unknown>;
}
export interface AttemptEnd {
  status: Exclude<AttemptStatus, 'open'>; finishedAt: number; answers?: number | null; rejectCode?: string | null;
  extra?: Record<string, unknown>;
}
export interface AttemptRow extends AttemptStart { status: AttemptStatus; finishedAt: number | null; durationMs: number | null; answers: number | null; rejectCode: string | null }

export interface ErrorRow {
  source: 'server' | 'client'; userId: string | null; fingerprint: string; message: string; stack: string | null;
  context: string | null; clientVersion: number | null; platform: string | null; at: number;
}
export interface EventRow {
  source: 'server' | 'client'; name: string; userId: string | null; at: number; payload: Record<string, unknown>;
  clientAt?: number | null; clientVersion?: number | null; platform?: string | null;
}
export interface ProgressRow {
  userId: string; day: number; heroLevel: number; bestLevel: number; rebirth: number; clearedRegions: number; dungeonCleared: number;
  gold: number; points: number; answered: number; correct: number; pets: number; equipment: number;
  /** material / gem / key counts and other balances (JSON) */
  extra: Record<string, unknown>;
}
/** one rollup cell: metric + key (e.g. battle.won + 'region|forest|b3') for one day */
export interface DailyStat { day: number; metric: string; key: string; value: number }

const DDL = `
CREATE TABLE IF NOT EXISTS user_daily(
  user_id TEXT NOT NULL, day INTEGER NOT NULL, first_at INTEGER NOT NULL, last_at INTEGER NOT NULL,
  requests INTEGER NOT NULL DEFAULT 0, actions INTEGER NOT NULL DEFAULT 0, foreground_ms INTEGER NOT NULL DEFAULT 0,
  client_version INTEGER, platform TEXT, PRIMARY KEY(user_id, day));
CREATE INDEX IF NOT EXISTS user_daily_day ON user_daily(day);
CREATE TABLE IF NOT EXISTS analytics_events(
  id INTEGER PRIMARY KEY AUTOINCREMENT, source TEXT NOT NULL, name TEXT NOT NULL, user_id TEXT, at INTEGER NOT NULL,
  client_at INTEGER, client_version INTEGER, platform TEXT, payload TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS analytics_events_name_at ON analytics_events(name, at);
CREATE INDEX IF NOT EXISTS analytics_events_user_at ON analytics_events(user_id, at);
CREATE INDEX IF NOT EXISTS analytics_events_at ON analytics_events(at);
CREATE TABLE IF NOT EXISTS battle_attempts(
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, ticket_id TEXT NOT NULL, kind TEXT NOT NULL, ref_id TEXT,
  floor INTEGER, tier INTEGER, rec_level INTEGER, hero_level INTEGER, started_at INTEGER NOT NULL, finished_at INTEGER,
  status TEXT NOT NULL DEFAULT 'open', reject_code TEXT, duration_ms INTEGER, answers INTEGER, extra TEXT,
  UNIQUE(user_id, ticket_id));
CREATE INDEX IF NOT EXISTS battle_attempts_started ON battle_attempts(started_at);
CREATE INDEX IF NOT EXISTS battle_attempts_ref ON battle_attempts(kind, ref_id, started_at);
CREATE INDEX IF NOT EXISTS battle_attempts_open ON battle_attempts(status, started_at);
CREATE TABLE IF NOT EXISTS error_events(
  id INTEGER PRIMARY KEY AUTOINCREMENT, source TEXT NOT NULL, user_id TEXT, fingerprint TEXT NOT NULL, message TEXT NOT NULL,
  stack TEXT, context TEXT, client_version INTEGER, platform TEXT, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS error_events_fp_at ON error_events(fingerprint, at);
CREATE INDEX IF NOT EXISTS error_events_at ON error_events(at);
CREATE TABLE IF NOT EXISTS online_samples(at INTEGER PRIMARY KEY, count INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS progress_daily(
  user_id TEXT NOT NULL, day INTEGER NOT NULL, hero_level INTEGER NOT NULL, best_level INTEGER NOT NULL, rebirth INTEGER NOT NULL,
  cleared_regions INTEGER NOT NULL, dungeon_cleared INTEGER NOT NULL, gold INTEGER NOT NULL, points INTEGER NOT NULL,
  answered INTEGER NOT NULL, correct INTEGER NOT NULL, pets INTEGER NOT NULL, equipment INTEGER NOT NULL, extra TEXT NOT NULL,
  PRIMARY KEY(user_id, day));
CREATE INDEX IF NOT EXISTS progress_daily_day ON progress_daily(day);
CREATE TABLE IF NOT EXISTS daily_stats(day INTEGER NOT NULL, metric TEXT NOT NULL, key TEXT NOT NULL DEFAULT '', value REAL NOT NULL,
  PRIMARY KEY(day, metric, key));
CREATE INDEX IF NOT EXISTS daily_stats_metric ON daily_stats(metric, day);
CREATE TABLE IF NOT EXISTS daily_jobs(day INTEGER PRIMARY KEY, done_at INTEGER NOT NULL);
`;

const json = (v: unknown) => JSON.stringify(v ?? {});
const parse = (s: unknown) => { try { return s ? JSON.parse(String(s)) : {}; } catch { return {}; } };

/** The analytics tables over the game's own database handle (SqliteStore.analytics()). */
export class AnalyticsDb {
  constructor(private db: DatabaseSync) {
    db.exec(DDL);
    // learn_events.context (reply-01 §2): which screen the answer came from; old rows stay NULL
    const cols = db.prepare('PRAGMA table_info(learn_events)').all() as { name: string }[];
    if (cols.length && !cols.some(c => c.name === 'context')) db.exec('ALTER TABLE learn_events ADD COLUMN context TEXT');
  }

  private tx<T>(f: () => T): T {
    this.db.exec('BEGIN');
    try { const r = f(); this.db.exec('COMMIT'); return r; } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }

  /** add a batch of in-memory user-day deltas (one transaction) */
  addUserDays(rows: UserDayDelta[]): void {
    if (!rows.length) return;
    const up = this.db.prepare(`INSERT INTO user_daily(user_id,day,first_at,last_at,requests,actions,foreground_ms,client_version,platform)
      VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,day) DO UPDATE SET
        first_at=min(first_at,excluded.first_at), last_at=max(last_at,excluded.last_at),
        requests=requests+excluded.requests, actions=actions+excluded.actions, foreground_ms=foreground_ms+excluded.foreground_ms,
        client_version=coalesce(excluded.client_version,client_version), platform=coalesce(excluded.platform,platform)`);
    this.tx(() => { for (const r of rows) up.run(r.userId, r.day, r.firstAt, r.lastAt, r.requests, r.actions, Math.round(r.foregroundMs), r.clientVersion, r.platform); });
  }
  userDays(day: number): (UserDayDelta)[] {
    return (this.db.prepare('SELECT * FROM user_daily WHERE day=? ORDER BY user_id').all(day) as any[]).map(r => ({
      userId: r.user_id, day: r.day, firstAt: r.first_at, lastAt: r.last_at, requests: r.requests, actions: r.actions,
      foregroundMs: r.foreground_ms, clientVersion: r.client_version, platform: r.platform,
    }));
  }

  addEvents(rows: EventRow[]): void {
    if (!rows.length) return;
    const ins = this.db.prepare('INSERT INTO analytics_events(source,name,user_id,at,client_at,client_version,platform,payload) VALUES(?,?,?,?,?,?,?,?)');
    this.tx(() => { for (const e of rows) ins.run(e.source, e.name, e.userId, e.at, e.clientAt ?? null, e.clientVersion ?? null, e.platform ?? null, json(e.payload)); });
  }
  events(name: string | null, since: number): EventRow[] {
    const rows = (name === null
      ? this.db.prepare('SELECT * FROM analytics_events WHERE at>=? ORDER BY id').all(since)
      : this.db.prepare('SELECT * FROM analytics_events WHERE name=? AND at>=? ORDER BY id').all(name, since)) as any[];
    return rows.map(r => ({ source: r.source, name: r.name, userId: r.user_id, at: r.at, clientAt: r.client_at, clientVersion: r.client_version, platform: r.platform, payload: parse(r.payload) }));
  }

  /** a new fight: the player's older still-open fights are given up (reply-01 §1.5: one ticket per save) */
  startAttempt(a: AttemptStart): void {
    this.tx(() => {
      this.db.prepare(`UPDATE battle_attempts SET status='abandoned', finished_at=? WHERE user_id=? AND status='open' AND ticket_id<>?`).run(a.startedAt, a.userId, a.ticketId);
      this.db.prepare(`INSERT OR IGNORE INTO battle_attempts(user_id,ticket_id,kind,ref_id,floor,tier,rec_level,hero_level,started_at,extra)
        VALUES(?,?,?,?,?,?,?,?,?,?)`).run(a.userId, a.ticketId, a.kind, a.refId, a.floor, a.tier, a.recLevel, a.heroLevel, a.startedAt, json(a.extra));
    });
  }
  /** settle one fight; a rejected one can still be settled by a later retry. Returns false when the ticket is unknown. */
  endAttempt(userId: string, ticketId: string, e: AttemptEnd): boolean {
    const row = this.db.prepare(`SELECT started_at, extra FROM battle_attempts WHERE user_id=? AND ticket_id=? AND status IN ('open','rejected')`).get(userId, ticketId) as any;
    if (!row) return false;
    const extra = { ...parse(row.extra), ...(e.extra ?? {}) };
    this.db.prepare(`UPDATE battle_attempts SET status=?, finished_at=?, duration_ms=?, answers=coalesce(?,answers), reject_code=?, extra=?
      WHERE user_id=? AND ticket_id=?`).run(e.status, e.finishedAt, Math.max(0, e.finishedAt - row.started_at), e.answers ?? null,
      e.rejectCode ?? null, json(extra), userId, ticketId);
    return true;
  }
  /** open fights started before `before` are given up (the player never came back) */
  abandonStale(before: number, at: number): number {
    return Number(this.db.prepare(`UPDATE battle_attempts SET status='abandoned', finished_at=? WHERE status='open' AND started_at<?`).run(at, before).changes);
  }
  attempts(userId: string): AttemptRow[] {
    return (this.db.prepare('SELECT * FROM battle_attempts WHERE user_id=? ORDER BY id').all(userId) as any[]).map(rowToAttempt);
  }

  addError(e: ErrorRow): void {
    this.db.prepare('INSERT INTO error_events(source,user_id,fingerprint,message,stack,context,client_version,platform,at) VALUES(?,?,?,?,?,?,?,?,?)')
      .run(e.source, e.userId, e.fingerprint, e.message, e.stack, e.context, e.clientVersion, e.platform, e.at);
  }
  errors(since: number): ErrorRow[] {
    return (this.db.prepare('SELECT * FROM error_events WHERE at>=? ORDER BY id').all(since) as any[]).map(r => ({
      source: r.source, userId: r.user_id, fingerprint: r.fingerprint, message: r.message, stack: r.stack, context: r.context,
      clientVersion: r.client_version, platform: r.platform, at: r.at,
    }));
  }

  addOnlineSample(at: number, count: number): void { this.db.prepare('INSERT OR REPLACE INTO online_samples VALUES(?,?)').run(at, count); }
  onlineSamples(from: number, to: number): { at: number; count: number }[] {
    return this.db.prepare('SELECT at,count FROM online_samples WHERE at>=? AND at<? ORDER BY at').all(from, to) as any[];
  }

  putProgress(rows: ProgressRow[]): void {
    if (!rows.length) return;
    const ins = this.db.prepare('INSERT OR REPLACE INTO progress_daily VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
    this.tx(() => { for (const p of rows) ins.run(p.userId, p.day, p.heroLevel, p.bestLevel, p.rebirth, p.clearedRegions, p.dungeonCleared, p.gold, p.points, p.answered, p.correct, p.pets, p.equipment, json(p.extra)); });
  }
  progress(day: number): ProgressRow[] {
    return (this.db.prepare('SELECT * FROM progress_daily WHERE day=? ORDER BY user_id').all(day) as any[]).map(r => ({
      userId: r.user_id, day: r.day, heroLevel: r.hero_level, bestLevel: r.best_level, rebirth: r.rebirth, clearedRegions: r.cleared_regions,
      dungeonCleared: r.dungeon_cleared, gold: r.gold, points: r.points, answered: r.answered, correct: r.correct, pets: r.pets,
      equipment: r.equipment, extra: parse(r.extra),
    }));
  }

  /* ---- rollup inputs: raw rows of one day window [from, to) ---- */
  attemptsBetween(from: number, to: number): AttemptRow[] {
    return (this.db.prepare('SELECT * FROM battle_attempts WHERE started_at>=? AND started_at<?').all(from, to) as any[]).map(rowToAttempt);
  }
  eventCounts(from: number, to: number): { name: string; n: number; users: number }[] {
    return this.db.prepare('SELECT name, count(*) n, count(DISTINCT user_id) users FROM analytics_events WHERE at>=? AND at<? GROUP BY name').all(from, to) as any[];
  }
  eventsBetween(names: string[], from: number, to: number): EventRow[] {
    if (!names.length) return [];
    const q = names.map(() => '?').join(',');
    return (this.db.prepare(`SELECT * FROM analytics_events WHERE name IN (${q}) AND at>=? AND at<?`).all(...names, from, to) as any[])
      .map(r => ({ source: r.source, name: r.name, userId: r.user_id, at: r.at, payload: parse(r.payload) }));
  }
  errorCounts(from: number, to: number): { fingerprint: string; source: string; n: number; users: number }[] {
    return this.db.prepare('SELECT fingerprint, source, count(*) n, count(DISTINCT user_id) users FROM error_events WHERE at>=? AND at<? GROUP BY fingerprint, source').all(from, to) as any[];
  }
  learnStats(from: number, to: number): { questionType: string; context: string | null; n: number; correct: number; ms: number; users: number }[] {
    return (this.db.prepare(`SELECT question_type, context, count(*) n, sum(correct) c, sum(ms) ms, count(DISTINCT user_id) users
      FROM learn_events WHERE at>=? AND at<? GROUP BY question_type, context`).all(from, to) as any[])
      .map(r => ({ questionType: r.question_type, context: r.context, n: r.n, correct: Number(r.c ?? 0), ms: Number(r.ms ?? 0), users: r.users }));
  }
  /** the users who signed up in [from, to) (a retention cohort) */
  cohortUsers(from: number, to: number): string[] {
    return (this.db.prepare('SELECT id FROM users WHERE created_at>=? AND created_at<?').all(from, to) as any[]).map(r => String(r.id));
  }
  registrations(from: number, to: number): number {
    return Number((this.db.prepare('SELECT count(*) n FROM users WHERE created_at>=? AND created_at<?').get(from, to) as any).n);
  }

  /* ---- rollup output ---- */
  /** write rollup cells, replacing what the cell held (a rerun of a day's rollup gives the same table) */
  setDailyStats(stats: DailyStat[]): void {
    if (!stats.length) return;
    const ins = this.db.prepare('INSERT OR REPLACE INTO daily_stats(day,metric,key,value) VALUES(?,?,?,?)');
    this.tx(() => { for (const s of stats) ins.run(s.day, s.metric, s.key, s.value); });
  }
  /** add to cells (live counters such as HTTP health, flushed through the day) */
  addDailyStats(stats: DailyStat[]): void {
    if (!stats.length) return;
    const ins = this.db.prepare('INSERT INTO daily_stats(day,metric,key,value) VALUES(?,?,?,?) ON CONFLICT(day,metric,key) DO UPDATE SET value=value+excluded.value');
    this.tx(() => { for (const s of stats) ins.run(s.day, s.metric, s.key, s.value); });
  }
  dailyStats(metricPrefix: string, fromDay: number, toDay: number): DailyStat[] {
    return this.db.prepare(`SELECT day, metric, key, value FROM daily_stats WHERE substr(metric,1,?)=? AND day>=? AND day<=? ORDER BY day, metric, key`)
      .all(metricPrefix.length, metricPrefix, fromDay, toDay) as any[];
  }
  jobDone(day: number): boolean { return !!this.db.prepare('SELECT 1 FROM daily_jobs WHERE day=?').get(day); }
  lastJobDay(): number | null { const r = this.db.prepare('SELECT max(day) d FROM daily_jobs').get() as any; return r?.d ?? null; }
  markJob(day: number, at: number): void { this.db.prepare('INSERT OR REPLACE INTO daily_jobs VALUES(?,?)').run(day, at); }

  /** drop raw rows older than `before` (the daily rollup, user_daily and the daily jobs stay) */
  purge(before: number, beforeDay: number): Record<string, number> {
    const n = (sql: string, ...p: (number | string)[]) => Number(this.db.prepare(sql).run(...p).changes);
    return this.tx(() => ({
      analytics_events: n('DELETE FROM analytics_events WHERE at<?', before),
      battle_attempts: n('DELETE FROM battle_attempts WHERE started_at<?', before),
      error_events: n('DELETE FROM error_events WHERE at<?', before),
      online_samples: n('DELETE FROM online_samples WHERE at<?', before),
      progress_daily: n('DELETE FROM progress_daily WHERE day<?', beforeDay),
    }));
  }
}

function rowToAttempt(r: any): AttemptRow {
  return {
    userId: r.user_id, ticketId: r.ticket_id, kind: r.kind, refId: r.ref_id, floor: r.floor, tier: r.tier, recLevel: r.rec_level,
    heroLevel: r.hero_level, startedAt: r.started_at, extra: parse(r.extra), status: r.status, finishedAt: r.finished_at,
    durationMs: r.duration_ms, answers: r.answers, rejectCode: r.reject_code,
  };
}
