/* 实时 PK 竞技场 (GDD §12.3.5): the rules both the server and the game use. No Phaser.
   - the fight: side A (allies) and side B (enemies) are both players' parties, at full HP and MP, no potions; side B
     can be a 陪练勇者 (a bot) whose hero and pet repeat a fixed move script (pvp_bots). battle.ts runs side B's turns by
     swapping the sides (swapSides), so there is one set of fighting rules.
   - honor (荣誉, spendable, no cap on what is kept) and rating (段位分, Elo, never below 0); the tier (段位) is read
     straight from the current rating, so it goes down as well as up;
   - the 荣誉商店: PvP pieces need the series' level and the CURRENT tier to buy AND to wear; a tier drop takes the
     pieces above the new tier off (they stay in the bag). */
import { cfg, G } from '../data/content';
import type { BattleDef, Element, Intent, MonsterDef, PvpConfig, PvpSeries, PvpTier, Stats, WeaponType } from '../data/types';
import { levelStats, petInstStats } from '../stats/stats';
import { lookId, nextUid, type EquipInstance, type SaveData } from '../progress/save';
import { randomNames } from '../progress/names';
import { SLOTS } from '../stats/stats';
import type { Rng } from '../rng';
import { createBattle, makeParty, unit, type Battle, type Unit } from './battle';

/** the arena's numbers (config pvp), with safe defaults for an old content build */
export function pvpCfg(): PvpConfig {
  const d: PvpConfig = {
    roundSec: 60, inviteSec: 30, readySec: 10, reconnectSec: 60, afkRounds: 3, maxRounds: 30,
    levelBand: 5, levelBandWide: 10, ratingBand: 100, ratingBandWide: 250, widenSec: 10, lobbyMax: 30, lobbyActiveMin: 10,
    refuseMax: 2, refuseCoolMin: 30, invitesPerDay: 30, blockMax: 100, reportAutoOff: 3, reportsPerDay: 5,
    honorWin: 30, honorLose: 5, honorDraw: 10, honorDayMax: 300, sameFoeDaily: 3, honorAiWin: 5, honorAiDayMax: 30,
    ratingStart: 1000, ratingK: 32, resilCap: 0.4,
    tiers: [{ id: 'wood', name: '木剑', emoji: '🪵', min: 0 }], series: [], seriesPriceStep: 1.5, redPrice: 5000,
    botAfterSec: 8, botLevelMin: -2, botLevelMax: 1, botRatingBelow: 80, botPower: 0.85, botThinkMin: 3, botThinkMax: 15,
    botDaily: 5, botMaxTier: 'gold', botAfterSecHigh: 25,
  };
  return { ...d, ...(cfg().pvp ?? {}) };
}

/** how long quick match waits for a real player before a 陪练勇者 steps in, for a player with this rating:
 *  botAfterSec below botMaxTier, botAfterSecHigh from botMaxTier up (2026-12-11: no tier waits forever)
 *  @example botWaitSec(1000) // 8 with the default table */
export function botWaitSec(rating: number): number {
  const c = pvpCfg();
  return tierIndex(tierOf(rating).id) < tierIndex(c.botMaxTier) ? c.botAfterSec : c.botAfterSecHigh;
}

/* ---------------- record, tiers, rating ---------------- */
/** a player's arena record (save.online.pvp, written only by the server) */
export interface PvpRecord {
  honor: number; rating: number; wins: number; losses: number; draws: number;
  /** the day the daily counts belong to, honor from real-time PK today, from PK 挑战榜 wins today, counted fights per
      opponent today, counted 陪练 fights today */
  day: number; honorToday: number; aiHonorToday: number; foes: Record<string, number>; botToday: number;
}
/** this save's arena record (a fresh one when it has never fought) */
export function pvpOf(s: SaveData): PvpRecord {
  return { honor: 0, rating: pvpCfg().ratingStart, wins: 0, losses: 0, draws: 0, day: 0, honorToday: 0, aiHonorToday: 0, foes: {}, botToday: 0, ...(s.online?.pvp ?? {}) };
}
/** the record with today's counts reset when the day has changed */
export function pvpToday(r: PvpRecord, day: number): PvpRecord {
  return r.day === day ? { ...r, foes: { ...r.foes } } : { ...r, day, honorToday: 0, aiHonorToday: 0, foes: {}, botToday: 0 };
}
/** the tier a rating is in: the last tier whose `min` it has reached
 *  @example tierOf(1260).id // 'silver' (with the default table) */
