import type { IncomingMessage, ServerResponse } from 'node:http';
import type { SmsSender } from './sms/types';
import type { Store } from './store/types';
import { applyCors, fail, json } from './http';
import { SAVE_VERSION } from '../src/core/progress/save';
import { authenticate, checkClientVersion, handlePassword, handlePublicAuth, handleSession } from './routes/auth';
import { handleAccount, handleSave } from './routes/account';
import { handleAct } from './routes/act';
import { handleFriends } from './routes/friends';
import { handleRank } from './routes/rank';
import { handleEvents } from './routes/events';
import { handleParty } from './routes/party';
import { handleFeedback, type FeedbackLimits } from './routes/feedback';
import { handlePvp } from './routes/pvp';
import { PvpService } from './pvp';
import { Hub } from './hub';
import { PartyService } from './party';
import { backfillRanks } from './social/rank';
import { notifyFriendsPresence } from './social/friends';
import { Telemetry, routeKey } from './analytics/telemetry';
import { handleTelemetry, PLATFORMS } from './routes/telemetry';
import { handleAdmin, type AdminConfig } from './admin/api';

/** devCheats (DEV_CHEATS=1): debug.grant, the full refill and the save's debug clock count; never on a real server */
export interface ServerConfig {
  minClientVersion?: number; trialDays?: number; tokenDays?: number; devSmsCode?: boolean; manifestPath?: string; maxBodyBytes?: number; devCheats?: boolean;
  /** ALLOW_LEGACY_IMPORT (default on while testing): an account's first PUT /api/save is taken whole (old local saves) */
  legacyImport?: boolean;
  /** CORS_ORIGINS: web origins (besides the app's own, http.ts APP_ORIGINS) allowed to call the API from a browser */
  corsOrigins?: string[];
  /** TRUST_PROXY=1: behind one reverse proxy, rate limits use the X-Forwarded-For address it adds */
  trustProxy?: boolean;
  /** MOCK_PURCHASE=1 (or DEV_CHEATS=1): POST /api/purchase grants a plan without any payment. Off = 403
      purchase_disabled, so nobody can give themselves VIP on a real server until real payment is wired in */
  mockPurchase?: boolean;
  /** feedback rate limits (routes/feedback.ts FEEDBACK_LIMITS): a player's per day and gap, the server's per day */
  feedbackLimits?: Partial<FeedbackLimits>;
  /** skip leaderboard backfill (tests that do not need it) */
  skipRankBackfill?: boolean;
  /** 实时 PK: run the arena's clock (PvpService.tick) every 500 ms; tests pass false and tick themselves */
  pvpTick?: boolean;
  /** admin console telemetry (stage A): timers = start the online sample, the counter flush and the nightly rollup
      here (main.ts instead starts them once the content is loaded; tests drive them by hand through the handler's
      .telemetry); retentionDays = ANALYTICS_RETENTION_DAYS (raw rows, default 90) */
  analytics?: { timers?: boolean; retentionDays?: number };
  /** the admin API (stage B): allowed networks and the admin front end's origins; trustProxy comes from above */
  admin?: AdminConfig;
}
export interface AppDeps {
  store: Store; clock?: () => number; rng?: () => number; sms: SmsSender; config?: ServerConfig;
  hub?: Hub;
  party?: PartyService;
  pvp?: PvpService;
  telemetry?: Telemetry;
}

