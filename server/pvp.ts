/* 实时 PK 竞技场 (GDD §12.3.5): the 接受 PK switch, invites with their anti-pestering rules, quick match (with 陪练勇者
   when nobody real is waiting), and the fight itself, run only here: both players send orders for a round, the server
   asks and judges the English question, runs the round with the shared battle rules and pushes what happened.
   State is in memory (a restart calls every fight off); the switch, blocks and reports live in the store. Deadlines are
   checked by tick(): the app calls it twice a second, tests call it with their own clock. */
import { randomBytes } from 'node:crypto';
import { cfg } from '../src/core/data/content';
import { migrate, newSave, setSave, S, withClock, type SaveData } from '../src/core/progress/save';
import { beginRound, runRound, roundAsks, partyOf, canUse, canSummon, unit, type Battle, type Command, type Commands } from '../src/core/battle/battle';
import { botWaitSec, flipBattle, judgeByHp, makeBot, pvpBattle, pvpCfg, pvpOf, settlePvp, tierOf, type PvpBot, type PvpOutcome, type PvpSettle } from '../src/core/battle/pvp';
import { nextQuestion } from '../src/core/learn/engine';
import type { Question } from '../src/core/learn/questions';
import { learnAnswer } from '../src/core/actions/learn';
import { featureOpen, featureLockText } from '../src/core/progress/features';
import { nameKey } from '../src/core/progress/names';
import { makeRng } from '../src/core/rng';
import type { ActResult, PvpCard, PvpEndWhy, PvpInviteView, PvpJudge, PvpMatchView, PvpMode, PvpQuestion, PvpReportReason, PvpStatus, SaveEnvelope, ServerEvent } from '../src/core/api/api';
import type { Store } from './store/types';
import type { Hub } from './hub';
import { cardFromSave } from './social/cards';
import { serverCtx, upkeep, type ActDeps } from './routes/act';
import { commitSave } from './commit';

/** a refusal: 422 { error: code, detail } like the other routes */
export class PvpError extends Error {
  constructor(public code: string, public detail: string, public status = 422) { super(detail); }
}
const no = (code: string, detail: string, status = 422): never => { throw new PvpError(code, detail, status); };

function withLiveSave<T>(save: SaveData, fn: () => T): T {
  const prev = S();
  setSave(save);
  try { return fn(); } finally { setSave(prev); }
}

interface Invite { id: string; from: string; to: string; expiresAt: number }
interface Seat {
  id: string; bot: boolean; ready: boolean;
  submitted: boolean; cmds: Commands; correct: boolean;
  /** the round's question (asked on demand) and when it was asked */
  question: { round: number; q: Question; at: number } | null;
  /** the round asked for a question and the learning queue had none: a skill goes without one */
  noQuestion: number;
  /** rounds in a row without orders */
  afk: number;
  /** push stream dropped at; null while connected */
  droppedAt: number | null;
  /** a 陪练 gives its orders at this time */
  botAt: number;
  rating: number; level: number;
}
interface Match {
  id: string; state: 'found' | 'fighting' | 'over';
  /** seat 0 = side A (allies), seat 1 = side B (enemies) */
  seats: [Seat, Seat];
  bot: PvpBot | null; battle: Battle | null;
  round: number; deadline: number; readyBy: number;
  /** quick match puts players who pressed 开始 back in the queue if the other did not */
  fromQueue: boolean;
  /** when each player joined the queue: one put back keeps their place (and is nearer a 陪练), not a fresh wait */
  queuedAt: Record<string, number>;
}

export interface PvpDeps {
  store: Store; hub: Hub; clock: () => number; rng: () => number; actDeps: ActDeps;
  /** is this player busy in a party fight (server/party.ts) */
  busyElsewhere?: (playerId: string) => boolean;
}

const dayOf = (t: number) => Math.floor(t / 86_400_000);

export class PvpService {
  private invites = new Map<string, Invite>();
  private matches = new Map<string, Match>();
  private matchOf = new Map<string, string>();
  private queue = new Map<string, number>(); // playerId → joined at
  private refusals = new Map<string, { n: number; until: number }>(); // `${from}>${to}`
  private invitesSent = new Map<string, { day: number; n: number }>();
  private lastSeen = new Map<string, number>();

  constructor(private deps: PvpDeps) {}

  private now() { return this.deps.clock(); }
  private rngFn() { return makeRng(Math.floor(this.deps.rng() * 2 ** 32)); }

  /* ---------------- presence ---------------- */
  /** any authenticated request: the player is active (the lobby lists only players active in the last lobbyActiveMin) */
  touch(playerId: string) { this.lastSeen.set(playerId, this.now()); }

