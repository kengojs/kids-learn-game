// Hero class skills by range (2026-12-12, user: "物理攻击技能最多打两个，物理攻击专注少目标但高伤害，魔法专注大范围",
// GDD §5 技能分级):
//  - 战士 (sword / blade / hammer / bow, physical): never more than two enemies, hits hard —
//    tier 1 single, tier 2 two (the chosen enemy and one other at random), tier 3 single high, tier 4 two high;
//  - 魔法师 (fire / water / wind / earth / thunder): goes wide — tiers 2 and 4 hit every enemy; tier 1 single small and
//    tier 3 single high stay (user, same day: 魔法师 3 技能还是高伤害单体).
// Rewrites target, power and desc of the w_* / m_* rows (MP, effects, unlock and fx stay). Safe to run twice.
// usage: node tools/content/patch-hero-skill-range.mjs
import ExcelJS from 'exceljs';

const FILE = 'assets/content-src/common.xlsx';
const TIER = {
  warrior: [['single', 1.6, '单体伤害'], ['two', 1.45, '打两个敌人'], ['single', 2.7, '单体高伤害'], ['two', 2.3, '两个敌人高伤害']],
  mage: [['single', 1.5, '单体小伤害'], ['all', 1.0, '全体小伤害'], ['single', 2.75, '单体高伤害'], ['all', 1.85, '全体高伤害']],
};
const SCHOOL = { sword: '剑术', blade: '刀术', hammer: '锤术', bow: '弓术', fire: '火焰', water: '潮汐', wind: '疾风', earth: '大地', thunder: '雷电' };

const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(FILE);
const ws = wb.getWorksheet('skills');
const h = []; ws.getRow(1).eachCell((c, i) => { h[i] = String(c.value).trim(); });
const col = name => { const i = h.findIndex(x => x === name); if (i < 1) throw new Error(`skills: no column ${name}`); return i; };
const [idC, targetC, powerC, descC] = ['id', 'target', 'power', 'desc'].map(col);
let n = 0;
ws.eachRow((r, row) => {
  const m = row > 1 && /^([wm])_([a-z]+)([1-4])$/.exec(String(r.getCell(idC).value ?? ''));
  if (!m || !SCHOOL[m[2]]) return;
  const [target, power, kind] = TIER[m[1] === 'w' ? 'warrior' : 'mage'][Number(m[3]) - 1];
  const old = String(r.getCell(descC).value ?? ''), trait = old.includes('。') ? old.slice(old.indexOf('。') + 1) : '';
  r.getCell(targetC).value = target; r.getCell(powerC).value = power;
  r.getCell(descC).value = `${SCHOOL[m[2]]} ${m[3]} 级：${kind}${target === 'two' ? '（选中的和随机另一个）' : ''}。${trait}`;
  n++;
});
await wb.xlsx.writeFile(FILE);
console.log(`hero skill range: ${n} skills updated`);
