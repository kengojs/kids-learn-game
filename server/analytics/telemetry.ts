/* Server-side telemetry (admin console stage A; reply-01 §1–§2): who was active each day, what every committed action
   did, each fight's life (start → won / lost / fled / rejected / abandoned), server errors, the online count, HTTP health,
   and the nightly rollup. Nothing here may break a player's request: every entry point catches and only logs. */
import { createHash } from 'node:crypto';
import { statSync } from 'node:fs';
import { dayOf, type SaveData, type BattleTicket } from '../../src/core/progress/save';
import { G, cfg } from '../../src/core/data/content';
import type { Store } from '../store/types';
import type { AnalyticsDb, AttemptRow, DailyStat, ProgressRow, UserDayDelta } from './db';

const DAY = 86_400_000;

/** where a save commit came from: the action route, a party fight, a 实时 PK match */
export type CommitSource = 'act' | 'party' | 'pvp';
/** one successful save write (server/commit.ts) */
export interface CommitInfo {
  userId: string; source: CommitSource; name: string; args?: unknown; result?: unknown;
  /** the save before the action (after the daily upkeep) and after it */
  before?: SaveData; after: SaveData; at: number;
}
export interface RequestInfo {
  /** GET /api/session/ping: not a request for DAU (reply-01 §1.2) */
  heartbeat?: boolean;
  /** a heartbeat from a visible page (?v=1, stage D clients): counts foreground time */
  visible?: boolean;
  clientVersion?: number | null; platform?: string | null;
}
export interface TelemetryOptions {
  store: Store; clock: () => number;
  /** the live push streams (Hub.onlineIds) for the online count */
  online?: () => number;
  /** ANALYTICS_RETENTION_DAYS: raw rows kept this long (rollups and user_daily are kept) */
  retentionDays?: number;
  /** how often the in-memory counters are written (ms) */
  flushMs?: number;
  /** days the first nightly job fills in when nothing was rolled up yet */
  backfillDays?: number;
}

/** the args keys copied into an action's summary event (short scalars only; never names or free text) */
const ARG_KEYS = ['regionId', 'battleId', 'knot', 'questId', 'id', 'entry', 'currency', 'n', 'bookId', 'ending', 'kind', 'tier', 'floor',
  'itemId', 'slot', 'skillId', 'petId', 'stat', 'plan', 'mode', 'stars', 'context'];
/** the result keys copied into it */
const RESULT_KEYS = ['chapter', 'cleared', 'advanced', 'won', 'first', 'stars', 'title', 'n', 'gain', 'score'];
/** where an answer can come from (learn_events.context); anything else is stored as NULL */
export const ANSWER_CONTEXTS = ['battle', 'learn', 'tale', 'trial', 'review', 'party', 'pvp', 'explore', 'story', 'placement'];
const BATTLE_ACTIONS = new Set(['battle.start', 'battle.finish', 'battle.next']);
/** actions whose own table already holds them (no summary event) */
const NO_EVENT = new Set(['learn.answer', ...BATTLE_ACTIONS]);

/** a short scalar fit for an analytics row, or undefined */
function scalar(v: unknown): string | number | boolean | undefined {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'string' && v.length <= 64) return v;
  return undefined;
}
function pick(src: unknown, keys: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!src || typeof src !== 'object') return out;
  for (const k of keys) { const v = scalar((src as Record<string, unknown>)[k]); if (v !== undefined) out[k] = v; }
  return out;
}
/** the summary event payload of one action: whitelisted args and result fields */
export function actionSummary(args: unknown, result: unknown): Record<string, unknown> {
  const a = pick(args, ARG_KEYS), r = pick(result, RESULT_KEYS);
  return Object.keys(r).length ? { ...a, result: r } : a;
}

