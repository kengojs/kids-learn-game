// One-time edit of common.xlsx for the 2026-12-11 enhance cost pass (GDD §7.2 锻造):
// enhancing costs more on higher-level and better-quality gear. With L = the piece's level, t = the target enhance:
//   gold   = enhanceGold × t × (1 + enhanceGoldPerLevel × (L − 1)) × enhanceQualityMul[quality]
//   stones = ⌈t / enhanceStoneEvery × (1 + enhanceStonePerLevel × (L − 1)) × enhanceStoneQualityMul[quality]⌉
// A Lv 1 white piece costs what it did before. enhanceGoldQualityStep is replaced by enhanceQualityMul.
// Safe to run twice: config keys are upserted, the old key is removed.
// usage: node tools/content/patch-enhance-cost.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx';
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const CONFIG = {
  enhanceGoldPerLevel: 0.04,
  enhanceQualityMul: JSON.stringify({ white: 1, green: 1.5, blue: 2, purple: 2.5, orange: 3, red: 4, set: 2.5 }),
  enhanceStonePerLevel: 0.01,
  enhanceStoneQualityMul: JSON.stringify({ white: 1, green: 1, blue: 1.5, purple: 2, orange: 2.5, red: 3, set: 2 }),
};
const cfg = wb.getWorksheet('config');
for (const [key, value] of Object.entries(CONFIG)) {
  let row = null;
  cfg.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === key) row = r; });
  if (!row) row = cfg.addRow([key, value]); else row.getCell(2).value = value;
}
let old = null;
cfg.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === 'enhanceGoldQualityStep') old = n; });
if (old) cfg.spliceRows(old, 1);
await wb.xlsx.writeFile(path);
console.log('patched', path);
