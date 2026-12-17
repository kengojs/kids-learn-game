/* POST /api/telemetry/events (admin console §4.3): the few things only the device knows — app open / hide / show / close,
   the scene entered, client errors. Untrusted: names are whitelisted, payloads reduced to known fields, sizes capped and
   each player limited per minute. The server's own clock is the time that counts. */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { fail, json, readBody } from '../http';
import type { AuthenticatedUser } from './auth';
import type { Store } from '../store/types';
import { fingerprint, type Telemetry } from '../analytics/telemetry';
import type { EventRow } from '../analytics/db';

/** limits: events per batch, body bytes, events per player per minute, error text length */
export const TELEMETRY_LIMITS = { batch: 20, bytes: 16 * 1024, perMinute: 120, text: 2000 };
export const PLATFORMS = ['web', 'android', 'ios'];
const SCENE = /^[A-Za-z][A-Za-z0-9_]{0,31}$/;

type Clean = { name: string; payload: Record<string, unknown> } | null;
/** one client event reduced to its whitelisted fields, or null when it is not one we take */
export function cleanClientEvent(raw: unknown): Clean {
  if (!raw || typeof raw !== 'object') return null;
  const e = raw as Record<string, unknown>, p = (e.payload && typeof e.payload === 'object' ? e.payload : {}) as Record<string, unknown>;
  const text = (v: unknown) => typeof v === 'string' ? v.slice(0, TELEMETRY_LIMITS.text) : undefined;
  switch (e.name) {
    case 'app_open': return { name: e.name, payload: { cold: p.cold === true } };
    case 'app_hide': case 'app_show': case 'app_close': return { name: e.name, payload: {} };
    case 'scene_enter': return typeof p.scene === 'string' && SCENE.test(p.scene) ? { name: e.name, payload: { scene: p.scene } } : null;
    case 'error': {
      const message = text(p.message);
      if (!message) return null;
      const scene = typeof p.scene === 'string' && SCENE.test(p.scene) ? p.scene : undefined;
      return { name: e.name, payload: { message, stack: text(p.stack), scene } };
    }
    default: return null;
  }
}

export interface TelemetryRouteDeps { store: Store; telemetry: Telemetry; clock: () => number }

/** handle POST /api/telemetry/events { events: [{ name, at, payload }], platform? } → { accepted } */
export async function handleTelemetry(req: IncomingMessage, res: ServerResponse, path: string, user: AuthenticatedUser, deps: TelemetryRouteDeps): Promise<boolean> {
  if (path !== '/api/telemetry/events' || req.method !== 'POST') return false;
  const body = await readBody(req, TELEMETRY_LIMITS.bytes);
  const list = Array.isArray(body?.events) ? body.events.slice(0, TELEMETRY_LIMITS.batch) : null;
  if (!list) { fail(res, 422, 'bad_events'); return true; }
  const clean = list.map((e: unknown) => ({ raw: e as any, c: cleanClientEvent(e) })).filter((x: { c: Clean }) => x.c);
  const n = deps.telemetry.clientAllowance(user.userId, clean.length, TELEMETRY_LIMITS.perMinute);
  const now = deps.clock(), version = Number(req.headers['x-client-version']) || null;
  const platform = typeof body.platform === 'string' && PLATFORMS.includes(body.platform) ? body.platform : null;
  const rows: EventRow[] = [];
  try {
    for (const { raw, c } of clean.slice(0, n)) {
      const clientAt = Number.isFinite(raw.at) ? Math.round(raw.at) : null;
      if (c!.name === 'error') {
        const p = c!.payload as { message: string; stack?: string; scene?: string };
        deps.store.analytics().addError({ source: 'client', userId: user.userId, fingerprint: fingerprint('client', p.scene ?? '', p.message, p.stack),
          message: p.message, stack: p.stack ?? null, context: p.scene ?? null, clientVersion: version, platform, at: now });
      } else rows.push({ source: 'client', name: c!.name, userId: user.userId, at: now, clientAt, clientVersion: version, platform, payload: c!.payload });
    }
    deps.store.analytics().addEvents(rows);
  } catch (e) { console.error('[telemetry] client events failed', e); }
  // never an error the device has to handle: what was over the limit is simply dropped
  json(res, 200, { accepted: n });
  return true;
}
