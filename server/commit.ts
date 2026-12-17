/* The one way a server-side rule writes a player's save (admin console reply-01 §1.1): new rev → history → save →
   leaderboards → telemetry. POST /api/act, party fights and 实时 PK all call it, so the day's activity and the action
   events cover every path that changes a save. */
import { SAVE_VERSION, type SaveData } from '../src/core/progress/save';
import type { SaveEnvelope } from '../src/core/api/api';
import type { Store } from './store/types';
import { updateRanksFromSave } from './social/rank';
import type { CommitSource, Telemetry } from './analytics/telemetry';

export interface CommitDeps { store: Store; telemetry?: Telemetry }
export interface CommitMeta {
  source: CommitSource; name: string; args?: unknown; result?: unknown;
  /** the save the action started from (after upkeep), for the fight table */
  before?: SaveData;
  /** update the leaderboards from the new save (default true) */
  ranks?: boolean;
}

/** write `data` as the next revision after `current` and record it.
    @example const next = commitSave(deps, userId, current, out.save, time, { source: 'act', name, args, result, before: data }); */
export function commitSave(deps: CommitDeps, userId: string, current: SaveEnvelope | undefined, data: SaveData, time: number, meta: CommitMeta): SaveEnvelope {
  const updatedAt = Math.max(time, (current?.updatedAt ?? 0) + 1);
  const next: SaveEnvelope = { version: SAVE_VERSION, rev: (current?.rev ?? 0) + 1, updatedAt, data };
  if (current) deps.store.addSaveHistory(userId, current, time);
  deps.store.putSave(userId, next);
  if (meta.ranks !== false) updateRanksFromSave(deps.store, userId, current?.data, data, time);
  deps.telemetry?.committed({ userId, source: meta.source, name: meta.name, args: meta.args, result: meta.result, before: meta.before, after: data, at: time });
  return next;
}
