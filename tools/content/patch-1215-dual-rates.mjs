import ExcelJS from 'exceljs';
const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
function find(sheet, id) {
  const ws = wb.getWorksheet(sheet);
  return ws.getRows(1, ws.rowCount).find(r => r.getCell(1).value === id);
}
function update(key, fn) {
  const cell = find('config', key).getCell(2);
  cell.value = JSON.stringify(fn(JSON.parse(cell.value)));
}
for (const id of ['crit_rate','combo_rate','spell_crit_rate','spell_combo_rate','pierce_rate','splash_rate','counter_rate']) {
  find('attributes', id).getCell(6).value = 'none';
}
find('attributes', 'res_all').getCell(6).value = .7;
find('attributes', 'debuff_res').getCell(6).value = .8;
update('rerollRate', r => ({ ...r, attrs: [...new Set([...r.attrs, 'spell_combo_rate'])] }));
update('rerollPool', pool => [...new Set([...pool, 'spell_combo_rate'])]);
// Use the base's level: variations of the same base must never lose stats on a higher drop roll.
update('mainRows', m => ({ ...m, earlyBase: [[1, 1.12], [5, 1.12], [10, 1.06], [15, 1]] }));
const line = 'spell_crit_combo';
const fields = [line, '法暴连', '魔法', 'spell_crit_rate|spell_combo_rate', '', 'fire|water|wind|thunder', '法术暴击率和法术连击率'];
const previous = find('dir_lines', line);
if (previous) previous.values = fields;
else wb.getWorksheet('dir_lines').addRow(fields);
for (const id of ['fire','water','wind','thunder']) {
  const cell = find('set_affixes', id).getCell(11);
  cell.value = [...new Set([...cell.value.split('|'), line])].join('|');
}
await wb.xlsx.writeFile(path);
