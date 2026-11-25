/* 组队地宫 line-up (party-dungeon-spec §1 / §5): partyDungeonBattle counts, three fights, partyBoss. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent } from './helpers';
import { cfg } from '../../src/core/data/content';
import { makeRng } from '../../src/core/rng';
import {
  partyDungeonBattle, partyBoss, floorLevel, floorRoster, enemiesRange,
} from '../../src/core/progress/dungeon';

beforeAll(loadTestContent);

describe('partyDungeonBattle', () => {
  it('has dungeon.party tunables (mulMin 2, enemiesMax 10, fights 3, nextSec 8)', () => {
    const p = cfg().dungeon.party!;
    expect(p.mulMin).toBe(2);
    expect(p.enemiesMax).toBe(10);
    expect(p.fights).toBe(3);
    expect(p.nextSec).toBe(8);
  });

  it('scales monster count by party size: 2→4–6, 3→6–9, 4→8–10, 5→10, never above 10', () => {
    const [lo, hi] = enemiesRange();
    const p = cfg().dungeon.party!;
    const expectRange = (size: number): [number, number] => {
      const a = Math.min(p.enemiesMax, lo * Math.max(p.mulMin, size));
      const b = Math.min(p.enemiesMax, hi * Math.max(p.mulMin, size));
      return [a, b];
    };
    for (const size of [2, 3, 4, 5] as const) {
      const [minN, maxN] = expectRange(size);
      const seen = new Set<number>();
      for (let seed = 0; seed < 40; seed++) {
        const def = partyDungeonBattle(1, size, 1, makeRng(seed * 17 + size));
        const n = def.waves[0].length;
        expect(n).toBeGreaterThanOrEqual(minN);
        expect(n).toBeLessThanOrEqual(maxN);
        expect(n).toBeLessThanOrEqual(p.enemiesMax);
        seen.add(n);
      }
      if (minN < maxN) expect(seen.size).toBeGreaterThan(1);
    }
  });

  it('fights 1–2 have no boss; fight 3 (every floor) puts partyBoss first; level = floorLevel', () => {
    const fights = cfg().dungeon.party!.fights;
    for (const floor of [1, 7, 10, 15, 20, 50]) {
      const boss = partyBoss(floor);
      expect(boss).toBeTruthy();
      for (const fight of [1, 2] as const) {
        const def = partyDungeonBattle(floor, 3, fight, makeRng(floor * 9 + fight));
        expect(def.recLevel).toBe(floorLevel(floor));
        expect(def.name).toContain(`第 ${floor} 层`);
        expect(def.name).toContain(`第 ${fight}/${fights} 战`);
        expect(def.name).not.toMatch(/Boss/);
        const roster = floorRoster(floor);
        def.waves[0].forEach(id => expect(roster.monsters).toContain(id));
      }
      const bossDef = partyDungeonBattle(floor, 3, fights, makeRng(floor * 9 + fights));
      expect(bossDef.recLevel).toBe(floorLevel(floor));
      expect(bossDef.name).toContain('Boss');
      expect(bossDef.waves[0][0]).toBe(boss);
      const roster = floorRoster(floor);
      bossDef.waves[0].slice(1).forEach(id => expect(roster.monsters).toContain(id));
    }
  });

  it('partyBoss is stable for the same floor; matches floorRoster.boss on boss floors', () => {
    for (const floor of [1, 5, 10, 20, 33, 50]) {
      expect(partyBoss(floor)).toBe(partyBoss(floor));
      const roster = floorRoster(floor);
      if (roster.boss) expect(partyBoss(floor)).toBe(roster.boss);
    }
  });

  it('may repeat the same monster kind (cycles the floor roster)', () => {
    // 5 players → 10 monsters from 3 kinds ⇒ must repeat
    const def = partyDungeonBattle(1, 5, 1, makeRng(1));
    expect(def.waves[0].length).toBe(10);
    expect(new Set(def.waves[0]).size).toBeLessThanOrEqual(3);
  });
});
