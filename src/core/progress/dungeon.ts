/* 地宫挑战 (GDD §5.8): floors 1..cfg.dungeon.floors of ordinary battles against the storybooks' monsters, scaled to
   the floor's level. Two ways to play a floor:
     - 闯关 (climb): winsPerFloor wins in a row clear the floor and open the next one; a loss or a retreat starts over;
     - 无尽 (endless): one long fight on the floor: when a wave falls the next one comes at once (battle.next), until the
       child retreats or the hero and the pets are all down; every few waves the monsters are a level higher and every few
       more one more comes (endlessBoost), and each wave cleared makes them tougher and their skills stronger (endlessPower).
   Battles, rewards and HP/MP are the normal ones (battle.ts, adventure.battleRewards); only the monsters are made here.
   Everything is pure: a floor's roster comes from the floor number, a fight's line-up from the Rng passed in. */
import { G, cfg, findMonster } from '../data/content';
import { makeRng, type Rng } from '../rng';
import { featureOpen } from './features';
import type { BattleDef, MonsterDef, Stats, Quality } from '../data/types';
import { grant, expNeed, qualityRoll, type Gains } from './adventure';
import { newEquip, dropSetEquip, dropLevel, legendFor } from '../forge/forge';
import type { SaveData } from './save';

export type DungeonMode = 'climb' | 'endless';
/** one visit to the dungeon: carried from battle to battle in the scene data (never saved) */
export interface DungeonRun { mode: DungeonMode; floor: number; wins: number }
/** what the save keeps: the highest floor cleared in 闯关, the best endless run (and its floor), and the best 无尽
    waves on each floor (endlessFloors, by floor number; the 无尽 leaderboard ranks each floor on its own) */
export interface DungeonSave { cleared: number; endlessBest: number; endlessFloor: number; endlessFloors?: Record<string, number> }

const D = () => cfg().dungeon;
/** the save's dungeon record (older saves get an empty one) */
export function dungeonOf(save: SaveData): DungeonSave {
  return (save.dungeon ??= { cleared: 0, endlessBest: 0, endlessFloor: 0 });
}
/** 地宫 (and 组队, which is dungeon-only) is open: its storybook is finished (GDD §2.4, progress/features.ts) */
export const dungeonUnlocked = (save: SaveData) => featureOpen(save, 'dungeon');
/** the highest floor the child may enter: one past the highest cleared */
export const topFloor = (save: SaveData) => Math.min(D().floors, dungeonOf(save).cleared + 1);
export const floorOpen = (save: SaveData, floor: number) => floor >= 1 && floor <= topFloor(save);
/** the best 无尽 waves on each floor (an older save starts from its one best run) */
export function endlessFloors(save: SaveData): Record<string, number> {
  const d = dungeonOf(save);
  if (!d.endlessFloors) d.endlessFloors = d.endlessBest > 0 && d.endlessFloor > 0 ? { [d.endlessFloor]: d.endlessBest } : {};
  return d.endlessFloors;
}
/** floor N's hardness k (cfg.dungeon.hardness, straight-line between its points; 1 without it)
    @example hardness [[5, 2], [15, 4]] → floor 10: 3, floor 1: 2, floor 40: 4 */
export function floorHardness(floor: number): number {
  const pts = D().hardness ?? [];
  if (!pts.length) return 1;
  if (floor <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [f0, k0] = pts[i - 1], [f1, k1] = pts[i];
    if (floor <= f1) return k0 + (k1 - k0) * (floor - f0) / (f1 - f0);
  }
  return pts[pts.length - 1][1];
}
/** floor N's monster level */
export const floorLevel = (floor: number) => Math.max(1, Math.round(D().levelStart + (floor - 1) * D().levelPerFloor));
export const bossFloor = (floor: number) => D().bossEvery > 0 && floor % D().bossEvery === 0;
/** how many monsters one fight on this floor has: enemiesMin..enemiesMax, rolled each fight */
export const enemiesRange = (): [number, number] => [Math.max(1, D().enemiesMin), Math.max(D().enemiesMin, D().enemiesMax)];