  /** the push stream closed: leave the queue, call off invites and a found match; in a fight, the reconnect clock starts */
  onDrop(playerId: string) {
    this.queue.delete(playerId);
    for (const inv of [...this.invites.values()]) if (inv.from === playerId || inv.to === playerId) this.dropInvite(inv, inv.from === playerId ? 'cancelled' : 'expired');
    const m = this.myMatch(playerId);
    if (!m) return;
    if (m.state === 'found') { this.cancelFound(m, playerId); return; }
    const seat = m.seats.find(s => s.id === playerId)!;
    seat.droppedAt = this.now();
    if (m.state === 'fighting' && !seat.submitted) { seat.submitted = true; seat.cmds = this.defendCmds(m, playerId); this.maybeResolve(m); }
  }
  /** the push stream is back: the fight's current round again */
  onReconnect(playerId: string) {
    const m = this.myMatch(playerId);
    if (!m) return;
    const seat = m.seats.find(s => s.id === playerId)!;
    seat.droppedAt = null;
    this.deps.hub.push(playerId, { type: 'pvpMatch', match: this.matchView(m, playerId) });
    if (m.state === 'fighting' && m.battle) this.deps.hub.push(playerId, this.roundEvent(m, playerId));
  }

  /* ---------------- the switch, blocks, reports ---------------- */
  private prefs(id: string) { return this.deps.store.getPvpPrefs(id) ?? { mode: 'off' as PvpMode, autoOff: false }; }
  private saveOf(id: string): SaveData | null {
    const env = this.deps.store.getSave(id);
    if (!env) return null;
    try { return migrate(env.data); } catch { return null; }
  }
  private card(id: string, save = this.saveOf(id)): PvpCard {
    const c = cardFromSave(id, save, this.deps.hub.online(id));
    const rating = save ? pvpOf(save).rating : pvpCfg().ratingStart;
    return { ...c, rating, tier: tierOf(rating).id };
  }
  /** a 陪练 shows up like any player: its card carries a player-like id, never its 'bot:' one */
  private botCard(b: PvpBot): PvpCard {
    return { playerId: 'p_' + b.id.replace(/^bot:/, ''), name: b.name, avatar: b.avatar, level: b.level, online: true, rating: b.rating, tier: tierOf(b.rating).id };
  }
  /** my arena state */
  status(me: string): PvpStatus {
    const p = this.prefs(me), out = [...this.invites.values()].find(i => i.from === me), inc = [...this.invites.values()].find(i => i.to === me);
    const m = this.myMatch(me), sent = this.invitesSent.get(me);
    return {
      mode: p.mode, autoOff: p.autoOff, queued: this.queue.has(me), queuedAt: this.queue.get(me) ?? 0,
      inviteOut: out ? this.inviteView(out) : null, inviteIn: inc ? this.inviteView(inc) : null,
      match: m ? this.matchView(m, me) : null,
      invitesLeft: Math.max(0, pvpCfg().invitesPerDay - (sent && sent.day === dayOf(this.now()) ? sent.n : 0)),
      blocked: this.deps.store.listPvpBlocks(me).map(id => this.card(id)),
    };
  }
  setMode(me: string, mode: PvpMode): PvpStatus {
    if (!['off', 'friends', 'all'].includes(mode)) no('bad_mode', '开关不对');
    const save = this.saveOf(me);
    if (mode !== 'off' && (!save || !featureOpen(save, 'pk'))) no('pk_locked', featureLockText('pk'));
    const p = this.prefs(me);
    if (mode === 'all' && p.autoOff) no('auto_off', '「接受所有人」先关掉了，现在只能接受好友的邀请');
    this.deps.store.putPvpPrefs(me, mode, p.autoOff, this.now());
    if (mode !== 'all') this.queue.delete(me);
    if (mode === 'off') for (const inv of [...this.invites.values()]) if (inv.from === me || inv.to === me) this.dropInvite(inv, 'cancelled');
    return this.status(me);
  }
  block(me: string, target: string, on: boolean): PvpStatus {
    if (target === me) no('self', '不能屏蔽自己');
    if (on) {
      if (this.deps.store.listPvpBlocks(me).length >= pvpCfg().blockMax) no('block_full', `最多屏蔽 ${pvpCfg().blockMax} 个人`);
      this.deps.store.addPvpBlock(me, target, this.now());
      for (const inv of [...this.invites.values()]) if ((inv.from === me && inv.to === target) || (inv.from === target && inv.to === me)) this.dropInvite(inv, 'cancelled');
    } else this.deps.store.removePvpBlock(me, target);
    return this.status(me);
  }
  report(me: string, target: string, reason: PvpReportReason) {
    if (!['name', 'spam', 'afk'].includes(reason)) no('bad_reason', '选一个理由');
    // a 陪练 (or anyone unknown) is nobody to report: taken quietly, so a report never tells a 陪练 apart
    if (target === me || !this.deps.store.getSave(target)) return;
    if (this.deps.store.pvpReportsSince(me, this.now() - 86_400_000) >= pvpCfg().reportsPerDay) no('too_many', '今天举报的次数用完了');
    if (this.deps.store.hasPvpReport(me, target)) return;
    this.deps.store.addPvpReport(me, target, reason, this.now());
    if (this.deps.store.pvpReporters(target) >= pvpCfg().reportAutoOff) {
      const p = this.prefs(target);
      this.deps.store.putPvpPrefs(target, p.mode === 'all' ? 'friends' : p.mode, true, this.now());
      this.queue.delete(target);
    }
  }

