/* Backend interface (GDD §12.3). The signatures are fixed; today the only implementation is the
   localStorage mock in mock.ts. A real backend replaces createMockApi with an HTTP client and nothing else changes. */
import type { Manifest } from '../data/types';

export type SubStatus = 'trial' | 'active' | 'expired';
export interface SubscriptionInfo { status: SubStatus; trialEndsAt: number; expiresAt: number | null; plan: string | null }
export interface SaveEnvelope { version: number; updatedAt: number; data: unknown }
export interface LearnEvent { itemId: string; questionType: string; correct: boolean; ms: number; at: number }
export interface Summary { minutes: number; mastered: { words: number; sentences: number; grammar: number }; accuracy: number }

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
}
