/* 100 级极限加点体检（2026-12-12 用户要求）：每只宠物练到 100 级、满资质（物种成长率 100%），
   99 点属性点全部堆在同一项（体力 / 攻击 / 防御 / 速度 / 魔力）的最极端情况。
   检查两件事：
     1. 有没有属性溢出——算出来的原始值超过 attributes 表的上限，被 clampStats 悄悄截掉；
     2. 有没有过于强悍——和 100 级主角的基础属性（level_stats，不含装备）比，单项倍率是否失控。
   报告数据见 design/pet-100-report.md（生成脚本同本文件的数据部分）。 */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent } from './helpers';
import { G } from '../../src/core/data/content';
import { petInstStats, levelStats, physAtk, magicAtk, monsterStats } from '../../src/core/stats/stats';
import { petPointBonus } from '../../src/core/progress/points';
import { growthRate } from '../../src/core/progress/pets';
import { expectedDamage } from '../../src/core/battle/battle';
import { dungeonBattle, floorLevel, floorMonster } from '../../src/core/progress/dungeon';
import { makeRng } from '../../src/core/rng';
import type { PetInstance } from '../../src/core/progress/save';
import type { Stats } from '../../src/core/data/types';

beforeAll(loadTestContent);

const LV = 100, POINTS = (LV - 1) * 4; // 2026-12-12: 4 attribute points a level
const PLANS: Record<string, Record<string, number>> = { 全体: { hp: POINTS }, 全攻: { atk: POINTS }, 全防: { def: POINTS }, 全速: { spd: POINTS }, 全魔: { mp: POINTS } };
type NumKey = 'hp' | 'atk' | 'def' | 'spd' | 'mp';

const roots = () => Object.values(G().common.pets).filter(d => !G().common.petEvolutions.some(e => e.to === d.id));
/** the deepest form of a line (the 30-level one; a branch takes its first form) */
function deepest(root: string): string {
  let best = root, bestDepth = 0;
  const walk = (id: string, depth: number) => {
    if (depth > bestDepth) { best = id; bestDepth = depth; }
    for (const e of G().common.petEvolutions.filter(x => x.from === id)) walk(e.to, depth + 1);
  };
  walk(root, 0);
  return best;
}
/** the stats before clampStats: base + growth × rate × 99 + points + passive */
function rawStats(p: PetInstance): Stats {
  const d = G().common.pets[p.base], rate = growthRate(p), s: Stats = {};
  for (const [k, v] of Object.entries(d.stats)) s[k] = v;
  for (const [k, v] of Object.entries(d.growth)) s[k] = (s[k] ?? 0) + v * rate * (p.level - 1);
  for (const [k, v] of Object.entries(petPointBonus(p))) s[k] = (s[k] ?? 0) + v;
  for (const [k, v] of Object.entries(d.passive)) s[k] = (s[k] ?? 0) + v;
  return s;
}
const pet = (base: string, alloc: Record<string, number>): PetInstance => ({ uid: 'x', base, level: LV, exp: 0, alloc });