  /* ---------------- who may meet whom ---------------- */
  private busy(id: string) {
    return this.matchOf.has(id) || this.queue.has(id) || [...this.invites.values()].some(i => i.from === id || i.to === id) || !!this.deps.busyElsewhere?.(id);
  }
  private levelOk(a: SaveData, b: SaveData, band: number) { return Math.abs(a.adventure.level - b.adventure.level) <= band; }
  /** the lobby: online, accepting everybody, active lately, near my level, not blocked either way */
  lobby(me: string): PvpCard[] {
    const mine = this.saveOf(me);
    if (!mine) return [];
    const c = pvpCfg(), now = this.now(), myRating = pvpOf(mine).rating;
    const out: PvpCard[] = [];
    for (const id of this.deps.hub.onlineIds()) {
      if (id === me || this.prefs(id).mode !== 'all') continue;
      if (now - (this.lastSeen.get(id) ?? 0) > c.lobbyActiveMin * 60_000) continue;
      if (this.deps.store.pvpBlocked(me, id)) continue;
      const s = this.saveOf(id);
      if (!s || !featureOpen(s, 'pk') || !this.levelOk(mine, s, c.levelBand)) continue;
      out.push(this.card(id, s));
    }
    return out.sort((a, b) => Math.abs(a.rating - myRating) - Math.abs(b.rating - myRating)).slice(0, c.lobbyMax);
  }
  private sentToday(me: string) { const s = this.invitesSent.get(me); return s && s.day === dayOf(this.now()) ? s.n : 0; }