export function tierOf(rating: number): PvpTier {
  const t = [...pvpCfg().tiers].sort((a, b) => a.min - b.min);
  return t.filter(x => rating >= x.min).pop() ?? t[0];
}
/** a tier's place in the table (0 = lowest); unknown ids count as the lowest */
export const tierIndex = (id: string) => Math.max(0, [...pvpCfg().tiers].sort((a, b) => a.min - b.min).findIndex(t => t.id === id));
export const tierById = (id: string) => pvpCfg().tiers.find(t => t.id === id) ?? pvpCfg().tiers[0];
/** "🥈 银剑" */
export const tierLabel = (t: PvpTier) => `${t.emoji} ${t.name}`;
/** the Elo change: K × (score − expected), expected = 1 / (1 + 10^((theirs − mine) / 400)); score 1 win, ½ draw, 0 loss
 *  @example eloDelta(1000, 1200, 1) // 24 */
export function eloDelta(mine: number, theirs: number, score: 0 | 0.5 | 1) {
  const expected = 1 / (1 + Math.pow(10, (theirs - mine) / 400));
  return Math.round(pvpCfg().ratingK * (score - expected));
}

export type PvpOutcome = 'win' | 'lose' | 'draw';
/** what one finished fight did to a record */
export interface PvpSettle {
  result: PvpOutcome; honor: number; ratingBefore: number; rating: number; tierBefore: string; tier: string;
  /** false = it did not count (the same opponent again, or the day's 陪练 fights used up): no honor, no rating */
  scored: boolean; why: '' | 'same_foe' | 'bot_daily' | 'day_cap';
  /** PvP pieces taken off because the tier went down */
  removed: string[];
}
/** apply one finished fight to `s` (server side): wins / losses always; honor and rating when it counts.
    `foe` = the other side: its id ('bot:…' for a 陪练), rating and level; `bot` = it was a 陪练勇者.
    A double knock-out where nobody played on (`void`) changes nothing at all. */
export function settlePvp(s: SaveData, result: PvpOutcome, foe: { id: string; rating: number; level: number; bot?: boolean }, day: number): PvpSettle {
  const c = pvpCfg(), r = pvpToday(pvpOf(s), day), before = r.rating, tierBefore = tierOf(before).id;
  if (result === 'win') r.wins++; else if (result === 'lose') r.losses++; else r.draws++;
  let why: PvpSettle['why'] = '', honor = 0, delta = 0;
  if ((r.foes[foe.id] ?? 0) >= c.sameFoeDaily) why = 'same_foe';
  else if (foe.bot && r.botToday >= c.botDaily) why = 'bot_daily';
  const scored = !why;
  if (scored) {
    r.foes[foe.id] = (r.foes[foe.id] ?? 0) + 1;
    if (foe.bot) r.botToday++;
    honor = result === 'win' ? c.honorWin : result === 'draw' ? c.honorDraw : c.honorLose;
    const gap = s.adventure.level - foe.level > c.levelBand; // beating a much lower friend: half honor, no rating
    if (gap && result === 'win') honor = Math.floor(honor / 2);
    else delta = eloDelta(before, foe.rating, result === 'win' ? 1 : result === 'draw' ? 0.5 : 0);
    const room = Math.max(0, c.honorDayMax - r.honorToday);
    if (honor > room) { honor = room; if (!honor) why = 'day_cap'; }
    r.honor += honor; r.honorToday += honor;
    r.rating = Math.max(0, before + delta);
  }
  (s.online ??= {}).pvp = r;
  const removed = takeOffOverTier(s);
  return { result, honor, ratingBefore: before, rating: r.rating, tierBefore, tier: tierOf(r.rating).id, scored, why, removed };
}
/** a PK 挑战榜 (computer copy) win: a little honor, with its own daily cap; returns the honor given */
export function aiPkHonor(s: SaveData, day: number): number {
  const c = pvpCfg(), r = pvpToday(pvpOf(s), day);
  const give = Math.max(0, Math.min(c.honorAiWin, c.honorAiDayMax - r.aiHonorToday));
  r.honor += give; r.aiHonorToday += give;
  (s.online ??= {}).pvp = r;
  return give;
}

