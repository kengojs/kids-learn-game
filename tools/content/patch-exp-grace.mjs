// One-time edit of the design tables (2026-11-19, GDD §2 经验): no exp cut while the hero or pet is at most
// expGrace = 3 levels above the monster (or the battle's recommended level); the ×expDecay cut starts after that.
// Safe to run twice. usage: node tools/content/patch-exp-grace.mjs
import ExcelJS from 'exceljs';
const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const ws = wb.getWorksheet('config');
let row = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === 'expGrace') row = r; });
if (!row) row = ws.addRow(['expGrace']);
row.getCell(2).value = 3;
await wb.xlsx.writeFile(path);
console.log('patched', path);