  /* ---------------- invites ---------------- */
  invite(me: string, to: string): PvpInviteView {
    const c = pvpCfg(), now = this.now();
    if (to === me) no('self', '不能邀请自己');
    const mine = this.saveOf(me), theirs = this.saveOf(to);
    if (!mine || !featureOpen(mine, 'pk')) no('pk_locked', featureLockText('pk'));
    if (this.prefs(me).mode === 'off') no('switch_off', '先打开「接受 PK」才能邀请别人');
    if (!theirs) no('no_player', '找不到这位勇者');
    const friends = this.deps.store.areFriends(me, to), mode = this.prefs(to).mode;
    // a closed switch, a friends-only switch, a block: all look the same to the sender
    if (mode === 'off' || (mode === 'friends' && !friends) || this.deps.store.pvpBlocked(me, to)) no('not_accepting', '对方现在不接受 PK');
    if (!this.deps.hub.online(to)) no('offline', '对方不在线');
    if (!friends && !this.levelOk(mine!, theirs!, c.levelBand)) no('level_gap', `等级相差超过 ${c.levelBand} 级，不能邀请`);
    if ([...this.invites.values()].some(i => i.from === me)) no('one_invite', '你已经发出一条邀请了，等对方回答吧');
    if (this.busy(me)) no('busy_self', '你现在正忙');
    if (this.busy(to)) no('busy', '对方正忙');
    const r = this.refusals.get(`${me}>${to}`);
    if (r && r.until > now) no('cooldown', '休息一下再邀请他吧');
    if (this.sentToday(me) >= c.invitesPerDay) no('daily_limit', `今天的 ${c.invitesPerDay} 条邀请用完了`);
    const inv: Invite = { id: 'pi_' + randomBytes(6).toString('hex'), from: me, to, expiresAt: now + c.inviteSec * 1000 };
    this.invites.set(inv.id, inv);
    this.invitesSent.set(me, { day: dayOf(now), n: this.sentToday(me) + 1 });
    const view = this.inviteView(inv);
    this.deps.hub.push(to, { type: 'pvpInvite', invite: view });
    return view;
  }
  cancelInvite(me: string) {
    const inv = [...this.invites.values()].find(i => i.from === me);
    if (inv) this.dropInvite(inv, 'cancelled');
  }
  answerInvite(me: string, inviteId: string, accept: boolean) {
    const inv = this.invites.get(inviteId);
    if (!inv || inv.to !== me) no('no_invite', '这条邀请已经没有了');
    if (!accept) { this.dropInvite(inv!, 'declined'); return; }
    if (!this.deps.hub.online(inv!.from)) { this.dropInvite(inv!, 'expired'); no('offline', '对方已经不在线了'); }
    this.invites.delete(inv!.id);
    this.refusals.delete(`${inv!.from}>${inv!.to}`);
    for (const id of [inv!.from, inv!.to]) this.deps.hub.push(id, { type: 'pvpInviteGone', inviteId: inv!.id, why: 'accepted' });
    this.startMatch(inv!.from, inv!.to, false);
  }
  private dropInvite(inv: Invite, why: 'declined' | 'expired' | 'cancelled') {
    if (!this.invites.delete(inv.id)) return;
    if (why !== 'cancelled') { // a no (or no answer) counts towards the cooldown on this pair
      const k = `${inv.from}>${inv.to}`, r = this.refusals.get(k) ?? { n: 0, until: 0 };
      r.n++;
      if (r.n >= pvpCfg().refuseMax) { r.until = this.now() + pvpCfg().refuseCoolMin * 60_000; r.n = 0; }
      this.refusals.set(k, r);
    }
    for (const id of [inv.from, inv.to]) this.deps.hub.push(id, { type: 'pvpInviteGone', inviteId: inv.id, why });
  }
  private inviteView(inv: Invite): PvpInviteView { return { inviteId: inv.id, from: this.card(inv.from), to: this.card(inv.to), expiresAt: inv.expiresAt }; }

  /* ---------------- quick match ---------------- */
  setQueue(me: string, join: boolean): PvpStatus {
    if (!join) { this.queue.delete(me); return this.status(me); }
    const mine = this.saveOf(me);
    if (!mine || !featureOpen(mine, 'pk')) no('pk_locked', featureLockText('pk'));
    if (this.prefs(me).mode !== 'all') no('switch_all', '快速匹配要先把开关打到「接受所有人」');
    if (this.queue.has(me)) return this.status(me);
    if (this.busy(me)) no('busy_self', '你现在正忙');
    this.queue.set(me, this.now());
    this.matchQueue();
    return this.status(me);
  }
  /** pair waiting players: rating and level bands, wider after widenSec; a 陪练 after botWaitSec (botAfterSec below
   *  botMaxTier, botAfterSecHigh from it up) */
  private matchQueue() {
    const c = pvpCfg(), now = this.now(), day = dayOf(now);
    const waiting = [...this.queue.entries()].sort((a, b) => a[1] - b[1]);
    const used = new Set<string>();
    for (const [a, at] of waiting) {
      if (used.has(a)) continue;
      const sa = this.saveOf(a);
      if (!sa) { this.queue.delete(a); continue; }
      const ra = pvpOf(sa).rating;
      let best: { id: string; score: number } | null = null;
      for (const [b, bt] of waiting) {
        if (b === a || used.has(b)) continue;
        const sb = this.saveOf(b);
        if (!sb || this.deps.store.pvpBlocked(a, b)) continue;
        const wide = now - Math.min(at, bt) >= c.widenSec * 1000;
        const rb = pvpOf(sb).rating;
        if (Math.abs(ra - rb) > (wide ? c.ratingBandWide : c.ratingBand)) continue;
        if (!this.levelOk(sa, sb, wide ? c.levelBandWide : c.levelBand)) continue;
        // an opponent already met sameFoeDaily times today only when nobody else fits
        const ta = pvpOf(sa), worn = (ta.day === day ? ta.foes[b] ?? 0 : 0) >= c.sameFoeDaily ? 1000 : 0;
        const score = Math.abs(ra - rb) + worn;
        if (!best || score < best.score) best = { id: b, score };
      }
      if (best) {
        used.add(a); used.add(best.id);
        const times = { [a]: at, [best.id]: this.queue.get(best.id) ?? now };
        this.queue.delete(a); this.queue.delete(best.id);
        this.startMatch(a, best.id, true, undefined, times);
        continue;
      }
      if (now - at >= botWaitSec(ra) * 1000) {
        used.add(a); this.queue.delete(a);
        const bot = makeBot(sa.adventure.level, ra, this.rngFn(), n => !!this.deps.store.nameOwner(nameKey(n)));
        this.startMatch(a, null, true, bot);
      }
    }
  }

