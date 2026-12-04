// Idempotent source patch, GDD §2.4 功能按书开放 (2026-12-04, user): which storybook opens which village feature.
//  - config `features`: feature id → the region (storybook) whose story must be finished first
//    (src/core/progress/features.ts). social = 伙伴 (好友 / 排行榜); dungeon = 地宫 and 组队 (parties are dungeon-only);
//    pk = PK 挑战榜; forge = 锻造 (强化 / 洗练 / 合成 / 分解); socket = 宝石镶嵌.
// usage: node tools/content/patch-features.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx';
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const ws = wb.getWorksheet('config');
const head = [];
ws.getRow(1).eachCell((c, i) => { head[i] = String(c.value ?? '').trim(); });
const descCol = head.findIndex(h => /^(desc|note|说明|备注)$/i.test(h ?? ''));
let row = null;
ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === 'features') row = r; });
if (!row) row = ws.addRow(['features']);
row.getCell(2).value = JSON.stringify({ social: 'xinxin_meadow', dungeon: 'three_pigs', pk: 'three_pigs', forge: 'jack_beanstalk', socket: 'billy_goats' });
if (descCol > 0) row.getCell(descCol).value = '功能按书开放：功能 → 读完哪本书（区域 id）才开放。social 伙伴（好友、排行榜）、dungeon 地宫和组队、pk PK 挑战榜、forge 锻造、socket 宝石镶嵌';
await wb.xlsx.writeFile(path);
console.log('patched features config:', path);
