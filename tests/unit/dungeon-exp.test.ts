/* 地宫经验 (GDD §5.8, 2026-12-13): with dungeon.expFights 1 a same-level hero levels up in about `level` fights of
   average size, and a borrowed boss pays bossExpMul × a plain kill. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { cfg, G } from '../../src/core/data/content';
import { makeRng } from '../../src/core/rng';
import { regionState } from '../../src/core/progress/save';
import { createBattle } from '../../src/core/battle/battle';
import { dungeonExp, dungeonMonster, floorMonster, floorRoster, floorLevel, enemiesRange } from '../../src/core/progress/dungeon';
import { expNeed, fieldExp, expMul, battleRewards, dungeonExpCut } from '../../src/core/progress/adventure';

beforeAll(loadTestContent);

describe('dungeon exp: level-up in about expFights × level fights', () => {
  it('config sets expFights 1 and bossExpMul 2', () => {
    expect(cfg().dungeon.expFights).toBe(1);
    expect(cfg().dungeon.bossExpMul).toBe(2);
  });
  it('level 30: 703080 / (30 × 2.5) = 9374 per kill', () => {
    expect(dungeonExp(30)).toBe(9374);
  });
  it('fights to level = level (±1) at every level 6–100', () => {
    const [lo, hi] = enemiesRange(), avg = (lo + hi) / 2;
    for (let L = 6; L <= 100; L++) {
      const fights = expNeed(L, 0) / (dungeonExp(L) * avg);
      expect(Math.abs(fights - L)).toBeLessThan(1);
    }
  });
  it('a floor monster uses it, and a boss floor boss pays double', () => {
    const f = 20, L = floorLevel(f), roster = floorRoster(f);
    expect(dungeonMonster(roster.monsters[0], f).exp).toBe(dungeonExp(L));
    expect(floorMonster(roster.boss!, f).exp).toBe(Math.round(dungeonExp(L) * 2));
  });
});

describe('field (野外) exp: level-up in about fieldExpFights × level fights', () => {
  it('level 30, 2 monsters: 703080 / (30 × 2) = 11718 per kill', () => {
    expect(cfg().fieldExpFights).toBe(1);
    expect(fieldExp(30, 2)).toBe(11718);
  });
  it('one field fight of any size pays about 1/level of a level-up', () => {
    for (let L = 1; L <= 30; L++) for (const n of [2, 3]) {
      const fights = expNeed(L, 0) / (fieldExp(L, n) * n);
      expect(Math.abs(fights - L)).toBeLessThan(0.05 * L + 0.5);
    }
  });
  it('a won field battle pays the kills by fieldExp, plus the repeat battle reward', () => {
    const region = G().regions.find(r => r.id === 'wizard_oz')!;
    const def = Object.values(region.battles).find(b => b.field && b.waves.flat().length === 2)!;
    const s = freshSave(), rng = makeRng(3);
    s.adventure.level = def.recLevel;
    const rs = regionState(region.id); rs.wins[def.id] = 1; // a repeat: no first-clear reward
    const b = createBattle(s, def.id, rng);
    for (const id of def.waves.flat()) b.kills[id] = (b.kills[id] ?? 0) + 1;
    b.result = 'win';
    const kills = def.waves.flat().reduce((t, id) => t + fieldExp(region.monsters[id].level, 2) * expMul(s.adventure.level - region.monsters[id].level), 0);
    const g = battleRewards(s, b, rng);
    expect(g.exp).toBeCloseTo(kills + (def.reward.exp ?? 0) * expMul(s.adventure.level - def.recLevel), 0);
  });
});

describe('组队地宫 exp cap: at most 3 × an average solo fight', () => {
  const fake = (kills: number, dungeon = true) => ({ dungeon: dungeon ? { floor: 1, level: 6 } : undefined, kills: { a: kills } }) as unknown as Parameters<typeof dungeonExpCut>[0];
  it('solo-sized fights are not cut', () => {
    expect(cfg().dungeon.party?.expCap).toBe(3);
    for (const n of [2, 3, 5, 7]) expect(dungeonExpCut(fake(n))).toBe(1);
  });
  it('10 kills are cut to 7.5 kills worth (×0.75), 9 kills to ×7.5/9', () => {
    expect(dungeonExpCut(fake(10))).toBeCloseTo(0.75);
    expect(dungeonExpCut(fake(9))).toBeCloseTo(7.5 / 9);
  });
  it('a fight outside the 地宫 is never cut', () => {
    expect(dungeonExpCut(fake(10, false))).toBe(1);
  });
});
