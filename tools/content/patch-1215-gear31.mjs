import ExcelJS from 'exceljs';
const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const row = (sheet, id) => wb.getWorksheet(sheet).getRows(1, wb.getWorksheet(sheet).rowCount).find(r => r.getCell(1).value === id);
const cell = row('config', 'rerollRate').getCell(2);
const rr = JSON.parse(cell.value);
rr.floor = { green: .03, blue: .034, purple: .038, orange: .043, red: .048, set: .038 };
rr.earlyGrowth = .2;
cell.value = JSON.stringify(rr);
for (const [id, params, lore] of [
  ['legend_t2_grass', { petRatio: .02 }, '每回合开始时勇者回复 3% 体力，出战宠物回复 2% 体力。'],
  ['legend_t6_thunder', { petShare: .5, petTurns: 3 }, '开战获得速度 ×2 的护盾，出战宠物获得一半护盾。'],
  ['legend_t5_moon', { healRatio: .04 }, '击倒敌人时回复 10% 魔力和 4% 体力。'],
]) {
  const r = row('equipment', id), headers = wb.getWorksheet('equipment').getRow(1).values;
  const p = r.getCell(headers.indexOf('effectParams{}'));
  p.value = JSON.stringify({ ...JSON.parse(p.value), ...params });
  r.getCell(headers.indexOf('lore')).value = lore;
}
await wb.xlsx.writeFile(path);
