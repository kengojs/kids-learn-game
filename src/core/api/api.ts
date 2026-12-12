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
/** a logged-in session; `phone` is masked (138****5678); `hasPassword` = a password is set (phone + password login works) */
export interface Session { userId: string; token: string; phone: string; hasPassword?: boolean }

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
/** passwordLogin / setPassword failures: no_password = this phone has no password (or no account) yet; bad_password with
    the tries left; locked = too many wrong tries, retryAfterMs until it opens; weak_password = breaks the rules (password.ts) */
export class PasswordError extends Error {
  constructor(public code: 'no_password' | 'bad_password' | 'locked' | 'weak_password', public retryAfterMs?: number, public triesLeft?: number) { super(code); }
}

/** online social: a player's public card (no phone / secrets) */
export interface PlayerCard { playerId: string; name: string; avatar: string; level: number; online: boolean;
  /** 头像 (2026-12-12): the portrait they picked (config faces id), if any */
  face?: string }
export interface FriendList { friends: PlayerCard[]; incoming: PlayerCard[]; outgoing: PlayerCard[] }
/** the leaderboards: 地宫闯关 (highest floor cleared) and, since 2026-12-04, 无尽 ranked floor by floor (a run on floor 1
    and one on floor 50 are not the same thing, so each floor is its own board and shows its top 3) */
/** dungeon = highest 地宫 floor cleared; endless = the best 无尽 waves, one board per floor (stored as `endless:<floor>`);
    pk = PK 挑战榜 points (battle/pk.ts, 2026-12-04) */
export type RankBoard = 'dungeon' | 'endless' | 'pk';
/** the store's key for a board: a RankBoard, or `endless:<floor>` for one floor of the 无尽 board */
export type RankKey = RankBoard | `endless:${number}`;
export type RankPeriod = 'day' | 'all';
export type RankScope = 'all' | 'friends';
/** rank 0 = not on the board yet (the PK board lists such players too, so there is always someone to challenge) */
export interface RankRow { rank: number; value: number; player: PlayerCard }
export interface RankPage { board: RankBoard; period: RankPeriod; scope: RankScope; rows: RankRow[]; me: RankRow | null;
  /** the 无尽 board: one group per floor (highest first), each its top cfg.endlessRankPerFloor (3) and this player's row there.
      `me` is then this player's best floor (meFloor) */
  floors?: { floor: number; rows: RankRow[]; me: RankRow | null }[]; meFloor?: number }
export interface PartyMember { player: PlayerCard; ready: boolean; connected: boolean }
export type PartyBattle =
  | { kind: 'region'; regionId: string; battleId: string; name: string; recLevel: number }
  /** floor = chosen (lobby) or locked fight floor; maxFloor = min member topFloor (party-dungeon-spec §7) */
  | { kind: 'dungeon'; floor: number; maxFloor: number; name: string; recLevel: number; fight: number; fights: number }
  /** 首领挑战 (GDD §10.1.1): the story boss battle and the difficulty tier, fixed when the party is made */
  | { kind: 'boss'; regionId: string; battleId: string; tier: number; name: string; recLevel: number }
  /** 统一组队 (2026-12-12): a team made first, before the host picks where to fight (野外 / 地宫 / 首领) */
  | { kind: 'open'; name: string; recLevel: number };
/** where the host takes the team (POST /api/party/target): a 野外 field battle, a 地宫 floor, or a boss at a tier.
    Story battles are never team fights. */
export type PartyTarget =
  | { kind: 'region'; regionId: string; battleId: string }
  | { kind: 'dungeon'; floor?: number }
  | { kind: 'boss'; battleId: string; tier: number };
