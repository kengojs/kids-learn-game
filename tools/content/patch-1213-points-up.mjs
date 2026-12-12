// Idempotent config patch (2026-12-13, user: 学识积分奖励太少, GDD §4.4): every 学识积分 reward × 2 —
//  points (new / learning / review per right answer, review node, mastered, rank up) and pointsDifficulty.extra / min.
// Safe to run twice (the values are written, not multiplied). usage: node tools/content/patch-1213-points-up.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const cfgWs = wb.getWorksheet('config');
const rowOf = key => { let row = null; cfgWs.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === key) row = r; }); return row ?? cfgWs.addRow([key]); };
const set = (key, value) => { rowOf(key).getCell(2).value = typeof value === 'object' ? JSON.stringify(value) : value; };
set('points', { new: 20, learning: 12, review: 8, nodeBase: 10, mastered: 60, rankUp: 400 });
set('pointsDifficulty', { kind: { word: 1, sentence: 1.5, grammar: 2 }, bandStep: 0.1, hardType: 1.3, extra: 2, min: 2 });
await wb.xlsx.writeFile(path);
console.log('patched', path, 'config points / pointsDifficulty (×2)');
