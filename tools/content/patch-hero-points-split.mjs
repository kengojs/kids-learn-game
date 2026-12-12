// One-time edit of the design tables for the 2026-12-03 attribute-point pass (GDD §6.1, user request):
// the hero's 攻击 point raises 物理攻击 (the plain attack, counters and weapon skills) and the 魔力 point raises 魔力
// and 魔法攻击 (element skills). Two new attributes patk / matk are added on top of the shared 攻击 (level, gear);
// config heroPointStats says what one hero point gives. Pets keep pointStats.
// (魔法攻击 per 魔力 point 2 → 1 on 2026-12-04, patch-class-balance.mjs; 魔力 +2 / 魔法攻击 +2 since 2026-12-12, patch-school-balance.mjs; kept in step here.)
// Safe to run twice.
// usage: node tools/content/patch-hero-points-split.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
function rowOf(ws, id) { let found = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === id) found = r; }); return found; }
function upsert(ws, values) { const r = rowOf(ws, values[0]) ?? ws.addRow([]); values.forEach((v, i) => { r.getCell(i + 1).value = v; }); }

const attrs = wb.getWorksheet('attributes');
// id | name | kind | min | max | cap | group | score | card | use
upsert(attrs, ['patk', '物理攻击', 'flat', 0, 99999, 99999, 'base', 4, '', 'phys']);
upsert(attrs, ['matk', '魔法攻击', 'flat', 0, 99999, 99999, 'base', 4, '', 'spell']);

const config = wb.getWorksheet('config');
const cr = rowOf(config, 'heroPointStats') ?? config.addRow(['heroPointStats']);
cr.getCell(2).value = JSON.stringify({ hp: { hp: 12 }, mp: { mp: 2, matk: 2 }, atk: { patk: 2 }, def: { def: 1.5 }, spd: { spd: 0.5 } });
await wb.xlsx.writeFile(path);
console.log('patched', path);
