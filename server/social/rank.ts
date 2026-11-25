/* Leaderboard writes after any save-changing action (online-server-spec §3.3). */
import type { RankBoard } from '../../src/core/api/api';
import { dayOf, migrate, type SaveData } from '../../src/core/progress/save';
import type { Store } from '../store/types';

export function periodKeyAll() { return 'all'; }
export function periodKeyDay(now: number) { return String(dayOf(now)); }

function dungeonValue(s: SaveData) { return s.dungeon?.cleared ?? 0; }
function endlessValue(s: SaveData) { return s.dungeon?.endlessBest ?? 0; }

/** compare old vs new save and bump ranks when a score grows */
export function updateRanksFromSave(store: Store, playerId: string, prevData: unknown | undefined, nextData: unknown, now: number): void {
  let prev: SaveData | null = null;
  let next: SaveData;
  try { next = migrate(nextData); } catch { return; }
  try { if (prevData !== undefined) prev = migrate(prevData); } catch { prev = null; }
  const day = periodKeyDay(now);
  const boards: { board: RankBoard; oldV: number; newV: number }[] = [
    { board: 'dungeon', oldV: prev ? dungeonValue(prev) : 0, newV: dungeonValue(next) },
    { board: 'endless', oldV: prev ? endlessValue(prev) : 0, newV: endlessValue(next) },
  ];
  for (const b of boards) {
    if (b.newV > b.oldV && b.newV > 0) {
      store.putRank(b.board, periodKeyAll(), playerId, b.newV, now);
      store.putRank(b.board, day, playerId, b.newV, now);
    } else if (!prev && b.newV > 0) {
      // first write / backfill path
      store.putRank(b.board, periodKeyAll(), playerId, b.newV, now);
    }
  }
}

/** on server start: lift every existing save into the all-time boards (never lower a score) */
export function backfillRanks(store: Store, now: number): void {
  for (const id of store.allUserIds()) {
    const env = store.getSave(id);
    if (!env) continue;
    updateRanksFromSave(store, id, undefined, env.data, now);
  }
}
