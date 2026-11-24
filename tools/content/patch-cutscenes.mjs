// One-time edit of the design tables for the cutscene pass (GDD §10.8, 2026-11-23): the memento that 皮皮's first
// bond scene gives. Safe to run twice: the row is upserted by id.
// usage: node tools/content/patch-cutscenes.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx';
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const ws = wb.getWorksheet('items');
const h = []; ws.getRow(1).eachCell((c, i) => { h[i] = String(c.value).trim(); });
let row = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === 'memento_pipi_star') row = r; });
if (!row) row = ws.addRow([]);
const item = { id: 'memento_pipi_star', name: '纪念物·皮皮的小星星', emoji: '⭐', kind: 'memento', price: 0, points: 0, 'value{}': '{}',
  desc: '皮皮第一次飞起来那天，送给你的小星星（收藏）', quality: 'green' };
for (const [k, v] of Object.entries(item)) {
  const i = h.indexOf(k);
  if (i < 0) throw new Error(`items sheet has no column ${k}`);
  row.getCell(i).value = v;
}
await wb.xlsx.writeFile(path);
console.log('patched', path);