/* ---------------- the 荣誉商店 ---------------- */
/** the series a PvP base belongs to (null for ordinary gear) */
export function seriesOf(base: string): PvpSeries | null {
  const n = G().common.equipment[base]?.pvp;
  return n ? pvpCfg().series.find(x => x.n === n) ?? null : null;
}
/** can this hero wear the PvP base now: the series' level and the current tier (null = not a PvP piece, or fine) */
export function pvpWearProblem(s: SaveData, base: string): string | null {
  const se = seriesOf(base);
  if (!se) return null;
  if (s.adventure.level < se.level) return `要冒险等级 ${se.level} 级（你现在 ${s.adventure.level} 级）`;
  const now = tierOf(pvpOf(s).rating);
  if (tierIndex(now.id) < tierIndex(se.tier)) return `要段位 ${tierLabel(tierById(se.tier))} 才能穿（你现在 ${tierLabel(now)}）`;
  return null;
}
/** a red PvP piece needs the series' red tier too */
function redProblem(s: SaveData, e: EquipInstance): string | null {
  const se = seriesOf(e.base);
  if (!se || e.quality !== 'red' || !se.redTier) return null;
  const now = tierOf(pvpOf(s).rating);
  return tierIndex(now.id) < tierIndex(se.redTier) ? `红色的要段位 ${tierLabel(tierById(se.redTier))} 才能穿（你现在 ${tierLabel(now)}）` : null;
}
/** the wear check for one owned piece (PvP pieces only; null = fine) */
export const pvpEquipProblem = (s: SaveData, e: EquipInstance) => pvpWearProblem(s, e.base) ?? redProblem(s, e);
/** take off every worn PvP piece the hero may no longer wear (after a tier drop); returns their uids */
export function takeOffOverTier(s: SaveData): string[] {
  const out: string[] = [];
  for (const slot of SLOTS) {
    const uid = s.inventory.equipped[slot], e = uid ? s.inventory.equipment.find(x => x.uid === uid) : undefined;
    if (e && pvpEquipProblem(s, e)) { delete s.inventory.equipped[slot]; out.push(uid!); }
  }
  return out;
}
/** why this hero cannot buy shop row `id` (null = can) */
export function pvpBuyProblem(s: SaveData, id: string): string | null {
  const row = G().common.pvpShop[id];
  if (!row) return '没有这件装备';
  const se = seriesOf(id);
  if (!se) return '没有这件装备';
  const wear = pvpWearProblem(s, id);
  if (wear) return wear.replace('才能穿', '才能买');
  const r = pvpOf(s);
  if (r.wins < se.wins) return `要赢 ${se.wins} 场实时 PK（你赢了 ${r.wins} 场）`;
  if (r.honor < row.price) return `荣誉不够：要 ${row.price}，你有 ${r.honor}`;
  return null;
}
/** buy a PvP piece: honor goes, an orange piece with the row's fixed affixes comes (base stats ×1, one gem socket
    except on weapons). Rule function: the caller has checked pvpBuyProblem */
export function pvpBuy(s: SaveData, id: string): EquipInstance {
  const row = G().common.pvpShop[id], r = pvpOf(s);
  r.honor -= row.price; (s.online ??= {}).pvp = r;
  const e: EquipInstance = { uid: nextUid('e'), base: id, quality: 'orange', enhance: 0, shop: true,
    affixes: Object.entries(row.affixes).map(([attr, value]) => ({ attr, value, locked: false })),
    sockets: row.slot === 'weapon' ? [] : [null] };
  s.inventory.equipment.push(e);
  return e;
}
/** why this piece cannot be made red (null = can) */
export function pvpUpgradeProblem(s: SaveData, uid: string): string | null {
  const e = s.inventory.equipment.find(x => x.uid === uid);
  if (!e) return '找不到这件装备';
  const row = G().common.pvpShop[e.base], se = seriesOf(e.base);
  if (!row || !se) return '只有 PvP 装备能升红';
  if (e.quality === 'red') return '已经是红色了';
  if (!row.redPrice || !se.redTier) return `${se.name}不能升红（第 3 个系列起才能）`;
  const now = tierOf(pvpOf(s).rating);
  if (tierIndex(now.id) < tierIndex(se.redTier)) return `要段位 ${tierLabel(tierById(se.redTier))} 才能升红（你现在 ${tierLabel(now)}）`;
  if (pvpOf(s).honor < row.redPrice) return `荣誉不够：要 ${row.redPrice}，你有 ${pvpOf(s).honor}`;
  return null;
}
/** make a PvP piece red: honor goes, the quality becomes red and the row's red affix is added */
export function pvpUpgrade(s: SaveData, uid: string): EquipInstance {
  const e = s.inventory.equipment.find(x => x.uid === uid)!, row = G().common.pvpShop[e.base], r = pvpOf(s);
  r.honor -= row.redPrice; (s.online ??= {}).pvp = r;
  e.quality = 'red';
  for (const [attr, value] of Object.entries(row.redAffix)) e.affixes.push({ attr, value, locked: false });
  return e;
}