/** a route name for HTTP health: ids and long tokens in the path become :id */
export function routeKey(method: string, path: string): string {
  return `${method} ${path.split('/').map(seg => /\d/.test(seg) && seg.length > 6 ? ':id' : seg).join('/')}`;
}
/** an error's fingerprint: source, place, the message with numbers blanked, the top three stack frames */
export function fingerprint(source: string, where: string, message: string, stack?: string | null): string {
  const frames = String(stack ?? '').split('\n').slice(1, 4).map(l => l.trim().replace(/:\d+:\d+\)?$/, '')).join('|');
  const msg = message.replace(/\d+/g, '#').slice(0, 200);
  return createHash('sha1').update(`${source}|${where}|${msg}|${frames}`).digest('hex').slice(0, 16);
}
/** the local-day window [from, to) of day number `day` (dayOf's own reckoning) */
export function dayWindow(day: number): [number, number] {
  const guess = day * DAY;
  const from = guess + new Date(guess).getTimezoneOffset() * 60000;
  const next = (day + 1) * DAY;
  return [from, next + new Date(next).getTimezoneOffset() * 60000];
}
function p95(values: number[]): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * 0.95))];
}

/** the gains of a won fight, as numbers only (drops by quality: reply-01 §2 掉落品质分布) */
export function gainsSummary(g: any): Record<string, unknown> | null {
  if (!g || typeof g !== 'object') return null;
  const drops: Record<string, number> = {};
  for (const e of Array.isArray(g.equip) ? g.equip : []) if (e?.quality) drops[e.quality] = (drops[e.quality] ?? 0) + 1;
  if (g.sold?.count) drops.white = (drops.white ?? 0) + g.sold.count;
  const items = g.items && typeof g.items === 'object' ? Object.values(g.items as Record<string, number>).reduce((a, b) => a + (Number(b) || 0), 0) : 0;
  return { exp: g.exp ?? 0, gold: g.gold ?? 0, points: g.points ?? 0, items, drops, pet: typeof g.pet === 'string' ? g.pet : null, first: !!g.first, levelUp: !!g.levelUp };
}

/** a player's progress and balances on one day (progress_daily; reply-01 §2 经济余额) */
export function progressOf(userId: string, day: number, s: SaveData, itemKind: (id: string) => string | undefined): ProgressRow {
  const kinds: Record<string, number> = {};
  for (const [id, n] of Object.entries(s.inventory?.items ?? {})) {
    if (!(n > 0)) continue;
    const k = itemKind(id) ?? 'other';
    kinds[k] = (kinds[k] ?? 0) + n;
  }
  const quality: Record<string, number> = {};
  for (const e of s.inventory?.equipment ?? []) quality[e.quality] = (quality[e.quality] ?? 0) + 1;
  return {
    userId, day, heroLevel: s.adventure?.level ?? 1, bestLevel: s.adventure?.bestLevel ?? 1, rebirth: s.adventure?.rebirth ?? 0,
    clearedRegions: Object.values(s.regions ?? {}).filter(r => r?.cleared).length, dungeonCleared: s.dungeon?.cleared ?? 0,
    gold: s.currencies?.gold ?? 0, points: s.currencies?.points ?? 0, answered: s.stats?.answered ?? 0, correct: s.stats?.correct ?? 0,
    pets: s.pets?.length ?? 0, equipment: s.inventory?.equipment?.length ?? 0,
    extra: { items: kinds, quality, pvpHonor: (s as any).pvp?.honor ?? null, subscription: s.subscription?.status ?? null },
  };
}

interface HttpCell { count: number; status: Record<string, number>; ms: number[] }

/** The server's telemetry: in-memory counters plus writes to the analytics tables. */
export class Telemetry {
  private days = new Map<string, UserDayDelta>();
  private visibleAt = new Map<string, number>();
  private http = new Map<string, HttpCell>();
  private clientRate = new Map<string, number[]>();
  private timers: ReturnType<typeof setInterval>[] = [];
  private readonly retentionDays: number;
  constructor(private o: TelemetryOptions) { this.retentionDays = o.retentionDays ?? 90; }
  private get db(): AnalyticsDb { return this.o.store.analytics(); }
  private safe(what: string, f: () => void) { try { f(); } catch (e) { console.error(`[telemetry] ${what} failed`, e); } }

