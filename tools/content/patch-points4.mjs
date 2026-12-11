// 2026-12-12 用户要求：每升 1 级给 4 个属性点（原来 1 个），主角和宠物都是。
// 怪物也按自己的等级加点：每级 4 点，随机分到 体力 / 攻击 / 防御 / 速度（按怪物 id + 等级定种子，
// 同一只怪每次战斗的加点固定），每点收益 = 玩家的每点 × monsterPointScale（0.55），
// 所以 10 级以后怪物整体比原来强约 45%，和玩家多出来的点数匹配。
// 旧的统一倍率 monsterMul 不再使用，删掉，免得和加点重复。
// 幂等，可以重复运行。usage: node tools/content/patch-points4.mjs [xlsx]
import ExcelJS from 'exceljs';

const path = process.argv[2] ?? 'assets/content-src/common.xlsx';
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const ws = wb.getWorksheet('config');
const findRow = key => { let r = 0; ws.eachRow((row, n) => { if (n > 1 && String(row.getCell(1).value ?? '') === key) r = n; }); return r; };
const setKey = (key, value) => {
  let r = findRow(key);
  if (!r) { ws.addRow([key, typeof value === 'object' ? JSON.stringify(value) : value]); return; }
  ws.getRow(r).getCell(2).value = typeof value === 'object' ? JSON.stringify(value) : value;
};
setKey('pointsPerLevel', 4);
setKey('petPointsPerLevel', 4);
setKey('monsterPointScale', 1);
const old = findRow('monsterMul');
if (old) ws.spliceRows(old, 1);
await wb.xlsx.writeFile(path);
console.log('patched', path, '— 4 points a level, monsters grow by random points');
