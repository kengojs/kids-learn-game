/* 无尽模式越来越难 (GDD §5.8): the longer the streak, the higher the monsters' level and the more of them. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { cfg } from '../../src/core/data/content';
import { makeRng } from '../../src/core/rng';
import { dungeonBattle, endlessBoost, floorLevel, floorMonster, floorRoster, enemiesRange } from '../../src/core/progress/dungeon';
import { createBattle, battleMonster } from '../../src/core/battle/battle';

beforeAll(loadTestContent);

const E = () => cfg().dungeon.endless!;

describe('endless difficulty', () => {
  it('is configured in the tables', () => {
    expect(E().levelEvery).toBeGreaterThan(0);
    expect(E().moreEvery).toBeGreaterThan(0);
    expect(E().enemiesMax).toBeGreaterThan(enemiesRange()[1]);
  });

  it('the first fight is the plain floor; every levelEvery wins adds levelStep levels, every moreEvery wins one monster', () => {
    expect(endlessBoost(1)).toEqual({ levels: 0, extra: 0 });
    expect(endlessBoost(1 + E().levelEvery).levels).toBe(E().levelStep);
    expect(endlessBoost(1 + E().moreEvery).extra).toBe(1);
    for (let n = 2; n <= 60; n++) {
      expect(endlessBoost(n).levels).toBeGreaterThanOrEqual(endlessBoost(n - 1).levels);
      expect(endlessBoost(n).extra).toBeGreaterThanOrEqual(endlessBoost(n - 1).extra);
    }
  });

  it('endless fights get a higher level and more monsters (never past enemiesMax); 闯关 fights do not change', () => {
    const floor = 12, rng = makeRng(7);
    const early = dungeonBattle({ mode: 'endless', floor, wins: 0 }, rng);
    const late = dungeonBattle({ mode: 'endless', floor, wins: 40 }, rng);
    expect(early.recLevel).toBe(floorLevel(floor));
    expect(late.recLevel).toBe(floorLevel(floor) + endlessBoost(41).levels);
    expect(late.waves[0].length).toBe(E().enemiesMax);
    expect(late.name).toContain(`Lv ${late.recLevel}`);
    for (let w = 0; w < 60; w++) {
      const d = dungeonBattle({ mode: 'endless', floor, wins: w }, rng);
      expect(d.waves[0].length).toBeLessThanOrEqual(E().enemiesMax);
      expect(d.waves[0].length).toBeGreaterThanOrEqual(enemiesRange()[0]);
    }
    expect(dungeonBattle({ mode: 'climb', floor, wins: 2 }, rng).recLevel).toBe(floorLevel(floor));
  });

  it('the battle fights (and pays for) monsters at the boosted level', () => {
    const floor = 8, def = dungeonBattle({ mode: 'endless', floor, wins: 20 }, makeRng(3));
    const b = createBattle(freshSave(), def.id, makeRng(3), [], { def, floor });
    const id = floorRoster(floor).monsters[0];
    const strong = battleMonster(b, id), plain = floorMonster(id, floor);
    expect(strong.level).toBe(def.recLevel);
    expect(strong.level).toBeGreaterThan(plain.level);
    expect(strong.stats.hp!).toBeGreaterThan(plain.stats.hp!);
    expect(strong.exp).toBeGreaterThan(plain.exp);
    expect(strong.gold).toBeGreaterThan(plain.gold);
  });
});
