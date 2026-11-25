// Idempotent source patch, online-server-spec §2.6 (2026-11-25): the limits the server checks actions against
// (src/core/actions/). hatchQuestions already exists (patch-eggs-hatch.mjs) and is left as it is.
//  - actMinAnswerMs: an answer faster than this is not counted (learn.answer), and a battle must last at least
//    this long per answer given in it (battle.finish);
//  - actMaxAnswersPerMin: answers counted per minute at most;
//  - actMaxUnderLevel: a battle is only won by a hero at most this many levels under its recommended level;
//  - ticketMaxMinutes: a battle ticket (battle.start) runs out after this many minutes.
// usage: node tools/content/patch-act-config.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx';
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const ws = wb.getWorksheet('config');
const head = [];
ws.getRow(1).eachCell((c, i) => { head[i] = String(c.value ?? '').trim(); });
const descCol = head.findIndex(h => /^(desc|note|说明|备注)$/i.test(h ?? ''));
function setKey(key, value, desc) {
  let row = null;
  ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === key) row = r; });
  if (!row) row = ws.addRow([key]);
  row.getCell(2).value = value;
  if (descCol > 0 && desc) row.getCell(descCol).value = desc;
}
setKey('actMinAnswerMs', 600, '服务器：答一道题至少要这么多毫秒才算；一场战斗的用时至少是答题数 × 这个数');
setKey('actMaxAnswersPerMin', 40, '服务器：每分钟最多算这么多次答题');
setKey('actMaxUnderLevel', 8, '服务器：英雄等级比战斗推荐等级低超过这么多级时，胜利不算');
setKey('actKillsPerAnswer', 3, '服务器：赢一场仗至少要答 敌人数 ÷ 这个数（向上取整）道题，一题可能打倒好几个敌人');
setKey('ticketMaxMinutes', 30, '服务器：开战票据多少分钟后作废');
await wb.xlsx.writeFile(path);
console.log('patched act config:', path);