/** floors that have monsters of their own (the table's last floor); floors past it reuse them round after round */
export const ownFloors = () => Math.max(1, ...Object.values(G().common.dungeonMonsters).map(m => m.floor));
/** which round of the monster table a floor is in (0 = the monsters' own floors, 1 = the first repeat, ...) */
export const floorCycle = (floor: number) => Math.floor((floor - 1) / ownFloors());
const bossPool = () => G().regions.flatMap(r => Object.values(r.monsters)).filter(m => m.boss).map(m => m.id).sort();
/** 组队地宫 boss for `floor`: same pick as floorRoster on a boss floor; otherwise a fixed pick from the same pool */
export function partyBoss(floor: number): string | null {
  const bosses = bossPool();
  if (!bosses.length) return null;
  if (bossFloor(floor)) return bosses[Math.floor(floor / Math.max(1, D().bossEvery)) % bosses.length];
  return bosses[(floor - 1) % bosses.length];
}
/** the floor's 3 monsters (its own; past the table, those of the matching earlier floor) and, on a boss floor, its boss */
export function floorRoster(floor: number): { monsters: string[]; boss: string | null } {
  const base = ((floor - 1) % ownFloors()) + 1;
  const monsters = Object.values(G().common.dungeonMonsters).filter(m => m.floor === base).sort((x, y) => x.slot - y.slot).map(m => m.id);
  return { monsters, boss: bossFloor(floor) ? partyBoss(floor) : null };
}

/** a 地宫 monster as it fights on `floor`: the floor level's stats (levelStats × statMul × its shape), its element
    resisted, its skill stronger and its name and colour changed in later rounds, exp ∝ level², gold ∝ level, and
    drops: the config list plus white equipment of about its level */
export function dungeonMonster(id: string, floor: number, level = floorLevel(floor)): MonsterDef {
  const d = G().common.dungeonMonsters[id], c = D(), L = Math.max(1, Math.round(level)), cyc = floorCycle(floor);
  const curve = G().common.levelStats, stats: Stats = {};
  for (const k of ['hp', 'atk', 'def', 'spd']) {
    const at = curve[k] ? curve[k].base + curve[k].perLevel * (L - 1) : 1;
    stats[k] = Math.max(1, Math.round(at * (c.statMul[k] ?? 1) * (d.shape[k] ?? 1)));
  }
  const look = cyc > 0 ? c.rounds[(cyc - 1) % c.rounds.length] : null, up = 1 + c.roundPower * cyc;
  const intents = d.intents.map(i => (i.kind === 'attack' ? i : { ...i, power: Math.round(i.power * up * 100) / 100, name: i.name && look ? look.prefix + i.name : i.name }));
  const equip = Object.values(G().common.equipment).filter(e => e.quality === 'white' && e.level <= L).sort((a, b) => b.level - a.level || (a.id < b.id ? -1 : 1));
  const r = makeRng(floor * 131 + d.slot), picks = r.shuffle(equip.slice(0, 6)).slice(0, 2);
  return {
    id, name: look ? look.prefix + d.name : d.name, emoji: d.emoji, element: d.element, level: L, stats,
    res: d.element !== 'none' ? { ['res_' + d.element]: c.ownRes } : {}, intents,
    drops: [...c.drops, ...picks.map(e => ({ item: 'equip:' + e.id, rate: c.equipRate }))],
    exp: dungeonExp(L), gold: Math.max(1, Math.round(c.goldK * L)), boss: false, phase2At: 0,
    desc: d.skill, ...(look ? { tint: look.tint } : {}),
  };
}
/** exp of one 地宫 kill at monster level `level` (2026-12-13, user: 30 级打 30 场升级). With cfg.dungeon.expFights
    set, a hero of the same level levels up in about expFights × level fights of the average size (enemiesMin..Max):
    expNeed(level, 0) / (expFights · level · (enemiesMin + enemiesMax) / 2); without it the older expK · level².
    @example expFights 1, enemies 2–3, level 30: 703080 / (30 × 2.5) = 9374 (was 4 × 900 = 3600) */
