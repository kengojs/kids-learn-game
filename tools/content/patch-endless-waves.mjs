// One-time edit of the design tables for the 2026-12-04 pass (GDD §5.1, §5.8, user request):
//  - 复苏铃 (revive_bell) is gone: a fallen pet never comes back in a fight (the hero summons another one) and a fallen
//    hero is woken by the pet with any 回复药. The item row leaves `items`, the potion shops and the 地宫 大奖励
//    (replaced there by a 大回复药);
//  - 地宫 floor 1 monsters start at level 6 (dungeon.levelStart 1 → 6);
//  - 无尽 waves: the next wave comes at once in the same fight, stronger each time — dungeon.endless gains statStep
//    (monster HP / attack / defence × 1 + statStep per wave cleared) and skillStep (monster skill power × 1 + skillStep);
//  - the 无尽 leaderboard shows each floor's top 3 (config endlessRankPerFloor 3, endlessRankFloors 100).
// Safe to run twice.
// usage: node tools/content/patch-endless-waves.mjs
import ExcelJS from 'exceljs';
import { readdirSync } from 'node:fs';

function rowOf(ws, id) { let found = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === id) found = r; }); return found; }
const text = v => (v && typeof v === 'object' && v.richText ? v.richText.map(x => x.text).join('') : v);

const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const items = wb.getWorksheet('items'), bell = rowOf(items, 'revive_bell');
if (bell) items.spliceRows(bell.number, 1);
const config = wb.getWorksheet('config'), dr = rowOf(config, 'dungeon'), d = JSON.parse(text(dr.getCell(2).value));
d.levelStart = 6;
d.endless = { ...d.endless, statStep: 0.04, skillStep: 0.05 };
for (const r of d.floorRewards) if (r.items?.revive_bell) { r.items.potion_l = (r.items.potion_l ?? 0) + r.items.revive_bell; delete r.items.revive_bell; }
dr.getCell(2).value = JSON.stringify(d);
// the 无尽 leaderboard: each floor shows its top 3, highest floors first (at most 100 floors)
for (const [k, v] of [['endlessRankPerFloor', 3], ['endlessRankFloors', 100]]) { const r = rowOf(config, k) ?? config.addRow([k]); r.getCell(2).value = v; }
await wb.xlsx.writeFile(path);
console.log('patched', path, bell ? 'revive_bell removed' : 'no revive_bell row');

// the potion shops of every region: drop revive_bell from the pipe lists
for (const id of readdirSync('assets/content-src/regions')) {
  const p = `assets/content-src/regions/${id}/region.xlsx`, rw = new ExcelJS.Workbook();
  await rw.xlsx.readFile(p);
  let n = 0;
  rw.eachSheet(ws => ws.eachRow(r => r.eachCell(c => {
    const v = text(c.value);
    if (typeof v === 'string' && v.split('|').includes('revive_bell')) { c.value = v.split('|').filter(x => x !== 'revive_bell').join('|'); n++; }
  })));
  if (n) { await rw.xlsx.writeFile(p); console.log('patched', p, n); }
}
