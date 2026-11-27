/* GDD §2.2 升级经验 (2026-11-26): from Lv 11 a level-up takes about 6 same-level battles, and 3 more for every
   level after it (Lv 12: 9, Lv 13: 12 … Lv 30: 63). Measured on the real books: the average exp of a repeatable,
   non-boss battle whose recommended level is L, fought at level L (no level-gap cut). */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent } from './helpers';
import { expNeed, fightsToLevel } from '../../src/core/progress/adventure';
import { G } from '../../src/core/data/content';

beforeAll(loadTestContent);

/** average exp of one repeat win of a same-level, non-boss book battle at level L */
function battleExp(L: number) {
  const monsters = new Map(G().regions.flatMap(r => Object.values(r.monsters)).map(m => [m.id, m]));
  const battles = G().regions.flatMap(r => Object.values(r.battles))
    .filter(b => b.recLevel === L && b.repeatable && !b.waves.flat().some(id => monsters.get(id)!.boss));
  const sum = battles.reduce((t, b) => t + (b.reward.exp ?? 0) + b.waves.flat().reduce((u, id) => u + monsters.get(id)!.exp, 0), 0);
  return { n: battles.length, avg: sum / battles.length };
}
const target = (L: number) => 6 + 3 * (L - 11);

describe('battle steps by level band', () => {
  it('adds 3 a level to 100, then 6 to 120, 10 to 150 and 15 after', () => {
    expect(fightsToLevel(11)).toBe(6);
    expect(fightsToLevel(12)).toBe(9);
    expect(fightsToLevel(30)).toBe(63);
    expect(fightsToLevel(100)).toBe(273);
    expect(fightsToLevel(101)).toBe(279);
    expect(fightsToLevel(120)).toBe(393);
    expect(fightsToLevel(121)).toBe(403);
    expect(fightsToLevel(150)).toBe(693);
    expect(fightsToLevel(151)).toBe(708);
    expect(fightsToLevel(180)).toBe(1143);
  });
  it('turns battles into exp with 12.4 × L², ×1.5 per rebirth', () => {
    expect(expNeed(100, 0)).toBe(Math.round(12.4 * 100 * 100 * 273));
    expect(expNeed(150, 3)).toBe(Math.round(12.4 * 150 * 150 * 693 * 1.5 ** 3));
  });
});

describe('battles per level from Lv 11', () => {
  it('each level 11–30 takes its target number of battles, within 25%', () => {
    for (let L = 11; L <= 30; L++) {
      const { n, avg } = battleExp(L);
      expect(n, `battles at Lv ${L}`).toBeGreaterThan(0);
      const fights = expNeed(L, 0) / avg;
      expect(fights / target(L), `Lv ${L}: ${fights.toFixed(1)} battles, target ${target(L)}`).toBeGreaterThan(0.75);
      expect(fights / target(L), `Lv ${L}: ${fights.toFixed(1)} battles, target ${target(L)}`).toBeLessThan(1.25);
    }
  });
  it('averaged over levels 11–30 the battle count matches the rule within 5%', () => {
    let ratio = 0;
    for (let L = 11; L <= 30; L++) ratio += expNeed(L, 0) / battleExp(L).avg / target(L);
    expect(ratio / 20).toBeGreaterThan(0.95);
    expect(ratio / 20).toBeLessThan(1.05);
  });
});
