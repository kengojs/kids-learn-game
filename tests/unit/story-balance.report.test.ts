/* 剧情通过率报告（tools/balance/story-sim.ts）：只在 SIM_REPORT=1 时跑，把表格写到 production/qa/story-balance.md。
   运行：$env:SIM_REPORT=1; npx vitest run tests/unit/story-balance.report.test.ts */
import { it, beforeAll } from 'vitest';
import { writeFileSync, mkdirSync } from 'node:fs';
import { loadTestContent } from './helpers';
import { simulate, SCHOOLS, meanWin, SIM } from '../../tools/balance/story-sim';

beforeAll(loadTestContent);
const pct = (x: number) => `${Math.round(x * 100)}%`;

it.runIf(process.env.SIM_REPORT === '1')('writes the story pass-rate report', () => {
  const min = Number(process.env.SIM_MIN ?? 13), n = Number(process.env.SIM_N ?? 200);
  const lines: string[] = [`# 剧情战斗通过率（${new Date().toISOString().slice(0, 10)}）`, '',
    `满装备满加点、技能 ${SIM.skillLevel} 级、带上一本书的伙伴、回复药 ×${SIM.potions}；每格 ${n} 场。`, ''];
  for (const acc of (process.env.SIM_ACC ?? '1,0.8').split(',').map(Number)) {
    const rows = simulate(min, n, acc);
    lines.push(`## 答对率 ${pct(acc)}`, '', `| 书 | 等级 | 小怪 | 首领 | ${SCHOOLS.join(' | ')} |`, `|---|---|---|---|${SCHOOLS.map(() => '---').join('|')}|`);
    for (const region of [...new Set(rows.map(r => r.region))]) {
      const rr = rows.filter(r => r.region === region);
      lines.push(`| ${region} | ${rr[0].level}–${Math.max(...rr.map(r => r.level))} | ${pct(meanWin(rr, r => !r.boss))} | ${pct(meanWin(rr, r => r.boss))} | ${SCHOOLS.map(s => `${pct(meanWin(rr, r => r.school === s && !r.boss))} / ${pct(meanWin(rr, r => r.school === s && r.boss))}`).join(' | ')} |`);
    }
    lines.push('', '每个体系格子：小怪 / 首领。', '', '<details><summary>每场</summary>', '', '| 战斗 | 等级 | ' + SCHOOLS.join(' | ') + ' |', '|---|---|' + SCHOOLS.map(() => '---').join('|') + '|');
    for (const id of [...new Set(rows.map(r => r.id))]) {
      const rr = rows.filter(r => r.id === id);
      lines.push(`| ${id}${rr[0].boss ? ' 👑' : ''} | ${rr[0].level} | ${SCHOOLS.map(s => pct(rr.find(r => r.school === s)!.win)).join(' | ')} |`);
    }
    lines.push('', '</details>', '');
  }
  mkdirSync('production/qa', { recursive: true });
  writeFileSync(process.env.SIM_OUT ?? 'production/qa/story-balance.md', lines.join('\n'));
}, 3_600_000);
