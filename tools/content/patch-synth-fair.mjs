// One-time edit for the fair synthesis pass (GDD §7.4, §7.5, 2026-11-18): synthesis also costs `synthShards`
// shards of the three pieces' colour. Safe to run twice. usage: node tools/content/patch-synth-fair.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const ws = wb.getWorksheet('config');
let row = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === 'synthShards') row = r; });
if (!row) row = ws.addRow(['synthShards']);
row.getCell(2).value = 1;
await wb.xlsx.writeFile(path);
console.log('config synthShards = 1');