  /** a signed-in request (app.ts, after authenticate) */
  request(userId: string, info: RequestInfo = {}): void {
    this.safe('request', () => {
      const now = this.o.clock();
      if (info.heartbeat) {
        // foreground time (reply-01 §3.1): gaps between visible pings, each capped so a sleeping tab adds nothing
        const last = this.visibleAt.get(userId);
        if (info.visible) {
          const row = this.row(userId, now, info, false);
          if (last !== undefined && now - last > 0 && now - last <= 30_000) { row.foregroundMs += now - last; }
          this.visibleAt.set(userId, now);
        } else this.visibleAt.delete(userId);
        return;
      }
      this.row(userId, now, info, true).requests++;
    });
  }
  private row(userId: string, now: number, info: RequestInfo, counts: boolean): UserDayDelta {
    const day = dayOf(now), key = `${userId}|${day}`;
    let r = this.days.get(key);
    if (!r) { r = { userId, day, firstAt: now, lastAt: now, requests: 0, actions: 0, foregroundMs: 0, clientVersion: null, platform: null }; this.days.set(key, r); }
    if (counts) { r.firstAt = Math.min(r.firstAt, now); r.lastAt = Math.max(r.lastAt, now); }
    if (info.clientVersion) r.clientVersion = info.clientVersion;
    if (info.platform) r.platform = info.platform;
    return r;
  }

  /** a save write that went through (server/commit.ts): the day's action count, a summary event, the fight table */
  committed(c: CommitInfo): void {
    this.safe('commit', () => {
      const r = this.row(c.userId, c.at, {}, true);
      r.actions++;
      if (BATTLE_ACTIONS.has(c.name)) this.battle(c);
      else if (!NO_EVENT.has(c.name)) this.db.addEvents([{ source: 'server', name: c.source === 'act' ? c.name : `${c.source}.${c.name}`, userId: c.userId, at: c.at, payload: actionSummary(c.args, c.result) }]);
    });
  }

  /** an action the rules refused (reply-01 §1.4): a refused battle settle marks the fight `rejected` with its code */
  rejected(userId: string, name: string, args: unknown, code: string, at: number): void {
    this.safe('reject', () => {
      if (name !== 'battle.finish' && name !== 'battle.next') return;
      const ticketId = (args as any)?.ticketId;
      if (typeof ticketId !== 'string') return;
      this.db.endAttempt(userId, ticketId, { status: 'rejected', finishedAt: at, rejectCode: code.slice(0, 40) });
    });
  }

  private battle(c: CommitInfo) {
    const res = c.result as any, args = (c.args ?? {}) as any;
    if (c.name === 'battle.start') { this.startFight(c, res?.ticket); return; }
    const t: BattleTicket | undefined = c.before?.online?.ticket;
    if (!t || typeof args.ticketId !== 'string' || t.id !== args.ticketId) return;
    const won = !!res?.won;
    const species = (uids: unknown) => Array.isArray(uids)
      ? uids.map(u => c.before?.pets?.find(p => p.uid === u)?.base).filter((x): x is string => !!x) : [];
    const potions = args.potions && typeof args.potions === 'object' ? Object.fromEntries(Object.entries(args.potions).filter(([, n]) => typeof n === 'number' && n > 0)) : {};
    this.db.endAttempt(c.userId, t.id, {
      status: won ? 'won' : args.fled === true ? 'fled' : 'lost', finishedAt: c.at,
      answers: (c.after.stats?.answered ?? 0) - t.answersAtStart,
      extra: { pets: species(args.pets), potions, gains: gainsSummary(res?.gains), pk: res?.pk ? { gain: res.pk.gain } : undefined,
        boss: res?.boss ? { first: !!res.boss.first } : undefined, dungeon: res?.dungeon ? { firstClear: !!res.dungeon.firstClear } : undefined },
    });
    if (c.name === 'battle.next') this.startFight(c, res?.next?.ticket);
  }
  private startFight(c: CommitInfo, t: BattleTicket | undefined) {
    if (!t?.id) return;
    const s = c.after, active = s.pets?.find(p => p.uid === s.activePet);
    this.db.startAttempt({
      userId: c.userId, ticketId: t.id, kind: t.kind,
      refId: t.kind === 'dungeon' ? (t.mode ?? null) : t.kind === 'pk' ? null : (t.battleId ? `${t.regionId ?? ''}/${t.battleId}` : t.regionId ?? null),
      floor: t.floor ?? null, tier: t.tier ?? null, recLevel: t.recLevel ?? null, heroLevel: s.adventure?.level ?? 0, startedAt: c.at,
      extra: { loadout: s.skills?.loadout ?? [], pet: active?.base ?? null, petLevel: active?.level ?? null, wins: t.wins ?? undefined,
        potionsHeld: Object.entries(s.inventory?.items ?? {}).filter(([id]) => /potion/i.test(id)).reduce((a, [, n]) => a + (n as number), 0) },
    });
  }

