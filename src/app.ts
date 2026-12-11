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
  : createHttpApi({ baseUrl: apiBase(import.meta.env.VITE_API_BASE), getToken, clientVersion: SAVE_VERSION });

/** where the API lives: `api` next to the page (the web page: /api in development, where Vite proxies it to 8787;
    /game/api when the game is served under https://example.com/game/), or the full server address baked in at build
    time with VITE_API_BASE (the Android app, which has no proxy), e.g.
    `VITE_API_BASE=https://example.com/game npm run cap:sync` → https://example.com/game/api */
export function apiBase(configured?: string): string {
  const b = (configured ?? '').trim().replace(/\/+$/, '');
  if (!b) return 'api';
  return b.endsWith('/api') ? b : b + '/api';
}

export const rng = liveRng();
export const day = () => today();
export const now = () => nowMs();
export const DEV = import.meta.env.DEV;
/** the 🛠 debug panel in the village (+days, +gold, +levels, wipe the save): off since 2026-12-11 (user request).
    Set to DEV to bring it back in development builds; the server still refuses debug.grant without DEV_CHEATS=1. */
export const DEBUG_TOOLS: boolean = false;

/** debug clock: shift "now" by whole days (used by the debug panel to test reviews and the trial) */
export function shiftDays(n: number) { S().settings.clockOffsetDays += n; commit(); }
