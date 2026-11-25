/* Backend interface (GDD §12.3; online rules: docs/architecture/online-server-spec.md §1.1). The signatures are fixed:
   the server (server/) and the HTTP client (http.ts) both follow them, and mock.ts implements them in memory for tests.
   Every account must log in with a phone number and a code; one account plays in one place only (a new login kicks the
   old session); the save lives only on the server. */
import type { Manifest } from '../data/types';

export type SubStatus = 'trial' | 'active' | 'expired';
export interface SubscriptionInfo { status: SubStatus; trialEndsAt: number; expiresAt: number | null; plan: string | null }
/** the server's copy of the save: `rev` goes up by one on every write */
export interface SaveEnvelope { version: number; rev: number; updatedAt: number; data: unknown }
export interface LearnEvent { itemId: string; questionType: string; correct: boolean; ms: number; at: number }
export interface Summary { minutes: number; mastered: { words: number; sentences: number; grammar: number }; accuracy: number }
/** a logged-in session; `phone` is masked (138****5678) */
export interface Session { userId: string; token: string; phone: string }

/** claimName: somebody else already has this name (409 name_taken) */
export class NameTakenError extends Error { constructor(public taken: string) { super('409 name taken: ' + taken); } }
/** putSave: the server copy changed since baseRev (409 conflict); `server` is the server's copy */
export class ConflictError extends Error { constructor(public server: SaveEnvelope) { super('409 save conflict'); } }
/** 401: kicked = this account logged in somewhere else; expired = unused for 30 days; invalid = unknown token */
export class AuthError extends Error { constructor(public code: 'kicked' | 'expired' | 'invalid') { super('401 ' + code); } }
/** the server cannot be reached (network down, timeout): the game must not go on until it is back */
export class OfflineError extends Error { constructor(message = 'offline') { super(message); } }
/** 426: this client is older than the server accepts */
export class ClientTooOldError extends Error { constructor(public minVersion: number) { super('426 client too old, need ' + minVersion); } }
/** act: the server refused the action (422 bad_action with `code`, e.g. 'already_claimed', 'too_fast'), or 402 'locked' */
export class ActionError extends Error { constructor(public code: string, public detail?: string) { super('action refused: ' + code); } }
/** what POST /api/act gives back: the new revision, the whole new save and the action's own result (online-server-spec §2.1) */
export interface ActResult<R = unknown> { rev: number; updatedAt: number; save: unknown; result: R }
/** sendCode / login failures; retryAfterMs with rate_limited */
export class SmsError extends Error {
  constructor(public code: 'bad_phone' | 'rate_limited' | 'bad_code' | 'expired_code' | 'too_many_attempts', public retryAfterMs?: number) { super(code); }
}

export interface Api {
  /** send a login code by SMS; devCode only from the development SMS sender */
  sendCode(phone: string): Promise<{ retryAfterMs: number; devCode?: string }>;
  /** log in (a new phone number is registered on the spot); any other session of this account is kicked */
  login(phone: string, code: string): Promise<Session>;
  /** check the stored token (throws AuthError) */
  resume(): Promise<Session>;
  logout(): Promise<{ ok: true }>;
  /** heartbeat every 10 s: throws AuthError('kicked') once another device logs in, OfflineError when unreachable */
  ping(): Promise<{ serverTime: number }>;
  getSubscription(): Promise<SubscriptionInfo>;
  /** mock payment: starts a plan now */
  purchase(plan: string, days: number): Promise<SubscriptionInfo>;
  /** null when the account has no save yet */
  getSave(): Promise<SaveEnvelope | null>;
  /** throws ConflictError when the server copy is not at baseRev (0 = no save yet) */
  putSave(baseRev: number, data: unknown): Promise<{ rev: number; updatedAt: number }>;
  /** run a rule on the server (online-server-spec §2.2) with its own dice; throws ConflictError (not at baseRev) or ActionError */
  act(name: string, args: unknown, baseRev: number): Promise<ActResult>;
  getManifest(): Promise<Manifest>;
  postLearnEvents(events: LearnEvent[]): Promise<{ ok: true }>;
  getSummary(days: number): Promise<Summary>;
  /** hero names are unique across all players (GDD §5.0). Which of these names are still free, by name.
     Names compare by nameKey (case and symbols do not count). Used for the typed name and to pick random names. */
  checkNames(names: string[]): Promise<Record<string, boolean>>;
  /** take `name` for `playerId`, letting go of the player's old name; throws NameTakenError when another player has it.
     Claiming the name the player already has is fine. */
  claimName(playerId: string, name: string): Promise<{ ok: true }>;
}
