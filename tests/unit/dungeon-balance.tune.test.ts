/* 地宫和首领挑战的难度调参（2026-12-15，用户）：「野外怪简单好打，地宫提高难度，boss 更应该提高难度」；只看 9 个体系的平均。
   - 地宫：每层 1 场，本层小怪和一只首领一起上，同级勇者（孩子的装备、答对 80%）约 70% 赢。每个检查层单独找系数 k
     （这一层所有怪的血量、攻击 × k），中间的层按直线插值（config dungeon.hardness）。
   - 首领挑战：第 3–10 本书的首领，勇者等级 = 首领战推荐等级 + 档位加级；普通 / 困难 / 噩梦 / 地狱约 65% / 45% / 25% / 10%。
     每档调血量 × h、攻击 × √h。
   只在 SIM_TUNE=1 时跑（很慢），结果写到 SIM_OUT（JSON），由 tools/content/patch-1215-dungeon-boss.mjs 写进表格。 */
import { it, beforeAll } from 'vitest';
import { loadTestContent } from './helpers';
import { G, cfg } from '../../src/core/data/content';
import { simHero, policy, SCHOOLS } from '../../tools/balance/story-sim';
import { createBattle, beginRound, runRound } from '../../src/core/battle/battle';
import { dungeonBattle, floorLevel } from '../../src/core/progress/dungeon';
import { challengeBosses, challengeBattle, tierOf } from '../../src/core/battle/challenge';
import { makeRng } from '../../src/core/rng';
import type { BattleDef } from '../../src/core/data/types';
import { writeFileSync } from 'node:fs';

beforeAll(loadTestContent);
const on = process.env.SIM_TUNE === '1' || process.env.SIM_REPORT === '1';
const orderAt = (lv: number) => [...G().regions].sort((a, b) => a.order - b.order).filter(r => r.recLevel[0] <= lv).at(-1)!.order;

/** the share of fights a same-level child wins, averaged over the 9 schools */
export function winRate(level: number, def: () => BattleDef, floor: number | null, n: number, acc: number) {
  let w = 0, t = 0;
  for (const sc of SCHOOLS) for (let i = 0; i < n; i++) {
    const s = simHero(level, sc, orderAt(level)), rng = makeRng(i * 977 + level * 31 + sc.length), kid = makeRng(i * 13 + 5), d = def();
    const b = floor != null ? createBattle(s, d.id, rng, [], { def: d, floor }) : createBattle(s, d.id, rng, [], undefined, undefined, d);
    while (!b.result && b.round < 40) { beginRound(b, rng); if (b.result) break; runRound(b, policy(b), { me: kid.chance(acc) }, rng); }
    if (b.result === 'win') w++;
    t++;
  }
  return w / t;
}
/** the k (log scale between lo and hi) whose rate is closest to target; rate falls as k grows */
function search(rate: (k: number) => number, target: number, lo = 0.1, hi = 10, steps = 8) {
  let best = 1, bestWin = rate(1);
  for (let i = 0; i < steps; i++) {
    const k = Math.sqrt(lo * hi), r = rate(k);
    if (Math.abs(r - target) < Math.abs(bestWin - target)) { best = k; bestWin = r; }
    if (r > target) lo = k; else hi = k;
  }
  return { k: Math.round(best * 100) / 100, win: bestWin };
}

it.runIf(on)('tunes the 地宫 and the 首领挑战', () => {
  const acc = Number(process.env.SIM_ACC ?? 0.8), n = Number(process.env.SIM_N ?? 5), out: Record<string, unknown> = {};
  const dc = cfg().dungeon, FLOORS = (process.env.SIM_FLOORS ?? '1,5,10,15,20,25,30,40,50,60').split(',').map(Number);
  const floorRate = (f: number) => winRate(floorLevel(f), () => dungeonBattle({ mode: 'climb', floor: f, wins: 0 }, makeRng(f)), f, n, acc);
  if (process.env.SIM_TUNE === '1') {
    const pts: [number, number][] = [];
    for (const f of FLOORS) {
      const r = search(k => { dc.hardness = [[f, k]]; return floorRate(f); }, Number(process.env.SIM_DUNGEON ?? 0.7), 0.05, 20);
      pts.push([f, r.k]);
    }
    dc.hardness = pts;
    out.hardness = pts;
  }
  out.floors = Object.fromEntries(FLOORS.map(f => [f, floorRate(f)]));

  const tiers = cfg().bossChallenge.tiers, bosses = challengeBosses().filter(c => c.battle.recLevel >= 7);
  const TARGET = (process.env.SIM_TIERS ?? '0.65,0.45,0.25,0.1').split(',').map(Number);
  const tierRate = (t: number) => bosses.reduce((s, c) => s + winRate(c.battle.recLevel + tierOf(t).levelAdd, () => challengeBattle(c.battle.id, { tier: t, size: 1 }), null, Math.max(3, n - 2), acc), 0) / bosses.length;
  out.tiers = tiers.map((t0, t) => {
    const hp0 = t0.hp, atk0 = t0.atk;
    if (process.env.SIM_TUNE === '1' && process.env.SIM_TIERS_TUNE !== '0') {
      const r = search(h => { t0.hp = hp0 * h; t0.atk = atk0 * Math.sqrt(h); return tierRate(t); }, TARGET[t]);
      t0.hp = Math.round(hp0 * r.k * 100) / 100; t0.atk = Math.round(atk0 * Math.sqrt(r.k) * 100) / 100;
    }
    return { id: t0.id, hp: t0.hp, atk: t0.atk, win: tierRate(t) };
  });
  writeFileSync(process.env.SIM_OUT ?? 'dungeon-balance.json', JSON.stringify(out, null, 1));
}, 24 * 3_600_000);
