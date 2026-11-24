// One-time edit of the design tables (2026-11-24, GDD §5.8 地宫挑战): the dungeon's numbers go in config key `dungeon`.
//   floors 1..floors; floor N's monsters are level levelStart + (N-1)·levelPerFloor (stats follow the hero's level curve);
//   闯关 = winsPerFloor wins in a row clears a floor and opens the next; every bossEvery floors the last fight is a boss;
//   each floor has rosterSize kinds of monsters, enemiesBase per fight, +1 every enemiesEvery floors (at most enemiesMax).
// Safe to run twice. usage: node tools/content/patch-dungeon.mjs
import ExcelJS from 'exceljs';
const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const ws = wb.getWorksheet('config');
const DUNGEON = {
  floors: 999, unlockLevel: 5, winsPerFloor: 3, levelStart: 1, levelPerFloor: 1,
  rosterSize: 3, enemiesBase: 1, enemiesEvery: 15, enemiesMax: 3, bossEvery: 10,
};
let row = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === 'dungeon') row = r; });
if (!row) row = ws.addRow(['dungeon']);
row.getCell(2).value = JSON.stringify(DUNGEON);
await wb.xlsx.writeFile(path);
console.log('patched', path);
