/* Party battles (online-server-spec §3.5). Ephemeral in-memory state; saves written on settle. */
import { randomBytes } from 'node:crypto';
import { G, cfg, region } from '../src/core/data/content';
import { SAVE_VERSION, migrate, newSave, setSave, addItem, S, type SaveData } from '../src/core/progress/save';
import { createBattle, beginRound, runRound, roundAsks, heroOf, partyOf, canUse, canSummon, potionsLeft, type Battle, type Command, type Commands } from '../src/core/battle/battle';
import { afterBattle } from '../src/core/progress/vitals';
import { battleRewards, answerRewardMul } from '../src/core/progress/adventure';
import { recordBattle, regionOpen } from '../src/core/progress/quests';
import { storyBattleWon } from '../src/story/story';
import { battleAllowed } from '../src/core/actions/battle';
import { learnAnswer } from '../src/core/actions/learn';
import { ActError } from '../src/core/actions/core';
import { makeRng } from '../src/core/rng';
import {
  dungeonUnlocked, dungeonOf, topFloor, floorLevel, partyDungeonBattle, claimFloorReward,
} from '../src/core/progress/dungeon';
import { featureLockText } from '../src/core/progress/features';
import { challengeBattle, challengeBoss, recordTierWin, tierCount, tierOf, tierOpen } from '../src/core/battle/challenge';
import { grant } from '../src/core/progress/adventure';
import type { ActResult, PartyBattle, PartyTarget, PartyView, ServerEvent, SaveEnvelope } from '../src/core/api/api';
import type { Store } from './store/types';
import type { Hub } from './hub';
import { playerCard } from './social/cards';
import { updateRanksFromSave } from './social/rank';
import { serverCtx, upkeep, type ActDeps } from './routes/act';

/** run `fn` with `save` as the live S(); restore whatever was live before */
function withLiveSave<T>(save: SaveData, fn: () => T): T {
  const prev = S();
  setSave(save);
  try { return fn(); }
  finally { setSave(prev); }
}

export class PartyError extends Error {
  constructor(public code: string, public detail: string, public status = 422) {
    super(detail);
  }
}

interface MemberState {
  playerId: string;
  ready: boolean;
  /** stream currently open */
  connected: boolean;
  /** when the push stream dropped; null while connected */
  droppedAt: number | null;
  /** left mid-fight: only afterBattle, no rewards */
  leftFight: boolean;
  /** forfeited rewards (left) */
  noReward: boolean;
  submitted: boolean;
  cmds: Commands;
  answerOk: boolean;
  /** this fight's questions and right answers (answerRewardMul cuts the reward of many wrong answers) */
  asked?: number;
  right?: number;
}

interface Invite {
  id: string;
  partyId: string;
  fromId: string;
  toId: string;
  expiresAt: number;
}

interface PartyState {
  id: string;
  hostId: string;
  /** region parties keep the fixed fight; dungeon parties store kind only — floor/maxFloor come from chosenFloor + members */
  battle: PartyBattle;
  members: MemberState[];
  state: PartyView['state'];
  battleLive: Battle | null;
  /** dungeon lobby: host-picked floor (1..maxFloor); clamped down when maxFloor drops; reset to maxFloor on returnToLobby */
  chosenFloor: number | null;
  /** floor locked in when a dungeon run starts (settle uses this, not a recompute) */
  fightFloor: number | null;
  /** dungeon: which fight of the floor (1..fights); 0 in lobby / region parties */
  fightIndex: number;
  round: number;
  deadline: number;
  lastActivity: number;
  /** playerId → correct for this round's question */
  correct: Record<string, boolean>;
}

export interface PartyDeps {
  store: Store;
  hub: Hub;
  clock: () => number;
  rng: () => number;
  actDeps: ActDeps;
  /** real timers for round / idle; tests may inject */
  setTimeout?: typeof setTimeout;
  clearTimeout?: typeof clearTimeout;
}

/** seconds offline in a fight before a member retreats (config partyRetreatSec) */
const retreatSec = () => cfg().partyRetreatSec ?? 90;

export class PartyService {
  private parties = new Map<string, PartyState>();
  private byPlayer = new Map<string, string>(); // playerId → partyId
  private invites = new Map<string, Invite>();
  private busy = new Set<string>(); // in solo battle (client can set via markBusy; optional)
  private roundTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private idleTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private nextFightTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly setTimeoutFn: typeof setTimeout;
  private readonly clearTimeoutFn: typeof clearTimeout;

  constructor(private deps: PartyDeps) {
    this.setTimeoutFn = deps.setTimeout ?? setTimeout.bind(globalThis);
    this.clearTimeoutFn = deps.clearTimeout ?? clearTimeout.bind(globalThis);
  }

  markBusy(playerId: string, busy: boolean) {
    if (busy) this.busy.add(playerId); else this.busy.delete(playerId);
  }

  /** tests / clock: process due round deadlines and idle dissolves */
  tick(now = this.deps.clock()) {
    for (const p of this.parties.values()) {
      if (p.state === 'fighting' && p.members.some(m => !m.connected && !m.leftFight)) this.maybeResolveRound(p);
      if (this.parties.get(p.id) !== p) continue;
      if (p.state === 'fighting' && p.deadline && now >= p.deadline) this.resolveRound(p);
      if (now - p.lastActivity >= (cfg().partyIdleMin ?? 10) * 60_000) this.dissolve(p, 'idle');
    }
    for (const [id, inv] of [...this.invites]) {
      if (inv.expiresAt <= now) this.invites.delete(id);
    }
  }

  onReconnect(playerId: string) {
    const p = this.partyOf(playerId);
    if (!p) return;
    const m = p.members.find(x => x.playerId === playerId);
    if (!m) return;
    m.connected = true;
    m.droppedAt = null;
    this.pushParty(p);
    if (p.state === 'fighting' && p.battleLive) {
      this.deps.hub.push(playerId, {
        type: 'round',
        partyId: p.id,
        round: p.round,
        battle: this.snapBattle(p.battleLive),
        deadline: p.deadline,
        waiting: this.waitingIds(p),
      });
    }
  }