  /* ---------------- a match ---------------- */
  private myMatch(id: string) { const mid = this.matchOf.get(id); return mid ? this.matches.get(mid) : undefined; }
  private seat(id: string, bot: boolean, save: SaveData | null, rating?: number, level?: number): Seat {
    return { id, bot, ready: bot, submitted: false, cmds: {}, correct: true, question: null, noQuestion: 0, afk: 0, droppedAt: null, botAt: 0,
      rating: rating ?? (save ? pvpOf(save).rating : pvpCfg().ratingStart), level: level ?? save?.adventure.level ?? 1 };
  }
  private startMatch(a: string, b: string | null, fromQueue: boolean, bot?: PvpBot, queuedAt: Record<string, number> = {}) {
    const sa = this.saveOf(a), sb = b ? this.saveOf(b) : null;
    const m: Match = {
      id: 'pm_' + randomBytes(6).toString('hex'), state: 'found', bot: bot ?? null, battle: null, round: 0, deadline: 0,
      readyBy: this.now() + pvpCfg().readySec * 1000, fromQueue, queuedAt,
      seats: [this.seat(a, false, sa), bot ? this.seat(bot.id, true, null, bot.rating, bot.level) : this.seat(b!, false, sb)],
    };
    // an invite was already a yes from both: no 开始 step (a 陪练 keeps it, so it looks like any match; it is ready at once)
    if (!fromQueue) for (const s of m.seats) s.ready = true;
    this.matches.set(m.id, m);
    for (const s of m.seats) if (!s.bot) this.matchOf.set(s.id, m.id);
    if (m.seats.every(s => s.ready)) { this.beginFight(m); return; }
    this.pushMatch(m);
  }
  ready(me: string, matchId: string) {
    const m = this.matches.get(matchId);
    if (!m || !m.seats.some(s => s.id === me)) no('no_match', '这场比赛已经没有了');
    if (m!.state !== 'found') return;
    m!.seats.find(s => s.id === me)!.ready = true;
    if (m!.seats.every(s => s.ready)) this.beginFight(m!);
    else this.pushMatch(m!);
  }
  /** a found match where somebody did not press 开始 (or dropped): the ones who did go back to the queue */
  private cancelFound(m: Match, _why?: string) {
    this.endMatchState(m);
    for (const s of m.seats) {
      if (s.bot) continue;
      this.deps.hub.push(s.id, { type: 'pvpMatch', match: null });
      if (m.fromQueue && s.ready && this.deps.hub.online(s.id) && this.prefs(s.id).mode === 'all') this.queue.set(s.id, m.queuedAt[s.id] ?? this.now());
    }
  }
  private beginFight(m: Match) {
    const sa = this.saveOf(m.seats[0].id), sb = m.bot ? null : this.saveOf(m.seats[1].id);
    if (!sa || (!m.bot && !sb)) { this.cancelFound(m); return; }
    m.battle = pvpBattle({ save: sa, id: m.seats[0].id }, m.bot ? { bot: m.bot } : { save: sb!, id: m.seats[1].id }, this.rngFn());
    m.state = 'fighting';
    this.pushMatch(m);
    this.newRound(m);
  }
  private newRound(m: Match) {
    const b = m.battle!, c = pvpCfg();
    beginRound(b, this.rngFn());
    if (b.result) { this.finish(m, b.draw ? 'draw' : b.result === 'win' ? 'win' : 'lose', 'ko'); return; }
    m.round = b.round;
    m.deadline = this.now() + c.roundSec * 1000;
    for (const s of m.seats) {
      s.submitted = false; s.cmds = {}; s.correct = true;
      if (s.bot) { s.botAt = this.now() + Math.round((c.botThinkMin + this.deps.rng() * (c.botThinkMax - c.botThinkMin)) * 1000); continue; }
      if (s.droppedAt !== null || !this.sideStanding(m, s.id)) { s.submitted = true; s.cmds = this.defendCmds(m, s.id); }
    }
    for (const s of m.seats) if (!s.bot) this.deps.hub.push(s.id, this.roundEvent(m, s.id));
    this.maybeResolve(m);
  }
  private sideStanding(m: Match, id: string) {
    const b = m.battle!, p = b.parties.find(x => x.owner === id);
    if (!p) return false;
    return !!unit(b, p.hero)?.alive || !!(p.pet && unit(b, p.pet)?.alive);
  }
  /** the fight as this player sees it (side B gets it flipped) */
  private viewFor(m: Match, id: string) { return m.seats[1].id === id ? flipBattle(m.battle!) : structuredClone(m.battle!); }
  private roundEvent(m: Match, id: string): Extract<ServerEvent, { type: 'pvpRound' }> {
    const other = m.seats.find(s => s.id !== id)!, me = m.seats.find(s => s.id === id)!;
    return { type: 'pvpRound', matchId: m.id, round: m.round, battle: this.hideScript(this.viewFor(m, id)), deadline: m.deadline, foeDone: other.submitted && !other.bot ? true : other.bot ? false : other.submitted, afk: me.afk, meDone: me.submitted };
  }
  /** a 陪练's next move is not shown to its opponent (a real player's never is) */
  private hideScript(b: Battle) {
    for (const u of [...b.allies, ...b.enemies]) { if (u.script) { u.intent = null; delete u.script; delete u.scriptAt; u.aim = ''; } }
    return b;
  }
  private defendCmds(m: Match, id: string): Commands {
    const b = m.battle!, p = b.parties.find(x => x.owner === id);
    if (!p) return {};
    const out: Commands = {};
    if (unit(b, p.hero)?.alive) out[p.hero] = { kind: 'defend' };
    if (p.pet && unit(b, p.pet)?.alive) out[p.pet] = { kind: 'defend' };
    return out;
  }
  private needFight(me: string, matchId: string, round: number) {
    const m = this.matches.get(matchId);
    if (!m || !m.seats.some(s => s.id === me)) no('no_match', '这场比赛已经没有了');
    if (m!.state !== 'fighting' || !m!.battle) no('not_fighting', '还没开打');
    if (round !== m!.round) no('stale_round', '这一回合已经过了');
    return { m: m!, seat: m!.seats.find(s => s.id === me)! };
  }
  /** this round's question for me, made from my own learning queue; the same one if asked again */
  question(me: string, matchId: string, round: number): PvpQuestion | null {
    const { seat } = this.needFight(me, matchId, round);
    if (seat.submitted) no('already_sent', '这一回合已经出招了');
    if (seat.question?.round !== round) {
      const save = this.saveOf(me) ?? newSave(this.now());
      const time = this.now(), ctx = serverCtx(save, time, this.deps.actDeps);
      const q = withLiveSave(save, () => withClock({ now: time, day: ctx.day }, () => nextQuestion(save, ctx.day, time, ctx.rng, seat.question?.q.itemId)));
      seat.question = q ? { round, q, at: time } : null;
    }
    if (!seat.question) { seat.noQuestion = round; return null; }
    const { answer: _a, reveal: _r, say: _s, ...shown } = seat.question.q;
    return shown as PvpQuestion;
  }
  /** my orders; when they need the question, `choice` is my answer: judged here, written to my save, and the verdict returned */
  command(me: string, matchId: string, round: number, raw: Record<string, unknown>, choice?: string): { ok: true; judge: PvpJudge | null } {
    const { m, seat } = this.needFight(me, matchId, round);
    if (seat.submitted) no('already_sent', '这一回合已经出招了');
    const cmds = this.parseCommands(m.battle!, me, raw);
    const asks = roundAsks(m.battle!, cmds, me);
    let judge: PvpJudge | null = null;
    if (asks && seat.noQuestion === round && seat.question?.round !== round) { /* nothing to ask this round: the skill goes */ }
    else if (asks) {
      const sq = seat.question;
      if (!sq || sq.round !== round) no('need_question', '先答题');
      if (typeof choice !== 'string' || choice.length > 300) no('need_answer', '这个指令需要答题');
      const q = sq!.q, correct = choice === q.answer; // a choice card, or the picked tiles joined (q.joiner)
      judge = { correct, answer: q.answer, reveal: q.reveal, ...(q.say ? { say: q.say } : {}) };
      seat.correct = correct;
      this.creditAnswer(me, q, correct, this.now() - sq!.at);
    }
    seat.cmds = cmds; seat.submitted = true; seat.afk = 0;
    const other = m.seats.find(s => s !== seat)!;
    if (!other.bot) this.deps.hub.push(other.id, { type: 'pvpSubmitted', matchId: m.id, foeDone: true });
    this.maybeResolve(m);
    return { ok: true, judge };
  }
  /** the answer goes into the learning record like any battle answer (learn.answer's rules, server time) */
  private creditAnswer(id: string, q: Question, correct: boolean, ms: number) {
    const env = this.deps.store.getSave(id);
    if (!env) return;
    const time = this.now();
    let data: SaveData;
    try { data = migrate(env.data); } catch { return; }
    const ctx = serverCtx(data, time, this.deps.actDeps);
    upkeep(data, { userId: id, phone: '', token: '', time }, ctx, this.deps.actDeps);
    try {
      withLiveSave(data, () => withClock({ now: time, day: ctx.day }, () => learnAnswer(data, { itemId: q.itemId, source: q.source, questionType: q.type, correct, ms: Math.max(cfg().actMinAnswerMs, ms) }, ctx)));
    } catch { return; } // a refused credit (per-minute limit) leaves the save alone; the round goes on
    this.writeSave(id, env, data, time, 'learn.answer', { questionType: q.type, correct });
  }
  private writeSave(id: string, env: SaveEnvelope, data: SaveData, time: number, name: string, args?: unknown): ActResult {
    // the shared commit (server/commit.ts); PvP never touched the leaderboards here, so it still does not
    const next = commitSave(this.deps.actDeps, id, env, data, time, { source: 'pvp', name, args, ranks: false });
    const updatedAt = next.updatedAt;
    this.deps.hub.push(id, { type: 'save', rev: next.rev, updatedAt, save: data });
    return { rev: next.rev, updatedAt, save: data, result: null };
  }
  private parseCommands(b: Battle, me: string, raw: Record<string, unknown>): Commands {
    const party = partyOf(b, me), out: Commands = {};
    for (const [key, v] of Object.entries(raw)) {
      const u = unit(b, key);
      if (!u || u.owner !== me || u.role === 'monster') no('not_yours', '只能给自己的单位下指令', 403);
      if (!v || typeof v !== 'object') no('bad_command', '指令不对');
      const cmd = v as Record<string, unknown>, target = typeof cmd.target === 'string' ? cmd.target : undefined;
      switch (cmd.kind) {
        case 'defend': out[key] = { kind: 'defend' }; break;
        case 'attack': out[key] = { kind: 'attack', target }; break;
        case 'petSkill': out[key] = { kind: 'petSkill', target, skill: typeof cmd.skill === 'string' ? cmd.skill : undefined }; break;
        case 'skill': {
          const sk = party.skills.find(s => s.id === cmd.skill);
          if (!sk || u!.role !== 'hero') no('bad_skill', '还没学会这个技能');
          if (!canUse(b, sk!, me)) no('cant_use', '现在用不了这个技能');
          out[key] = { kind: 'skill', skill: sk!.id, target } as Command;
          break;
        }
        case 'summon': {
          const pet = typeof cmd.pet === 'string' ? cmd.pet : '';
          if (!party.bag.includes(pet)) no('bad_pet', '这只宠物不在背包里');
          if (!canSummon(b, me)) no('cant_summon', '现在不能召唤');
          out[key] = { kind: 'summon', pet };
          break;
        }
        default: no('bad_command', 'PK 里不能用这个指令（不能喝药水）');
      }
    }
    return out;
  }
  leave(me: string, matchId: string) {
    const m = this.matches.get(matchId);
    if (!m || !m.seats.some(s => s.id === me)) return;
    if (m.state === 'found') { m.seats.find(s => s.id === me)!.ready = false; this.cancelFound(m); return; }
    if (m.state === 'fighting') this.finish(m, m.seats[0].id === me ? 'lose' : 'win', 'leave');
  }
  /** the match I am in and its round (Boot after a reload) */
  current(me: string) {
    const m = this.myMatch(me);
    if (!m) return { match: null, round: null };
    return { match: this.matchView(m, me), round: m.state === 'fighting' && m.battle ? this.roundEvent(m, me) : null };
  }

