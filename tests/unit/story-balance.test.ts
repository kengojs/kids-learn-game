/* 剧情怪物难度（GDD §5.9，2026-12-12）：16–30 级剧情怪物按 tools/content/story-balance.json 的系数加强（patch-story-balance.mjs 改表），
   2026-12-15（用户，试玩后）：勇者按孩子真实的蓝紫装、技能 2 级、答对 80%（SIM.gear）。第 6–10 本书小怪约 92%、首领约 70%，
   最弱的体系也有约 40%；第 3–5 本书只加强首领（约 85%），并保留它们的抗性（keepRes）。模拟：tools/balance/story-sim.ts。 */
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadTestContent } from './helpers';
import { G } from '../../src/core/data/content';
import { groupRate } from '../../tools/balance/story-sim';
import { floorMonster, scaleMonster, floorHardness } from '../../src/core/progress/dungeon';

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
  it('the bosses of books 6–10 have no element resistance (user, 2026-12-12); books 3–5 and every plain monster keep theirs', () => {
    for (const [id, f] of Object.entries(factors)) {
      const r = G().regions.find(x => x.id === id)!;
      for (const m of Object.values(r.monsters)) expect(m.res).toEqual(m.boss && !(f as { keepRes?: boolean }).keepRes ? {} : base[`${id}/${m.id}#res`]);
    }
  });
  it('a boss hits at least as hard as the plain monsters of its book', () => {
    for (const f of Object.values(factors)) expect(f.bossAtk).toBeGreaterThanOrEqual(f.mob);
  });
  it('the 地宫 borrows a story boss at its old strength (storyMul taken off before the floor scaling)', () => {
    const m = G().regions.find(x => x.id === 'ali_baba')!.monsters.jackal_chief, o = base['ali_baba/jackal_chief'];
    expect(m.storyMul).toEqual({ hp: factors.ali_baba.boss, atk: factors.ali_baba.bossAtk });
    const old = scaleMonster({ ...m, stats: { ...m.stats, hp: o.hp, atk: o.atk }, storyMul: undefined }, 40);
    // then the floor's own hardness (2026-12-15, config dungeon.hardness) on HP and attack
    const k = floorHardness(35), got = floorMonster('jackal_chief', 35, 40).stats;
    expect(got.hp).toBe(Math.max(1, Math.round(old.stats.hp * k)));
    expect(got.atk).toBe(Math.max(1, Math.round(old.stats.atk * k)));
    expect(got.def).toBe(old.stats.def);
  });
  it('books 1–2 are left alone; books 3–5 only have a harder boss (2026-12-15)', () => {
    for (const r of G().regions.filter(x => x.recLevel[0] < 7)) expect(factors[r.id]).toBeUndefined();
    for (const r of G().regions.filter(x => x.recLevel[0] >= 7 && x.recLevel[0] < 16)) {
      expect(factors[r.id].mob).toBe(1);
      expect(factors[r.id].boss).toBeGreaterThan(1);
    }
  });
});

describe('pass rates with a child\'s blue / purple gear, 80% right answers (targets 90% / 75%, 2026-12-15)', () => {
  it('阿里巴巴: plain fights are nearly always won, the boss most of the time', () => {
    const mob = groupRate('ali_baba', false, 6, 0.8).win, boss = groupRate('ali_baba', true, 10, 0.8).win;
    expect(mob).toBeGreaterThan(0.85); expect(mob).toBeLessThan(0.99);
    expect(boss).toBeGreaterThan(0.6); expect(boss).toBeLessThan(0.95);
  }, 120_000);
  it('the 杰克 boss (book 3) is no longer a sure win but most children beat it', () => {
    const boss = groupRate('jack_beanstalk', true, 10, 0.8).win;
    expect(boss).toBeGreaterThan(0.6); expect(boss).toBeLessThan(0.92);
  }, 120_000);
});
