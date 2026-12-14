// 2026-12-15 试玩后的小修（用户：「开始 1 2 5 … 6」）：config 新增两项。可重复运行。
//  - weaponStarterSkill：剧情第一次送技能（炎爆弹，讲火克木）时，拿剑 / 锤 / 短刀 / 弓的勇者再得一个本武器的技能，
//    这样选了武器的孩子也有自己路线的招式（法杖没有，炎爆弹就是它的）。
//  - rebirthShowBefore：离等级上限还差这么多级以内（或已经转生过）才显示「转生」按钮，新手的英雄页不放用不到的按钮。
// usage: node tools/content/patch-1215-playtest.mjs   (then npm run content)
import ExcelJS from 'exceljs';

const rowOf = (ws, id) => { let row = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === id) row = r; }); return row; };
const upsert = (ws, values) => { const r = rowOf(ws, values[0]); if (r) values.forEach((v, i) => { r.getCell(i + 1).value = v; }); else ws.addRow(values); };
const cpath = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(cpath);
const CFG = wb.getWorksheet('config');
upsert(CFG, ['weaponStarterSkill', JSON.stringify({ sword: 'w_heavy1', hammer: 'w_heavy1', blade: 'w_combo1', bow: 'w_sweep1' })]);
upsert(CFG, ['rebirthShowBefore', 10]);
await wb.xlsx.writeFile(cpath);
console.log('config: weaponStarterSkill, rebirthShowBefore');
