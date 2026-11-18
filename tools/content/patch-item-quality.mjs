// Adds a `quality` column to every items sheet (common + regions) so the bag can sort items by quality like equipment
// (GDD §7.1 背包排序). Safe to run twice: it only fills cells that are empty, so a hand-set quality is kept.
// usage: node tools/content/patch-item-quality.mjs
import ExcelJS from 'exceljs';

const SRC = 'assets/content-src';
const QUALITY = {
  potion_m: 'green', reroll_stone: 'green', book_leaf_blade: 'green', book_sword_slash: 'green', book_blade_flurry: 'green',
  memento_feather: 'green', memento_ribbon: 'green',
  book_heal_song: 'blue', book_hammer_quake: 'blue', book_arrow_rain: 'blue',
  egg_ember: 'purple', egg_puddle: 'purple', egg_moth: 'purple', life_gourd: 'purple',
  evo_stone: 'orange', forget_glass: 'orange',
};
const head = ws => { const h = []; ws.getRow(1).eachCell((c, i) => { h[i] = String(c.value).trim(); }); return h; };
const json = v => { try { return v ? JSON.parse(String(v)) : null; } catch { return null; } };

for (const path of [`${SRC}/common.xlsx`, ...['xinxin_meadow', 'three_pigs', 'misty_forest'].map(id => `${SRC}/regions/${id}/region.xlsx`)]) {
  const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(path);
  const ws = wb.getWorksheet('items');
  if (!ws) continue;
  let h = head(ws), qi = h.indexOf('quality');
  if (qi < 0) { qi = h.length; ws.getRow(1).getCell(qi).value = 'quality'; ws.getRow(1).getCell(qi).font = { bold: true }; }
  const vi = h.indexOf('value{}');
  let n = 0;
  ws.eachRow((r, i) => {
    if (i === 1 || !r.getCell(1).value || r.getCell(qi).value) return;
    const id = String(r.getCell(1).value);
    // shards are their own quality; anything not listed is white
    r.getCell(qi).value = json(vi > 0 ? r.getCell(vi).value : null)?.quality ?? QUALITY[id] ?? 'white';
    n++;
  });
  await wb.xlsx.writeFile(path);
  console.log('patched', path, n, 'items');
}