  onStreamDrop(playerId: string) {
    const p = this.partyOf(playerId);
    if (!p) return;
    const m = p.members.find(x => x.playerId === playerId);
    if (!m) return;
    m.connected = false;
    m.droppedAt = this.deps.clock();
    this.pushParty(p);
    if (p.state !== 'fighting') return;
    this.maybeResolveRound(p);
    // look again once the grace time is over: then they count as dropped (auto-defend), and a fight everyone dropped is called off
    this.setTimeoutFn(() => {
      if (this.parties.get(p.id) === p && p.state === 'fighting') this.maybeResolveRound(p);
    }, (cfg().partyDropSec ?? 30) * 1000 + 50);
    // and once more after the retreat time: still away → they retreat from the fight (retreatLongDropped)
    this.setTimeoutFn(() => {
      if (this.parties.get(p.id) === p && p.state === 'fighting') this.maybeResolveRound(p);
    }, retreatSec() * 1000 + 50);
  }

  /** snapshot for reconnect / late join: current party view + in-progress round push, if any */
  currentOf(playerId: string): {
    party: PartyView | null;
    round: Extract<ServerEvent, { type: 'round' }> | null;
  } {
    const p = this.partyOf(playerId);
    if (!p) return { party: null, round: null };
    const m = p.members.find(x => x.playerId === playerId);
    if (!m || m.leftFight) return { party: null, round: null };
    const party = this.view(p);
    if (p.state === 'fighting' && p.battleLive) {
      return {
        party,
        round: {
          type: 'round',
          partyId: p.id,
          round: p.round,
          battle: this.snapBattle(p.battleLive),
          deadline: p.deadline,
          waiting: this.waitingIds(p),
        },
      };
    }
    return { party, round: null };
  }

  createParty(hostId: string, regionId: string, battleId: string): PartyView {
    if (this.byPlayer.has(hostId)) throw new PartyError('already_in_party', '你已经在一支队伍里了', 409);
    const save = this.loadSave(hostId);
    withLiveSave(save, () => {
      if (!regionOpen(save, regionId)) throw new PartyError('region_locked', '这个故事还没开放');
      if (!battleAllowed(regionId, battleId)) throw new PartyError('battle_locked', '这场战斗还不能打');
    });
    const def = region(regionId).battles[battleId];
    if (!def) throw new PartyError('bad_battle', '没有这场战斗', 404);
    const now = this.deps.clock();
    const id = 'pty_' + randomBytes(8).toString('hex');
    const p: PartyState = {
      id,
      hostId,
      battle: { kind: 'region', regionId, battleId, name: def.name, recLevel: def.recLevel },
      members: [{ playerId: hostId, ready: true, connected: this.deps.hub.online(hostId), droppedAt: null, leftFight: false, noReward: false, submitted: false, cmds: {}, answerOk: true }],
      state: 'lobby',
      battleLive: null,
      chosenFloor: null,
      fightFloor: null,
      fightIndex: 0,
      round: 0,
      deadline: 0,
      lastActivity: now,
      correct: {},
    };
    this.parties.set(id, p);
    this.byPlayer.set(hostId, id);
    this.armIdle(p);
    this.pushParty(p);
    return this.view(p);
  }

  /** 组队挑战地宫：host must have dungeon unlocked; default chosenFloor = maxFloor (party-dungeon-spec §7) */
  createDungeonParty(hostId: string): PartyView {
    if (this.byPlayer.has(hostId)) throw new PartyError('already_in_party', '你已经在一支队伍里了', 409);
    const save = this.loadSave(hostId);
    this.requireDungeon(save);
    const now = this.deps.clock();
    const id = 'pty_' + randomBytes(8).toString('hex');
    const fights = cfg().dungeon.party?.fights ?? 3;
    const floor = topFloor(save);
    const p: PartyState = {
      id,
      hostId,
      battle: { kind: 'dungeon', floor, maxFloor: floor, name: '', recLevel: floorLevel(floor), fight: 0, fights },
      members: [{ playerId: hostId, ready: true, connected: this.deps.hub.online(hostId), droppedAt: null, leftFight: false, noReward: false, submitted: false, cmds: {}, answerOk: true }],
      state: 'lobby',
      battleLive: null,
      chosenFloor: floor,
      fightFloor: null,
      fightIndex: 0,
      round: 0,
      deadline: 0,
      lastActivity: now,
      correct: {},
    };
    this.parties.set(id, p);
    this.byPlayer.set(hostId, id);
    this.armIdle(p);
    this.pushParty(p);
    return this.view(p);
  }

  /** 统一组队 (2026-12-12, user: one place to make a team; only the host picks where to fight): a team with no target
      yet. The host then picks 野外 / 地宫 / 首领 with setPartyTarget (or by starting such a fight while in the team). */
  createOpenParty(hostId: string): PartyView {
    if (this.byPlayer.has(hostId)) throw new PartyError('already_in_party', '你已经在一支队伍里了', 409);
    this.loadSave(hostId);
    const now = this.deps.clock();
    const id = 'pty_' + randomBytes(8).toString('hex');
    const p: PartyState = {
      id, hostId,
      battle: { kind: 'open', name: '👥 队长还没选去哪里', recLevel: 0 },
      members: [{ playerId: hostId, ready: true, connected: this.deps.hub.online(hostId), droppedAt: null, leftFight: false, noReward: false, submitted: false, cmds: {}, answerOk: true }],
      state: 'lobby', battleLive: null, chosenFloor: null, fightFloor: null, fightIndex: 0, round: 0, deadline: 0, lastActivity: now, correct: {},
    };
    this.parties.set(id, p);
    this.byPlayer.set(hostId, id);
    this.armIdle(p);
    this.pushParty(p);
    return this.view(p);
  }