export interface PartyView {
  id: string; hostId: string; battle: PartyBattle;
  members: PartyMember[]; state: 'lobby' | 'fighting' | 'over';
}
/* ---- 实时 PK 竞技场 (GDD §12.3.5) ---- */
/** the 接受 PK switch: off (default; nobody can find or invite me), only friends, or everybody (the lobby, quick match) */
export type PvpMode = 'off' | 'friends' | 'all';
/** a player as the arena shows them: the public card plus 段位分 and 段位 id */
export interface PvpCard extends PlayerCard { rating: number; tier: string }
export interface PvpInviteView { inviteId: string; from: PvpCard; to: PvpCard; expiresAt: number }
/** a match: found (both must press 开始 before readyBy), fighting, or over */
export interface PvpMatchView { matchId: string; state: 'found' | 'fighting' | 'over'; foe: PvpCard; readyBy: number; ready: boolean; foeReady: boolean }
/** my arena state: the switch, queue, invites in and out, the match, invites left today, my blocks */
export interface PvpStatus {
  mode: PvpMode; autoOff: boolean; queued: boolean; queuedAt: number;
  inviteOut: PvpInviteView | null; inviteIn: PvpInviteView | null; match: PvpMatchView | null;
  invitesLeft: number; blocked: PvpCard[];
}
/** a question the server asks in a PK round: like learn/questions.ts Question, but without its answer */
export interface PvpQuestion {
  itemId: string; kind: string; stage: number; source: string; type: string; mode: 'choice' | 'arrange'; title: string;
  prompt: Record<string, unknown>; options?: string[]; optionsAreEmoji?: boolean; optionsZh?: string[]; tiles?: string[]; joiner?: '' | ' '; need?: number;
}
/** the server's verdict on an answer, with the answer to show */
export interface PvpJudge { correct: boolean; answer: string; reveal: string; say?: string }
/** how a PK fight ended: knocked out, the other did not play (afk), dropped and did not come back, left, the round limit,
    or called off (nobody won, nothing counted) */
export type PvpEndWhy = 'ko' | 'afk' | 'drop' | 'leave' | 'rounds' | 'void';
export type PvpReportReason = 'name' | 'spam' | 'afk';
/** what a fight did to my record (battle/pvp.ts PvpSettle) */
export interface PvpSettleView { result: 'win' | 'lose' | 'draw'; honor: number; ratingBefore: number; rating: number; tierBefore: string; tier: string; scored: boolean; why: string; removed: string[] }

/** one server push (SSE `event:` name = type); online-server-spec §3.1 */
export type ServerEvent =
  | { type: 'hello'; serverTime: number }
  | { type: 'friends'; list: FriendList }
  | { type: 'invite'; inviteId: string; from: PlayerCard; party: PartyView; expiresAt: number }
  | { type: 'party'; party: PartyView | null }
  | { type: 'round'; partyId: string; round: number; battle: unknown; deadline: number; waiting: string[] }
  | { type: 'submitted'; partyId: string; waiting: string[] }
  | { type: 'events'; partyId: string; events: unknown[]; battle: unknown }
  | { type: 'end'; partyId: string; result: 'win' | 'lose'; mine: ActResult }
  | { type: 'save'; rev: number; updatedAt: number; save: unknown }
  | { type: 'kicked' }
  /* 实时 PK (GDD §12.3.5) */
  | { type: 'pvpInvite'; invite: PvpInviteView }
  | { type: 'pvpInviteGone'; inviteId: string; why: 'declined' | 'expired' | 'cancelled' | 'accepted' | 'busy' }
  | { type: 'pvpMatch'; match: PvpMatchView | null }
  /** `battle` is the fight as I see it (my side = allies); `foeDone` = the other side has given its orders */
  | { type: 'pvpRound'; matchId: string; round: number; battle: unknown; deadline: number; foeDone: boolean; afk: number; /** my orders for this round are already in (sent, or the server guarded for me while I was away) */ meDone?: boolean }
  | { type: 'pvpSubmitted'; matchId: string; foeDone: boolean }
  | { type: 'pvpEvents'; matchId: string; events: unknown[]; battle: unknown }
  | { type: 'pvpEnd'; matchId: string; result: 'win' | 'lose' | 'draw'; why: PvpEndWhy; settle: PvpSettleView | null; mine: ActResult | null };

/** 意见反馈 (GDD §12.3.4): what the child sends. images = JPEG / PNG as base64 (data URL head allowed), at most FEEDBACK_LIMITS.maxImages; the
    server checks and rebuilds them (server/feedback.ts). Refusals come back as ActionError with a child-friendly detail. */
export const FEEDBACK_LIMITS = { textMin: 2, textMax: 500, maxImages: 3, imageMaxBytes: 800 * 1024 } as const;
export interface FeedbackInput { kind: 'bug' | 'idea'; text: string; images: string[]; context?: { scene?: string; device?: string } }

export interface Api {
  /** send a login code by SMS; devCode only from the development SMS sender */
  sendCode(phone: string): Promise<{ retryAfterMs: number; devCode?: string }>;
  /** log in (a new phone number is registered on the spot); any other session of this account is kicked */
  login(phone: string, code: string): Promise<Session>;
  /** log in with phone + password (only for an account that set one); kicks other sessions like login */
  passwordLogin(phone: string, password: string): Promise<Session>;
  /** set or change the logged-in account's password (6–20 characters, password.ts); throws PasswordError('weak_password') */
  setPassword(password: string): Promise<{ ok: true }>;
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

