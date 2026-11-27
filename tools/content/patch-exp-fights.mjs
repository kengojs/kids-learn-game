// One-time edit of the design tables (2026-11-26, GDD §2.2 升级经验, user's rule): from level expFightsFrom = 11 a
// level-up needs expFightK · L² · fights(L) exp, fights(L) = the number of same-level battles it takes:
//   expFightsBase = 6 at Lv 11, then each level adds the step of its band in expFightSteps [[from, step], …]:
//   11–100 +3, 100–120 +6, 120–150 +10, 150 and up +15  (Lv 100: 273, 120: 393, 150: 693, 180: 1143)
// expFightK = 12.4 is the measured average exp of a repeatable non-boss battle at its recommended level, ÷ L²
// (books 4–10, levels 10–30). Safe to run twice. usage: node tools/content/patch-exp-fights.mjs
import ExcelJS from 'exceljs';
const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const ws = wb.getWorksheet('config');
const find = key => { let n0 = 0; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === key) n0 = n; }); return n0; };
const set = (key, value) => { const n = find(key); (n ? ws.getRow(n) : ws.addRow([key])).getCell(2).value = value; };
set('expFightsFrom', 11);
set('expFightK', 12.4);
set('expFightsBase', 6);
set('expFightSteps', JSON.stringify([[11, 3], [100, 6], [120, 10], [150, 15]]));
const old = find('expFightsStep'); if (old) ws.spliceRows(old, 1); // replaced by expFightSteps
await wb.xlsx.writeFile(path);
console.log('patched', path);
