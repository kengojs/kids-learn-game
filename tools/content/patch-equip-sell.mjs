// One-time edit of common.xlsx for the 2026-12-11 equipment sell pass (GDD §7.4 商店):
// most gear has no shop price (0), so it sold for 0 gold. The sell price now grows with the piece's level,
// its quality and its enhance level:
//   sell = max(price × sellRate, sellBase + sellPerLevel × level) × sellQualityMul[quality] × (1 + enhance × sellEnhanceStep)
// Safe to run twice: config keys are upserted.
// usage: node tools/content/patch-equip-sell.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx';
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const CONFIG = {
  sellBase: 5,          // a level-0 white piece's sell price before quality and enhance
  sellPerLevel: 3,      // + this much per equipment level (the level needed to wear it)
  sellQualityMul: JSON.stringify({ white: 1, green: 1.5, blue: 2.5, purple: 4, orange: 6, red: 9, set: 5 }),
};
const cfg = wb.getWorksheet('config');
for (const [key, value] of Object.entries(CONFIG)) {
  let row = null;
  cfg.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === key) row = r; });
  if (!row) row = cfg.addRow([key, value]); else row.getCell(2).value = value;
}
await wb.xlsx.writeFile(path);
console.log('patched', path);
