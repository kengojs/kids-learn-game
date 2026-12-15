// Idempotent source patch (2026-12-15, user: 「橙色调整到5% 红色困难及以上有最低1%」): boss-colour drop tables.
//  - bossDropQuality (story bosses, 首领挑战·普通, every 10th 地宫 floor): orange 10 → 5, red 3 → 1
//  - 首领挑战 困难 / 噩梦: orange 0 → 5, red 0 → 1 (before they had no orange, so 普通 paid better than 困难)
//  - 地狱 unchanged (orange 30, red 15); plain monsters (dropQuality) unchanged
// Safe to run twice. usage: node tools/content/patch-1215-drop-quality.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const rowOf = (ws, id) => { let row = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === id) row = r; }); return row; };
const CFG = wb.getWorksheet('config');
const get = key => JSON.parse(String(rowOf(CFG, key).getCell(2).value));
const put = (key, value) => { rowOf(CFG, key).getCell(2).value = JSON.stringify(value); };

put('bossDropQuality', { white: 0, green: 37, blue: 35, purple: 22, orange: 5, red: 1 }); // bosses never drop white (§4)
const bc = get('bossChallenge');
const Q = {
  hard: { white: 0, green: 34, blue: 44, purple: 16, orange: 5, red: 1 },
  nightmare: { white: 0, green: 20, blue: 49, purple: 25, orange: 5, red: 1 },
};
for (const t of bc.tiers) if (Q[t.id]) t.quality = Q[t.id];
put('bossChallenge', bc);
await wb.xlsx.writeFile(path);
console.log('patched', path);
