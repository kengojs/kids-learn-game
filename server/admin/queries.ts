/* The admin pages' read-only numbers (stage B; design §4.4 指标口径, §5.2 接口清单). Trends and balance tables read the
   daily rollup (daily_stats); today's cells are refreshed on demand (Telemetry.refreshToday). Progress and the funnel
   scan the current saves once a minute at most (beta scale). Nothing here writes player data. */
import { dayOf, type SaveData } from '../../src/core/progress/save';
import { dayWindow } from '../analytics/telemetry';
import type { Store } from '../store/types';
import type { DailyStat } from '../analytics/db';
import { maskPhone } from './auth';

const DAY = 86_400_000;
export interface QueryDeps { store: Store; clock: () => number; onlineNow: () => number }

/** sum daily cells of one metric prefix by (metric, key) over a day range */
function sumCells(cells: DailyStat[]): Map<string, Map<string, number>> {
  const out = new Map<string, Map<string, number>>();
  for (const c of cells) {
    if (!out.has(c.metric)) out.set(c.metric, new Map());
    const m = out.get(c.metric)!;
    m.set(c.key, (m.get(c.key) ?? 0) + c.value);
  }
  return out;
}
const v = (m: Map<string, Map<string, number>>, metric: string, key = '') => m.get(metric)?.get(key) ?? 0;
const ratio = (a: number, b: number) => b > 0 ? a / b : null;

/** a day range from query parameters: from / to are day numbers (dayOf); default the last `days` days up to today */
export function dayRange(q: URLSearchParams, now: number, days = 30): [number, number] {
  const today = dayOf(now), to = Number(q.get('to') ?? today), from = Number(q.get('from') ?? to - days + 1);
  const ok = (n: number) => Number.isInteger(n) && Math.abs(n - today) < 5000;
  const t = ok(to) ? to : today, f = ok(from) ? Math.min(from, t) : t - days + 1;
  return [Math.max(f, t - 400), t];
}

/** a series per day of the given metrics (key '' cells), zeros where nothing was recorded */
export function series(store: Store, metrics: string[], from: number, to: number): { day: number; values: Record<string, number> }[] {
  const rows: { day: number; values: Record<string, number> }[] = [];
  const cells = metrics.flatMap(m => store.analytics().dailyStats(m, from, to).filter(c => c.metric === m && c.key === ''));
  for (let d = from; d <= to; d++) rows.push({ day: d, values: Object.fromEntries(metrics.map(m => [m, 0])) });
  for (const c of cells) rows[c.day - from].values[c.metric] = c.value;
  return rows;
}

/** GET /overview: the KPI tiles and the last 30 days */
export function overview(d: QueryDeps) {
  const now = d.clock(), today = dayOf(now), a = d.store.analytics(), adm = d.store.admin();
  const todayCells = sumCells([...a.dailyStats('users.', today, today), ...a.dailyStats('online.', today, today), ...a.dailyStats('http.status', today, today)]);
  const [tf, tt] = dayWindow(today);
  const trend = series(d.store, ['users.registered', 'users.dau', 'users.playing', 'online.max'], today - 29, today);
  const errors = adm.errorHeads(now - DAY, now + 1);
  const http = (code: string) => [...(todayCells.get(`http.status.${code}`)?.values() ?? [])].reduce((x, y) => x + y, 0);
  return {
    now, today,
    onlineNow: d.onlineNow(),
    users: {
      total: adm.userCount(), registeredToday: v(todayCells, 'users.registered'), dauToday: v(todayCells, 'users.dau'),
      playingToday: v(todayCells, 'users.playing'), onlineMaxToday: v(todayCells, 'online.max'),
    },
    retention: retention(d, today - 14, today - 1).slice(-7),
    battlesToday: adm.attemptCounts(tf, tt),
    errors24h: { count: errors.reduce((x, e) => x + e.n, 0), kinds: errors.length },
    feedback: adm.feedbackCounts(),
    httpToday: { s5xx: http('5xx'), s409: http('409'), s426: http('426'), s402: http('402') },
    trend,
  };
}

/** GET /metrics/retention: per sign-up day, how many came back on day 1 / 3 / 7 / 14 / 30 */
export function retention(d: QueryDeps, from: number, to: number) {
  const a = d.store.analytics(), ret = a.dailyStats('retention.', from, to);
  const out: { day: number; registered: number; d1: number | null; d3: number | null; d7: number | null; d14: number | null; d30: number | null }[] = [];
  const today = dayOf(d.clock());
  for (let day = from; day <= to; day++) {
    const registered = a.dailyStats('users.registered', day, day).find(c => c.key === '')?.value ?? 0;
    const cell = (n: number) => day + n > today ? null : ret.find(c => c.day === day && c.metric === `retention.d${n}`)?.value ?? 0;
    out.push({ day, registered, d1: cell(1), d3: cell(3), d7: cell(7), d14: cell(14), d30: cell(30) });
  }
  return out;
}