  /** an uncaught error in a request (app.ts catch) */
  serverError(route: string, error: unknown, userId: string | null = null): void {
    this.safe('error', () => {
      const e = error as any, message = String(e?.message ?? e ?? 'error').slice(0, 2000), stack = typeof e?.stack === 'string' ? e.stack.slice(0, 4000) : null;
      this.db.addError({ source: 'server', userId, fingerprint: fingerprint('server', route, message, stack), message, stack, context: route, clientVersion: null, platform: null, at: this.o.clock() });
    });
  }

  /** one finished HTTP request (status and time; the push stream is left out) */
  httpDone(route: string, status: number, ms: number): void {
    this.safe('http', () => {
      const key = `${dayOf(this.o.clock())}|${route}`;
      let cell = this.http.get(key);
      if (!cell) { cell = { count: 0, status: {}, ms: [] }; this.http.set(key, cell); }
      cell.count++;
      const bucket = status >= 500 ? '5xx' : [401, 402, 403, 404, 409, 413, 422, 426, 429].includes(status) ? String(status) : status >= 400 ? '4xx' : '';
      if (bucket) cell.status[bucket] = (cell.status[bucket] ?? 0) + 1;
      // a bounded sample per route and day for p95
      if (cell.ms.length < 2000) cell.ms.push(ms); else cell.ms[Math.floor(Math.random() * 2000)] = ms;
    });
  }

  /** client events (POST /api/telemetry/events): per-user limit per minute; returns how many may be stored */
  clientAllowance(userId: string, n: number, perMinute = 120): number {
    const now = this.o.clock(), recent = (this.clientRate.get(userId) ?? []).filter(t => now - t < 60_000);
    const ok = Math.max(0, Math.min(n, perMinute - recent.length));
    for (let i = 0; i < ok; i++) recent.push(now);
    this.clientRate.set(userId, recent);
    return ok;
  }

  /** one online-count sample (every minute) */
  sampleOnline(): void {
    this.safe('online', () => {
      if (!this.o.online) return;
      const at = Math.floor(this.o.clock() / 60_000) * 60_000;
      this.db.addOnlineSample(at, this.o.online());
    });
  }

  /** write the in-memory counters (every flushMs and at shutdown) */
  flush(): void {
    this.safe('flush', () => {
      const rows = [...this.days.values()];
      this.days.clear();
      this.db.addUserDays(rows);
      const now = this.o.clock();
      for (const [u, at] of this.visibleAt) if (now - at > 120_000) this.visibleAt.delete(u);
      for (const [u, ts] of this.clientRate) if (!ts.some(t => now - t < 60_000)) this.clientRate.delete(u);
      const add: DailyStat[] = [], set: DailyStat[] = [];
      for (const [key, cell] of this.http) {
        const [d, route] = [Number(key.slice(0, key.indexOf('|'))), key.slice(key.indexOf('|') + 1)];
        add.push({ day: d, metric: 'http.count', key: route, value: cell.count });
        for (const [b, n] of Object.entries(cell.status)) add.push({ day: d, metric: `http.status.${b}`, key: route, value: n });
        set.push({ day: d, metric: 'http.p95', key: route, value: p95(cell.ms) });
        cell.count = 0; cell.status = {};
        if (d < dayOf(now)) this.http.delete(key);
      }
      this.db.addDailyStats(add);
      this.db.setDailyStats(set);
    });
  }

