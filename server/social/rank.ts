/* Leaderboard writes after any save-changing action (online-server-spec §3.3). */
import type { RankKey } from '../../src/core/api/api';
import { dayOf, migrate, type SaveData } from '../../src/core/progress/save';
import type { Store } from '../store/types';

export function periodKeyAll() { return 'all'; }
export function periodKeyDay(now: number) { return String(dayOf(now)); }

function dungeonValue(s: SaveData) { return s.dungeon?.cleared ?? 0; }
/** PK 挑战榜: the PK points (they never go down, so the board only grows) */
function pkValue(s: SaveData) { return s.online?.pk?.score ?? 0; }
/** the best 无尽 waves per floor (an older save: its one best run, on its floor) */
function endlessValues(s: SaveData): Record<string, number> {
  const d = s.dungeon;
  if (!d) return {};
  return d.endlessFloors ?? (d.endlessBest > 0 && d.endlessFloor > 0 ? { [d.endlessFloor]: d.endlessBest } : {});
}

/** compare old vs new save and bump ranks when a score grows: 地宫闯关 (highest floor) and 无尽 (best waves, per floor) */
export function updateRanksFromSave(store: Store, playerId: string, prevData: unknown | undefined, nextData: unknown, now: number): void {
  let prev: SaveData | null = null;
  let next: SaveData;
  try { next = migrate(nextData); } catch { return; }
  try { if (prevData !== undefined) prev = migrate(prevData); } catch { prev = null; }
  const day = periodKeyDay(now);
  const boards: { board: RankKey; oldV: number; newV: number }[] = [
    { board: 'dungeon', oldV: prev ? dungeonValue(prev) : 0, newV: dungeonValue(next) },
    { board: 'pk', oldV: prev ? pkValue(prev) : 0, newV: pkValue(next) },
  ];
  // 无尽: each floor is its own board (endless:<floor>), ranked by the waves beaten there
  const before = prev ? endlessValues(prev) : {};
  for (const [floor, v] of Object.entries(endlessValues(next))) boards.push({ board: `endless:${Number(floor)}`, oldV: before[floor] ?? 0, newV: v });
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
