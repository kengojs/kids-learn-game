// One-time edit of the design tables (2026-11-25, GDD §5.8 无尽模式越来越难): adds `endless` to config key `dungeon`.
//   the n-th endless fight on a floor: monsters are levelStep levels higher for every levelEvery wins before it,
//   and one more monster comes for every moreEvery wins before it, up to enemiesMax in one fight.
// Keeps every other dungeon number as it is. Safe to run twice. usage: node tools/content/patch-endless.mjs
import ExcelJS from 'exceljs';
const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const ws = wb.getWorksheet('config');
let row = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === 'dungeon') row = r; });
if (!row) throw new Error('config key dungeon missing: run patch-dungeon.mjs first');
const d = JSON.parse(String(row.getCell(2).value));
d.endless = { levelEvery: 2, levelStep: 1, moreEvery: 5, enemiesMax: 5 };
row.getCell(2).value = JSON.stringify(d);
await wb.xlsx.writeFile(path);
console.log('patched', path, JSON.stringify(d.endless));