export function dungeonExp(level: number): number {
  const c = D(), L = Math.max(1, Math.round(level));
  if (!(c.expFights! > 0)) return Math.max(1, Math.round(c.expK * L * L));
  const [lo, hi] = enemiesRange();
  return Math.max(1, Math.round(expNeed(L, 0) / (c.expFights! * L * (lo + hi) / 2)));
}
/** any monster as it fights on `floor`: a 地宫 monster, or a storybook one (the bosses) lifted to the floor's level
    (or to `level`: an endless fight later in the streak). A borrowed boss gives dungeonExp × cfg.dungeon.bossExpMul
    (when expFights is set), so a boss fight pays more than a plain one */
export function floorMonster(id: string, floor: number, level = floorLevel(floor), boost = 0): MonsterDef {
  let m = G().common.dungeonMonsters[id] ? dungeonMonster(id, floor, level) : scaleMonster(unStory(findMonster(id)), Math.max(1, Math.round(level)));
  const k = floorHardness(floor);
  if (k !== 1) m = { ...m, stats: { ...m.stats, hp: Math.max(1, Math.round(m.stats.hp * k)), atk: Math.max(1, Math.round(m.stats.atk * k)) } };
  if (!G().common.dungeonMonsters[id] && D().expFights! > 0) m = { ...m, exp: Math.max(1, Math.round(dungeonExp(m.level) * (m.boss ? D().bossExpMul ?? 1 : 1))) };
  return boostMonster(m, boost);
}
/** a storybook monster without its 剧情加强 (GDD §5.9 `storyMul`): the 地宫 balances borrowed bosses on its own curve
 *  @example unStory({ ...m, stats: { hp: 2000, atk: 400 }, storyMul: { hp: 2, atk: 4 } }).stats // { hp: 1000, atk: 100 } */
export function unStory(m: MonsterDef): MonsterDef {
  const k = m.storyMul;
  if (!k) return m;
  const stats: Stats = { ...m.stats };
  for (const s of ['hp', 'atk'] as const) if (k[s] && stats[s] !== undefined) stats[s] = Math.max(1, Math.round(stats[s] / k[s]));
  return { ...m, stats };
}

/** how much stronger a 无尽 monster is after `waves` waves cleared in the same fight (config dungeon.endless):
    stats × (1 + statStep·waves), skill power × (1 + skillStep·waves). Example: statStep 0.04, wave 6 (5 cleared) → ×1.2 */
export function endlessPower(waves: number) {
  const e = D().endless, n = Math.max(0, Math.floor(waves) || 0);
  return { stat: 1 + (e?.statStep ?? 0) * n, skill: 1 + (e?.skillStep ?? 0) * n };
}
/** a monster made stronger for a later 无尽 wave: HP, attack and defence up, and its skills (not the plain attack) hit harder */
export function boostMonster(m: MonsterDef, waves: number): MonsterDef {
  if (!(waves > 0)) return m;
  const p = endlessPower(waves), stats: Stats = { ...m.stats };
  for (const k of ['hp', 'atk', 'def']) if (stats[k] !== undefined) stats[k] = Math.max(1, Math.round(stats[k] * p.stat));
  const intents = m.intents.map(i => (i.kind === 'attack' ? i : { ...i, power: Math.round(i.power * p.skill * 100) / 100 }));
  return { ...m, stats, intents };
}

/** how much harder the n-th (1-based) endless fight of a run is: monster levels added and extra monsters
    (config dungeon.endless; none when it is missing). Example: levelEvery 2, moreEvery 5 → fight 11 = +5 levels, +2 monsters */
export function endlessBoost(n: number): { levels: number; extra: number } {
  const e = D().endless, done = Math.max(0, n - 1);
  if (!e) return { levels: 0, extra: 0 };
  return {
    levels: e.levelEvery > 0 ? Math.floor(done / e.levelEvery) * e.levelStep : 0,
    extra: e.moreEvery > 0 ? Math.floor(done / e.moreEvery) : 0,
  };
}

/** a monster lifted (or lowered) to `level`: its stats follow the hero's level curve (levelStats), so each kind keeps
    its own shape (a tanky pig stays tanky); exp grows with level² like the hero's exp need, gold with level */
export function scaleMonster(m: MonsterDef, level: number): MonsterDef {
  if (level === m.level) return m;
  const curve = G().common.levelStats, stats: Stats = { ...m.stats };
  for (const k of ['hp', 'atk', 'def', 'spd']) {
    const c = curve[k], v = m.stats[k];
    if (!c || v === undefined) continue;
    const at = (lv: number) => c.base + c.perLevel * (lv - 1);
    stats[k] = Math.max(1, Math.round(v * at(level) / at(m.level)));
  }
  const ratio = level / m.level;
  return { ...m, level, stats, exp: Math.max(1, Math.round(m.exp * ratio * ratio)), gold: Math.max(1, Math.round(m.gold * ratio)) };
}