  /** host, lobby only: where the team fights next. Every member must have it open (a 野外 field battle in their
      story, the 地宫, or that boss tier); story battles are never team fights. */
  setPartyTarget(playerId: string, partyId: string, t: PartyTarget): PartyView {
    const p = this.needParty(partyId);
    if (p.hostId !== playerId) throw new PartyError('not_host', '只有队长才能选去哪里打', 403);
    if (p.state !== 'lobby') throw new PartyError('not_lobby', '战斗中不能换地方', 409);
    const saves = p.members.map(m => this.loadSave(m.playerId));
    if (t?.kind === 'region') {
      const regionId = String(t.regionId ?? ''), battleId = String(t.battleId ?? '');
      const def = G().regions.find(r => r.id === regionId)?.battles[battleId];
      if (!def) throw new PartyError('bad_battle', '没有这场战斗', 404);
      if (!def.field) throw new PartyError('story_battle', '故事里的战斗不能组队，只能组队打野外');
      for (const s of saves) this.requireField(s, regionId, battleId);
      p.battle = { kind: 'region', regionId, battleId, name: `🌲 ${def.name}`, recLevel: def.recLevel };
      p.chosenFloor = null;
    } else if (t?.kind === 'dungeon') {
      for (const s of saves) this.requireDungeon(s);
      const fights = cfg().dungeon.party?.fights ?? 3;
      p.battle = { kind: 'dungeon', floor: 1, maxFloor: 1, name: '', recLevel: 1, fight: 0, fights };
      const maxFloor = this.dungeonFloor(p), f = Number(t.floor);
      p.chosenFloor = Number.isInteger(f) && f >= 1 ? Math.min(f, maxFloor) : maxFloor;
    } else if (t?.kind === 'boss') {
      const c = challengeBoss(String(t.battleId ?? ''));
      if (!c) throw new PartyError('bad_battle', '这不是首领战');
      const tier = Number(t.tier);
      if (!Number.isInteger(tier) || tier < 0 || tier >= tierCount()) throw new PartyError('bad_tier', '没有这个难度');
      for (const s of saves) this.requireTier(s, c.battle.id, tier);
      const tt = tierOf(tier);
      p.battle = { kind: 'boss', regionId: c.region.id, battleId: c.battle.id, tier, name: `👑 ${c.boss.name} · ${tt.emoji}${tt.name}`, recLevel: c.battle.recLevel + tt.levelAdd };
      p.chosenFloor = null;
    } else throw new PartyError('bad_target', '不知道要去哪里');
    p.lastActivity = this.deps.clock();
    this.armIdle(p);
    this.pushParty(p);
    return this.view(p);
  }
  /** a 野外 field battle a member can fight: its book open and the battle open in their story */
  private requireField(save: SaveData, regionId: string, battleId: string) {
    const ok = withLiveSave(save, () => regionOpen(save, regionId) && battleAllowed(regionId, battleId));
    if (ok) return;
    const who = save.profile?.heroName?.trim() || '你';
    throw new PartyError('battle_locked', `${who} 的故事还没走到这里，不能一起打这场`);
  }

  /** 首领挑战 party (GDD §10.1.1): the boss and tier are fixed here; the host must have that tier open */
  createBossParty(hostId: string, battleId: string, tier: number): PartyView {
    if (this.byPlayer.has(hostId)) throw new PartyError('already_in_party', '你已经在一支队伍里了', 409);
    const c = challengeBoss(battleId);
    if (!c) throw new PartyError('bad_battle', '这不是首领战');
    if (!Number.isInteger(tier) || tier < 0 || tier >= tierCount()) throw new PartyError('bad_tier', '没有这个难度');
    this.requireTier(this.loadSave(hostId), battleId, tier);
    const now = this.deps.clock();
    const id = 'pty_' + randomBytes(8).toString('hex');
    const t = tierOf(tier);
    const p: PartyState = {
      id,
      hostId,
      battle: { kind: 'boss', regionId: c.region.id, battleId, tier, name: `👑 ${c.boss.name} · ${t.emoji}${t.name}`, recLevel: c.battle.recLevel + t.levelAdd },
      members: [{ playerId: hostId, ready: true, connected: this.deps.hub.online(hostId), droppedAt: null, leftFight: false, noReward: false, submitted: false, cmds: {}, answerOk: true }],
      state: 'lobby',
      battleLive: null,
      chosenFloor: null,
      fightFloor: null,
      fightIndex: 0,
      round: 0,
      deadline: 0,
      lastActivity: now,
      correct: {},
    };
    this.parties.set(id, p);
    this.byPlayer.set(hostId, id);
    this.armIdle(p);
    this.pushParty(p);
    return this.view(p);
  }
  /** every member of a boss party needs the tier open: the story boss beaten and every lower tier won */
  private requireTier(save: SaveData, battleId: string, tier: number) {
    if (tierOpen(save, battleId, tier)) return;
    const who = save.profile?.heroName?.trim() || '你';
    throw new PartyError('tier_locked', tier ? `${who} 还没打赢「${tierOf(tier - 1).name}」难度，不能一起挑战「${tierOf(tier).name}」` : `${who} 还没在故事里打赢这个首领`);
  }

  /** host, lobby only: set dungeon challenge floor to 1..maxFloor */
  setPartyFloor(playerId: string, partyId: string, floor: number): PartyView {
    const p = this.needParty(partyId);
    if (p.hostId !== playerId) throw new PartyError('not_host', '只有队长才能选层', 403);
    if (p.state !== 'lobby') throw new PartyError('not_lobby', '战斗中不能改层', 409);
    if (p.battle.kind !== 'dungeon') throw new PartyError('party_kind', '只有地宫队伍能选层');
    const maxFloor = this.dungeonFloor(p);
    const f = Number(floor);
    if (!Number.isInteger(f) || f < 1 || f > maxFloor) {
      throw new PartyError('bad_floor', `只能选 1 到 ${maxFloor} 层`);
    }
    p.chosenFloor = f;
    p.lastActivity = this.deps.clock();
    this.armIdle(p);
    this.pushParty(p);
    return this.view(p);
  }

  invite(hostId: string, partyId: string, targetId: string): void {
    const p = this.needParty(partyId);
    if (p.hostId !== hostId) throw new PartyError('not_host', '只有队长才能邀请', 403);
    if (p.state !== 'lobby') throw new PartyError('busy', '战斗中不能邀请');
    if (p.members.length >= (cfg().partyMax ?? 3)) throw new PartyError('party_full', '队伍满了');
    if (!this.deps.store.areFriends(hostId, targetId)) throw new PartyError('not_friends', '只能邀请好友');
    if (!this.deps.hub.online(targetId)) throw new PartyError('offline', '对方现在不在线');
    if (this.byPlayer.has(targetId)) throw new PartyError('already_in_party', '对方已经在队伍里了', 409);
    if (this.busy.has(targetId)) { /* still allow invite; they accept after solo fight */ }
    const now = this.deps.clock();
    const inviteId = 'inv_' + randomBytes(6).toString('hex');
    const expiresAt = now + (cfg().partyInviteMin ?? 5) * 60_000;
    this.invites.set(inviteId, { id: inviteId, partyId, fromId: hostId, toId: targetId, expiresAt });
    const from = playerCard(this.deps.store, this.deps.hub, hostId);
    this.deps.hub.push(targetId, { type: 'invite', inviteId, from, party: this.view(p), expiresAt });
    p.lastActivity = now;
    this.armIdle(p);
  }

