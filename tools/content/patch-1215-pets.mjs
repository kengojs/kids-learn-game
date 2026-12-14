// Idempotent source patch (2026-12-15, user: 「宠物是不是需要整体加强一下？尤其是后期」→「按 A 方案做，同时增加一个金柳露，
// 可以重新随机宠物的初始值，但保持等级和加点不变」).
//  - config petBulk: [level, k] points (straight-line between them): a pet's 体力 × k and 防御 × (1 + k) / 2. Chosen so an
//    attack pet's 体力 is about 65 % of a same-level hero's in a child's gear (it was 29–51 %, one monster hit from level
//    20 on); attack is left alone (it was already 75–117 % of the hero's).
//  - item star_dew 星泉露 (the user's 「金柳露」 is another game's item name; house rule: original names only): rolls a pet's
//    aptitude (starting-stat shares and growth rate) again, keeping its level and points (action pet.reroll).
//    From 地宫 monsters (2 %) and every 10-floor big reward (+1).
// usage: node tools/content/patch-1215-pets.mjs   (then npm run content)
import ExcelJS from 'exceljs';

const rowOf = (ws, id) => { let row = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === id) row = r; }); return row; };
const upsert = (ws, values) => { const r = rowOf(ws, values[0]); if (r) values.forEach((v, i) => { r.getCell(i + 1).value = v; }); else ws.addRow(values); };
const cpath = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(cpath);
const CFG = wb.getWorksheet('config');
const get = key => JSON.parse(String(rowOf(CFG, key).getCell(2).value));
const put = (key, v) => upsert(CFG, [key, JSON.stringify(v)]);

put('petBulk', [[1, 1.3], [10, 1.55], [20, 2.2], [50, 2.1], [80, 1.6], [100, 1.3]]);
upsert(wb.getWorksheet('items'), ['star_dew', '星泉露', '⛲', 'material', 0, 0, '{}', '给一只宠物用：重新随机它的资质（初始属性和成长率），等级和加点不变。地宫的怪偶尔掉，每 10 层的大奖励也给', 'purple']);
const d = get('dungeon');
if (!d.drops.some(x => x.item === 'star_dew')) d.drops.push({ item: 'star_dew', rate: 0.02 });
const big = d.floorRewards.find(x => x.every === 10);
big.items.star_dew = 1;
put('dungeon', d);
await wb.xlsx.writeFile(cpath);
console.log('petBulk, star_dew, dungeon drops');