/** 组队地宫 fight `k` (1-based) of a floor for `size` players (party-dungeon-spec §1):
    count = min(party.enemiesMax, roll(enemiesMin..enemiesMax) × max(mulMin, size));
    monsters cycle the floor's 3 kinds (repeats ok); the last fight of the set puts partyBoss first.
    Three wins clear the floor — not the solo climb's winsPerFloor on one BattleDef. */
export function partyDungeonBattle(floor: number, size: number, fight: number, rng: Rng): BattleDef {
  const party = D().party ?? { mulMin: 2, enemiesMax: 10, fights: 3, nextSec: 8 };
  const fights = Math.max(1, party.fights ?? 3);
  const k = Math.max(1, Math.min(fights, Math.floor(fight) || 1));
  const [lo, hi] = enemiesRange();
  const mul = Math.max(party.mulMin, Math.max(1, size));
  const n = Math.min(party.enemiesMax, rng.int(lo, hi) * mul);
  const roster = floorRoster(floor);
  const mates = roster.monsters.length ? roster.monsters : [];
  const wave = Array.from({ length: Math.max(1, n) }, (_, i) => mates[i % mates.length] ?? mates[0]);
  const boss = k === fights ? partyBoss(floor) : null;
  if (boss && wave.length) wave[0] = boss;
  const level = floorLevel(floor);
  const bossTag = boss ? ' · Boss' : '';
  return {
    id: `dungeon:${floor}`,
    name: `🏰 组队地宫 第 ${floor} 层 · 第 ${k}/${fights} 战${bossTag}`,
    waves: [wave],
    recLevel: level,
    recRank: '',
    tutorial: '',
    firstReward: {},
    reward: {},
    repeatable: true,
    field: false,
  };
}

/** the n-th fight (1-based) of a run on this floor: 2–3 of the floor's monsters together (no kind twice); on a boss
    floor every winsPerFloor-th fight is the boss with the rest of that number. In 无尽 the monsters' level
    (recLevel) and count grow with the streak (endlessBoost) */
export function dungeonBattle(run: DungeonRun, rng: Rng): BattleDef {
  const { floor } = run, n = run.wins + 1, per = D().winsPerFloor, roster = floorRoster(floor);
  const [lo, hi] = enemiesRange(), boost = run.mode === 'endless' ? endlessBoost(n) : { levels: 0, extra: 0 };
  const count = Math.min(Math.max(hi, D().endless?.enemiesMax ?? hi), rng.int(lo, hi) + boost.extra);
  // 闯关: the last fight of a floor's set has the boss (one fight a floor since 2026-12-15, so every fight); 无尽: every
  // endless.bossEvery-th wave
  const isBoss = !!roster.boss && n % (run.mode === 'endless' ? D().endless?.bossEvery ?? per : per) === 0;
  const mates = rng.shuffle(roster.monsters);
  const wave = isBoss ? [roster.boss!, ...mates.slice(0, count - 1)] : Array.from({ length: count }, (_, i) => mates[i % mates.length]);
  const level = floorLevel(floor) + boost.levels;
  const name = run.mode === 'climb' ? `🏰 地宫 第 ${floor} 层 · 第 ${n}/${per} 战` : `♾️ 地宫 第 ${floor} 层 · 无尽第 ${n} 波 · 怪物 Lv ${level}`;
  return { id: `dungeon:${floor}`, name, waves: [wave], recLevel: level, recRank: '', tutorial: '', firstReward: {}, reward: {}, repeatable: true, field: false,
    ...(run.mode === 'endless' ? { boost: run.wins } : {}) };
}

/** the reward for first clearing a floor in 闯关: the first floorRewards tier whose `every` divides the floor
    (every 10 floors 大奖励, every 5 中奖励, every floor 小奖励); gold grows with the floor. equip 'boss' = a piece of the
    boss colours (cfg.bossDropQuality, §4) */
