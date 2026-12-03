// One-time edit of the design tables (2026-12-03): the hero has two looks, a boy (短发) and a girl (马尾); the other
// four looks are gone (a save that had one shows the boy). Hair, robe and cape colours are picked from the new sheet
// heroColors (GDD §2 创建勇者, design/ASSETS.md 主角换色): part, slot (0–7), name, color. Slot 0 of each part is the
// picture's own colour (color left empty). Safe to run twice.
// usage: node tools/content/patch-hero-looks.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);

const KEEP = new Set(['avatar_01', 'avatar_02']);
const av = wb.getWorksheet('avatars');
for (let n = av.rowCount; n > 1; n--) if (!KEEP.has(String(av.getRow(n).getCell(1).value))) av.spliceRows(n, 1);

const COLORS = {
  hair: [['原色', ''], ['棕', '#8a4a2a'], ['黑', '#2a2430'], ['金', '#e8c25a'], ['红', '#c4462c'], ['银', '#d7d9e0'], ['蓝', '#4a78c8'], ['粉', '#e889b0']],
  clothes: [['原色', ''], ['红', '#c03a3a'], ['绿', '#3f8f4a'], ['紫', '#7a4ab0'], ['黑', '#3a3640'], ['白', '#e8e4da'], ['橙', '#e07a2a'], ['青', '#2a9a9a']],
  cape: [['原色', ''], ['蓝', '#3a5ac0'], ['绿', '#3f8f4a'], ['紫', '#7a4ab0'], ['金', '#e0b030'], ['黑', '#3a3640'], ['白', '#e8e4da'], ['粉', '#e07aa0']],
};
if (wb.getWorksheet('heroColors')) wb.removeWorksheet(wb.getWorksheet('heroColors').id);
const ws = wb.addWorksheet('heroColors');
ws.addRow(['part', 'slot', 'name', 'color']);
for (const [part, list] of Object.entries(COLORS)) list.forEach(([name, color], slot) => ws.addRow([part, slot, name, color]));

await wb.xlsx.writeFile(path);
console.log('patched', path);
