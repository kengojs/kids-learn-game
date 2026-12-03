// Idempotent source patch, GDD §12.3.3 PK 挑战榜 (2026-12-04): the PK numbers (src/core/battle/pk.ts, pkCfg).
//  - unlockLevel: the adventure level that opens PK; dailyMax: fights a day (a started fight counts);
//  - a win gives winBase + winGap × (opponent's points − mine), kept within winMin..winMax; a loss takes nothing.
// usage: node tools/content/patch-pk-config.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx';
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const ws = wb.getWorksheet('config');
const head = [];
ws.getRow(1).eachCell((c, i) => { head[i] = String(c.value ?? '').trim(); });
const descCol = head.findIndex(h => /^(desc|note|说明|备注)$/i.test(h ?? ''));
let row = null;
ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === 'pk') row = r; });
if (!row) row = ws.addRow(['pk']);
row.getCell(2).value = JSON.stringify({ unlockLevel: 5, dailyMax: 10, winBase: 10, winMin: 5, winMax: 20, winGap: 0.1 });
if (descCol > 0) row.getCell(descCol).value = 'PK 挑战榜：几级开放、每天几次；赢一场加 winBase + winGap ×（对手积分 − 我的积分），在 winMin..winMax 之间；输了不扣分';
await wb.xlsx.writeFile(path);
console.log('patched pk config:', path);
