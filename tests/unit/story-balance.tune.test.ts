/* 找系数（tools/balance/story-sim.ts）：只在 SIM_TUNE=1 时跑。对每本书的小怪 / 首领分别二分搜索一个 k（小怪血量和攻击都 ×k；
   首领攻击 ×max(k, 小怪 k)、血量 ×k；防御不变），让满装满加点、答对率 SIM_ACC 的 9 个体系平均通过率接近目标，结果写到 SIM_OUT（JSON）。
   2026-12-15（用户，试玩后）：勇者按孩子真实的装备（蓝紫装，SIM.gear）、技能 2 级、答对 80%；第 6–10 本书小怪约 92%、首领约 70%；第 3–5 本书只调首领，约 85%。
   2026-12-15 第二次（用户）：只看 9 个体系的平均，不为单一体系压难度（SIM_FLOOR 默认 0）；小怪 90%，首领 75%（第 3–5 本书也 75%）。
   运行：$env:SIM_TUNE=1; npx vitest run tests/unit/story-balance.tune.test.ts */
import { it, beforeAll } from 'vitest';
import { writeFileSync } from 'node:fs';
import { loadTestContent } from './helpers';
import { scaleGroup, groupRate } from '../../tools/balance/story-sim';
import { G } from '../../src/core/data/content';

beforeAll(loadTestContent);

it.runIf(process.env.SIM_TUNE === '1')('finds the story monster multipliers', () => {
  const acc = Number(process.env.SIM_ACC ?? 0.8), target = { mob: Number(process.env.SIM_MOB ?? 0.9), boss: Number(process.env.SIM_BOSS ?? 0.75), earlyBoss: Number(process.env.SIM_EARLY_BOSS ?? 0.75) };
  const lateFrom = 16;
  const regions = G().regions.filter(r => r.recLevel[0] >= Number(process.env.SIM_MIN ?? 7)).map(r => r.id);
  const out: Record<string, { mob: number; boss: number; bossAtk: number; mobWin: number; bossWin: number; keepRes?: boolean }> = {};
  for (const id of regions) {
    const early = G().regions.find(r => r.id === id)!.recLevel[0] < lateFrom;
    const res: { mob: number; boss: number; bossAtk: number; mobWin: number; bossWin: number; keepRes?: boolean } = { mob: 1, boss: 1, bossAtk: 1, mobWin: 1, bossWin: 1 };
    if (early) res.keepRes = true; // books 3–5: only the boss changes, and it keeps its element resistance
    for (const boss of early ? [true] : [false, true]) {
      const n = boss ? 24 : 6, goal = boss ? (early ? target.earlyBoss : target.boss) : target.mob;
      // a boss hits at least as hard as its book's plain monsters: its attack takes their k, and only its HP is searched
      const atkOf = (k: number) => (boss ? Math.max(k, res.mob) : k);
      let lo = 0.5, hi = 12, best = 1, bestWin = 1;
      for (let step = 0; step < 9; step++) {
        const k = (lo + hi) / 2;
        scaleGroup(id, boss, { hp: k, atk: atkOf(k), def: 1 });
        const w = groupRate(id, boss, n, acc).win;
        if (Math.abs(w - goal) < Math.abs(bestWin - goal)) { best = k; bestWin = w; }
        if (w > goal) lo = k; else hi = k;
      }
      // a boss also has a floor (item 5 of the 2026-12-15 playtest: lower the HP of the bosses some schools cannot beat):
      // while the weakest school wins less than SIM_FLOOR, its HP (and attack) come down in 5 % steps
      if (boss) {
        const floor = Number(process.env.SIM_FLOOR ?? 0); // 2026-12-15 user: balance the average only, never for one school
        for (let guard = 0; guard < 40 && best > 0.3; guard++) {
          scaleGroup(id, boss, { hp: best, atk: atkOf(best), def: 1 });
          const g = groupRate(id, boss, n, acc);
          if (Math.min(...Object.values(g.per)) >= floor) { bestWin = g.win; break; }
          best *= 0.95;
        }
      }
      const k = Math.round(best * 20) / 20;
      scaleGroup(id, boss, { hp: k, atk: atkOf(k), def: 1 });
      if (boss) { res.boss = k; res.bossAtk = atkOf(k); res.bossWin = bestWin; } else { res.mob = k; res.mobWin = bestWin; }
    }
    out[id] = res;
    console.log(id, JSON.stringify(res));
  }
  writeFileSync(process.env.SIM_OUT ?? 'story-tune.json', JSON.stringify(out, null, 2));
}, 7_200_000);
