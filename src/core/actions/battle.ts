/* battle.start / battle.finish (online-server-spec §2.3): the fight itself runs on the device; the server hands out a
   ticket when it starts (rolling the 地宫 line-up itself) and settles it at the end with the same rule functions
   Battle.ts used (afterBattle, battleRewards, recordBattle, storyBattleWon, dungeonWin, claimFloorReward). */
import { G, cfg, region } from '../data/content';
import type { BattleDef } from '../data/types';
import { itemCount, addItem, regionState, type BattleTicket, type SaveData } from '../progress/save';
import { createBattle, heroOf, partyOf, type Battle } from '../battle/battle';
import { afterBattle, heroNow, type AfterBattle } from '../progress/vitals';
import { battleRewards, type Gains } from '../progress/adventure';
import { recordBattle, regionOpen } from '../progress/quests';
import { currentChapter, fieldOpen, bossRematch, storyBattleWon } from '../../story/story';
import {
  dungeonUnlocked, floorOpen, dungeonBattle, dungeonWin, claimFloorReward,
  type DungeonMode, type DungeonRun,
} from '../progress/dungeon';
import { argsOf, bool, int, isObj, need, num, oneOf, onlineOf, str, type ActCtx } from './core';
import { challengeBattle, challengeBoss, recordTierWin, tierOf, tierOpen, tierCount } from '../battle/challenge';
import { grant } from '../progress/adventure';
import { pkFighter, pkGain, pkLeft, pkOf, pkOpen, pkCfg, type PkFighter } from '../battle/pk';
import { featureLockText } from '../progress/features';
import { aiPkHonor } from '../battle/pvp';

export interface BattleStartResult { ticket: BattleTicket; def?: BattleDef; run?: DungeonRun; /** a PK fight: the opponent */ pk?: PkFighter }
export interface BattleFinishResult {
  won: boolean; vit: AfterBattle; gains: Gains | null; advanced: boolean;
  /** 地宫: the run after this fight, the floor cleared / record, the first-clear prize */
  run?: DungeonRun;
  dungeon?: { run: DungeonRun; cleared: boolean; firstClear: boolean; record: boolean; prize: ReturnType<typeof claimFloorReward> };
  /** 首领挑战: the tier fought, whether it was its first win (and the gift), the next tier now open */
  boss?: { tier: number; first: boolean; nextOpen: boolean };
  /** PK: points won this fight (0 for a loss) and the points now */
  pk?: { gain: number; score: number; opponent: string; /** 实时 PK 竞技场 honor for this win (GDD §12.3.5) */ honor?: number };
}

/** may this region battle be fought now: the current chapter's battle, a field the story has opened, the boss rematch,
    or any battle won before */
export function battleAllowed(regionId: string, battleId: string) {
  const r = region(regionId), b = r.battles[battleId], rs = regionState(regionId);
  if (!b) return false;
  if ((rs.wins[battleId] ?? 0) > 0) return true;
  if (currentChapter(regionId)?.battle === battleId) return true;
  if (b.field && fieldOpen(regionId, battleId)) return true;
  return bossRematch(regionId)?.id === battleId;
}