  answerInvite(playerId: string, inviteId: string, accept: boolean): PartyView | null {
    const inv = this.invites.get(inviteId);
    if (!inv || inv.toId !== playerId) throw new PartyError('no_invite', '没有这条邀请', 404);
    this.invites.delete(inviteId);
    if (inv.expiresAt <= this.deps.clock()) throw new PartyError('invite_expired', '邀请已经过期了');
    if (!accept) return null;
    if (this.busy.has(playerId) || this.hasSoloTicket(playerId)) throw new PartyError('busy', '先打完这场再加入吧');
    if (this.byPlayer.has(playerId)) throw new PartyError('already_in_party', '你已经在一支队伍里了', 409);
    const p = this.parties.get(inv.partyId);
    if (!p || p.state !== 'lobby') throw new PartyError('no_party', '队伍已经散了', 404);
    if (p.members.length >= (cfg().partyMax ?? 3)) throw new PartyError('party_full', '队伍满了');
    if (p.battle.kind === 'dungeon') this.requireDungeon(this.loadSave(playerId));
    if (p.battle.kind === 'boss') this.requireTier(this.loadSave(playerId), p.battle.battleId, p.battle.tier);
    if (p.battle.kind === 'region') this.requireField(this.loadSave(playerId), p.battle.regionId, p.battle.battleId);
    // 统一组队: joining is being ready (the host decides when to go; 取消准备 still holds the start)
    p.members.push({
      playerId, ready: true, connected: this.deps.hub.online(playerId), droppedAt: null,
      leftFight: false, noReward: false, submitted: false, cmds: {}, answerOk: true,
    });
    this.byPlayer.set(playerId, p.id);
    p.lastActivity = this.deps.clock();
    this.armIdle(p);
    this.pushParty(p);
    return this.view(p);
  }

  setReady(playerId: string, partyId: string, ready: boolean): void {
    const p = this.needParty(partyId);
    const m = p.members.find(x => x.playerId === playerId);
    if (!m) throw new PartyError('not_in_party', '你不在这支队伍里', 403);
    if (p.state !== 'lobby') throw new PartyError('busy', '战斗中不能改准备');
    m.ready = !!ready;
    p.lastActivity = this.deps.clock();
    this.armIdle(p);
    this.pushParty(p);
  }

  startParty(hostId: string, partyId: string): void {
    const p = this.needParty(partyId);
    if (p.hostId !== hostId) throw new PartyError('not_host', '只有队长才能开打', 403);
    if (p.state !== 'lobby') throw new PartyError('busy', '已经在打了');
    if (!p.members.every(m => m.ready)) throw new PartyError('not_ready', '还有人没准备好');
    if (p.battle.kind === 'open') throw new PartyError('no_target', '队长先选去哪里打：野外、地宫或首领');
    if (p.battle.kind === 'region') { const rb = p.battle; for (const m of p.members) this.requireField(this.loadSave(m.playerId), rb.regionId, rb.battleId); }
    if (p.battle.kind === 'dungeon') {
      for (const m of p.members) this.requireDungeon(this.loadSave(m.playerId));
      const maxFloor = this.dungeonFloor(p);
      // clamp chosen down if someone joined and dropped maxFloor since last pick
      if (p.chosenFloor == null || p.chosenFloor > maxFloor) p.chosenFloor = maxFloor;
      if (p.chosenFloor < 1 || p.chosenFloor > maxFloor) {
        throw new PartyError('bad_floor', `只能选 1 到 ${maxFloor} 层`);
      }
      p.fightFloor = p.chosenFloor;
      p.fightIndex = 1;
    } else if (p.battle.kind === 'boss') {
      const bb = p.battle;
      for (const m of p.members) this.requireTier(this.loadSave(m.playerId), bb.battleId, bb.tier);
      p.fightFloor = null;
      p.fightIndex = 0;
    } else {
      p.fightFloor = null;
      p.fightIndex = 0;
    }
    p.state = 'fighting';
    p.round = 0;
    p.lastActivity = this.deps.clock();
    for (const m of p.members) {
      m.submitted = false; m.cmds = {}; m.answerOk = true; m.leftFight = false; m.noReward = false;
    }
    this.pushParty(p);
    this.beginDungeonOrRegionFight(p);
  }

  partyCommand(playerId: string, partyId: string, round: number, cmds: Record<string, unknown>, answer?: {
    itemId: string; source: string; questionType: string; correct: boolean; ms: number;
  }): void {
    this.tick();
    const p = this.needParty(partyId);
    const m = p.members.find(x => x.playerId === playerId);
    if (!m || m.leftFight) throw new PartyError('not_in_party', '你不在这支队伍里', 403);
    if (p.state !== 'fighting' || !p.battleLive) throw new PartyError('not_fighting', '还没开打');
    if (round !== p.round) throw new PartyError('stale_round', '这一回合已经过了');
    if (m.submitted) throw new PartyError('already_sent', '这一回合已经交过指令了');
    // validate the whole command set first (ownership, shape, skill / potion / summon) — before any save write
    const parsed = this.parseCommands(p.battleLive, playerId, cmds);
    const needsQ = roundAsks(p.battleLive, parsed, playerId);

    let answerOk = true;
    if (needsQ) {
      if (!answer) throw new PartyError('need_answer', '这个指令需要答题');
      const env = this.deps.store.getSave(playerId);
      const time = this.deps.clock();
      const data = env ? migrate(env.data) : newSave(time);
      const ctx = serverCtx(data, time, this.deps.actDeps);
      upkeep(data, { userId: playerId, phone: '', token: '', time }, ctx, this.deps.actDeps);
      try {
        withLiveSave(data, () => learnAnswer(data, answer, ctx));
        answerOk = !!answer.correct;
        const updatedAt = Math.max(time, (env?.updatedAt ?? 0) + 1);
        const next: SaveEnvelope = { version: SAVE_VERSION, rev: (env?.rev ?? 0) + 1, updatedAt, data };
        if (env) this.deps.store.addSaveHistory(playerId, env, time);
        this.deps.store.putSave(playerId, next);
        updateRanksFromSave(this.deps.store, playerId, env?.data, data, time);
        this.deps.hub.push(playerId, { type: 'save', rev: next.rev, updatedAt, save: data });
      } catch (e) {
        if (e instanceof ActError) throw new PartyError(e.code, e.detail ?? e.code);
        throw e;
      }
    }

    if (needsQ && answer) { m.asked = (m.asked ?? 0) + 1; if (answerOk) m.right = (m.right ?? 0) + 1; }
    m.cmds = parsed;
    m.answerOk = answerOk;
    m.submitted = true;
    p.correct[playerId] = answerOk;
    p.lastActivity = this.deps.clock();
    this.broadcast(p, { type: 'submitted', partyId: p.id, waiting: this.waitingIds(p) });
    this.maybeResolveRound(p);
  }

