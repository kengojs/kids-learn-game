/* App-wide singletons: the API client, the live rng, the debug clock. */
import { createMockApi } from './core/api/mock';
import type { Api } from './core/api/api';
import { nowMs, S, today, commit } from './core/progress/save';
import { liveRng } from './core/rng';
import { G } from './core/data/content';

export const kv = (() => {
  try { localStorage.setItem('yuling:probe', '1'); return localStorage; }
  catch { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; }
})();
export const api: Api = createMockApi({ kv, now: () => nowMs(), trialDays: 7, takenNames: () => { try { return G().common.names?.taken ?? []; } catch { return []; } } });
export const rng = liveRng();
export const day = () => today();
export const now = () => nowMs();
export const DEV = import.meta.env.DEV;

/** debug clock: shift "now" by whole days (used by the debug panel to test reviews and the trial) */
export function shiftDays(n: number) { S().settings.clockOffsetDays += n; commit(); }