export function battleStart(s: SaveData, raw: unknown, ctx: ActCtx): BattleStartResult {
  const a = argsOf(raw), kind = oneOf(a.kind, 'kind', ['region', 'dungeon', 'pk', 'boss'] as const);
  const base = { id: `t${ctx.now.toString(36)}${ctx.rng.int(0, 2 ** 30).toString(36)}`, startedAt: ctx.now, answersAtStart: s.stats.answered };
  const on = onlineOf(s);
  if (kind === 'pk') {
    // PK 挑战榜 (battle/pk.ts): the opponent is built here from their save; a started fight counts towards today's limit
    const id = str(a.opponent, 'opponent');
    need(pkOpen(s), 'pk_locked', featureLockText('pk'));
    need(pkLeft(s, ctx.day) > 0, 'pk_limit', `今天的 ${pkCfg().dailyMax} 次 PK 用完了，明天再来`);
    const other = ctx.pkOpponent?.(id);
    need(!!other && !!other.profile, 'pk_no_opponent', '找不到这位勇者');
    const pk = pkFighter(other!, id), rec = pkOf(s);
    on.pk = { ...rec, day: ctx.day, today: (rec.day === ctx.day ? rec.today : 0) + 1 };
    on.ticket = { ...base, kind, pk, roster: ['pk_hero', ...(pk.pet ? ['pk_pet'] : [])], recLevel: 0 };
    return { ticket: on.ticket, pk };
  }
  if (kind === 'boss') {
    // 首领挑战 (battle/challenge.ts): a story boss beaten before, at a tier whose lower tiers are all won
    const battleId = str(a.battleId, 'battleId'), tier = int(a.tier, 'tier', 0, Math.max(0, tierCount() - 1));
    const c = challengeBoss(battleId);
    need(!!c, 'bad_battle', '这不是首领战');
    need(regionOpen(s, c!.region.id), 'region_locked', '这个故事还没开放');
    need(tierOpen(s, battleId, tier), 'tier_locked', tier ? `先打赢「${tierOf(tier - 1).name}」难度，才能挑战「${tierOf(tier).name}」` : '先在故事里打赢这个首领');
    const def = challengeBattle(battleId, { tier, size: 1 });
    // the story's level counts for the level check: a harder tier is meant to be above the child
    on.ticket = { ...base, kind, regionId: c!.region.id, battleId, tier, def, roster: def.waves.flat(), recLevel: c!.battle.recLevel };
    return { ticket: on.ticket, def };
  }
  if (kind === 'region') {
    const regionId = str(a.regionId, 'regionId'), battleId = str(a.battleId, 'battleId');
    need(G().regions.some(r => r.id === regionId), 'bad_region');
    need(regionOpen(s, regionId), 'region_locked', '这个故事还没开放');
    need(battleAllowed(regionId, battleId), 'battle_locked', '这场战斗还不能打');
    const def = region(regionId).battles[battleId];
    on.ticket = { ...base, kind, regionId, battleId, roster: def.waves.flat(), recLevel: def.recLevel };
    return { ticket: on.ticket };
  }
  need(dungeonUnlocked(s), 'dungeon_locked', featureLockText('dungeon'));
  const r = isObj(a.run) ? a.run : {};
  const mode = oneOf(r.mode, 'run.mode', ['climb', 'endless'] as const) as DungeonMode;
  const floor = int(r.floor, 'run.floor', 1, 100000), wins = int(r.wins ?? 0, 'run.wins', 0, 100000);
  need(floorOpen(s, floor), 'floor_locked', '这一层还没开放');
  // a run goes on only from the server's own record of it; anything else starts over
  const prev = on.run;
  need(wins === 0 || (prev && prev.mode === mode && prev.floor === floor && prev.wins === wins), 'bad_run');
  const run: DungeonRun = { mode, floor, wins };
  const def = dungeonBattle(run, ctx.rng);
  on.ticket = { ...base, kind, floor, mode, wins, def, roster: def.waves.flat(), recLevel: def.recLevel };
  return { ticket: on.ticket, def, run };
}

export function battleFinish(s: SaveData, raw: unknown, ctx: ActCtx): BattleFinishResult { return settle(s, raw, ctx, false); }

/** battle.next (无尽 地宫): one wave of the endless fight was won and the fight goes on — settles that wave like
    battle.finish (rewards, record, potions) but leaves HP/MP to the fight (no write-back, no 回春葫芦 refill), then hands
    out the next, stronger wave's ticket at once. One request instead of two, so the next wave comes without a wait. */
export function battleNext(s: SaveData, raw: unknown, ctx: ActCtx): BattleFinishResult & { next: BattleStartResult } {
  const t = onlineOf(s).ticket;
  need(t?.kind === 'dungeon' && t.mode === 'endless', 'bad_ticket', '只有无尽模式可以接着打下一波');
  need(bool(argsOf(raw).won, 'won'), 'bad_args', 'won');
  const done = settle(s, raw, ctx, true);
  need(done.won && !!done.run, 'bad_run');
  return { ...done, next: battleStart(s, { kind: 'dungeon', run: done.run }, ctx) };
}