  /** send a bug report or an idea (GDD §12.3.4); throws ActionError (too_fast, too_many, bad_text, bad_image …) */
  sendFeedback(f: FeedbackInput): Promise<{ ok: true; id: string }>;

  /* ---- online social (online-server-spec §3) ---- */
  getFriends(): Promise<FriendList>;
  /** look up by hero name; throws ActionError with codes from §3.2 */
  requestFriend(name: string): Promise<{ ok: true }>;
  respondFriend(playerId: string, accept: boolean): Promise<{ ok: true }>;
  removeFriend(playerId: string): Promise<{ ok: true }>;
  getRank(board: RankBoard, period: RankPeriod, scope: RankScope): Promise<RankPage>;
  createParty(regionId: string, battleId: string): Promise<PartyView>;
  /** 组队挑战地宫（party-dungeon-spec）；mock 同 createParty 一样拒绝 */
  createDungeonParty(): Promise<PartyView>;
  /** 首领挑战 party: every member must have that boss's tier open (GDD §10.1.1) */
  createBossParty(battleId: string, tier: number): Promise<PartyView>;
  /** 统一组队 (2026-12-12): a team with no target yet; the host picks it with setPartyTarget */
  createOpenParty(): Promise<PartyView>;
  /** host, lobby only: where the team fights next (every member must have it open) */
  setPartyTarget(partyId: string, target: PartyTarget): Promise<PartyView>;
  /** host, lobby only: pick dungeon floor 1..maxFloor (party-dungeon-spec §7) */
  setPartyFloor(partyId: string, floor: number): Promise<PartyView>;
  inviteToParty(partyId: string, playerId: string): Promise<{ ok: true }>;
  answerInvite(inviteId: string, accept: boolean): Promise<PartyView | null>;
  leaveParty(partyId: string): Promise<{ ok: true }>;
  /** host only; everyone must be ready */
  startParty(partyId: string): Promise<{ ok: true }>;
  setReady(partyId: string, ready: boolean): Promise<{ ok: true }>;
  /** submit this round's commands for my units; optional answer when a command needs a question */
  partyCommand(partyId: string, round: number, cmds: Record<string, unknown>, answer?: { itemId: string; source: string; questionType: string; correct: boolean; ms: number }): Promise<{ ok: true }>;
  /** current party + in-progress round (nulls when not in a party / not fighting) */
  getParty(): Promise<{ party: PartyView | null; round: Extract<ServerEvent, { type: 'round' }> | null }>;
  /* ---- 实时 PK 竞技场 (GDD §12.3.5); refusals are ActionError with a child-friendly detail ---- */
  pvpStatus(): Promise<PvpStatus>;
  pvpSetMode(mode: PvpMode): Promise<PvpStatus>;
  /** online players who accept everybody, near my level, nearest rating first */
  pvpLobby(): Promise<PvpCard[]>;
  pvpInvite(playerId: string): Promise<PvpInviteView>;
  pvpCancelInvite(): Promise<{ ok: true }>;
  pvpAnswerInvite(inviteId: string, accept: boolean): Promise<{ ok: true }>;
  /** join (true) or leave (false) quick match */
  pvpQueue(join: boolean): Promise<PvpStatus>;
  /** press 开始 on a found match */
  pvpReady(matchId: string): Promise<{ ok: true }>;
  /** this round's question for me (the same one if asked again); null = nothing to ask */
  pvpQuestion(matchId: string, round: number): Promise<PvpQuestion | null>;
  /** my orders for this round; `choice` = my answer to the round's question when an order needs one (the server judges it) */
  pvpCommand(matchId: string, round: number, cmds: Record<string, unknown>, choice?: string): Promise<{ ok: true; judge: PvpJudge | null }>;
  pvpLeave(matchId: string): Promise<{ ok: true }>;
  /** the match I am in and its current round (after a reload or a reconnect) */
  pvpCurrent(): Promise<{ match: PvpMatchView | null; round: Extract<ServerEvent, { type: 'pvpRound' }> | null }>;
  pvpBlock(playerId: string, on: boolean): Promise<PvpStatus>;
  pvpReport(playerId: string, reason: PvpReportReason): Promise<{ ok: true }>;

  /** open the push stream; calls onEvent for each event until close() or the server ends it */
  openEvents(onEvent: (e: ServerEvent) => void, onClose: (why: 'closed' | 'kicked' | 'error') => void): { close(): void };
}
