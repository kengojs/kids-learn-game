/* Backend interface (GDD §12.3). The signatures are fixed; today the only implementation is the
   localStorage mock in mock.ts. A real backend replaces createMockApi with an HTTP client and nothing else changes. */
import type { Manifest } from '../data/types';

export type SubStatus = 'trial' | 'active' | 'expired';
export interface SubscriptionInfo { status: SubStatus; trialEndsAt: number; expiresAt: number | null; plan: string | null }
export interface SaveEnvelope { version: number; updatedAt: number; data: unknown }
export interface LearnEvent { itemId: string; questionType: string; correct: boolean; ms: number; at: number }
export interface Summary { minutes: number; mastered: { words: number; sentences: number; grammar: number }; accuracy: number }

/** claimName: somebody else already has this name */
export class NameTakenError extends Error { constructor(public taken: string) { super('409 name taken: ' + taken); } }

export class ConflictError extends Error { constructor(public server: SaveEnvelope) { super('409 save conflict'); } }

export interface Api {
  authDevice(deviceId: string): Promise<{ userId: string; token: string }>;
  getSubscription(): Promise<SubscriptionInfo>;
  /** mock payment: starts a plan now */
  purchase(plan: string, days: number): Promise<SubscriptionInfo>;
  getSave(): Promise<SaveEnvelope | null>;
  /** throws ConflictError when the server copy changed since baseUpdatedAt */
  putSave(baseUpdatedAt: number, data: unknown): Promise<{ updatedAt: number }>;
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
