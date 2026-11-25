/* Leaderboard route (online-server-spec §3.3). */
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { RankBoard, RankPage, RankPeriod, RankRow, RankScope } from '../../src/core/api/api';
import { cfg } from '../../src/core/data/content';
import type { Store } from '../store/types';
import type { Hub } from '../hub';
import { fail, json } from '../http';
import type { AuthenticatedUser } from './auth';
import { friendIds, playerCard } from '../social/cards';
import { periodKeyAll, periodKeyDay } from '../social/rank';

export interface RankDeps { store: Store; hub: Hub; clock: () => number }

/** 无尽 is not ranked: its streaks come from floors of different levels */
const BOARDS: RankBoard[] = ['dungeon'];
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
  const entries = store.topRanks(board, periodKey, topN, only);
  const rows: RankRow[] = entries.map((e, i) => ({
    rank: i + 1,
    value: e.value,
    player: playerCard(store, hub, e.playerId),
  }));
  const place = store.rankPlace(board, periodKey, me, only);
  const mine = store.getRank(board, periodKey, me);
  const meRow: RankRow | null = place && mine
    ? { rank: place, value: mine.value, player: playerCard(store, hub, me) }
    : null;
  const page: RankPage = { board, period, scope, rows, me: meRow };
  json(res, 200, page);
  return true;
}