  /** parse + validate every command; throw before any side effect */
  private parseCommands(b: Battle, playerId: string, cmds: Record<string, unknown>): Commands {
    const party = partyOf(b, playerId);
    const parsed: Commands = {};
    for (const [key, raw] of Object.entries(cmds)) {
      const u = b.allies.find(x => x.key === key);
      if (!u || u.owner !== playerId) throw new PartyError('not_yours', '只能给自己的单位下指令', 403);
      if (!raw || typeof raw !== 'object') throw new PartyError('bad_command', '指令不对');
      const cmd = raw as Command & Record<string, unknown>;
      const kind = cmd.kind;
      if (kind === 'defend' || kind === 'attack' || kind === 'petSkill') {
        parsed[key] = cmd as Command;
        continue;
      }
      if (kind === 'skill') {
        const skillId = typeof (cmd as { skill?: unknown }).skill === 'string' ? (cmd as { skill: string }).skill : '';
        if (!skillId) throw new PartyError('bad_command', '没有这个技能');
        const skill = party.skills.find(s => s.id === skillId);
        if (!skill) throw new PartyError('bad_skill', '还没学会这个技能');
        if (!canUse(b, skill, playerId)) throw new PartyError('cant_use', '现在用不了这个技能');
        parsed[key] = { kind: 'skill', skill: skillId, target: (cmd as { target?: string }).target };
        continue;
      }
      if (kind === 'item') {
        const itemId = typeof (cmd as { item?: unknown }).item === 'string' ? (cmd as { item: string }).item : '';
        if (!itemId) throw new PartyError('bad_command', '没有这个药水');
        if (G().common.items[itemId]?.kind !== 'potion') throw new PartyError('bad_item', '只能用药水');
        if (potionsLeft(b, parsed, itemId, playerId) <= 0) throw new PartyError('no_item', '药水不够了');
        parsed[key] = { kind: 'item', item: itemId, target: (cmd as { target?: string }).target };
        continue;
      }
      if (kind === 'summon') {
        const pet = typeof (cmd as { pet?: unknown }).pet === 'string' ? (cmd as { pet: string }).pet : '';
        if (!pet) throw new PartyError('bad_command', '没有这只宠物');
        if (!party.bag.includes(pet) || !party.pets[pet]) throw new PartyError('bad_pet', '这只宠物不在背包里');
        if (!canSummon(b, playerId)) throw new PartyError('cant_summon', '现在不能召唤');
        parsed[key] = { kind: 'summon', pet };
        continue;
      }
      throw new PartyError('bad_command', '指令不对');
    }
    return parsed;
  }

  leave(playerId: string, partyId: string): void {
    const p = this.needParty(partyId);
    const m = p.members.find(x => x.playerId === playerId);
    if (!m) throw new PartyError('not_in_party', '你不在这支队伍里', 403);
    if (p.state === 'lobby') {
      if (playerId === p.hostId) { this.dissolve(p, 'host_left'); return; }
      p.members = p.members.filter(x => x.playerId !== playerId);
      this.byPlayer.delete(playerId);
      this.deps.hub.push(playerId, { type: 'party', party: null });
      this.pushParty(p);
      return;
    }
    // fighting: stay as auto-defend, no rewards
    m.leftFight = true;
    m.noReward = true;
    m.connected = false;
    m.submitted = true;
    m.cmds = this.defendCmds(p, playerId);
    this.byPlayer.delete(playerId);
    this.deps.hub.push(playerId, { type: 'party', party: null });
    this.pushParty(p);
    if (this.everyoneGone(p)) { this.abortFight(p); return; }
    this.maybeResolveRound(p);
  }

  /* ---- internals ---- */

  private partyOf(playerId: string) {
    const id = this.byPlayer.get(playerId);
    return id ? this.parties.get(id) : undefined;
  }

  private needParty(partyId: string) {
    const p = this.parties.get(partyId);
    if (!p) throw new PartyError('no_party', '队伍已经散了', 404);
    return p;
  }

  private loadSave(playerId: string): SaveData {
    const env = this.deps.store.getSave(playerId);
    if (!env) throw new PartyError('no_save', '还没有存档');
    return migrate(env.data);
  }

  /** solo fight ticket still open → busy (online-server-spec §3.5) */
  private hasSoloTicket(playerId: string): boolean {
    try { return !!this.loadSave(playerId).online?.ticket; }
    catch { return false; }
  }

  private view(p: PartyState): PartyView {
    let battle = p.battle;
    if (p.battle.kind === 'dungeon') {
      const maxFloor = this.dungeonFloor(p);
      // membership change: clamp chosenFloor down only (never auto-raise when maxFloor rises)
      if (p.chosenFloor == null) p.chosenFloor = maxFloor;
      else if (p.chosenFloor > maxFloor) p.chosenFloor = maxFloor;
      const floor = p.state === 'fighting' && p.fightFloor != null ? p.fightFloor : p.chosenFloor;
      const fights = cfg().dungeon.party?.fights ?? 3;
      const fight = p.state === 'fighting' ? p.fightIndex : 0;
      battle = {
        kind: 'dungeon',
        floor,
        maxFloor,
        name: `🏰 组队地宫 · 第 ${floor} 层`,
        recLevel: floorLevel(floor),
        fight,
        fights,
      };
    }
    return {
      id: p.id,
      hostId: p.hostId,
      battle,
      state: p.state,
      members: p.members.filter(m => !m.leftFight || p.state === 'fighting').map(m => ({
        player: playerCard(this.deps.store, this.deps.hub, m.playerId),
        ready: m.ready,
        connected: m.connected && !this.isDropped(m),
      })),
    };
  }

