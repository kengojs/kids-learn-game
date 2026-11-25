// Idempotent source patch, online-server-spec §3.0 (2026-11-25): social / party tunables.
// usage: node tools/content/patch-social-config.mjs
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
setKey('friendMax', 50, '服务器：好友上限');
setKey('friendReqPerDay', 20, '服务器：每天最多发出的好友申请');
setKey('friendPendingMax', 20, '服务器：待处理的申请最多几条（超出的旧申请自动过期）');
setKey('rankTop', 50, '服务器：排行榜显示前几名');
setKey('partyMax', 3, '服务器：一队最多几人（含队长）');
setKey('partyRoundSec', 60, '服务器：每回合等队员下指令的最长秒数，超时按防御');
setKey('partyDropSec', 30, '服务器：推送断开多久算掉线');
setKey('partyInviteMin', 5, '服务器：组队邀请几分钟后失效');
setKey('partyIdleMin', 10, '服务器：队伍多久没开打 / 没人操作就解散');
await wb.xlsx.writeFile(path);
console.log('patched social config:', path);
