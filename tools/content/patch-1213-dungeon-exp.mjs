// Idempotent config patch (2026-12-13, user: 地宫经验太少，30 级打 30 场升级；野外也按场次, GDD §5.8 / §2.2):
//   dungeon.expFights 1  — a 地宫 kill's exp = expNeed(L) / (expFights · L · average enemies), so a same-level hero levels
//                          up in about L fights (progress/dungeon.ts dungeonExp; replaces expK · L², the fallback);
//   dungeon.bossExpMul 2 — a borrowed storybook boss (boss floors) gives twice a plain 地宫 kill;
//   dungeon.party.expCap 3 — 组队地宫: a fight's kills pay at most 3 × an average solo fight (user: 组队封顶 3 倍);
//   fieldExpFights 1     — a 野外 (field battle) kill's exp = expNeed(L) / (fieldExpFights · L · monsters in that battle),
//                          so a same-level hero levels up in about L field fights (progress/adventure.ts fieldExp).
// Safe to run twice (values are written, not multiplied). usage: node tools/content/patch-1213-dungeon-exp.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const ws = wb.getWorksheet('config');
const rowOf = key => { let row = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === key) row = r; }); return row; };
const dRow = rowOf('dungeon');
if (!dRow) throw new Error('config: no dungeon row (run patch-dungeon.mjs first)');
const d = JSON.parse(String(dRow.getCell(2).value));
d.expFights = 1; d.bossExpMul = 2;
d.party = { ...(d.party ?? { mulMin: 2, enemiesMax: 10, fights: 3, nextSec: 8 }), expCap: 3 };
dRow.getCell(2).value = JSON.stringify(d);
(rowOf('fieldExpFights') ?? ws.addRow(['fieldExpFights'])).getCell(2).value = 1;
await wb.xlsx.writeFile(path);
console.log('patched', path, 'config dungeon.expFights = 1, dungeon.bossExpMul = 2, dungeon.party.expCap = 3, fieldExpFights = 1');
