/* 2026-12-12：怪物也按自己的等级随机加点。每级 cfg.pointsPerLevel（4）点，随机分到 体力 / 攻击 / 防御 / 速度，
   每点收益 = 玩家的每点 × cfg.monsterPointScale（0.55）。
   用户要求「同一只怪每次战斗的加点不固定」：战斗里传 rng，每场重新随机（有时候攻高、有时候血厚）；
   界面预估不传 rng，用 id + 等级做种子给一个固定参考样本。 */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent } from './helpers';
import { cfg, findMonster } from '../../src/core/data/content';
import { monsterStats, monsterAlloc } from '../../src/core/stats/stats';
import { makeRng } from '../../src/core/rng';

beforeAll(loadTestContent);

describe('monsters grow by their own levels with random points', () => {
  it('a level-1 monster is exactly its table row', () => {
    const m = findMonster('angry_bunny');
    expect(monsterStats(m)).toMatchObject({ hp: m.stats.hp, atk: m.stats.atk, def: m.stats.def, spd: m.stats.spd });
  });
  it('every fight rolls its own points: the same monster is attack-heavy one fight and HP-heavy another', () => {
    const m = { ...findMonster('angry_bunny'), level: 30 };
    const a = monsterStats(m, makeRng(1)), b = monsterStats(m, makeRng(2));
    expect(a).not.toEqual(b);
    // its attack and its HP do not always move together
    const da = a.atk / m.stats.atk, db = b.atk / m.stats.atk;
    const ha = a.hp / m.stats.hp, hb = b.hp / m.stats.hp;
    expect(da).not.toBe(db); expect(ha).not.toBe(hb);
    // with the same seed it is repeatable (tests and replays)
    expect(monsterStats(m, makeRng(1))).toEqual(a);
  });
  it('the UI sample without rng is a fixed reference (id + level)', () => {
    const m = { ...findMonster('angry_bunny'), level: 30 };
    expect(monsterStats(m)).toEqual(monsterStats(m));
    expect(monsterStats(m).hp).toBeGreaterThan(m.stats.hp);
    expect(monsterStats(m).atk).toBeGreaterThan(m.stats.atk);
    expect(monsterStats(m).def).toBeGreaterThan(m.stats.def);
    expect(monsterStats(m).spd).toBeGreaterThan(m.stats.spd);
  });
  it('each point is worth the full pet amount, with no discount', () => {
    const m = { ...findMonster('angry_bunny'), level: 30 };
    const alloc = monsterAlloc(m, makeRng(9));
    const s = monsterStats(m, makeRng(9));
    const points = (m.level - 1) * cfg().pointsPerLevel;
    // 玩家每点：体力 12 / 攻击 2 / 防御 1.5 / 速度 0.5（2026-12-12：不打折）
    expect(s.hp - m.stats.hp).toBe(Math.round(points * alloc.hp * 12));
    expect(s.atk - m.stats.atk).toBe(Math.round(points * alloc.atk * 2));
    expect(s.def - m.stats.def).toBe(Math.round(points * alloc.def * 1.5));
    expect(s.spd - m.stats.spd).toBe(Math.round(points * alloc.spd * 0.5));
  });
  it('the split really ranges from near 0% to near 100%', () => {
    const m = { ...findMonster('angry_bunny'), level: 30 };
    let min = 1, max = 0;
    for (let seed = 1; seed <= 1000; seed++) {
      for (const v of Object.values(monsterAlloc(m, makeRng(seed)))) { min = Math.min(min, v); max = Math.max(max, v); }
    }
    expect(min).toBeLessThan(0.02);
    expect(max).toBeGreaterThan(0.75);
  });
  it('different monsters / levels spend their points differently', () => {
    const bunny = { ...findMonster('angry_bunny'), level: 30 };
    const wolf = { ...findMonster('little_wolf'), level: 30 };
    const shares = [monsterAlloc(bunny), monsterAlloc(wolf)];
    for (const s of shares) expect(s.hp + s.atk + s.def + s.spd).toBeCloseTo(1, 6);
    expect(shares[0]).not.toEqual(shares[1]);
    expect(new Set(Object.values(shares[0]).map(v => Math.round(v * 100))).size).toBeGreaterThan(1);
  });
  it('more levels mean more points, even when a stat happens to get little', () => {
    const base = findMonster('angry_bunny');
    const ten = monsterStats({ ...base, level: 10 }), thirty = monsterStats({ ...base, level: 30 });
    // a stat may be near 0% in one sample, so compare the total equivalent points, not each stat
    const gain = (s: Record<string, number>) =>
      (s.hp - base.stats.hp) / 12 + (s.atk - base.stats.atk) / 2 + (s.def - base.stats.def) / 1.5 + (s.spd - base.stats.spd) / 0.5;
    expect(gain(ten)).toBeGreaterThan(0);
    expect(gain(thirty)).toBeGreaterThan(gain(ten));
    expect(cfg().monsterPointScale).toBe(1);
  });
});