/* ---------------- the fight ---------------- */
/** a 陪练勇者 as the server makes it: who it seems to be, and its two units */
export interface PvpBot {
  id: string; name: string; avatar: string; level: number; rating: number; script: string;
  hero: BotUnit; pet: BotUnit | null;
}
interface BotUnit { id: string; name: string; emoji: string; element: Element; level: number; maxHp: number; stats: Stats; script: Intent[] }

const MAGE: Element[] = ['fire', 'water', 'thunder', 'wind', 'earth'];
const WEAPONS: WeaponType[] = ['staff', 'sword', 'blade', 'hammer', 'bow'];
/** a 陪练勇者 near `level` and just under `rating`: a random free name (`taken` = names in use), look, weapon, pet and
    script; stats = the level's hero stats plus a white-gear budget, × botPower */
export function makeBot(level: number, rating: number, rng: Rng, taken: (name: string) => boolean = () => false): PvpBot {
  const c = pvpCfg(), L = Math.max(1, level + rng.int(c.botLevelMin, c.botLevelMax));
  const names = randomNames(rng, G().common.names, { min: cfg().nameMin, max: cfg().nameMax, banned: G().common.names.banned }, 30);
  const name = names.find(n => !taken(n)) ?? names[0] ?? '勇者';
  const avatars = G().common.avatars, av = rng.pick(avatars), wt = rng.pick(WEAPONS);
  const colors = [0, 1, 2].map(i => rng.int(0, Math.max(0, (G().common.heroColors?.[(['hair', 'clothes', 'cape'] as const)[i]]?.length ?? 1) - 1)));
  const look = lookId(av.id, colors);
  // hero stats: level base + the white-gear budget of every slot (cfg.equipBudget), × botPower
  const base = levelStats(L), s: Stats = { ...base };
  for (const [key, share] of Object.entries(cfg().equipBudget)) {
    if (key.startsWith('weapon:') && key !== 'weapon:' + wt) continue;
    for (const [k, v] of Object.entries(share)) s[k] = (s[k] ?? 0) + v * (base[k] ?? 0) * (key === 'acc' ? 2 : 1);
  }
  for (const k of ['hp', 'atk', 'def', 'spd']) s[k] = Math.round((s[k] ?? 0) * c.botPower);
  const def = rng.pick(Object.values(G().common.pvpBots));
  const spellEl = wt === 'staff' ? rng.pick(MAGE) : 'none';
  const move = (m: string, power: number, el: Element, pet: boolean): Intent =>
    m === 'skill' ? { kind: 'skill', name: pet ? '宠物技能' : '大招', power, weight: 1, element: el, spell: el !== 'none' }
      : m === 'defend' ? { kind: 'defend', power: 0, weight: 1 } : { kind: 'attack', power: pet ? cfg().petAttackPower : 1, weight: 1 };
  const hero: BotUnit = { id: look + (wt === 'staff' ? '' : '@' + wt), name, emoji: av.emoji ?? '🧒', element: 'none', level: L, maxHp: s.hp, stats: s,
    script: def.hero.map(m => move(m, def.power, spellEl, false)) };
  const species = Object.values(G().common.pets).filter(p => !G().common.petEvolutions.some(e => e.to === p.id));
  const sp = species.length ? rng.pick(species) : null;
  let pet: BotUnit | null = null;
  if (sp) {
    const ps = petInstStats({ uid: 'bot', base: sp.id, level: L, exp: 0 }).stats, st = { ...ps };
    for (const k of ['hp', 'atk', 'def', 'spd']) st[k] = Math.round((st[k] ?? 0) * c.botPower);
    pet = { id: sp.id, name: sp.name, emoji: sp.emoji, element: sp.element, level: L, maxHp: st.hp, stats: st, script: def.pet.map(m => move(m, def.petPower, sp.element, true)) };
  }
  return { id: 'bot:' + Math.floor(rng() * 1e9).toString(36), name, avatar: av.id, level: L, rating: Math.max(0, rating - rng.int(0, c.botRatingBelow)), script: def.id, hero, pet };
}
/** a 陪练 unit on side B: a monster to the battle rules, moving by its script */
function botUnit(b: Battle, u: BotUnit, role: 'hero' | 'pet'): Unit {
  const m: MonsterDef = { id: u.id, name: u.name, emoji: u.emoji, element: u.element, level: u.level, stats: { ...u.stats, hp: u.maxHp }, res: {},
    intents: u.script, drops: [], exp: 0, gold: 0, boss: false, phase2At: 0, desc: role };
  return { key: `bot:${role}`, id: u.id, side: 'enemy', role: 'monster', owner: 'bot', name: u.name, emoji: u.emoji, element: u.element, level: u.level,
    maxHp: u.maxHp, hp: u.maxHp, maxMp: 0, mp: 0, stats: { ...u.stats }, monster: m, script: u.script, scriptAt: 0,
    shield: 0, shieldTurns: 0, stun: 0, defUp: 0, defUpTurns: 0, defBuff: 0, guard: false, atkDown: 0, atkDownTurns: 0, burn: 0, burnTurns: 0, spdUp: 0, spdUpTurns: 0, resUp: 0, resUpTurns: 0, defDown: 0, defDownTurns: 0, sleep: 0, confuse: 0, charged: 0, intent: null, aim: '', phase: 1, alive: true, cd: 0 };
}
/** a party at full HP and MP with no potions */
function fresh(b: Battle, owner: string) {
  const p = b.parties.find(x => x.owner === owner)!;
  for (const u of Object.values(p.pets)) { u.hp = u.maxHp; u.mp = u.maxMp; u.alive = true; }
  const h = unit(b, p.hero)!; h.hp = h.maxHp; h.mp = h.maxMp;
  p.items = {};
}
/** 6 PvP pieces: an opening shield of pvp_shield × max HP on the hero */
function openingShield(b: Battle, owner: string) {
  const p = b.parties.find(x => x.owner === owner), h = p && unit(b, p.hero);
  const r = h?.stats.pvp_shield ?? 0;
  if (h && r > 0) { h.shield = Math.round(h.maxHp * r); h.shieldTurns = 3; }
}
/** the real-time PK fight: player `a` (side A) against player `b` or a 陪练勇者 (side B) */
export function pvpBattle(a: { save: SaveData; id: string }, foe: { save: SaveData; id: string } | { bot: PvpBot }, rng: Rng): Battle {
  const def: BattleDef = { id: 'pvp', name: '⚔️ 竞技场', waves: [[]], recLevel: 0, recRank: '', tutorial: '', firstReward: {}, reward: {}, repeatable: true, field: false };
  const b = createBattle(a.save, def.id, rng, [], { def, floor: 0 }, a.id);
  delete b.dungeon;
  b.enemies = [];
  fresh(b, a.id); openingShield(b, a.id);
  if ('bot' in foe) {
    b.pvp = { a: a.id, b: foe.bot.id };
    b.enemies = [botUnit(b, foe.bot.hero, 'hero'), ...(foe.bot.pet ? [botUnit(b, foe.bot.pet, 'pet')] : [])];
    for (const e of b.enemies) { e.intent = e.script![0]; e.scriptAt = 1; e.aim = b.allies.find(x => x.role === 'hero')?.key ?? ''; }
  } else {
    b.pvp = { a: a.id, b: foe.id };
    const { party, hero, pet } = makeParty(foe.save, foe.id);
    hero.side = 'enemy'; for (const u of Object.values(party.pets)) u.side = 'enemy';
    b.parties.push(party); b.enemies.push(hero); if (pet) b.enemies.push(pet);
    fresh(b, foe.id); openingShield(b, foe.id);
  }
  return b;
}
/** the fight as side B sees it: the sides changed places (a copy; the server sends this to player B) */
export function flipBattle(b: Battle): Battle {
  const c: Battle = structuredClone(b);
  [c.allies, c.enemies] = [c.enemies, c.allies];
  for (const u of [...c.allies, ...c.enemies]) u.side = u.side === 'ally' ? 'enemy' : 'ally';
  for (const p of c.parties) for (const u of Object.values(p.pets)) u.side = p.owner === b.pvp?.b ? 'ally' : 'enemy';
  if (c.result) c.result = c.draw ? 'lose' : c.result === 'win' ? 'lose' : 'win';
  return c;
}
/** what is left of a side, as a share of its full HP (hero + pet on the field): the 回合上限 judge */
export function hpShare(units: Unit[]) {
  const max = units.reduce((n, u) => n + u.maxHp, 0);
  return max ? units.reduce((n, u) => n + Math.max(0, u.hp), 0) / max : 0;
}
/** the 回合上限 verdict: higher HP share wins, the same is a draw ('win' / 'lose' for side A) */
export function judgeByHp(b: Battle): PvpOutcome {
  const a = hpShare(b.allies), z = hpShare(b.enemies);
  return Math.abs(a - z) < 1e-9 ? 'draw' : a > z ? 'win' : 'lose';
}
