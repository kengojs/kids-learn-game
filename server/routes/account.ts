import type { IncomingMessage, ServerResponse } from 'node:http';
import { SAVE_VERSION, migrate, newSave, SaveTooNewError } from '../../src/core/progress/save';
import { nameKey } from '../../src/core/progress/names';
import type { LearnEvent, SaveEnvelope } from '../../src/core/api/api';
import type { Store } from '../store/types';
import type { AuthenticatedUser } from './auth';
import { fail, json, readBody } from '../http';
import { currentSubscription } from '../subscription';
import { mergeClientSave } from '../merge';
import { serverCtx, upkeep } from './act';

const DAY = 86_400_000;
const MAX_SAVE_BYTES = 1024 * 1024;
export interface DataRouteDeps { store: Store; bodyMax: number; clock: () => number; trialDays?: number; manifestPath?: string; devCheats?: boolean;
  /** POST /api/purchase may grant a plan without payment (ServerConfig.mockPurchase) */
  mockPurchase?: boolean;
  /** take an account's first save whole (a device's old local progress, brought along once); off = a fresh save plus the whitelisted fields */
  legacyImport?: boolean }

/** Dispatch authenticated save endpoints. */
export async function handleSave(req: IncomingMessage, res: ServerResponse, path: string, user: AuthenticatedUser, deps: DataRouteDeps): Promise<boolean> {
  if (path !== '/api/save') return false;
  if (req.method === 'GET') {
    const save = deps.store.getSave(user.userId);
    if (!save) { res.statusCode = 204; res.end(); return true; }
    // the daily upkeep (online-server-spec §2.4) is applied to what is sent; the stored copy gets it on the next write
    let data;
    try { data = migrate(save.data); }
    catch { json(res, 200, save); return true; }
    json(res, 200, { ...save, data: upkeep(data, user, serverCtx(data, deps.clock(), deps), deps) });
    return true;
  }
  if (req.method !== 'PUT') return false;
  const body = await readBody(req, deps.bodyMax);
  const data = body.data;
  if (Buffer.byteLength(JSON.stringify(data ?? null)) > MAX_SAVE_BYTES) { fail(res, 413, 'too_large'); return true; }
  if (!Number.isInteger(body.baseRev) || body.baseRev < 0 || !data || typeof data !== 'object') { fail(res, 422, 'bad_save'); return true; }
  if (typeof data.version !== 'number' || data.version < SAVE_VERSION) { fail(res, 422, 'bad_save'); return true; }
  let migrated;
  try { migrated = migrate(data); }
  catch (error) {
    if (error instanceof SaveTooNewError) fail(res, 422, 'save_too_new', 'save too new', { version: error.version });
    else fail(res, 422, 'bad_save');
    return true;
  }
  const current = deps.store.getSave(user.userId);
  if ((current?.rev ?? 0) !== body.baseRev) { fail(res, 409, 'conflict', 'save conflict', { server: current }); return true; }
  const time = deps.clock();
  const updatedAt = Math.max(time, (current?.updatedAt ?? 0) + 1);
  // an account's first save is taken whole only while legacy import is on (ALLOW_LEGACY_IMPORT, for the old local saves of
  // the test families; turn it off before going public). Otherwise, and after the first save, only the whitelisted fields
  // (§2.4) are taken: everything that is made or spent goes through POST /api/act
  let stored = migrated;
  if (!current && !deps.legacyImport) stored = mergeClientSave(newSave(time), data, { dev: deps.devCheats });
  if (!current && deps.legacyImport) delete (stored as { online?: unknown }).online; // server-only (battle tickets): never from a device
  if (current) {
    try { stored = mergeClientSave(migrate(current.data), data, { dev: deps.devCheats }); }
    catch (error) {
      if (error instanceof SaveTooNewError) { fail(res, 422, 'save_too_new', 'save too new', { version: error.version }); return true; }
      throw error;
    }
  }
  const next: SaveEnvelope = { version: SAVE_VERSION, rev: body.baseRev + 1, updatedAt, data: stored };
  if (current) deps.store.addSaveHistory(user.userId, current, time);
  deps.store.putSave(user.userId, next);
  json(res, 200, { rev: next.rev, updatedAt });
  return true;
}

