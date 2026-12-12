/* 找系数（tools/balance/story-sim.ts）：只在 SIM_TUNE=1 时跑。对每本书的小怪 / 首领分别二分搜索一个 k（小怪血量和攻击都 ×k；
   首领攻击 ×max(k, 小怪 k)、血量 ×k；防御不变），让满装满加点、答对率 SIM_ACC 的 9 个体系平均通过率接近目标，结果写到 SIM_OUT（JSON）。
   运行：$env:SIM_TUNE=1; npx vitest run tests/unit/story-balance.tune.test.ts */
import { it, beforeAll } from 'vitest';
import { writeFileSync } from 'node:fs';
import { loadTestContent } from './helpers';
import { scaleGroup, groupRate } from '../../tools/balance/story-sim';
import { G } from '../../src/core/data/content';

beforeAll(loadTestContent);

it.runIf(process.env.SIM_TUNE === '1')('finds the story monster multipliers', () => {
  const acc = Number(process.env.SIM_ACC ?? 0.8), target = { mob: Number(process.env.SIM_MOB ?? 0.85), boss: Number(process.env.SIM_BOSS ?? 0.5) };
  const regions = G().regions.filter(r => r.recLevel[0] >= Number(process.env.SIM_MIN ?? 16)).map(r => r.id);
  const out: Record<string, { mob: number; boss: number; bossAtk: number; mobWin: number; bossWin: number }> = {};
  for (const id of regions) {
    const res = { mob: 1, boss: 1, bossAtk: 1, mobWin: 1, bossWin: 1 };
    for (const boss of [false, true]) {
      const n = boss ? 24 : 6, goal = boss ? target.boss : target.mob;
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
      const k = Math.round(best * 20) / 20;
      scaleGroup(id, boss, { hp: k, atk: atkOf(k), def: 1 });
      if (boss) { res.boss = k; res.bossAtk = atkOf(k); res.bossWin = bestWin; } else { res.mob = k; res.mobWin = bestWin; }
    }
    out[id] = res;
    console.log(id, JSON.stringify(res));
  }
  writeFileSync(process.env.SIM_OUT ?? 'story-tune.json', JSON.stringify(out, null, 2));
}, 7_200_000);