/** Build the request handler with injected persistence, time, randomness, SMS, and config. */
export function createApp(deps: AppDeps) {
  const clock = deps.clock ?? Date.now;
  const rng = deps.rng ?? Math.random;
  const config = deps.config ?? {};
  const hub = deps.hub ?? new Hub();
  const bodyMax = config.maxBodyBytes ?? 2 * 1024 * 1024;
  const authDeps = { store: deps.store, clock, rng, sms: deps.sms, config, bodyMax };
  const dataDeps = {
    store: deps.store, clock, bodyMax, trialDays: config.trialDays, manifestPath: config.manifestPath,
    devCheats: config.devCheats, legacyImport: config.legacyImport ?? true, mockPurchase: config.mockPurchase ?? false,
  };
  const telemetry = deps.telemetry ?? new Telemetry({ store: deps.store, clock, online: () => hub.onlineIds().length, retentionDays: config.analytics?.retentionDays });
  if (config.analytics?.timers) telemetry.start();
  const actDeps = { store: deps.store, bodyMax, clock, trialDays: config.trialDays, devCheats: config.devCheats, telemetry };
  const party = deps.party ?? new PartyService({ store: deps.store, hub, clock, rng, actDeps });
  // 实时 PK 竞技场 (GDD §12.3.5): busy in a party fight counts as busy
  const pvp = deps.pvp ?? new PvpService({ store: deps.store, hub, clock, rng, actDeps, busyElsewhere: id => party.currentOf(id).party?.state === 'fighting' });
  if (!deps.pvp && config.pvpTick !== false) setInterval(() => { try { pvp.tick(); } catch (e) { console.error('[pvp] tick failed', e); } }, 500).unref?.();

  if (!config.skipRankBackfill) backfillRanks(deps.store, clock());

  hub.on({
    onOnline: id => notifyFriendsPresence(deps.store, hub, id),
    onOffline: id => { notifyFriendsPresence(deps.store, hub, id); pvp.onDrop(id); },
  });

  async function dispatch(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://[::1]');
    // HTTP health (reply-01 §2): status and time of every API request but the long-lived push stream
    const started = performance.now(), route = routeKey(req.method ?? 'GET', url.pathname);
    if (url.pathname.startsWith('/api/') && url.pathname !== '/api/events') res.once('finish', () => telemetry.httpDone(route, res.statusCode, performance.now() - started));
    let userId: string | null = null;
    try {
      // the admin API: its own address check, CORS and sign-in, before the game's CORS, version check and player sign-in
      if (await handleAdmin(req, res, url, { store: deps.store, clock, telemetry, onlineIds: () => hub.onlineIds(), config: { ...config.admin, trustProxy: config.trustProxy } })) return;
      if (applyCors(req, res, config.corsOrigins)) return;
      if (!url.pathname.startsWith('/api')) { fail(res, 404, 'not_found'); return; }
      // health check for deploy scripts and monitors: no session, no client version
      if (req.method === 'GET' && url.pathname === '/api/health') { json(res, 200, { ok: true, saveVersion: SAVE_VERSION, time: clock() }); return; }
      if (!checkClientVersion(req, res, config.minClientVersion)) return;

      // login kicks: detect user before public auth replaces the session
      let kickedUserId: string | undefined;
      if (req.method === 'POST' && url.pathname === '/api/auth/login') {
        // peek phone later inside handler; we kick after successful login via wrap below
      }

      if (await handlePublicAuth(req, res, url.pathname, {
        ...authDeps,
        onSessionReplace: (userId) => { hub.kick(userId); kickedUserId = userId; },
      })) {
        void kickedUserId;
        return;
      }
      const user = authenticate(req, res, authDeps);
      if (!user) return;
      pvp.touch(user.userId);
      userId = user.userId;
      const platform = String(req.headers['x-client-platform'] ?? '');
      telemetry.request(user.userId, {
        heartbeat: req.method === 'GET' && url.pathname === '/api/session/ping', visible: url.searchParams.get('v') === '1',
        clientVersion: Number(req.headers['x-client-version']) || null, platform: PLATFORMS.includes(platform) ? platform : null,
      });
      if (req.method === 'POST' && url.pathname === '/api/auth/logout') {
        deps.store.deleteSession(user.userId);
        hub.kick(user.userId);
        handleSession(req, res, url.pathname, user);
        return;
      }
      if (handleSession(req, res, url.pathname, user, deps.store)) return;
      if (await handlePassword(req, res, url.pathname, user, { store: deps.store, bodyMax })) return;
      if (handleEvents(req, res, url.pathname, user, { store: deps.store, hub, clock, party, pvp })) return;
      if (await handleSave(req, res, url.pathname, user, dataDeps)) return;
      if (await handleTelemetry(req, res, url.pathname, user, { store: deps.store, telemetry, clock })) return;
      if (await handleAct(req, res, url.pathname, user, actDeps)) return;
      if (await handleFriends(req, res, url.pathname, user, { store: deps.store, hub, clock, bodyMax })) return;
      if (await handleRank(req, res, url, user, { store: deps.store, hub, clock })) return;
      if (await handleParty(req, res, url.pathname, user, { party, bodyMax })) return;
      if (await handlePvp(req, res, url.pathname, user, { pvp, bodyMax })) return;
      if (await handleFeedback(req, res, url.pathname, user, { store: deps.store, clock, limits: config.feedbackLimits })) return;
      if (await handleAccount(req, res, url, user, dataDeps)) return;
      fail(res, 404, 'not_found');
    } catch (error: any) {
      console.error('[server] request failed', error);
      const status = error.status ?? 500;
      if (status >= 500) telemetry.serverError(route, error, userId);
      if (res.headersSent) return;
      fail(res, status, status === 413 ? 'too_large' : status === 400 ? error.message ?? 'bad_request' : 'internal_error');
    }
  }
  const handler = (req: IncomingMessage, res: ServerResponse): void => { void dispatch(req, res); };
  /** the app's telemetry (flush / runDaily / stop for main.ts and tests) */
  return Object.assign(handler, { telemetry });
}

export type { Hub, PartyService, PvpService };
