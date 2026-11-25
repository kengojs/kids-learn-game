/* App-wide singletons: the API client, the live rng, the debug clock. */
import { createMockApi } from './core/api/mock';
import { createHttpApi } from './core/api/http';
import type { Api } from './core/api/api';
import { nowMs, S, today, commit, SAVE_VERSION } from './core/progress/save';
import { liveRng } from './core/rng';
import { G } from './core/data/content';

/** localStorage key for the session token (the save itself lives only on the server) */
export const TOKEN_KEY = 'yuling:token';

export const kv = (() => {
  try { localStorage.setItem('yuling:probe', '1'); return localStorage; }
  catch {
    const m = new Map<string, string>();
    return {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => { if (v === '') m.delete(k); else m.set(k, v); },
    };
  }
})();

export function getToken(): string | null {
  const t = kv.getItem(TOKEN_KEY);
  return t && t.length ? t : null;
}
export function setToken(token: string | null): void {
  kv.setItem(TOKEN_KEY, token ?? '');
}

const useMock = import.meta.env.VITE_API === 'mock';
export const api: Api = useMock
  ? createMockApi({
    kv, now: () => nowMs(), trialDays: 7, getToken, devCheats: import.meta.env.DEV,
    takenNames: () => { try { return G().common.names?.taken ?? []; } catch { return []; } },
  })
  : createHttpApi({ baseUrl: '/api', getToken, clientVersion: SAVE_VERSION });

export const rng = liveRng();
export const day = () => today();
export const now = () => nowMs();
export const DEV = import.meta.env.DEV;

/** debug clock: shift "now" by whole days (used by the debug panel to test reviews and the trial) */
export function shiftDays(n: number) { S().settings.clockOffsetDays += n; commit(); }
