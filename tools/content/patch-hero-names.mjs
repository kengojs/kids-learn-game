// One-time edit of common.xlsx for the 2026-11-24 hero name pass (GDD §5.0 创建勇者):
// config keys for the name rules and the paid changes, and a `names` sheet:
//   kind = adj / noun (random names are adj + noun), banned (words a name may not contain),
//   taken (names the mock backend treats as already used by other players, so the "taken" path can be tried).
// Safe to run twice: config keys are upserted, the names sheet is rewritten.
// usage: node tools/content/patch-hero-names.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx';
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);

const cfg = wb.getWorksheet('config');
const CONFIG = { nameMin: 2, nameMax: 8, renameGold: 5000, avatarChangeGold: 200 };
for (const [key, value] of Object.entries(CONFIG)) {
  let row = null;
  cfg.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === key) row = r; });
  if (!row) row = cfg.addRow([key, value]); else row.getCell(2).value = value;
}

const ADJ = ['勇敢的', '快乐的', '聪明的', '闪亮的', '飞翔的', '温柔的', '机灵的', '神气的', '彩虹', '星光', '晨风', '小小', '跳跳', '暖暖', '蓝天', '月光'];
const NOUN = ['小星', '豆豆', '乐乐', '安安', '朵朵', '阳阳', '小鹿', '小熊', '云朵', '火苗', '叶子', '贝壳', '风铃', '小兔', '海豚', '松果'];
// kept short and plain; matched as substrings, ignoring case
const BANNED = ['笨蛋', '傻瓜', '白痴', '蠢', '死', '杀', '滚', '屎', '尿', '屁', '妈的', '他妈', '操', '贱', '猪头', '废物', '垃圾', 'fuck', 'shit', 'damn', 'bitch', 'admin', '管理员', '客服', '官方', 'gm'];
const TAKEN = ['小勇', '星星', '勇敢的小星', '快乐的豆豆'];

if (wb.getWorksheet('names')) wb.removeWorksheet(wb.getWorksheet('names').id);
const ws = wb.addWorksheet('names');
ws.addRow(['kind', 'text']);
for (const [kind, list] of [['adj', ADJ], ['noun', NOUN], ['banned', BANNED], ['taken', TAKEN]]) for (const t of list) ws.addRow([kind, t]);
await wb.xlsx.writeFile(path);
console.log('patched', path);
