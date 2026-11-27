// One-time edit of the design tables (2026-11-26, GDD §2.2 升级经验): below level expEarlyBelow = 10 the exp a
// level-up needs is × expEarlyMul = 0.5, so the first levels come twice as fast. Safe to run twice.
// usage: node tools/content/patch-exp-early.mjs
import ExcelJS from 'exceljs';
const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const ws = wb.getWorksheet('config');
const set = (key, value) => {
  let row = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === key) row = r; });
  if (!row) row = ws.addRow([key]);
  row.getCell(2).value = value;
};
set('expEarlyBelow', 10);
set('expEarlyMul', 0.5);
await wb.xlsx.writeFile(path);
console.log('patched', path);
