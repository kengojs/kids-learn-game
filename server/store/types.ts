import type { AnalyticsDb } from '../analytics/db';
import type { AdminDb } from '../admin/db';
import type { LearnEvent, PvpMode, RankKey, SaveEnvelope, SubscriptionInfo } from '../../src/core/api/api';

export interface User { id: string; phone: string; createdAt: number }
/** a password login: scrypt hash (`scrypt$<salt>$<hash>`), wrong tries in a row and the lock's end (0 = not locked) */
export interface PasswordRecord { hash: string; fails: number; lockedUntil: number }
export interface CodeRecord { phone: string; hash: string; expiresAt: number; attempts: number; sentAt: number }
/** friends table: one row per pair with a < b */
export interface FriendRow { a: string; b: string; since: number }
export interface FriendRequestRow { fromId: string; toId: string; at: number }
/** periodKey = 'all' or the server day number as string */
export interface RankEntry { board: RankKey; periodKey: string; playerId: string; value: number; at: number }
/** one piece of player feedback (GDD §12.3.4); text already cleaned by server/feedback.ts */
export interface FeedbackRow { id: string; userId: string; kind: 'bug' | 'idea'; text: string; context: Record<string, string | number>; at: number }
/** a picture already checked and rebuilt (server/feedback.ts cleanImage) */
export interface FeedbackImageRow { type: 'png' | 'jpeg'; width: number; height: number; bytes: Buffer }
export interface Store {
  userByPhone(phone: string): User | undefined;
  createUser(phone: string, now: number): User;
  /** the account's password, or undefined when it has none (password login is optional) */
  getPassword(userId: string): PasswordRecord | undefined;
  /** set or replace the password; clears wrong tries and the lock */
  setPassword(userId: string, hash: string): void;
  putPasswordFails(userId: string, fails: number, lockedUntil: number): void;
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
  /** context: where the answers came from (battle, learn, tale …; reply-01 §2), null when unknown */
  addLearnEvents(userId: string, events: LearnEvent[], context?: string | null): void;
  learnEvents(userId: string, since: number): LearnEvent[];
  claimName(key: string, playerId: string): boolean;
  namesFor(playerId: string): string[];
  nameOwner(key: string): string | undefined;
  /** every user id that currently has a save (for rank backfill on startup) */
  allUserIds(): string[];

  /* ---- friends (online-server-spec §3.2) ---- */
  listFriends(playerId: string): FriendRow[];
  addFriend(a: string, b: string, since: number): void;
  removeFriend(a: string, b: string): void;
  areFriends(a: string, b: string): boolean;
  friendCount(playerId: string): number;
  listRequestsFrom(playerId: string): FriendRequestRow[];
  listRequestsTo(playerId: string): FriendRequestRow[];
  getRequest(fromId: string, toId: string): FriendRequestRow | undefined;
  putRequest(fromId: string, toId: string, at: number): void;
  deleteRequest(fromId: string, toId: string): void;
  /** drop oldest requests addressed to `toId` beyond `keep` */
  trimIncomingRequests(toId: string, keep: number): void;
  countRequestsFromSince(fromId: string, since: number): number;

  /* ---- ranks (online-server-spec §3.3) ---- */
  /** write only when value grows; returns true when a new high was stored */
  putRank(board: RankKey, periodKey: string, playerId: string, value: number, at: number): boolean;
  getRank(board: RankKey, periodKey: string, playerId: string): RankEntry | undefined;
  /** top N by value desc, then at asc; value 0 never stored */
  topRanks(board: RankKey, periodKey: string, limit: number, onlyPlayerIds?: string[]): RankEntry[];
  /** 1-based place among everyone on this board/period (or among onlyPlayerIds); null if no entry */
  rankPlace(board: RankKey, periodKey: string, playerId: string, onlyPlayerIds?: string[]): number | null;
  /** the boards of this period whose key starts with `prefix` (e.g. every `endless:<floor>`) */
  rankBoards(prefix: string, periodKey: string): RankKey[];

  /* ---- 实时 PK 竞技场 (GDD §12.3.5) ---- */
  /** the 接受 PK switch (undefined = never set: off); autoOff = the server lowered it after reports */
  getPvpPrefs(userId: string): { mode: PvpMode; autoOff: boolean } | undefined;
  putPvpPrefs(userId: string, mode: PvpMode, autoOff: boolean, at: number): void;
  /** the players this one blocked */
  listPvpBlocks(userId: string): string[];
  /** has either of the two blocked the other */
  pvpBlocked(a: string, b: string): boolean;
  addPvpBlock(userId: string, target: string, at: number): void;
  removePvpBlock(userId: string, target: string): void;
  addPvpReport(reporter: string, target: string, reason: string, at: number): void;
  /** how many different players reported this one */
  pvpReporters(target: string): number;
  pvpReportsSince(reporter: string, since: number): number;
  hasPvpReport(reporter: string, target: string): boolean;

  /* ---- feedback (GDD §12.3.4) ---- */
  addFeedback(f: FeedbackRow, images: FeedbackImageRow[]): void;
  /** feedback sent since `since` by one user, or by everybody (null) */
  countFeedbackSince(userId: string | null, since: number): number;
  lastFeedbackAt(userId: string): number | null;
  /** newest first (the export tool) */
  listFeedback(limit: number): FeedbackRow[];
  feedbackImages(id: string): FeedbackImageRow[];

  /* ---- analytics (admin console stage A): the raw tables and the daily rollup ---- */
  analytics(): AnalyticsDb;
  /** admin console (stage B): admins, sessions, audit and the admin pages' reads */
  admin(): AdminDb;
  /** the database file (':memory:' in tests) */
  readonly path?: string;

  close?(): void;
}