  /** the nightly job: give up stale fights, roll up every finished day not rolled up yet, then drop old raw rows.
      Safe to call often (it only does work for days not yet done). Returns the days rolled up. */
  runDaily(): number[] {
    const done: number[] = [];
    this.safe('daily', () => {
      const now = this.o.clock(), today = dayOf(now);
      let maxMin = 30;
      try { maxMin = cfg().ticketMaxMinutes || 30; } catch { /* content not loaded (tests) */ }
      this.db.abandonStale(now - maxMin * 60_000, now);
      this.flush();
      const last = this.db.lastJobDay() ?? today - 1 - (this.o.backfillDays ?? 30);
      // before the purge: learn_events keep only 5000 a player, so the rollup runs first (reply-01 §2)
      for (let d = last + 1; d < today; d++) {
        this.rollup(d, d === today - 1);
        this.db.markJob(d, now);
        done.push(d);
      }
      if (done.length) this.db.purge(now - this.retentionDays * DAY, today - this.retentionDays);
    });
    return done;
  }

  private todayAt = -Infinity;
  /** roll up today so far (admin pages show live numbers); at most once per `minGapMs`. The nightly job later
      rewrites the same cells with the whole day. */
  refreshToday(minGapMs = 60_000): void {
    this.safe('today', () => {
      const now = this.o.clock();
      if (now - this.todayAt < minGapMs) return;
      this.todayAt = now;
      this.flush();
      this.rollup(dayOf(now), false);
    });
  }

