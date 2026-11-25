import type { LearnEvent, SaveEnvelope, SubscriptionInfo } from '../../src/core/api/api';

export interface User { id: string; phone: string; createdAt: number }
export interface CodeRecord { phone: string; hash: string; expiresAt: number; attempts: number; sentAt: number }
export interface Store {
  userByPhone(phone: string): User | undefined;
  createUser(phone: string, now: number): User;
  putCode(record: CodeRecord): void;
  getCode(phone: string): CodeRecord | undefined;
  deleteCode(phone: string): void;
  countCodesSince(phone: string, since: number): number;
  recordCodeSent(phone: string, at: number): void;
  countIpCodesSince(ip: string, since: number): number;
  recordIpCode(ip: string, at: number): void;
  getSession(userId: string): { tokenHash: string; expiresAt: number; lastSeen: number } | undefined;
  replaceSession(userId: string, tokenHash: string, expiresAt: number, now: number): void;
  sessionByToken(tokenHash: string): { user: User; expiresAt: number; lastSeen: number } | undefined;
  sessionByUser(userId: string): { tokenHash: string; expiresAt: number; lastSeen: number } | undefined;
  wasKicked(tokenHash: string): boolean;
  touchSession(userId: string, expiresAt: number, now: number): void;
  deleteSession(userId: string): void;
  getSave(userId: string): SaveEnvelope | undefined;
  putSave(userId: string, save: SaveEnvelope): void;
  addSaveHistory(userId: string, save: SaveEnvelope, now: number): void;
  saveHistory(userId: string): SaveEnvelope[];
  initSubscription(userId: string, info: SubscriptionInfo): void;
  getSubscription(userId: string): SubscriptionInfo | undefined;
  putSubscription(userId: string, info: SubscriptionInfo): void;
  addLearnEvents(userId: string, events: LearnEvent[]): void;
  learnEvents(userId: string, since: number): LearnEvent[];
  claimName(key: string, playerId: string): boolean;
  namesFor(playerId: string): string[];
  nameOwner(key: string): string | undefined;
  close?(): void;
}
