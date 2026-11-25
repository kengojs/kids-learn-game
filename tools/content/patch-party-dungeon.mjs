// Idempotent source patch (2026-11-25, party-dungeon-spec): adds `party` to config key `dungeon`.
//   group dungeon fights: monster count = roll(enemiesMin..enemiesMax) × max(mulMin, partySize), capped at enemiesMax.
// Keeps every other dungeon number as it is. Safe to run twice. usage: node tools/content/patch-party-dungeon.mjs
import ExcelJS from 'exceljs';
const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const ws = wb.getWorksheet('config');
let row = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === 'dungeon') row = r; });
if (!row) throw new Error('config key dungeon missing: run patch-dungeon.mjs first');
const d = JSON.parse(String(row.getCell(2).value));
d.party = { mulMin: 2, enemiesMax: 10 };
row.getCell(2).value = JSON.stringify(d);
await wb.xlsx.writeFile(path);
console.log('patched', path, JSON.stringify(d.party));
