// One-time edit of common.xlsx for the 2026-11-25 magic chests (GDD §10.4.1) and the higher 地宫 equipment drop (§5.8):
//   config › chestMin / chestMax   chests in one exploration scene (the count comes from the scene id, so it never changes)
//   config › chestSlots            the slot order chests give equipment in, round and round (acc twice: two ring slots)
//   config › chestQuality          quality weights of a chest's piece
//   config › dungeon.equipRate     0.03 → 0.08 (each 地宫 monster's two white equipment drops)
// Safe to run twice: keys are upserted, the dungeon row is edited in place.
// usage: node tools/content/patch-chests.mjs   (then npm run content)
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx';
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const ws = wb.getWorksheet('config');
const rowOf = key => { let row = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === key) row = r; }); return row; };

const CONFIG = {
  chestMin: 2, chestMax: 3,
  chestSlots: JSON.stringify(['weapon', 'body', 'head', 'feet', 'hands', 'acc', 'acc']),
  chestQuality: JSON.stringify({ white: 40, green: 35, blue: 20, purple: 5 }),
};
for (const [key, value] of Object.entries(CONFIG)) {
  const row = rowOf(key);
  if (!row) ws.addRow([key, value]); else row.getCell(2).value = value;
}
const d = rowOf('dungeon');
if (!d) throw new Error('config has no dungeon row: run patch-dungeon.mjs first');
const dungeon = JSON.parse(String(d.getCell(2).value));
dungeon.equipRate = 0.08;
d.getCell(2).value = JSON.stringify(dungeon);
await wb.xlsx.writeFile(path);
console.log('patched', path);