/** Dispatch authenticated subscription, learning, report, and player-name endpoints. */
export async function handleAccount(req: IncomingMessage, res: ServerResponse, url: URL, user: AuthenticatedUser, deps: DataRouteDeps): Promise<boolean> {
  const { store } = deps;
  const time = user.time;
  if (req.method === 'GET' && url.pathname === '/api/subscription') { json(res, 200, currentSubscription(store, user.userId, time, deps.trialDays)); return true; }
  if (req.method === 'POST' && url.pathname === '/api/purchase') {
    // no real payment yet: the free grant is only for development (MOCK_PURCHASE=1 / DEV_CHEATS=1)
    if (!deps.mockPurchase) { fail(res, 403, 'purchase_disabled', '支付还没开通'); return true; }
    const body = await readBody(req, deps.bodyMax);
    if (typeof body.plan !== 'string' || !Number.isFinite(body.days) || body.days <= 0) { fail(res, 400, 'bad_purchase'); return true; }
    const subscription = currentSubscription(store, user.userId, time, deps.trialDays);
    const from = Math.max(time, subscription.expiresAt ?? 0);
    const next = { status: 'active' as const, trialEndsAt: subscription.trialEndsAt, expiresAt: from + body.days * DAY, plan: body.plan };
    store.putSubscription(user.userId, next);
    json(res, 200, next);
    return true;
  }
  if (req.method === 'GET' && url.pathname === '/api/content/manifest') {
    const fs = await import('node:fs/promises');
    json(res, 200, JSON.parse(await fs.readFile(deps.manifestPath ?? 'public/content/manifest.json', 'utf8')));
    return true;
  }
  if (req.method === 'POST' && url.pathname === '/api/learn/events') {
    const body = await readBody(req, deps.bodyMax);
    const events = Array.isArray(body) ? body : body.events;
    if (!Array.isArray(events) || events.some((event: unknown) => !validEvent(event))) { fail(res, 400, 'bad_events'); return true; }
    store.addLearnEvents(user.userId, events.slice(-5000));
    json(res, 200, { ok: true });
    return true;
  }
  if (req.method === 'GET' && url.pathname === '/api/report/summary') {
    const days = Math.max(1, Math.min(365, Number(url.searchParams.get('days') ?? 7)));
    const events = store.learnEvents(user.userId, time - days * DAY);
    json(res, 200, { minutes: Math.round(events.reduce((sum, event) => sum + event.ms, 0) / 60_000), mastered: { words: 0, sentences: 0, grammar: 0 }, accuracy: events.length ? events.filter(event => event.correct).length / events.length : 0 });
    return true;
  }
  if (req.method === 'POST' && url.pathname === '/api/names/check') {
    const body = await readBody(req, deps.bodyMax);
    if (!Array.isArray(body.names) || body.names.some((name: unknown) => typeof name !== 'string')) { fail(res, 400, 'bad_names'); return true; }
    json(res, 200, Object.fromEntries(body.names.map((name: string) => [name, !store.nameOwner(nameKey(name))])));
    return true;
  }
  if (req.method === 'POST' && url.pathname === '/api/names/claim') {
    const body = await readBody(req, deps.bodyMax);
    if (typeof body.playerId !== 'string' || typeof body.name !== 'string') { fail(res, 400, 'bad_name'); return true; }
    if (!store.claimName(nameKey(body.name), body.playerId)) { fail(res, 409, 'name_taken', 'name taken', { taken: body.name }); return true; }
    json(res, 200, { ok: true });
    return true;
  }
  return false;
}

function validEvent(value: unknown): value is LearnEvent {
  if (!value || typeof value !== 'object') return false;
  const event = value as LearnEvent;
  return typeof event.itemId === 'string' && typeof event.questionType === 'string' && typeof event.correct === 'boolean' && Number.isFinite(event.ms) && event.ms >= 0 && Number.isFinite(event.at);
}