function settle(s: SaveData, raw: unknown, ctx: ActCtx, goesOn: boolean): BattleFinishResult {
  const a = argsOf(raw), c = cfg(), on = onlineOf(s), t = on.ticket;
  const ticketId = str(a.ticketId, 'ticketId'), won = bool(a.won, 'won');
  need(t && t.id === ticketId, 'bad_ticket', '这场战斗的记录对不上');
  need(ctx.now - t.startedAt <= c.ticketMaxMinutes * 60000, 'ticket_expired', '这场战斗打得太久，没有记上');
  const answered = s.stats.answered - t.answersAtStart;
  // one answer can finish several enemies (splash, skills that hit everyone): ask for one answer per actKillsPerAnswer enemies
  if (won) need(answered >= Math.max(1, Math.ceil(t.roster.length / Math.max(1, c.actKillsPerAnswer))), 'too_few_answers', '这场战斗答题太少，没有记上');
  need(ctx.now - t.startedAt >= answered * c.actMinAnswerMs, 'too_fast', '这场战斗打得太快，没有记上');
  if (won) need(s.adventure.level >= t.recLevel - c.actMaxUnderLevel, 'level_gap', '等级差太多，这场胜利没有记上');
  // PK: nothing of the save is used up (full HP, no potions) and nothing is dropped; a win adds points, a loss takes none
  if (t.kind === 'pk') {
    const rec = pkOf(s), gain = won ? pkGain(rec.score, t.pk!.score) : 0;
    on.pk = { ...rec, score: rec.score + gain, wins: rec.wins + (won ? 1 : 0), losses: rec.losses + (won ? 0 : 1) };
    delete on.ticket;
    const honor = won ? aiPkHonor(s, ctx.day) : 0; // a little 荣誉 for beating a computer copy (own daily cap)
    return { won, vit: { blessed: false, poolUsed: 0, poolLeft: s.adventure.pool, hero: heroNow(s), pets: [] }, gains: null, advanced: false, pk: { gain, score: on.pk.score, opponent: t.pk!.name, honor } };
  }

  const b: Battle = t.kind === 'dungeon'
    ? createBattle(s, t.def!.id, ctx.rng, [], { def: t.def!, floor: t.floor! })
    : t.kind === 'boss' ? createBattle(s, t.battleId!, ctx.rng, [], undefined, undefined, t.def)
    : createBattle(s, t.battleId!, ctx.rng);
  const party = partyOf(b);
  // pets that went onto the field: the player's own, no more than a party can bring out
  const pets = Array.isArray(a.pets) ? a.pets : [];
  need(pets.every(p => typeof p === 'string' && party.bag.includes(p)) && new Set(pets).size === pets.length
    && pets.length <= Math.min(party.bag.length, 1 + c.summonMax), 'bad_pets');
  // potions drunk in the fight leave the bag
  const potions = a.potions === undefined ? {} : a.potions;
  need(isObj(potions), 'bad_args', 'potions');
  for (const [id, n] of Object.entries(potions)) {
    int(n, 'potions', 0, 999);
    need(G().common.items[id]?.kind === 'potion', 'bad_potion');
    need(itemCount(id) >= (n as number), 'no_potion', '药水不够');
  }
  for (const [id, n] of Object.entries(potions)) addItem(id, -(n as number));
  // HP/MP left: clamped to the unit's own range
  const fit = (u: { hp: number; mp: number; maxHp: number; maxMp: number; alive: boolean }, v: unknown, name: string) => {
    need(isObj(v), 'bad_args', name);
    const hp = num(v.hp, name + '.hp', -1e9, 1e9), mp = num(v.mp, name + '.mp', -1e9, 1e9);
    u.hp = Math.round(Math.max(0, Math.min(u.maxHp, hp)));
    u.mp = Math.round(Math.max(0, Math.min(u.maxMp, mp)));
    u.alive = u.hp > 0;
  };
  fit(heroOf(b), a.vit, 'vit');
  if (a.petVit !== undefined) {
    need(isObj(a.petVit), 'bad_args', 'petVit');
    for (const [uid, v] of Object.entries(a.petVit)) if (party.pets[uid]) fit(party.pets[uid], v, 'petVit');
  }
  party.entered = pets as string[];
  b.result = won ? 'win' : 'lose';

  // a wave of an endless fight that goes on: HP/MP stay with the fight until it really ends
  const vit: AfterBattle = goesOn ? { blessed: false, poolUsed: 0, poolLeft: s.adventure.pool, hero: heroNow(s), pets: [] } : afterBattle(s, b);
  const out: BattleFinishResult = { won, vit, gains: null, advanced: false };
  if (won) {
    // the kills are the ticket's line-up, never the device's count
    b.kills = {};
    for (const id of t.roster) b.kills[id] = (b.kills[id] ?? 0) + 1;
    out.gains = battleRewards(s, b, ctx.rng);
    recordBattle(s, b);
    if (t.kind === 'region') out.advanced = storyBattleWon(t.regionId!, t.battleId!);
    else if (t.kind === 'boss') {
      const first = recordTierWin(s, t.battleId!, t.tier!);
      if (first) { grant(s, tierOf(t.tier!).first, ctx.rng, out.gains); out.gains.first = true; }
      out.boss = { tier: t.tier!, first, nextOpen: first && t.tier! + 1 < tierCount() };
    } else {
      const dg = dungeonWin(s, { mode: t.mode!, floor: t.floor!, wins: t.wins! });
      const prize = dg.firstClear ? claimFloorReward(s, t.floor!, ctx.rng) : null;
      on.run = dg.run;
      out.run = dg.run;
      out.dungeon = { ...dg, prize };
    }
  } else if (t.kind === 'dungeon') delete on.run;
  delete on.ticket;
  return out;
}
