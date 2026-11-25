/* 组队地宫 line-up (party-dungeon-spec §1 / §5): partyDungeonBattle monster counts and boss floors. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent } from './helpers';
import { cfg } from '../../src/core/data/content';
import { makeRng } from '../../src/core/rng';
import {
  partyDungeonBattle, floorLevel, floorRoster, bossFloor, enemiesRange,
} from '../../src/core/progress/dungeon';

beforeAll(loadTestContent);

describe('partyDungeonBattle', () => {
  it('has dungeon.party tunables (mulMin 2, enemiesMax 10)', () => {
    const p = cfg().dungeon.party!;
    expect(p.mulMin).toBe(2);
    expect(p.enemiesMax).toBe(10);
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
        const def = partyDungeonBattle(1, size, makeRng(seed * 17 + size));
        const n = def.waves[0].length;
        expect(n).toBeGreaterThanOrEqual(minN);
        expect(n).toBeLessThanOrEqual(maxN);
        expect(n).toBeLessThanOrEqual(p.enemiesMax);
        seen.add(n);
      }
      if (minN < maxN) expect(seen.size).toBeGreaterThan(1);
    }
  });

  it('puts a boss first on boss floors; otherwise only the floor roster; level = floorLevel', () => {
    for (const floor of [1, 10, 15, 20, 50]) {
      const def = partyDungeonBattle(floor, 3, makeRng(floor * 9));
      expect(def.recLevel).toBe(floorLevel(floor));
      expect(def.name).toContain(`第 ${floor} 层`);
      const roster = floorRoster(floor);
      const wave = def.waves[0];
      if (bossFloor(floor)) {
        expect(wave[0]).toBe(roster.boss);
        wave.slice(1).forEach(id => expect(roster.monsters).toContain(id));
      } else {
        wave.forEach(id => expect(roster.monsters).toContain(id));
      }
    }
  });

  it('may repeat the same monster kind (cycles the floor roster)', () => {
    // 5 players → 10 monsters from 3 kinds ⇒ must repeat
    const def = partyDungeonBattle(1, 5, makeRng(1));
    expect(def.waves[0].length).toBe(10);
    expect(new Set(def.waves[0]).size).toBeLessThanOrEqual(3);
  });
});