  /** active (not mid-left) members for the next dungeon fight */
  private activeMembers(p: PartyState): MemberState[] {
    return p.members.filter(m => !m.leftFight);
  }

  /** start the live battle for the current fightIndex (dungeon) or the region battle */
  private beginDungeonOrRegionFight(p: PartyState) {
    const active = this.activeMembers(p);
    if (!active.length) { this.abortFight(p); return; }
    if (!active.some(m => m.playerId === p.hostId)) {
      p.hostId = active[0].playerId;
    }
    const hostSave = this.loadSave(p.hostId);
    const others = active.filter(m => m.playerId !== p.hostId).map(m => ({
      save: this.loadSave(m.playerId),
      owner: m.playerId,
    }));
    const rng = makeRng(Math.floor(this.deps.rng() * 2 ** 32));
    if (p.battle.kind === 'dungeon') {
      const floor = p.fightFloor ?? this.dungeonFloor(p);
      p.fightFloor = floor;
      const def = partyDungeonBattle(floor, active.length, p.fightIndex, rng);
      p.battleLive = createBattle(hostSave, def.id, rng, others, { def, floor }, p.hostId);
    } else if (p.battle.kind === 'boss') {
      // the boss is the same as alone; the party size only brings more helpers (battle/challenge.ts)
      const def = challengeBattle(p.battle.battleId, { tier: p.battle.tier, size: active.length });
      p.battleLive = createBattle(hostSave, def.id, rng, others, undefined, p.hostId, def);
    } else if (p.battle.kind === 'region') {
      p.battleLive = createBattle(hostSave, p.battle.battleId, rng, others, undefined, p.hostId);
    } else { this.returnToLobby(p); return; }
    p.round = 0;
    p.deadline = 0;
    p.correct = {};
    for (const m of active) {
      m.submitted = false; m.cmds = {}; m.answerOk = true;
    }
    this.pushParty(p);
    this.beginNewRound(p);
  }

  /** party dungeon floor = lowest topFloor among current (non-left) members */
  private dungeonFloor(p: PartyState): number {
    const floors = p.members.filter(m => !m.leftFight).map(m => {
      try { return topFloor(this.loadSave(m.playerId)); }
      catch { return 1; }
    });
    return floors.length ? Math.min(...floors) : 1;
  }

  private requireDungeon(save: SaveData) {
    if (dungeonUnlocked(save)) return;
    const who = save.profile?.heroName?.trim() || '你';
    throw new PartyError('dungeon_locked', `${who}还没开放地宫：${featureLockText('dungeon')}`);
  }

  private isDropped(m: MemberState): boolean {
    if (m.connected || m.droppedAt == null) return false;
    return this.deps.clock() - m.droppedAt >= (cfg().partyDropSec ?? 30) * 1000;
  }

  private waitingIds(p: PartyState): string[] {
    return p.members
      .filter(m => !m.leftFight && !m.submitted && !this.isDropped(m) && this.memberAlive(p, m.playerId))
      .map(m => m.playerId);
  }

  private memberAlive(p: PartyState, playerId: string): boolean {
    if (!p.battleLive) return true;
    try {
      const h = heroOf(p.battleLive, playerId);
      const party = partyOf(p.battleLive, playerId);
      const pet = party.pet ? p.battleLive.allies.find(u => u.key === party.pet) : undefined;
      return h.alive || !!(pet && pet.alive);
    } catch { return false; }
  }

  private everyoneGone(p: PartyState) {
    // a stream that just closed (a page refresh, a short blip) is not gone yet: only past partyDropSec, or left
    return p.members.every(m => m.leftFight || this.isDropped(m));
  }

  private pushParty(p: PartyState) {
    const v = this.view(p);
    for (const m of p.members) {
      if (m.leftFight) continue;
      this.deps.hub.push(m.playerId, { type: 'party', party: v });
    }
  }

  private broadcast(p: PartyState, ev: ServerEvent) {
    for (const m of p.members) {
      if (m.leftFight) continue;
      this.deps.hub.push(m.playerId, ev);
    }
  }

  private snapBattle(b: Battle) {
    return JSON.parse(JSON.stringify(b));
  }

  /** `begun`: beginRound already ran (resolveRound sent its events with the last round's) */
  private beginNewRound(p: PartyState, begun = false) {
    if (!p.battleLive) return;
    const rng = makeRng(Math.floor(this.deps.rng() * 2 ** 32));
    if (!begun) {
      const ev = beginRound(p.battleLive, rng);
      if (p.battleLive.result) { this.broadcast(p, { type: 'events', partyId: p.id, events: ev, battle: this.snapBattle(p.battleLive) }); this.settle(p, p.battleLive.result); return; }
    }
    p.round = p.battleLive.round;
    p.deadline = this.deps.clock() + (cfg().partyRoundSec ?? 60) * 1000;
    p.correct = {};
    for (const m of p.members) {
      if (m.leftFight) continue;
      m.submitted = false;
      m.cmds = {};
      m.answerOk = true;
      if (this.isDropped(m) || !this.memberAlive(p, m.playerId)) {
        m.submitted = true;
        m.cmds = this.defendCmds(p, m.playerId);
      }
    }
    this.broadcast(p, {
      type: 'round',
      partyId: p.id,
      round: p.round,
      battle: this.snapBattle(p.battleLive),
      deadline: p.deadline,
      waiting: this.waitingIds(p),
    });
    this.armRound(p);
    if (!this.waitingIds(p).length) this.resolveRound(p);
  }

