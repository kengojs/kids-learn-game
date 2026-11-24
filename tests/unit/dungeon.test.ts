/* 地宫挑战 (GDD §5.8): floors, scaling, the 3-in-a-row climb, endless runs, and that fights pay like normal battles. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { cfg, findMonster } from '../../src/core/data/content';
import { makeRng } from '../../src/core/rng';
import {
  type DungeonRun, floorLevel, floorRoster, scaleMonster, dungeonBattle, dungeonWin, dungeonOf, topFloor, floorOpen, dungeonUnlocked, enemiesOn, bossFloor,
} from '../../src/core/progress/dungeon';
import { createBattle, battleMonster } from '../../src/core/battle/battle';
import { battleRewards } from '../../src/core/progress/adventure';

beforeAll(loadTestContent);

describe('dungeon floors', () => {
  it('has floors 1..999 with rising monster levels', () => {
    expect(cfg().dungeon.floors).toBe(999);
    expect(floorLevel(1)).toBe(cfg().dungeon.levelStart);
    for (let f = 2; f <= cfg().dungeon.floors; f++) expect(floorLevel(f)).toBeGreaterThanOrEqual(floorLevel(f - 1));
    expect(floorLevel(999)).toBeGreaterThan(floorLevel(1));
  });
  it('gives every floor the same roster each time, and a boss on boss floors only', () => {
    for (const f of [1, 9, 10, 500, 999]) {
      const a = floorRoster(f), b = floorRoster(f);
      expect(a).toEqual(b);
      expect(a.monsters.length).toBe(cfg().dungeon.rosterSize);
      a.monsters.forEach(id => expect(findMonster(id).boss).toBe(false));
      expect(!!a.boss).toBe(bossFloor(f));
      if (a.boss) expect(findMonster(a.boss).boss).toBe(true);
    }
  });
  it('puts more monsters in a fight on higher floors, up to the cap', () => {
    const d = cfg().dungeon;
    expect(enemiesOn(1)).toBe(d.enemiesBase);
    expect(enemiesOn(999)).toBe(d.enemiesMax);
  });
  it('opens at the unlock level, and only up to one floor past the highest cleared', () => {
    const s = freshSave();
    s.adventure.level = cfg().dungeon.unlockLevel - 1;
    expect(dungeonUnlocked(s)).toBe(false);
    s.adventure.level = cfg().dungeon.unlockLevel;
    expect(dungeonUnlocked(s)).toBe(true);
    expect(topFloor(s)).toBe(1);
    expect(floorOpen(s, 2)).toBe(false);
    dungeonOf(s).cleared = 998;
    expect(topFloor(s)).toBe(999);
    dungeonOf(s).cleared = 999;
    expect(topFloor(s)).toBe(999);
  });
});

describe('monster scaling', () => {
  it('lifts stats along the hero level curve and keeps the monster kind', () => {
    const m = findMonster('mud_pig'), hi = scaleMonster(m, 50), lo = scaleMonster(m, 1);
    expect(hi.id).toBe(m.id);
    expect(hi.level).toBe(50);
    for (const k of ['hp', 'atk', 'def', 'spd']) expect(hi.stats[k]).toBeGreaterThan(m.stats[k]);
    expect(lo.stats.hp).toBeLessThan(m.stats.hp);
    expect(hi.exp).toBeGreaterThan(m.exp);
    expect(hi.gold).toBeGreaterThan(m.gold);
    expect(scaleMonster(m, m.level)).toBe(m);
  });
});

describe('climb and endless runs', () => {
  it('climb: winsPerFloor wins clear the floor once; the last fight of a boss floor is its boss', () => {
    const s = freshSave(), per = cfg().dungeon.winsPerFloor, bf = cfg().dungeon.bossEvery;
    let run: DungeonRun = { mode: "climb", floor: 1, wins: 0 };
    for (let i = 1; i < per; i++) { const r = dungeonWin(s, run); expect(r.cleared).toBe(false); run = r.run; }
    const last = dungeonWin(s, run);
    expect(last.cleared && last.firstClear).toBe(true);
    expect(dungeonOf(s).cleared).toBe(1);
    expect(dungeonWin(s, run).firstClear).toBe(false); // clearing it again changes nothing
    const rng = makeRng(1);
    const bossFight = dungeonBattle({ mode: 'climb', floor: bf, wins: per - 1 }, rng);
    expect(bossFight.waves[0]).toEqual([floorRoster(bf).boss]);
    const first = dungeonBattle({ mode: 'climb', floor: bf, wins: 0 }, rng);
    first.waves[0].forEach(id => expect(floorRoster(bf).monsters).toContain(id));
  });
  it('endless: keeps counting wins and records the best run', () => {
    const s = freshSave();
    let run: DungeonRun = { mode: "endless", floor: 3, wins: 0 };
    for (let i = 0; i < 7; i++) run = dungeonWin(s, run).run;
    expect(run.wins).toBe(7);
    expect(dungeonOf(s)).toMatchObject({ endlessBest: 7, endlessFloor: 3, cleared: 0 });
    expect(dungeonWin(s, { mode: 'endless', floor: 5, wins: 2 }).record).toBe(false);
  });
});

describe('a dungeon fight is a normal battle', () => {
  it('fights scaled monsters and pays exp and gold like a normal battle, without touching region records', () => {
    const s = freshSave(), rng = makeRng(7);
    s.adventure.level = 30;
    const floor = 25, def = dungeonBattle({ mode: 'climb', floor, wins: 0 }, rng);
    const b = createBattle(s, def.id, rng, [], { def, floor });
    expect(b.enemies.length).toBe(enemiesOn(floor));
    b.enemies.forEach(e => { expect(e.level).toBe(floorLevel(floor)); expect(e.maxHp).toBe(battleMonster(b, e.id).stats.hp); });
    // pretend every monster fell
    for (const e of b.enemies) b.kills[e.id] = (b.kills[e.id] ?? 0) + 1;
    b.result = 'win';
    const regions = JSON.stringify(s.regions), gold = s.currencies.gold;
    const g = battleRewards(s, b, rng);
    expect(g.exp).toBeGreaterThan(0);
    expect(s.currencies.gold).toBeGreaterThan(gold);
    expect(JSON.stringify(s.regions)).toBe(regions);
  });
});