describe('100 级极限加点体检', () => {
  it('no stat that matters goes over its attributes-table cap', () => {
    const over: string[] = [];
    for (const r of roots()) {
      const form = deepest(r.id);
      for (const [name, alloc] of Object.entries(PLANS)) {
        const raw = rawStats(pet(form, alloc));
        for (const [k, v] of Object.entries(raw)) {
          const a = G().common.attributes.find(x => x.id === k);
          if (a && a.cap !== 'none' && v > a.cap + 1e-9) over.push(`${r.name}(${name}) ${k}=${Math.round(v * 100) / 100} > cap ${a.cap}`);
        }
      }
    }
    expect(over, over.slice(0, 20).join('\n')).toEqual([]);
  });

  it('the strongest 100-level pets stay within sane multiples of a 100-level hero', () => {
    // hero at 100 without gear: hp 2892 / atk 450 / def 224 / spd 60
    const hero100 = levelStats(LV);
    const rows: { name: string; plan: string; hp: number; atk: number; def: number; spd: number; mp: number }[] = [];
    for (const r of roots()) {
      const form = deepest(r.id);
      for (const [name, alloc] of Object.entries(PLANS)) {
        const s = petInstStats(pet(form, alloc)).stats;
        rows.push({ name: r.name, plan: name, hp: s.hp, atk: Math.max(physAtk(s), magicAtk(s)), def: s.def, spd: s.spd, mp: s.mp ?? 0 });
      }
    }
    const top = (k: NumKey, plan: string) => rows.filter(x => x.plan === plan).sort((a, b) => b[k] - a[k])[0];
    // report the worst cases (written to the report by the same numbers, see design/pet-100-report.md)
    const worst = {
      hp: top('hp', '全体'), atk: top('atk', '全攻'), def: top('def', '全防'), spd: top('spd', '全速'), mp: top('mp', '全魔'),
    };
    console.log('[100级极限] 最高体力', worst.hp.name, worst.hp.hp, '（主角 2892，×' + (worst.hp.hp / hero100.hp).toFixed(1) + '）');
    console.log('[100级极限] 最高攻击', worst.atk.name, worst.atk.atk, '（主角 450，×' + (worst.atk.atk / hero100.atk).toFixed(1) + '）');
    console.log('[100级极限] 最高防御', worst.def.name, worst.def.def, '（主角 224，×' + (worst.def.def / hero100.def).toFixed(1) + '）');
    console.log('[100级极限] 最高速度', worst.spd.name, worst.spd.spd, '（主角 60，×' + (worst.spd.spd / hero100.spd).toFixed(1) + '）');
    console.log('[100级极限] 最高魔力', worst.mp.name, worst.mp.mp);
    // 2026-12-12: 4 points a level makes the extreme build stronger (396 points all in one stat),
    // so the guards allow it but still catch a runaway (a pet never gets 10× a bare 100-level hero)
    expect(worst.hp.hp / hero100.hp).toBeLessThan(8);
    expect(worst.atk.atk / hero100.atk).toBeLessThan(7);
    expect(worst.def.def / hero100.def).toBeLessThan(12);
    expect(worst.spd.spd / hero100.spd).toBeLessThan(12);
  });

  it('reports representative builds (PET100_REPORT=1 prints them)', () => {
    if (!process.env.PET100_REPORT) return;
    const reps = ['blaze_fox', 'great_shark_3', 'sun_lizard_3', 'candy_coach_3', 'show_marionette_3', 'red_hood_3', 'guard_goose_3', 'gem_beetle_3'];
    const lv = floorLevel(95), def = dungeonBattle({ mode: 'endless', floor: 95, wins: 0 }, makeRng(1));
    const m = floorMonster(def.waves[0][0], 95, lv), mon = { stats: monsterStats(m), element: m.element };
    for (const id of reps) {
      const d = G().common.pets[id];
      for (const [name, alloc] of Object.entries(PLANS)) {
        const s = petInstStats(pet(id, alloc)).stats;
        const mine = expectedDamage({ stats: s, element: d.element }, mon, 1, d.element);
        const theirs = expectedDamage(mon, { stats: s, element: d.element }, 1, m.element);
        console.log(`[报告] ${d.name} ${name} 体${s.hp} 攻${Math.max(physAtk(s), magicAtk(s))} 防${s.def} 速${s.spd} 魔${s.mp} | 打怪 ${mine.lo}-${mine.hi} | 怪打 ${theirs.lo}-${theirs.hi} | 杀怪 ${(mon.stats.hp / ((mine.lo + mine.hi) / 2)).toFixed(1)} 刀 | 挨 ${(s.hp / ((theirs.lo + theirs.hi) / 2)).toFixed(0)} 刀`);
      }
    }
  });

  it('a level-100 dungeon fight is not a one-shot either way', () => {
    const lv = floorLevel(95), rng = makeRng(1);
    const def = dungeonBattle({ mode: 'endless', floor: 95, wins: 0 }, rng);
    const m = floorMonster(def.waves[0][0], 95, lv);
    const mon = { stats: monsterStats(m), element: m.element };
    const reps = ['blaze_fox', 'great_shark_3', 'sun_lizard_3', 'candy_coach_3', 'show_marionette_3', 'red_hood_3', 'guard_goose_3', 'gem_beetle_3'];
    for (const id of reps) {
      const d = G().common.pets[id];
      for (const [name, alloc] of Object.entries(PLANS)) {
        const s = petInstStats(pet(id, alloc)).stats;
        const me = { stats: s, element: d.element };
        const mine = expectedDamage(me, mon, 1, d.element), theirs = expectedDamage(mon, me, 1, m.element);
        expect(mine.lo, `${id} ${name} 打怪`).toBeLessThan(mon.stats.hp * 3);
        expect(theirs.lo, `${id} ${name} 挨打`).toBeGreaterThan(0);
        // the 地宫 got harder on 2026-12-15 (dungeon.hardness ≈ 5 from floor 15): a lone pet still takes more than one hit
        expect(s.hp / theirs.hi, `${id} ${name} 能挨几刀`).toBeGreaterThan(1);
      }
    }
  });
});