/** GET /metrics/battles: per fight (kind | where | floor or tier) over the range, plus refusals, drops, pets, skills */
export function battles(d: QueryDeps, from: number, to: number) {
  const a = d.store.analytics(), m = sumCells([...a.dailyStats('battle.', from, to), ...a.dailyStats('drops.', from, to), ...a.dailyStats('pet.', from, to), ...a.dailyStats('skill.', from, to)]);
  const keys = new Set([...(m.get('battle.started')?.keys() ?? [])]);
  const rows = [...keys].map(key => {
    const [kind, ref, sub] = key.split('|');
    const n = (s: string) => v(m, `battle.${s}`, key);
    const won = n('won'), lost = n('lost'), fled = n('fled'), ended = won + lost + fled;
    return {
      key, kind, ref, sub, started: n('started'), won, lost, fled, rejected: n('rejected'), abandoned: n('abandoned'), open: n('open'),
      passRate: ratio(won, ended), fleeRate: ratio(fled, lost + fled), avgDurationMs: ratio(n('duration_ms'), ended),
      avgLevelGap: ratio(n('level_gap'), n('started')),
    };
  }).sort((x, y) => y.started - x.started);
  const byKey = (metric: string) => [...(m.get(metric)?.entries() ?? [])].map(([key, value]) => ({ key, value })).sort((x, y) => y.value - x.value);
  const drops: Record<string, Record<string, number>> = {};
  for (const [metric, cells] of m) if (metric.startsWith('drops.')) for (const [kind, n] of cells) (drops[kind] ??= {})[metric.slice(6)] = n;
  const pair = (fought: string, won: string) => byKey(fought).map(r => ({ key: r.key, fought: r.value, won: v(m, won, r.key), winRate: ratio(v(m, won, r.key), r.value) }));
  return { from, to, rows, rejects: byKey('battle.reject'), drops, pets: pair('pet.fought', 'pet.won'), skills: pair('skill.fought', 'skill.won') };
}

/** GET /metrics/learning: per question type and screen */
export function learning(d: QueryDeps, from: number, to: number) {
  const m = sumCells(d.store.analytics().dailyStats('learn.', from, to));
  return [...(m.get('learn.answers')?.entries() ?? [])].map(([key, answers]) => {
    const [questionType, context] = key.split('|'), correct = v(m, 'learn.correct', key);
    return { questionType, context: context || null, answers, correct, rate: ratio(correct, answers), avgMs: ratio(v(m, 'learn.ms', key), answers), userDays: v(m, 'learn.users', key) };
  }).sort((x, y) => y.answers - x.answers);
}

/** GET /metrics/daily?prefix=: any rollup cells (actions, versions, economy, story reach …) summed over the range */
export function dailyCells(d: QueryDeps, prefix: string, from: number, to: number) {
  const m = sumCells(d.store.analytics().dailyStats(prefix, from, to));
  return [...m.entries()].flatMap(([metric, cells]) => [...cells.entries()].map(([key, value]) => ({ metric, key, value }))).sort((x, y) => y.value - x.value);
}

/** GET /metrics/errors: fingerprints seen in [from, to) with counts and first / last time */
export function errors(d: QueryDeps, from: number, to: number) { return d.store.admin().errorHeads(from, to); }

interface Scan { at: number; saves: { userId: string; createdAt: number; data: SaveData | null }[] }
let scanCache: { store: Store; scan: Scan } | null = null;
function scanSaves(d: QueryDeps): Scan {
  const now = d.clock();
  if (scanCache && scanCache.store === d.store && now - scanCache.scan.at < 60_000) return scanCache.scan;
  const saves = d.store.admin().allSaves().map(s => { let data: SaveData | null = null; try { data = JSON.parse(s.data); } catch { /* bad row */ } return { userId: s.userId, createdAt: s.createdAt, data }; });
  scanCache = { store: d.store, scan: { at: now, saves } };
  return scanCache.scan;
}
const hist = (values: number[]) => { const h: Record<string, number> = {}; for (const x of values) h[x] = (h[x] ?? 0) + 1; return h; };

