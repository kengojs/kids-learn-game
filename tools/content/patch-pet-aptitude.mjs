// One-time edit of the design tables for the 2026-11-19 pet aptitude pass (GDD §8 资质):
//  - petStatRoll [0.5, 1]: each starting stat of a hatched pet is 50%–100% of the table value (the table is the best);
//  - petGrowthRoll [0.7, 1]: one growth rate (成长率) per pet, scaling per-level growth and what a point gives;
//  - petMax: how many pets can be kept (the same species more than once is fine); petNameMax: a pet's own name length.
// Safe to run twice. usage: node tools/content/patch-pet-aptitude.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const ws = wb.getWorksheet('config');
function setKey(key, value) {
  let r = null; ws.eachRow((row, n) => { if (n > 1 && row.getCell(1).value === key) r = row; });
  r ??= ws.addRow([key]);
  r.getCell(2).value = typeof value === 'object' ? JSON.stringify(value) : value;
}
setKey('petStatRoll', [0.5, 1]);
setKey('petGrowthRoll', [0.7, 1]);
setKey('petMax', 12);
setKey('petNameMax', 8);
await wb.xlsx.writeFile(path);
console.log('patched', path);
