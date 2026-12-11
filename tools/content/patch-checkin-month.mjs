// 2026-12-11 (GDD §9 每日签到, user chose "方案 2"): the 7-box sign-in week becomes a calendar month.
//   checkin sheet         — 31 rows, day = the date of the month (a short month stops at its last date)
//   checkin_chests sheet  — the month's sign-in chests: need = days signed this month (0 = every day of the month)
//   config checkinMakeupGold — the gold each 补签 costs this month, in order; its length is the month's 补签 limit
// Safe to run twice: both sheets are rewritten and the config key is upserted.
// usage: node tools/content/patch-checkin-month.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx';
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);

const DAYS = [
  { gold: 50 }, { items: { potion_s: 2 } }, { items: { ether: 2 } }, { points: 30 }, { items: { forge_stone: 1 } }, { gold: 80 },
  { gold: 100, items: { forge_stone: 2 } },
  { gold: 60 }, { items: { potion_m: 1 } }, { items: { ether: 2, cure_tea: 1 } }, { points: 40 }, { items: { forge_stone: 2 } }, { gold: 100 },
  { gold: 120, items: { reroll_stone: 1, potion_m: 1 } },
  { gold: 70 }, { items: { potion_m: 2 } }, { items: { ether_l: 1 } }, { points: 50 }, { items: { forge_stone: 2 } }, { gold: 120 },
  { gold: 150, items: { reroll_stone: 2 } },
  { gold: 80 }, { items: { potion_l: 1 } }, { items: { ether_l: 2 } }, { points: 60 }, { items: { forge_stone: 3 } }, { gold: 150 },
  { gold: 200, items: { evo_stone: 1 } },
  { gold: 100 }, { points: 80 }, { items: { forge_stone: 2, magic_seed: 1 } },
];
const CHESTS = [
  { need: 7, gold: 200, items: { forge_stone: 3 } },
  { need: 14, items: { reroll_stone: 2, potion_l: 2 } },
  { need: 21, gold: 500, items: { magic_seed: 1 } },
  { need: 0, gold: 800, items: { evo_stone: 1, rainbow_potion: 1 } },
];
const MAKEUP_GOLD = [100, 150, 200];

const sheet = (name, head, rows) => {
  if (wb.getWorksheet(name)) wb.removeWorksheet(wb.getWorksheet(name).id);
  const ws = wb.addWorksheet(name);
  ws.addRow(head);
  rows.forEach(r => ws.addRow(r));
};
sheet('checkin', ['day', 'gold', 'points', 'items{}'], DAYS.map((r, i) => [i + 1, r.gold ?? '', r.points ?? '', r.items ? JSON.stringify(r.items) : '']));
sheet('checkin_chests', ['need', 'gold', 'points', 'items{}'], CHESTS.map(r => [r.need, r.gold ?? '', r.points ?? '', r.items ? JSON.stringify(r.items) : '']));

const cfg = wb.getWorksheet('config');
let row = null;
cfg.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === 'checkinMakeupGold') row = r; });
if (!row) cfg.addRow(['checkinMakeupGold', JSON.stringify(MAKEUP_GOLD)]); else row.getCell(2).value = JSON.stringify(MAKEUP_GOLD);

await wb.xlsx.writeFile(path);
console.log('patched', path);