  /** the daily_stats cells of one finished day (and, when it was yesterday, the progress snapshot of its players) */
  rollup(day: number, snapshot: boolean): void {
    const db = this.db, [from, to] = dayWindow(day), out: DailyStat[] = [];
    const put = (metric: string, key: string, value: number) => out.push({ day, metric, key, value });
    const bump = (m: Map<string, number>, k: string, v = 1) => m.set(k, (m.get(k) ?? 0) + v);

    // players
    put('users.registered', '', db.registrations(from, to));
    const days = db.userDays(day);
    put('users.dau', '', days.filter(r => r.requests > 0).length);
    put('users.playing', '', days.filter(r => r.actions > 0).length);
    put('users.actions', '', days.reduce((a, r) => a + r.actions, 0));
    put('users.foreground_ms', '', days.reduce((a, r) => a + r.foregroundMs, 0));
    const versions = new Map<string, number>(), platforms = new Map<string, number>();
    for (const r of days) { if (r.clientVersion) bump(versions, String(r.clientVersion)); bump(platforms, r.platform ?? 'unknown'); }
    for (const [k, n] of versions) put('clients.version', k, n);
    for (const [k, n] of platforms) put('clients.platform', k, n);
    // retention of earlier cohorts, counted on the day they came back (cohort day = key)
    const active = new Set(days.filter(r => r.requests > 0 || r.actions > 0).map(r => r.userId));
    for (const n of [1, 3, 7, 14, 30]) {
      const [cf, ct] = dayWindow(day - n), cohort = this.cohort(cf, ct);
      if (cohort.length) out.push({ day: day - n, metric: `retention.d${n}`, key: '', value: cohort.filter(u => active.has(u)).length });
    }

    // online
    const samples = db.onlineSamples(from, to);
    if (samples.length) {
      put('online.max', '', Math.max(...samples.map(s => s.count)));
      put('online.avg', '', samples.reduce((a, s) => a + s.count, 0) / samples.length);
    }

    // fights (the core balance table)
    const attempts = db.attemptsBetween(from, to), cell = new Map<string, number>();
    const battleKey = (a: AttemptRow) => `${a.kind}|${a.refId ?? ''}|${a.floor ?? a.tier ?? ''}`;
    for (const a of attempts) {
      const k = battleKey(a);
      bump(cell, `battle.started\u0000${k}`);
      bump(cell, `battle.${a.status}\u0000${k}`);
      if (a.durationMs != null && a.status !== 'abandoned' && a.status !== 'rejected') bump(cell, `battle.duration_ms\u0000${k}`, a.durationMs);
      if (a.recLevel != null) bump(cell, `battle.level_gap\u0000${k}`, a.recLevel - a.heroLevel);
      if (a.status === 'rejected') bump(cell, `battle.reject\u0000${a.rejectCode ?? '?'}`);
      const g = a.extra?.gains as any;
      if (a.status === 'won' && g?.drops) for (const [q, n] of Object.entries(g.drops)) bump(cell, `drops.${q}\u0000${a.kind}`, Number(n) || 0);
      const pets = Array.isArray(a.extra?.pets) ? a.extra.pets as string[] : [];
      for (const p of pets) { bump(cell, `pet.fought\u0000${p}`); if (a.status === 'won') bump(cell, `pet.won\u0000${p}`); }
      for (const sk of Array.isArray(a.extra?.loadout) ? a.extra.loadout as string[] : []) {
        if (a.status === 'open') continue;
        bump(cell, `skill.fought\u0000${sk}`); if (a.status === 'won') bump(cell, `skill.won\u0000${sk}`);
      }
    }
    for (const [mk, v] of cell) { const [metric, key] = mk.split('\u0000'); put(metric, key, v); }

    // actions, story chapters and books
    for (const e of db.eventCounts(from, to)) { put('events.count', e.name, e.n); put('events.users', e.name, e.users); }
    const chapters = new Map<string, Set<string>>();
    for (const e of db.eventsBetween(['story.finish', 'tale.finish'], from, to)) {
      const p = e.payload as any;
      const k = e.name === 'story.finish' ? `story|${p.regionId ?? ''}|${p.result?.chapter ?? ''}` : `tale|${p.bookId ?? ''}|${p.ending ?? ''}`;
      if (!chapters.has(k)) chapters.set(k, new Set());
      chapters.get(k)!.add(e.userId ?? '');
    }
    for (const [k, users] of chapters) put('reach.users', k, users.size);

    // learning (before learn_events are trimmed)
    for (const l of db.learnStats(from, to)) {
      const k = `${l.questionType}|${l.context ?? ''}`;
      put('learn.answers', k, l.n); put('learn.correct', k, l.correct); put('learn.ms', k, l.ms); put('learn.users', k, l.users);
    }
    // errors
    for (const e of db.errorCounts(from, to)) { put('errors.count', `${e.source}|${e.fingerprint}`, e.n); put('errors.users', `${e.source}|${e.fingerprint}`, e.users); }
    // the database file
    const path = this.o.store.path;
    if (path && path !== ':memory:') { try { put('server.db_bytes', '', statSync(path).size); } catch { /* gone */ } }

    // balances and progress of the day's players (reply-01 §2), taken right after the day ends
    if (snapshot) {
      const rows: ProgressRow[] = [];
      const kindOf = itemKindOf;
      for (const u of active) {
        const env = this.o.store.getSave(u);
        if (env?.data) rows.push(progressOf(u, day, env.data as SaveData, kindOf));
      }
      db.putProgress(rows);
      const lv = new Map<string, number>();
      let gold = 0, points = 0;
      for (const p of rows) { bump(lv, String(p.heroLevel)); gold += p.gold; points += p.points; }
      for (const [k, n] of lv) put('progress.level', k, n);
      put('economy.gold', '', gold); put('economy.points', '', points); put('economy.players', '', rows.length);
      const kinds = new Map<string, number>();
      for (const p of rows) for (const [k, n] of Object.entries((p.extra as any).items ?? {})) bump(kinds, k, n as number);
      for (const [k, n] of kinds) put('economy.items', k, n);
    }
    db.setDailyStats(out);
  }
  private cohort(from: number, to: number): string[] { return this.db.cohortUsers(from, to); }

  /** start the timers (main.ts): online sample and flush every minute, the nightly check every ten */
  start(): void {
    const every = (ms: number, f: () => void) => { const t = setInterval(f, ms); (t as any).unref?.(); this.timers.push(t); };
    every(60_000, () => this.sampleOnline());
    every(this.o.flushMs ?? 60_000, () => this.flush());
    every(10 * 60_000, () => this.runDaily());
    this.sampleOnline();
    this.runDaily();
  }
  /** stop the timers and write what is still in memory (shutdown) */
  stop(): void { for (const t of this.timers) clearInterval(t); this.timers = []; this.flush(); }
}

/** an item's kind from the content tables (potion, material, gem …); undefined when content is not loaded */
function itemKindOf(id: string): string | undefined {
  try { return G().common.items[id]?.kind; } catch { return undefined; }
}
