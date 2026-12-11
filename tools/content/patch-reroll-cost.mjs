// One-time edit of common.xlsx for the 2026-12-11 reroll cost pass (GDD §7.3 洗练):
// rerolling costs more on higher-level and better-quality gear. With L = the piece's level, k = locked affixes:
//   gold   = rerollGold × 2^k × (1 + rerollGoldPerLevel × (L − 1)) × rerollQualityMul[quality]
//   stones = ⌈2^k × (1 + rerollStonePerLevel × (L − 1)) × rerollStoneQualityMul[quality]⌉
// A Lv 1 green piece costs what it did before.
// Safe to run twice: config keys are upserted.
// usage: node tools/content/patch-reroll-cost.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx';
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const CONFIG = {
  rerollGoldPerLevel: 0.04,
  rerollQualityMul: JSON.stringify({ white: 1, green: 1, blue: 1.5, purple: 2, orange: 3, red: 4, set: 2 }),
  rerollStonePerLevel: 0.01,
  rerollStoneQualityMul: JSON.stringify({ white: 1, green: 1, blue: 1, purple: 1.5, orange: 2, red: 3, set: 1.5 }),
};
const cfg = wb.getWorksheet('config');
for (const [key, value] of Object.entries(CONFIG)) {
  let row = null;
  cfg.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === key) row = r; });
  if (!row) row = cfg.addRow([key, value]); else row.getCell(2).value = value;
}
await wb.xlsx.writeFile(path);
console.log('patched', path);
