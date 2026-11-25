import type { IncomingMessage, ServerResponse } from 'node:http';
import type { SmsSender } from './sms/types';
import type { Store } from './store/types';
import { fail } from './http';
import { authenticate, checkClientVersion, handlePublicAuth, handleSession } from './routes/auth';
import { handleAccount, handleSave } from './routes/account';
import { handleAct } from './routes/act';

/** devCheats (DEV_CHEATS=1): debug.grant, the full refill and the save's debug clock count; never on a real server */
export interface ServerConfig { minClientVersion?: number; trialDays?: number; tokenDays?: number; devSmsCode?: boolean; manifestPath?: string; maxBodyBytes?: number; devCheats?: boolean;
  /** ALLOW_LEGACY_IMPORT (default on while testing): an account's first PUT /api/save is taken whole (old local saves) */
  legacyImport?: boolean }
export interface AppDeps { store: Store; clock?: () => number; rng?: () => number; sms: SmsSender; config?: ServerConfig }

/** Build the request handler with injected persistence, time, randomness, SMS, and config. */
export function createApp(deps: AppDeps) {
  const clock = deps.clock ?? Date.now;
  const config = deps.config ?? {};
  const authDeps = { store: deps.store, clock, rng: deps.rng ?? Math.random, sms: deps.sms, config, bodyMax: config.maxBodyBytes ?? 2 * 1024 * 1024 };
  const dataDeps = { store: deps.store, clock, bodyMax: authDeps.bodyMax, trialDays: config.trialDays, manifestPath: config.manifestPath, devCheats: config.devCheats, legacyImport: config.legacyImport ?? true };

  async function dispatch(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://[::1]');
    try {
      if (!url.pathname.startsWith('/api')) { fail(res, 404, 'not_found'); return; }
      if (!checkClientVersion(req, res, config.minClientVersion)) return;
      if (await handlePublicAuth(req, res, url.pathname, authDeps)) return;
      const user = authenticate(req, res, authDeps);
      if (!user) return;
      if (req.method === 'POST' && url.pathname === '/api/auth/logout') {
        deps.store.deleteSession(user.userId);
        handleSession(req, res, url.pathname, user);
        return;
      }
      if (handleSession(req, res, url.pathname, user)) return;
      if (await handleSave(req, res, url.pathname, user, dataDeps)) return;
      if (await handleAct(req, res, url.pathname, user, dataDeps)) return;
      if (await handleAccount(req, res, url, user, dataDeps)) return;
      fail(res, 404, 'not_found');
    } catch (error: any) {
      console.error('[server] request failed', error);
      if (res.headersSent) return;
      const status = error.status ?? 500;
      fail(res, status, status === 413 ? 'too_large' : status === 400 ? error.message ?? 'bad_request' : 'internal_error');
    }
  }
  return (req: IncomingMessage, res: ServerResponse): void => { void dispatch(req, res); };
}
