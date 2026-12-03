/* Leaderboard route (online-server-spec §3.3). */
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { RankBoard, RankPage, RankPeriod, RankRow, RankScope } from '../../src/core/api/api';
import { cfg } from '../../src/core/data/content';
import type { Store } from '../store/types';
import type { Hub } from '../hub';
import { fail, json } from '../http';
import type { AuthenticatedUser } from './auth';
import { cardFromSave, friendIds, playerCard } from '../social/cards';
import { periodKeyAll, periodKeyDay } from '../social/rank';

export interface RankDeps { store: Store; hub: Hub; clock: () => number }

/** dungeon = highest floor cleared; endless = best waves, ranked floor by floor (floors differ in level) */
const BOARDS: RankBoard[] = ['dungeon', 'endless', 'pk'];
const PERIODS: RankPeriod[] = ['day', 'all'];
const SCOPES: RankScope[] = ['all', 'friends'];

export async function handleRank(req: IncomingMessage, res: ServerResponse, url: URL, user: AuthenticatedUser, deps: RankDeps): Promise<boolean> {
  if (req.method !== 'GET' || url.pathname !== '/api/rank') return false;
  const board = url.searchParams.get('board') as RankBoard | null;
  const period = url.searchParams.get('period') as RankPeriod | null;
  const scope = url.searchParams.get('scope') as RankScope | null;
  if (!board || !BOARDS.includes(board) || !period || !PERIODS.includes(period) || !scope || !SCOPES.includes(scope)) {
    fail(res, 422, 'bad_args', '排行榜参数不对', { detail: '排行榜参数不对' });
    return true;
  }
  const { store, hub, clock } = deps;
  const me = user.userId;
  const periodKey = period === 'all' ? periodKeyAll() : periodKeyDay(clock());
  const topN = cfg().rankTop ?? 50;
  const only = scope === 'friends' ? [me, ...friendIds(store, me)] : undefined;
  if (board === 'endless') { json(res, 200, endlessPage(deps, me, period, scope, periodKey, only)); return true; }
  const entries = store.topRanks(board, periodKey, topN, only);
  const rows: RankRow[] = entries.map((e, i) => ({
    rank: i + 1,
    value: e.value,
    player: playerCard(store, hub, e.playerId),
  }));
  if (board === 'pk') rows.push(...pkOpponents(deps, me, rows, topN - rows.length, only));
  const place = store.rankPlace(board, periodKey, me, only);
  const mine = store.getRank(board, periodKey, me);
  const meRow: RankRow | null = place && mine
    ? { rank: place, value: mine.value, player: playerCard(store, hub, me) }
    : null;
  const page: RankPage = { board, period, scope, rows, me: meRow };
  json(res, 200, page);
  return true;
}

/** the 无尽 board: every floor anyone has a score on (highest first, at most cfg.endlessRankFloors), each with its top
    cfg.endlessRankPerFloor players; `me` = this player's row on their highest floor */
function endlessPage(deps: RankDeps, me: string, period: RankPeriod, scope: RankScope, periodKey: string, only?: string[]): RankPage {
  const { store, hub } = deps, per = cfg().endlessRankPerFloor ?? 3;
  const row = (rank: number, value: number, id: string): RankRow => ({ rank, value, player: playerCard(store, hub, id) });
  const floorOf = (k: string) => Number(k.slice('endless:'.length));
  const keys = store.rankBoards('endless:', periodKey).filter(k => floorOf(k) > 0).sort((a, b) => floorOf(b) - floorOf(a));
  const floors: NonNullable<RankPage['floors']> = [];
  let mine: RankRow | null = null, meFloor: number | undefined;
  for (const k of keys) {
    const rows = store.topRanks(k, periodKey, per, only).map((e, i) => row(i + 1, e.value, e.playerId));
    if (!rows.length) continue;
    const place = store.rankPlace(k, periodKey, me, only), my = store.getRank(k, periodKey, me);
    const meRow = place && my ? row(place, my.value, me) : null;
    if (meRow && !mine) { mine = meRow; meFloor = floorOf(k); }
    if (floors.length < (cfg().endlessRankFloors ?? 100)) floors.push({ floor: floorOf(k), rows, me: meRow });
  }
  return { board: 'endless', period, scope, rows: [], me: mine, floors, ...(meFloor ? { meFloor } : {}) };
}

/** the PK board also lists players with no PK points yet (rank 0), nearest to my level first, so a new board still has
    someone to challenge; never me, never anyone already listed, never a save without a hero */
function pkOpponents(deps: RankDeps, me: string, listed: RankRow[], room: number, only?: string[]): RankRow[] {
  if (room <= 0) return [];
  const { store, hub } = deps, myLevel = playerCard(store, hub, me).level, skip = new Set([me, ...listed.map(r => r.player.playerId)]);
  const out: RankRow[] = [];
  for (const id of only ?? store.allUserIds()) {
    if (skip.has(id)) continue;
    const env = store.getSave(id), d = env?.data as { profile?: unknown } | undefined;
    if (!d?.profile) continue;
    out.push({ rank: 0, value: 0, player: cardFromSave(id, env!.data, hub.online(id)) });
  }
  return out.sort((a, b) => Math.abs(a.player.level - myLevel) - Math.abs(b.player.level - myLevel)).slice(0, room);
}