  private maybeResolve(m: Match) {
    if (m.state !== 'fighting') return;
    if (m.seats.every(s => s.submitted)) this.resolve(m);
  }
  private resolve(m: Match) {
    const b = m.battle!, c = pvpCfg();
    const cmds: Commands = {}, correct: Record<string, boolean> = {};
    for (const s of m.seats) {
      if (s.bot) continue;
      if (!s.submitted) { s.cmds = this.defendCmds(m, s.id); s.submitted = true; if (s.droppedAt === null && this.sideStanding(m, s.id)) s.afk++; }
      Object.assign(cmds, s.cmds); correct[s.id] = s.correct;
    }
    // 挂机: afkRounds rounds in a row without orders loses
    const idle = m.seats.filter(s => !s.bot && s.afk >= c.afkRounds);
    if (idle.length) { this.finish(m, idle.length === 2 ? 'draw' : idle[0] === m.seats[0] ? 'lose' : 'win', 'afk', idle.length === 2); return; }
    const events = runRound(b, cmds, correct, this.rngFn());
    for (const s of m.seats) if (!s.bot) this.deps.hub.push(s.id, { type: 'pvpEvents', matchId: m.id, events, battle: this.hideScript(this.viewFor(m, s.id)) });
    if (b.result) { this.finish(m, b.draw ? 'draw' : b.result === 'win' ? 'win' : 'lose', 'ko'); return; }
    if (b.round >= c.maxRounds) { this.finish(m, judgeByHp(b), 'rounds'); return; }
    this.newRound(m);
  }
  /** the fight is over: `result` for side A. Saves get their record (not for a called-off fight) and both hear it */
  private finish(m: Match, result: PvpOutcome, why: PvpEndWhy, voided = false) {
    if (m.state === 'over') return;
    m.state = 'over';
    const time = this.now(), settled: Record<string, PvpSettle | null> = {}, mine: Record<string, ActResult | null> = {};
    for (const [i, s] of m.seats.entries()) {
      if (s.bot) continue;
      const r: PvpOutcome = i === 0 ? result : result === 'win' ? 'lose' : result === 'lose' ? 'win' : 'draw';
      const other = m.seats[1 - i];
      settled[s.id] = null; mine[s.id] = null;
      if (voided) continue;
      const env = this.deps.store.getSave(s.id);
      if (!env) continue;
      let data: SaveData;
      try { data = migrate(env.data); } catch { continue; }
      const ctx = serverCtx(data, time, this.deps.actDeps);
      upkeep(data, { userId: s.id, phone: '', token: '', time }, ctx, this.deps.actDeps);
      const st = withLiveSave(data, () => settlePvp(data, r, { id: other.id, rating: other.rating, level: other.level, bot: other.bot }, ctx.day));
      settled[s.id] = st;
      mine[s.id] = this.writeSave(s.id, env, data, time, 'match.settle', { result: r, bot: !!other.bot });
    }
    for (const [i, s] of m.seats.entries()) {
      if (s.bot) continue;
      const r = i === 0 ? result : result === 'win' ? 'lose' : result === 'lose' ? 'win' : 'draw';
      this.deps.hub.push(s.id, { type: 'pvpEnd', matchId: m.id, result: r, why: voided ? 'void' : why, settle: settled[s.id], mine: mine[s.id] });
    }
    this.endMatchState(m);
  }
  private endMatchState(m: Match) {
    m.state = 'over';
    this.matches.delete(m.id);
    for (const s of m.seats) if (this.matchOf.get(s.id) === m.id) this.matchOf.delete(s.id);
  }
  private pushMatch(m: Match) { for (const s of m.seats) if (!s.bot) this.deps.hub.push(s.id, { type: 'pvpMatch', match: this.matchView(m, s.id) }); }
  private matchView(m: Match, me: string): PvpMatchView {
    const mine = m.seats.find(s => s.id === me)!, other = m.seats.find(s => s.id !== me)!;
    return { matchId: m.id, state: m.state, foe: other.bot && m.bot ? this.botCard(m.bot) : this.card(other.id), readyBy: m.readyBy, ready: mine.ready, foeReady: other.ready };
  }

  /* ---------------- the clock ---------------- */
  /** run every deadline that has passed: invites, 开始 windows, bot orders, round time, reconnect windows, the queue */
  tick(now = this.now()) {
    for (const inv of [...this.invites.values()]) if (inv.expiresAt <= now) this.dropInvite(inv, 'expired');
    for (const m of [...this.matches.values()]) {
      if (m.state === 'found' && now >= m.readyBy) { this.cancelFound(m); continue; }
      if (m.state !== 'fighting') continue;
      const c = pvpCfg();
      // dropped and not back in time: loses (both: called off)
      const gone = m.seats.filter(s => !s.bot && s.droppedAt !== null && now - s.droppedAt >= c.reconnectSec * 1000);
      if (gone.length) { this.finish(m, gone.length === 2 ? 'draw' : gone[0] === m.seats[0] ? 'lose' : 'win', 'drop', gone.length === 2); continue; }
      for (const s of m.seats) if (s.bot && !s.submitted && now >= s.botAt) s.submitted = true; // the 陪练's orders are its script
      if (m.seats.every(s => s.submitted)) { this.resolve(m); continue; }
      if (now >= m.deadline) this.resolve(m);
    }
    this.matchQueue();
  }
}
