// Idempotent source patch, GDD §5.5 (2026-12-12): the school skills are learnt from level 10 on without a class
// change event, and a tier-1 school skill (战士 1.6 / 魔法师 1.5) hit less than the 通用 圣光 (1.9) or 火球 (1.6) at the
// same skill level. Every school tier goes up by about ×1.38 (the warrior : mage ratios of the 2026-12-04 balance pass
// are kept), so tier 1 out-hits every 通用 skill and each tier clearly beats the one before:
//   战士 1.6 / 1.45 / 2.7 / 2.3 → 2.2 / 2.0 / 3.7 / 3.2   魔法师 1.5 / 1.0 / 2.75 / 1.85 → 2.1 / 1.4 / 3.8 / 2.55
// Same day, the skill level cap (user: 未转生前可以强化到 10 级，转生一次可以多强化 10 级): config skillLevelCap 10,
// skillLevelCapPerRebirth 10. And the school slots (user: 10 级选一个系，15 级多选一个，25 级再多选一个；遗忘切换要花学识积分和
// 金币，换后之前的等级不保留): schoolSlotLevels [10, 15, 25], schoolForgetCost 200 study points + 1000 gold.
// usage: node tools/content/patch-skill-power-up.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx';
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const sk = wb.getWorksheet('skills');
const h = []; sk.getRow(1).eachCell((c, i) => { h[i] = String(c.value ?? '').trim(); });
const col = name => { const i = h.indexOf(name); if (i < 0) throw new Error('skills: no column ' + name); return i; };
const [cPow, cCls, cTier] = ['power', 'cls', 'tier'].map(col);
export const POWER = { warrior: { 1: 2.2, 2: 2.0, 3: 3.7, 4: 3.2 }, mage: { 1: 2.1, 2: 1.6, 3: 3.8, 4: 2.55 } }; // mage tier 2 1.4 → 1.6 on 2026-12-12 (patch-school-balance.mjs), kept in step
let n = 0;
sk.eachRow((r, i) => {
  if (i === 1) return;
  const p = POWER[String(r.getCell(cCls).value ?? '')]?.[Number(r.getCell(cTier).value)];
  if (p !== undefined && r.getCell(cPow).value !== p) { r.getCell(cPow).value = p; n++; }
});
const cfgWs = wb.getWorksheet('config');
for (const [key, value] of Object.entries({ skillLevelCap: 10, skillLevelCapPerRebirth: 10, schoolSlotLevels: '[10,15,25]', schoolForgetCost: '{"points":200,"gold":1000}' })) {
  let row = null;
  cfgWs.eachRow((r, i) => { if (i > 1 && r.getCell(1).value === key) row = r; });
  if (!row) cfgWs.addRow([key, value]); else row.getCell(2).value = value;
}
await wb.xlsx.writeFile(path);
console.log(`skill power: ${n} rows changed`);
