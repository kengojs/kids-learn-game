// One-time edit (2026-11-26, GDD §3.5 战前修整): before every chapter battle the child trains on the region's fields, so
// every chapter with a battle needs at least one open field. 绿野仙踪 z1 had none: its first field now opens with z1.
// 小红帽 ch1 is the exception: the first tale's story comes first, the training starts after ch2 gives the first pet
// (user, 2026-11-26), so 青草地 stays at ch2 (this script once moved it to ch1 and now puts it back). Safe to run twice.
// usage: node tools/content/patch-prep-fields.mjs   (then npm run content)
import ExcelJS from 'exceljs';

const OPEN = { xinxin_meadow: { f_grass: 'ch2' }, wizard_oz: { ozf_munchkin: 'z1' } };

for (const [region, fields] of Object.entries(OPEN)) {
  const path = `assets/content-src/regions/${region}/region.xlsx`, wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(path);
  const ws = wb.getWorksheet('battles'), cols = {};
  ws.getRow(1).eachCell((c, i) => { cols[String(c.value).trim()] = i; });
  if (!cols.id || !cols.opensAt) throw new Error(`${path}: battles sheet needs id and opensAt columns`);
  let n = 0;
  ws.eachRow((row, i) => {
    const id = String(row.getCell(cols.id).value ?? '').trim();
    if (i > 1 && fields[id]) { row.getCell(cols.opensAt).value = fields[id]; n++; }
  });
  if (n !== Object.keys(fields).length) throw new Error(`${path}: found ${n} of ${Object.keys(fields).length} fields`);
  await wb.xlsx.writeFile(path);
  console.log('patched', path);
}