  /** 2026-12-12: a member offline for partyRetreatSec in a fight retreats, like 撤退: their hero and pet leave the
      field (the team no longer waits for or shields them), no reward, out of the party. Returns false when the fight
      ended because of it. */
  private retreatLongDropped(p: PartyState): boolean {
    const now = this.deps.clock();
    for (const m of p.members) {
      if (m.leftFight || m.connected || m.droppedAt == null || now - m.droppedAt < retreatSec() * 1000) continue;
      m.leftFight = true; m.noReward = true; m.submitted = true; m.cmds = {};
      this.byPlayer.delete(m.playerId);
      this.deps.hub.push(m.playerId, { type: 'party', party: null });
      const b = p.battleLive;
      if (b) {
        const gone = new Set(b.allies.filter(u => u.owner === m.playerId).map(u => u.key));
        b.allies = b.allies.filter(u => !gone.has(u.key));
        b.order = b.order.filter(k => !gone.has(k));
        b.parties = b.parties.filter(x => x.owner !== m.playerId);
        for (const e of b.enemies) if (gone.has(e.aim)) e.aim = '';
        // the others see them gone at once: the same round again, without them (an open question stays open)
        if (b.parties.length) this.broadcast(p, { type: 'round', partyId: p.id, round: p.round, battle: this.snapBattle(b), deadline: p.deadline, waiting: this.waitingIds(p) });
      }
      this.pushParty(p);
    }
    if (p.battleLive && !p.battleLive.parties.length) { this.abortFight(p); return false; }
    return true;
  }

  private maybeResolveRound(p: PartyState) {
    if (!this.retreatLongDropped(p)) return;
    // refresh dropped auto-defend
    for (const m of p.members) {
      if (m.leftFight || m.submitted) continue;
      if (this.isDropped(m) || !this.memberAlive(p, m.playerId)) {
        m.submitted = true;
        m.cmds = this.defendCmds(p, m.playerId);
      }
    }
    if (this.everyoneGone(p)) { this.abortFight(p); return; }
    if (!this.waitingIds(p).length) this.resolveRound(p);
  }

  private resolveRound(p: PartyState) {
    if (p.state !== 'fighting' || !p.battleLive) return;
    this.clearRound(p);
    // fill missing with defend
    const cmds: Commands = {};
    const correct: Record<string, boolean> = {};
    for (const m of p.members) {
      if (m.leftFight && !m.submitted) {
        m.cmds = this.defendCmds(p, m.playerId);
        m.submitted = true;
      }
      if (!m.submitted) {
        m.cmds = this.defendCmds(p, m.playerId);
        m.submitted = true;
      }
      Object.assign(cmds, m.cmds);
      correct[m.playerId] = m.answerOk;
    }
    const rng = makeRng(Math.floor(this.deps.rng() * 2 ** 32));
    const events = runRound(p.battleLive, cmds, correct, rng);
    // the next round's start (灼烧 ticks, helpers stand up …) goes out with these events: a burn that fells the last
    // enemy ends the fight now, not one round later (2026-12-13)
    if (!p.battleLive.result) events.push(...beginRound(p.battleLive, rng));
    this.broadcast(p, { type: 'events', partyId: p.id, events, battle: this.snapBattle(p.battleLive) });
    if (p.battleLive.result) {
      this.settle(p, p.battleLive.result);
      return;
    }
    this.beginNewRound(p, true);
  }

  private defendCmds(p: PartyState, playerId: string): Commands {
    if (!p.battleLive) return {};
    try {
      const party = partyOf(p.battleLive, playerId);
      const out: Commands = {};
      const h = p.battleLive.allies.find(u => u.key === party.hero);
      if (h?.alive) out[party.hero] = { kind: 'defend' };
      if (party.pet) {
        const pet = p.battleLive.allies.find(u => u.key === party.pet);
        if (pet?.alive) out[party.pet] = { kind: 'defend' };
      }
      return out;
    } catch { return {}; }
  }

  private settle(p: PartyState, result: 'win' | 'lose') {
    const b = p.battleLive!;
    const time = this.deps.clock();
    const dungeon = p.battle.kind === 'dungeon';
    const fights = cfg().dungeon.party?.fights ?? 3;
    const fight = dungeon ? p.fightIndex : 0;
    const moreFights = dungeon && result === 'win' && fight > 0 && fight < fights;
    // kills from roster (same as ticket rule)
    if (result === 'win') {
      b.kills = {};
      for (const id of b.def.waves.flat()) b.kills[id] = (b.kills[id] ?? 0) + 1;
    }
    for (const m of p.members) {
      const env = this.deps.store.getSave(m.playerId);
      if (!env) continue;
      // retreated while offline (retreatLongDropped): out of the fight, nothing to settle
      if (m.leftFight && !b.parties.some(x => x.owner === m.playerId)) continue;
      let data: SaveData;
      try { data = migrate(env.data); } catch { continue; }
      const ctx = serverCtx(data, time, this.deps.actDeps);
      upkeep(data, { userId: m.playerId, phone: '', token: '', time }, ctx, this.deps.actDeps);
      const { vit, gains, advanced, floor, floorReward, boss } = withLiveSave(data, () => {
        // potions drunk this fight: bag started from the save, battle party.items is what's left (server counts, never trusts the client)
        try {
          const bag = partyOf(b, m.playerId);
          for (const [id, left] of Object.entries(bag.items)) {
            if (G().common.items[id]?.kind !== 'potion') continue;
            const have = data.inventory.items[id] ?? 0;
            const used = have - left;
            if (used > 0) addItem(id, -used);
          }
        } catch { /* party missing: skip */ }
        const vit = afterBattle(data, b, m.playerId);
        let gains = null as ReturnType<typeof battleRewards> | null;
        let advanced = false;
        let floor: number | undefined;
        let floorReward: ReturnType<typeof claimFloorReward> = null;
        let boss: { tier: number; first: boolean; nextOpen: boolean } | undefined;
        const giveReward = result === 'win' && !m.noReward;
        if (giveReward) {
          gains = battleRewards(data, b, ctx.rng, m.playerId, answerRewardMul(m.asked ?? 0, m.right ?? 0));
          if (answerRewardMul(m.asked ?? 0, m.right ?? 0) < 1) gains.answerCut = { asked: m.asked ?? 0, right: m.right ?? 0, mul: answerRewardMul(m.asked ?? 0, m.right ?? 0) };
          recordBattle(data, b);
          if (p.battle.kind === 'boss') {
            // 首领挑战: the tier is recorded for each member; its first win gives the tier's gift
            const first = recordTierWin(data, p.battle.battleId, p.battle.tier);
            if (first) { grant(data, tierOf(p.battle.tier).first, ctx.rng, gains); gains.first = true; }
            boss = { tier: p.battle.tier, first, nextOpen: first && p.battle.tier + 1 < tierCount() };
          } else if (p.battle.kind === 'region') {
            // storyBattleWon only advances when this fight is their current chapter battle (no skipping)
            advanced = storyBattleWon(p.battle.regionId, p.battle.battleId);
          } else if (!moreFights) {
            // party dungeon: only the last fight of the set clears the floor + first-clear reward
            // (does not touch online.run / solo dungeon ticket)
            floor = p.fightFloor ?? b.dungeon?.floor ?? this.dungeonFloor(p);
            const d = dungeonOf(data);
            const firstClear = floor > d.cleared;
            d.cleared = Math.max(d.cleared, floor);
            if (firstClear) floorReward = claimFloorReward(data, floor, ctx.rng);
          } else {
            floor = p.fightFloor ?? b.dungeon?.floor ?? this.dungeonFloor(p);
          }
        } else if (dungeon) {
          floor = p.fightFloor ?? b.dungeon?.floor ?? undefined;
        }
        return { vit, gains, advanced, floor, floorReward, boss };
      });
      const updatedAt = Math.max(time, (env.updatedAt ?? 0) + 1);
      const nextEnv: SaveEnvelope = { version: SAVE_VERSION, rev: env.rev + 1, updatedAt, data };
      this.deps.store.addSaveHistory(m.playerId, env, time);
      this.deps.store.putSave(m.playerId, nextEnv);
      updateRanksFromSave(this.deps.store, m.playerId, env.data, data, time);
      const next = moreFights && !m.leftFight ? { fight: fight + 1, fights } : undefined;
      const mine: ActResult = {
        rev: nextEnv.rev, updatedAt, save: data,
        result: { won: result === 'win', vit, gains, advanced, floor, fight: dungeon ? fight : undefined, fights: dungeon ? fights : undefined, next, floorReward, boss },
      };
      this.deps.hub.push(m.playerId, { type: 'end', partyId: p.id, result, mine });
    }
    this.clearRound(p);
    for (const m of p.members) { m.asked = 0; m.right = 0; } // each fight's answers count on their own
    p.battleLive = null;
    p.round = 0;
    p.deadline = 0;
    if (moreFights) {
      // stay fighting; schedule next fight with each member's fresh save (HP/MP carry over)
      p.lastActivity = time;
      this.pushParty(p);
      this.armNextFight(p);
      return;
    }
    this.returnToLobby(p, time);
  }