export function floorReward(floor: number) {
  const t = D().floorRewards.find(r => r.every > 0 && floor % r.every === 0);
  if (!t) return null;
  return { tier: t, gold: Math.round(t.goldBase + t.goldPerFloor * floor), items: t.items, equip: (t.equip ?? null) as Quality | 'boss' | null };
}
/** a 地宫 drop never goes above the floor's own level (2026-12-12: a floor-10 boss from a later storybook dropped
    Lv 20+ gear, and endless waves lifted the level too). A base above `cap` becomes the best white base of the same
    slot (and weapon type) at or below it; a legendary above it, or nothing fitting, drops nothing (null).
    Example: cap 15, a Lv 21 sword → the Lv 14 white sword */
export function capDropBase(base: string, cap: number): string | null {
  const d = G().common.equipment[base];
  if (!d) return null;
  if (d.level <= cap) return base;
  if (d.effectId || d.setId) return null;
  const fit = Object.values(G().common.equipment)
    .filter(e => e.quality === 'white' && !e.setId && !e.effectId && e.slot === d.slot && (d.slot !== 'weapon' || e.wtype === d.wtype) && e.level <= cap)
    .sort((a, b) => b.level - a.level || (a.id < b.id ? -1 : 1));
  return fit[0]?.id ?? null;
}

/** the equipment base a floor's reward gives: one of the 3 highest-level bases not above the floor level */
export function floorRewardBase(floor: number, rng: Rng): string | null {
  const L = floorLevel(floor), all = Object.values(G().common.equipment).filter(e => e.quality === 'white').sort((a, b) => b.level - a.level || (a.id < b.id ? -1 : 1));
  const fit = all.filter(e => e.level <= L);
  const pool = (fit.length ? fit : all.slice(-3)).slice(0, 3);
  return pool.length ? rng.pick(pool).id : null;
}
/** give the floor's clear reward to the save (gold, items, equipment of the tier's quality) and say what came */
export function claimFloorReward(save: SaveData, floor: number, rng: Rng): { name: string; emoji: string; gains: Gains } | null {
  const r = floorReward(floor);
  if (!r) return null;
  const gains = grant(save, { gold: r.gold, items: { ...r.items } }, rng);
  const base = r.equip ? floorRewardBase(floor, rng) : null;
  if (base && r.equip) {
    // every 10th floor ('boss') rolls the boss colours (§4); the piece's level is the floor's − 0…2 (never above it)
    const q = r.equip === 'boss' ? rng.weighted(qualityRoll(true)).q : r.equip, L = floorLevel(floor);
    // a boss floor's reward is now and then the floor tier's legendary (§7, cfg.legendDrop.dungeon)
    const legend = r.equip === 'boss' && rng.chance(cfg().legendDrop?.dungeon ?? 0) ? legendFor(L) : null;
    const e = legend ? newEquip(save, legend, G().common.equipment[legend].quality, rng, { level: dropLevel(L, rng, L) })
      : dropSetEquip(save, L, G().common.equipment[base].slot, rng) ?? newEquip(save, base, q, rng, { level: dropLevel(L, rng, L), boss: r.equip === 'boss' });
    save.inventory.equipment.push(e); gains.equip.push(e);
  }
  return { name: r.tier.name, emoji: r.tier.emoji, gains };
}

/** after a won fight: the run's new state, and whether this win cleared the floor (闯关) or set a new endless record */
export function dungeonWin(save: SaveData, run: DungeonRun): { run: DungeonRun; cleared: boolean; firstClear: boolean; record: boolean } {
  const d = dungeonOf(save), next = { ...run, wins: run.wins + 1 };
  if (run.mode === 'climb') {
    const cleared = next.wins >= D().winsPerFloor, firstClear = cleared && run.floor > d.cleared;
    if (firstClear) d.cleared = Math.min(D().floors, run.floor);
    return { run: next, cleared, firstClear, record: false };
  }
  const record = next.wins > d.endlessBest;
  if (record) { d.endlessBest = next.wins; d.endlessFloor = run.floor; }
  const floors = endlessFloors(save);
  if (next.wins > (floors[run.floor] ?? 0)) floors[run.floor] = next.wins;
  return { run: next, cleared: false, firstClear: false, record };
}
