// Idempotent source patch (2026-12-15, user: 「野外怪就应该简单好打，但地宫应该提高难度，boss 更应该提高难度」;
// 「地宫改成 1 波直接包含地宫首领 70%，首领挑战约 65% / 45% / 25% / 10%」; 每层 1 场，每层都有首领).
//  - 地宫 闯关: one fight a floor (winsPerFloor 1) and a boss on every floor (bossEvery 1), with the floor's monsters;
//    无尽 waves meet the boss every endless.bossEvery (3) waves
//  - difficulty from tools/content/dungeon-balance.json (tests/unit/dungeon-balance.tune.test.ts, SIM_TUNE=1):
//    dungeon.hardness = [floor, k] points (every monster's HP and attack × k, straight-line between floors);
//    each 首领挑战 tier's hp / atk
// usage: node tools/content/patch-1215-dungeon-boss.mjs   (then npm run content)
import ExcelJS from 'exceljs';
import fs from 'node:fs';

const data = JSON.parse(fs.readFileSync('tools/content/dungeon-balance.json', 'utf8'));
const rowOf = (ws, id) => { let row = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === id) row = r; }); return row; };
const cpath = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(cpath);
const CFG = wb.getWorksheet('config');
const get = key => JSON.parse(String(rowOf(CFG, key).getCell(2).value));
const put = (key, v) => { rowOf(CFG, key).getCell(2).value = JSON.stringify(v); };

const d = get('dungeon');
d.winsPerFloor = 1; d.bossEvery = 1;
d.endless = { ...d.endless, bossEvery: 3 };
d.statMul = data.baseStatMul; delete d.bossMul;
d.hardness = data.hardness;
put('dungeon', d);

const bc = get('bossChallenge');
for (const t of bc.tiers) { const x = data.tiers[t.id]; if (x) { t.hp = x.hp; t.atk = x.atk; } }
put('bossChallenge', bc);
await wb.xlsx.writeFile(cpath);
console.log('dungeon hardness', JSON.stringify(d.hardness), 'tiers', bc.tiers.map(t => `${t.id} ${t.hp}/${t.atk}`).join(', '));
