/* 地宫挑战 (GDD §5.8): floors 1..cfg.dungeon.floors of ordinary battles against the storybooks' monsters, scaled to
   the floor's level. Two ways to play a floor:
     - 闯关 (climb): winsPerFloor wins in a row clear the floor and open the next one; a loss or a retreat starts over;
     - 无尽 (endless): fight the floor's monsters again and again until the child retreats (or loses).
   Battles, rewards and HP/MP are the normal ones (battle.ts, adventure.battleRewards); only the monsters are made here.
   Everything is pure: a floor's roster comes from the floor number, a fight's line-up from the Rng passed in. */
import { G, cfg } from '../data/content';
import { makeRng, type Rng } from '../rng';
import type { BattleDef, MonsterDef, Stats } from '../data/types';
import type { SaveData } from './save';

export type DungeonMode = 'climb' | 'endless';
/** one visit to the dungeon: carried from battle to battle in the scene data (never saved) */
export interface DungeonRun { mode: DungeonMode; floor: number; wins: number }
/** what the save keeps: the highest floor cleared in 闯关, and the best endless streak (and its floor) */
export interface DungeonSave { cleared: number; endlessBest: number; endlessFloor: number }

const D = () => cfg().dungeon;
/** the save's dungeon record (older saves get an empty one) */
export function dungeonOf(save: SaveData): DungeonSave {
  return (save.dungeon ??= { cleared: 0, endlessBest: 0, endlessFloor: 0 });
}
export const dungeonUnlocked = (save: SaveData) => save.adventure.level >= D().unlockLevel;
/** the highest floor the child may enter: one past the highest cleared */
export const topFloor = (save: SaveData) => Math.min(D().floors, dungeonOf(save).cleared + 1);
export const floorOpen = (save: SaveData, floor: number) => floor >= 1 && floor <= topFloor(save);
/** floor N's monster level */
export const floorLevel = (floor: number) => Math.max(1, Math.round(D().levelStart + (floor - 1) * D().levelPerFloor));
export const bossFloor = (floor: number) => D().bossEvery > 0 && floor % D().bossEvery === 0;
/** monsters in one ordinary fight on this floor */
export const enemiesOn = (floor: number) => Math.min(D().enemiesMax, D().enemiesBase + Math.floor((floor - 1) / Math.max(1, D().enemiesEvery)));

const allMonsters = () => G().regions.flatMap(r => Object.values(r.monsters)).sort((a, b) => (a.id < b.id ? -1 : 1));
/** the floor's own kinds of monsters (the same every visit) and, on a boss floor, its boss */
export function floorRoster(floor: number): { monsters: string[]; boss: string | null } {
  const r = makeRng(floor * 7919 + 17), all = allMonsters();
  const normal = all.filter(m => !m.boss).map(m => m.id), bosses = all.filter(m => m.boss).map(m => m.id);
  return { monsters: r.shuffle(normal).slice(0, Math.max(1, D().rosterSize)), boss: bossFloor(floor) && bosses.length ? r.pick(bosses) : null };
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

/** the n-th fight (1-based) of a run on this floor: on a boss floor every winsPerFloor-th fight is the boss alone */
export function dungeonBattle(run: DungeonRun, rng: Rng): BattleDef {
  const { floor } = run, n = run.wins + 1, per = D().winsPerFloor, roster = floorRoster(floor);
  const isBoss = !!roster.boss && n % per === 0;
  const wave = isBoss ? [roster.boss!] : Array.from({ length: enemiesOn(floor) }, () => rng.pick(roster.monsters));
  const name = run.mode === 'climb' ? `🏰 地宫 第 ${floor} 层 · 第 ${n}/${per} 战` : `♾️ 地宫 第 ${floor} 层 · 无尽第 ${n} 战`;
  return { id: `dungeon:${floor}`, name, waves: [wave], recLevel: floorLevel(floor), recRank: '', tutorial: '', firstReward: {}, reward: {}, repeatable: true, field: false };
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
  return { run: next, cleared: false, firstClear: false, record };
}
