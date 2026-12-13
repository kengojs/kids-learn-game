/* 剧情怪物难度（GDD §5.9，2026-12-12）：16–30 级剧情怪物按 tools/content/story-balance.json 的系数加强（patch-story-balance.mjs 改表），
   满装备满加点、答对率 70% 时小怪约 95%、首领约 80% 通过（2026-12-13 目标；模拟：tools/balance/story-sim.ts）。 */
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadTestContent } from './helpers';
import { G } from '../../src/core/data/content';
import { groupRate } from '../../tools/balance/story-sim';
import { floorMonster, scaleMonster } from '../../src/core/progress/dungeon';

beforeAll(loadTestContent);
const { factors, base }: { factors: Record<string, { mob: number; boss: number; bossAtk: number }>; base: Record<string, Record<string, number>> } =
  JSON.parse(readFileSync('tools/content/story-balance.json', 'utf8'));

describe('the story monster tables', () => {
  it('every monster of books 6–10 has its original HP and attack × its book factor, defence and speed unchanged', () => {
    for (const [id, f] of Object.entries(factors)) {
      const r = G().regions.find(x => x.id === id)!;
      for (const m of Object.values(r.monsters)) {
        const o = base[`${id}/${m.id}`];
        expect(o, `${id}/${m.id}`).toBeDefined();
        expect(m.stats.hp).toBe(Math.round(o.hp * (m.boss ? f.boss : f.mob)));
        expect(m.stats.atk).toBe(Math.round(o.atk * (m.boss ? f.bossAtk : f.mob)));
        expect([m.stats.def, m.stats.spd]).toEqual([o.def, o.spd]);
      }
    }
  });
  it('the bosses of books 6–10 have no element resistance (user, 2026-12-12); their plain monsters keep theirs', () => {
    for (const id of Object.keys(factors)) {
      const r = G().regions.find(x => x.id === id)!;
      for (const m of Object.values(r.monsters)) expect(m.res).toEqual(m.boss ? {} : base[`${id}/${m.id}#res`]);
    }
  });
  it('a boss hits at least as hard as the plain monsters of its book', () => {
    for (const f of Object.values(factors)) expect(f.bossAtk).toBeGreaterThanOrEqual(f.mob);
  });
  it('the 地宫 borrows a story boss at its old strength (storyMul taken off before the floor scaling)', () => {
    const m = G().regions.find(x => x.id === 'ali_baba')!.monsters.jackal_chief, o = base['ali_baba/jackal_chief'];
    expect(m.storyMul).toEqual({ hp: factors.ali_baba.boss, atk: factors.ali_baba.bossAtk });
    const old = scaleMonster({ ...m, stats: { ...m.stats, hp: o.hp, atk: o.atk }, storyMul: undefined }, 40);
    expect(floorMonster('jackal_chief', 35, 40).stats).toEqual(old.stats);
  });
  it('books before level 16 are left alone', () => {
    for (const r of G().regions.filter(x => x.recLevel[0] < 16)) expect(factors[r.id]).toBeUndefined();
  });
});

describe('pass rates with full gear and points, 70% right answers (targets 95% / 80%, 2026-12-13)', () => {
  it('阿里巴巴: plain fights are nearly always won, the boss most of the time', () => {
    const mob = groupRate('ali_baba', false, 6, 0.7).win, boss = groupRate('ali_baba', true, 10, 0.7).win;
    expect(mob).toBeGreaterThan(0.88); expect(mob).toBeLessThan(0.995);
    expect(boss).toBeGreaterThan(0.65); expect(boss).toBeLessThan(0.92);
  }, 120_000);
});
