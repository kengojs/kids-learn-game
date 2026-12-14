// Idempotent source patch (2026-12-15, user: 「按 A 方案改」): a weapon's 主属性 follow its weapon type.
//  Before, every plain weapon led with 攻击点 + 魔力点 (two rows a white piece shows), so a hero on one path wasted half
//  of it and a sword looked like a staff. Now:
//   - 剑 / 刀 / 锤 / 弓 (config mainTemplate.weapon):       攻击点、体力点、速度点、体力、防御点
//   - 法杖 (config mainTemplate.weapon_staff):              魔力点、体力点、速度点、魔力、防御点
//  Row worth comes from the base's R (sheet main_worth, set by patch-1214-equip-v3-main.mjs): row 1 R, 体力点 R × 0.5,
//  速度点 R × 0.25, the rest R × 0.3; 体力 R × 12, 魔力 R × 4; all × MAIN_SCALE 0.75 (as in patch-1214).
//  Run after patch-1214-equip-v3-main.mjs (which writes the old weapon order). usage: node tools/content/patch-1215-weapon-main.mjs
import ExcelJS from 'exceljs';
import fs from 'node:fs';

const rowOf = (ws, id) => { let row = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === id) row = r; }); return row; };
const cols = ws => Object.fromEntries(ws.getRow(1).values.map((h, i) => [h, i]).filter(([h]) => h));
const json = v => { if (v == null || v === '') return {}; try { return JSON.parse(String(v)); } catch { return {}; } };

export const WEAPON = ['pt_atk', 'pt_hp', 'pt_spd', 'hp', 'pt_def'];
export const STAFF = ['pt_mp', 'pt_hp', 'pt_spd', 'mp', 'pt_def'];
const SHARE = { pt_hp: 0.5, pt_spd: 0.25 };
const MAIN_SCALE = 0.75;
const r1 = x => Math.round(x * 10) / 10;
const rowsFor = (tpl, R) => Object.fromEntries(tpl.map((k, i) => {
  const x = R * MAIN_SCALE * (i === 0 ? 1 : SHARE[k] ?? 0.3);
  return [k, k === 'hp' ? Math.round(x * 12) : k === 'mp' ? Math.round(x * 4) : r1(Math.max(0.5, x))];
}));

const cpath = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(cpath);
const CFG = wb.getWorksheet('config');
const tr = rowOf(CFG, 'mainTemplate'), tpl = JSON.parse(String(tr.getCell(2).value));
tpl.weapon = WEAPON; tpl.weapon_staff = STAFF;
tr.getCell(2).value = JSON.stringify(tpl);
const worth = {};
wb.getWorksheet('main_worth').eachRow((r, n) => { if (n > 1) worth[r.getCell(1).value] = Number(r.getCell(2).value); });

let n = 0;
const rewrite = ws => {
  const c = cols(ws);
  ws.eachRow((r, i) => {
    if (i === 1 || r.getCell(c.slot).value !== 'weapon' || r.getCell(c.quality).value !== 'white') return;
    if (['setId', 'effectId', 'pvp'].some(k => c[k] && r.getCell(c[k]).value) || Object.keys(json(c['special{}'] && r.getCell(c['special{}']).value)).length) return;
    const R = worth[r.getCell(1).value];
    if (R == null) throw new Error(`${ws.name}: no main_worth for ${r.getCell(1).value}`);
    const staff = (r.getCell(c.wtype).value || 'staff') === 'staff';
    r.getCell(c['stats{}']).value = JSON.stringify(rowsFor(staff ? STAFF : WEAPON, R));
    n++;
  });
};
rewrite(wb.getWorksheet('equipment'));
await wb.xlsx.writeFile(cpath);
for (const dir of fs.readdirSync('assets/content-src/regions')) {
  const p = `assets/content-src/regions/${dir}/region.xlsx`;
  if (!fs.existsSync(p)) continue;
  const rb = new ExcelJS.Workbook(); await rb.xlsx.readFile(p);
  const E = rb.getWorksheet('equipment');
  if (!E) continue;
  rewrite(E);
  await rb.xlsx.writeFile(p);
}
console.log('weapon bases rewritten:', n);