/** GET /metrics/progress: where everybody is now (levels, regions cleared, dungeon floors, each story's chapter) */
export function progress(d: QueryDeps) {
  const saves = scanSaves(d).saves.filter(s => s.data?.profile);
  const chapters: Record<string, Record<string, number>> = {};
  for (const s of saves) for (const [id, r] of Object.entries(s.data!.regions ?? {})) {
    const k = r?.cleared ? 'cleared' : String(r?.chapter ?? 0);
    (chapters[id] ??= {})[k] = (chapters[id][k] ?? 0) + 1;
  }
  return {
    players: saves.length,
    level: hist(saves.map(s => s.data!.adventure?.level ?? 1)),
    clearedRegions: hist(saves.map(s => Object.values(s.data!.regions ?? {}).filter(r => r?.cleared).length)),
    dungeon: hist(saves.map(s => s.data!.dungeon?.cleared ?? 0)),
    subscription: hist(saves.map(s => s.data!.subscription?.status ?? 'none') as any),
    chapters,
  };
}

/** GET /metrics/funnel: of the players who signed up in the range — made a hero, answered, won a fight, cleared a story */
export function funnel(d: QueryDeps, from: number, to: number) {
  const [f] = dayWindow(from), [, t] = dayWindow(to);
  const users = d.store.analytics().cohortUsers(f, t), bySave = new Map(scanSaves(d).saves.map(s => [s.userId, s.data]));
  const steps = { registered: 0, hero: 0, answered: 0, won: 0, cleared: 0 };
  for (const u of users) {
    steps.registered++;
    const s = bySave.get(u);
    if (!s?.profile) continue; steps.hero++;
    if ((s.stats?.answered ?? 0) > 0) steps.answered++; else continue;
    if ((s.stats?.battlesWon ?? 0) > 0) steps.won++; else continue;
    if (Object.values(s.regions ?? {}).some(r => r?.cleared)) steps.cleared++;
  }
  return { from, to, steps };
}

/** a short look at one save for lists and the user page (no full JSON) */
export function saveSummary(s: SaveData | null | undefined) {
  if (!s) return null;
  return {
    heroName: s.profile?.heroName ?? null, playerId: s.profile?.playerId ?? null, level: s.adventure?.level ?? 1, bestLevel: s.adventure?.bestLevel ?? 1,
    rebirth: s.adventure?.rebirth ?? 0, gold: s.currencies?.gold ?? 0, points: s.currencies?.points ?? 0,
    regionsCleared: Object.values(s.regions ?? {}).filter(r => r?.cleared).length, currentRegion: s.currentRegion ?? null,
    dungeon: s.dungeon?.cleared ?? 0, answered: s.stats?.answered ?? 0, correct: s.stats?.correct ?? 0, battlesWon: s.stats?.battlesWon ?? 0,
    pets: s.pets?.length ?? 0, equipment: s.inventory?.equipment?.length ?? 0, subscription: s.subscription?.status ?? null,
  };
}

/** GET /users?query=: a phone (exact), a user id, a hero name or player id (exact); empty = newest sign-ups */
export function searchUsers(d: QueryDeps, query: string, limit: number, offset: number) {
  const adm = d.store.admin(), q = query.trim();
  let rows: { id: string; phone: string; createdAt: number }[] = [], total = 0;
  if (!q) ({ rows, total } = adm.recentUsers(limit, offset));
  else {
    const ids = new Set<string>();
    if (/^1[3-9]\d{9}$/.test(q)) { const u = d.store.userByPhone(q); if (u) ids.add(u.id); }
    if (q.startsWith('u_') && adm.userById(q)) ids.add(q);
    for (const id of adm.userIdsBySave(q)) ids.add(id);
    rows = [...ids].map(id => adm.userById(id)).filter((u): u is NonNullable<typeof u> => !!u);
    total = rows.length;
  }
  return {
    total,
    rows: rows.map(u => {
      const save = d.store.getSave(u.id), last = adm.lastActive(u.id)[0];
      return { userId: u.id, phone: maskPhone(u.phone), createdAt: u.createdAt, lastAt: last?.lastAt ?? null, save: saveSummary(save?.data as SaveData | undefined) };
    }),
  };
}

/** GET /users/:id: the user page (phone masked unless `reveal`) */
export function userDetail(d: QueryDeps, userId: string, reveal: boolean, online: (id: string) => boolean) {
  const adm = d.store.admin(), u = adm.userById(userId);
  if (!u) return null;
  const save = d.store.getSave(userId);
  return {
    userId, phone: reveal ? u.phone : maskPhone(u.phone), phoneRevealed: reveal, createdAt: u.createdAt, online: online(userId),
    rev: save?.rev ?? 0, updatedAt: save?.updatedAt ?? null, save: saveSummary(save?.data as SaveData | undefined),
    subscription: d.store.getSubscription(userId) ?? null,
    activity: adm.lastActive(userId),
    battles: adm.userAttempts(userId, 30),
    feedback: adm.feedbackList({ userId, limit: 20, offset: 0 }).rows.map(f => ({ id: f.id, kind: f.kind, status: f.status, at: f.at, text: f.text.slice(0, 120) })),
    history: adm.historyHeads(userId),
  };
}
