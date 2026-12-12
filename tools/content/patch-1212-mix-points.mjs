// Idempotent config patch (2026-12-12, user: 单词 / 句型 / 语法 mixed, points by difficulty, no more +0; GDD §4.2, §4.4):
//  - mixRun: after this many answers in a row of one kind, the next question is of another kind (engine nextQuestion)
//  - pointsDifficulty: a right answer's 学识积分 × kind × (1 + bandStep × band index) × hardType (spelling / building
//    a sentence); `extra` = base for a rested-item round (was 0); `min` = the least a right answer pays
// Safe to run twice. usage: node tools/content/patch-1212-mix-points.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const cfgWs = wb.getWorksheet('config');
const rowOf = key => { let row = null; cfgWs.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === key) row = r; }); return row ?? cfgWs.addRow([key]); };
const set = (key, value) => { rowOf(key).getCell(2).value = typeof value === 'object' ? JSON.stringify(value) : value; };
set('mixRun', 2);
set('pointsDifficulty', { kind: { word: 1, sentence: 1.5, grammar: 2 }, bandStep: 0.1, hardType: 1.3, extra: 1, min: 1 });
await wb.xlsx.writeFile(path);
console.log('patched', path, 'config mixRun / pointsDifficulty');
