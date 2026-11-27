// One-time edit of common.xlsx (2026-11-26, GDD §10.4 宝箱关卡, user's rule): a story's exploration stage is now just
// one magic chest, opened by chestAnswers = 3 right answers (wrong ones do not count against it):
//   config › chestMin / chestMax   1 / 1 (was 2 / 3)
//   config › chestAnswers          3
// Safe to run twice. usage: node tools/content/patch-chest-stage.mjs   (then npm run content)
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const ws = wb.getWorksheet('config');
const rowOf = key => { let row = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === key) row = r; }); return row; };
for (const [key, value] of Object.entries({ chestMin: 1, chestMax: 1, chestAnswers: 3 })) {
  const row = rowOf(key);
  if (!row) ws.addRow([key, value]); else row.getCell(2).value = value;
}
await wb.xlsx.writeFile(path);
console.log('patched', path);
