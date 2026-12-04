// Applies the hand-checked primary-school meanings (bank-zh-fixes.mjs) to assets/content-src/knowledge/bank-ecdict.xlsx.
// Usage (from the project root): node tools/content/patch-bank-zh.mjs   — safe to run again.
import ExcelJS from 'exceljs';
import { BANK_ZH_FIX, BANK_EX_FIX } from './bank-zh-fixes.mjs';

const FILE = 'assets/content-src/knowledge/bank-ecdict.xlsx';
const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(FILE);
const ws = wb.getWorksheet('words');
const col = {}; ws.getRow(1).eachCell((c, i) => { col[String(c.value)] = i; });
const seen = new Set(); let changed = 0;
ws.eachRow((r, i) => {
  if (i === 1) return;
  const en = String(r.getCell(col.en).value);
  const fix = BANK_ZH_FIX[en]; const ex = BANK_EX_FIX[en];
  if (!fix && !ex) return;
  seen.add(en);
  if (fix) { r.getCell(col.zh).value = fix[0]; r.getCell(col.pos).value = fix[1]; }
  if (ex) { r.getCell(col.exEn).value = ex[0]; r.getCell(col.exZh).value = ex[1]; }
  changed++;
});
const missing = Object.keys(BANK_ZH_FIX).filter(en => !seen.has(en));
if (missing.length) { console.error('not in the bank:', missing.join(', ')); process.exit(1); }
await wb.xlsx.writeFile(FILE);
console.log(`patched ${changed} words in ${FILE}`);