  /** after a floor run ends (win all / lose / abort path): lobby, drop leavers */
  private returnToLobby(p: PartyState, time = this.deps.clock()) {
    this.clearNextFight(p);
    p.state = 'lobby';
    p.battleLive = null;
    p.fightFloor = null;
    p.fightIndex = 0;
    p.round = 0;
    p.deadline = 0;
    for (const m of p.members) {
      if (m.leftFight) continue;
      m.ready = true; // 统一组队: everyone stays ready for the host's next pick
      m.submitted = false;
      m.noReward = false;
    }
    const gone = p.members.filter(m => m.leftFight).map(m => m.playerId);
    p.members = p.members.filter(m => !m.leftFight);
    for (const id of gone) this.byPlayer.delete(id);
    if (!p.members.length) { this.dissolve(p, 'empty'); return; }
    // Spec: 战斗中队长离开不影响战斗; after settle, promote first remaining
    if (!p.members.some(m => m.playerId === p.hostId)) {
      p.hostId = p.members[0].playerId;
      p.members[0].ready = true;
    }
    // party-dungeon-spec §7: each return to lobby resets pick to current maxFloor
    if (p.battle.kind === 'dungeon') p.chosenFloor = this.dungeonFloor(p);
    p.lastActivity = time;
    this.pushParty(p);
    this.armIdle(p);
  }

  private armNextFight(p: PartyState) {
    this.clearNextFight(p);
    const ms = Math.max(0, (cfg().dungeon.party?.nextSec ?? 8) * 1000);
    this.nextFightTimers.set(p.id, this.setTimeoutFn(() => {
      this.nextFightTimers.delete(p.id);
      if (this.parties.get(p.id) !== p || p.state !== 'fighting') return;
      p.fightIndex += 1;
      this.beginDungeonOrRegionFight(p);
    }, ms));
  }

  private clearNextFight(p: PartyState) {
    const t = this.nextFightTimers.get(p.id);
    if (t) this.clearTimeoutFn(t);
    this.nextFightTimers.delete(p.id);
  }

  private abortFight(p: PartyState) {
    // nobody settles
    this.clearNextFight(p);
    this.dissolve(p, 'all_gone');
  }

  private dissolve(p: PartyState, _why: string) {
    this.clearRound(p);
    this.clearIdle(p);
    this.clearNextFight(p);
    for (const m of p.members) {
      this.byPlayer.delete(m.playerId);
      this.deps.hub.push(m.playerId, { type: 'party', party: null });
    }
    for (const [id, inv] of [...this.invites]) if (inv.partyId === p.id) this.invites.delete(id);
    this.parties.delete(p.id);
  }

  private armRound(p: PartyState) {
    this.clearRound(p);
    const delay = Math.max(0, p.deadline - this.deps.clock());
    this.roundTimers.set(p.id, this.setTimeoutFn(() => {
      this.roundTimers.delete(p.id);
      if (this.parties.get(p.id) === p) this.resolveRound(p);
    }, delay));
  }

  private clearRound(p: PartyState) {
    const t = this.roundTimers.get(p.id);
    if (t) this.clearTimeoutFn(t);
    this.roundTimers.delete(p.id);
  }

  private armIdle(p: PartyState) {
    this.clearIdle(p);
    const ms = (cfg().partyIdleMin ?? 10) * 60_000;
    this.idleTimers.set(p.id, this.setTimeoutFn(() => {
      this.idleTimers.delete(p.id);
      const cur = this.parties.get(p.id);
      if (cur === p && this.deps.clock() - p.lastActivity >= ms) this.dissolve(p, 'idle');
    }, ms));
  }

  private clearIdle(p: PartyState) {
    const t = this.idleTimers.get(p.id);
    if (t) this.clearTimeoutFn(t);
    this.idleTimers.delete(p.id);
  }
}
