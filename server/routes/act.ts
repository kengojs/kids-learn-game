import type { IncomingMessage, ServerResponse } from 'node:http';
import { randomInt } from 'node:crypto';
import { migrate, newSave, dayOf, SaveTooNewError, type SaveData } from '../../src/core/progress/save';
import { runAction, tidySave, ActError, type ActCtx } from '../../src/core/actions';
import { makeRng } from '../../src/core/rng';
import type { Store } from '../store/types';
import type { AuthenticatedUser } from './auth';
import { currentSubscription } from '../subscription';
import { fail, json, readBody } from '../http';
import type { Hub } from '../hub';
import { commitSave } from '../commit';
import { ANSWER_CONTEXTS, type Telemetry } from '../analytics/telemetry';

const DAY = 86_400_000;
export interface ActDeps { store: Store; bodyMax: number; clock: () => number; trialDays?: number; devCheats?: boolean; hub?: Hub; telemetry?: Telemetry }

/** the server's "now" for this save: its own clock (the save's debug clock only with DEV_CHEATS=1); `self` = the player
    acting, so a PK never finds the player themself as the opponent */
export function serverCtx(data: SaveData, time: number, deps: ActDeps, self?: string): ActCtx {
  const now = time + (deps.devCheats ? (data.settings.clockOffsetDays || 0) * DAY : 0);
  return { rng: makeRng(randomInt(2 ** 32)), now, day: dayOf(now), dev: !!deps.devCheats, nameOwner: key => deps.store.nameOwner(key),
    pkOpponent: id => pkOpponentSave(deps.store, id, self) };
}

/** another player's save for a PK fight (battle/pk.ts); null for oneself, an unknown id or a save that does not read */
export function pkOpponentSave(store: Store, id: string, self?: string): SaveData | null {
  if (!id || id === self) return null;
  const env = store.getSave(id);
  if (!env) return null;
  try { return migrate(env.data); } catch { return null; }
}

/** daily upkeep (online-server-spec §2.4) plus the subscription as the server has it, so the device's paywall agrees */
export function upkeep(data: SaveData, user: AuthenticatedUser, ctx: ActCtx, deps: ActDeps): SaveData {
  tidySave(data, ctx);
  const sub = currentSubscription(deps.store, user.userId, user.time, deps.trialDays);
  data.subscription = { status: sub.status, trialEndsAt: sub.trialEndsAt, expiresAt: sub.expiresAt, plan: sub.plan };
  return data;
}

/** the learn_events row a counted learn.answer makes (the parent report reads these); null for any other action */
export function answerEvent(name: string, args: unknown, at: number) {
  if (name !== 'learn.answer' || !args || typeof args !== 'object') return null;
  const a = args as Record<string, unknown>;
  if (typeof a.itemId !== 'string' || typeof a.questionType !== 'string') return null;
  return { itemId: a.itemId, questionType: a.questionType, correct: a.correct === true, ms: Math.max(0, Math.round(Number(a.ms) || 0)), at };
}

/** where a learn.answer came from (args.context, stage D clients); null when missing or unknown */
export function answerContext(args: unknown): string | null {
  const c = args && typeof args === 'object' ? (args as Record<string, unknown>).context : undefined;
  return typeof c === 'string' && ANSWER_CONTEXTS.includes(c) ? c : null;
}

/** POST /api/act { name, args, baseRev }: run one action on the server's copy of the save (§2.1). */
export async function handleAct(req: IncomingMessage, res: ServerResponse, path: string, user: AuthenticatedUser, deps: ActDeps): Promise<boolean> {
  if (path !== '/api/act' || req.method !== 'POST') return false;
  const body = await readBody(req, deps.bodyMax);
  if (typeof body.name !== 'string' || !Number.isInteger(body.baseRev) || body.baseRev < 0) { fail(res, 422, 'bad_action', 'bad request', { code: 'bad_request' }); return true; }
  const time = deps.clock();
  if (currentSubscription(deps.store, user.userId, user.time, deps.trialDays).status === 'expired') { fail(res, 402, 'locked'); return true; }
  const current = deps.store.getSave(user.userId);
  if ((current?.rev ?? 0) !== body.baseRev) { fail(res, 409, 'conflict', 'save conflict', { server: current }); return true; }
  let data: SaveData;
  try { data = current ? migrate(current.data) : newSave(time); }
  catch (error) {
    if (error instanceof SaveTooNewError) { fail(res, 422, 'save_too_new', 'save too new', { version: error.version }); return true; }
    throw error;
  }
  const ctx = serverCtx(data, time, deps, user.userId);
  upkeep(data, user, ctx, deps);
  let out;
  try { out = runAction(data, body.name, body.args ?? {}, ctx); }
  catch (error) {
    if (error instanceof ActError) {
      // a refused battle settle is still a fight that happened (reply-01 §1.4)
      deps.telemetry?.rejected(user.userId, body.name, body.args, error.code, time);
      fail(res, 422, 'bad_action', error.detail ?? error.code, { code: error.code, detail: error.detail }); return true;
    }
    throw error;
  }
  const next = commitSave(deps, user.userId, current, out.save, time, { source: 'act', name: body.name, args: body.args, result: out.result, before: data });
  // the parent report's answer log rides along with learn.answer: one request per answer instead of two (2026-12-04)
  const ev = answerEvent(body.name, body.args, ctx.now);
  if (ev) deps.store.addLearnEvents(user.userId, [ev], answerContext(body.args));
  json(res, 200, { rev: next.rev, updatedAt: next.updatedAt, save: out.save, result: out.result });
  return true;
}
