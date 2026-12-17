// One-time edit (2026-12-17, user: 只删除书，保留宠物和装备，后期用作其他故事): book 11 彩虹谷 is retired.
// Its pets, eggs, 七彩铃铛 and 虹光套装 already live in common.xlsx and stay. The 11 rv_gear pieces lived in the book's own
// region.xlsx, so before its folder is deleted they move to 绿野仙踪 (region → wizard_oz) and old saves keep them.
// No shop sells them: they wait for the story that will use them.
// Safe to run twice: rows are upserted by id.
// usage: git show <commit>:assets/content-src/regions/rainbow_valley/region.xlsx > rv.xlsx
//        node tools/content/patch-remove-rainbow-valley.mjs rv.xlsx
import ExcelJS from 'exceljs';

const SRC = 'assets/content-src', from = process.argv[2];
if (!from) throw new Error('usage: node tools/content/patch-remove-rainbow-valley.mjs <rainbow_valley region.xlsx>');
async function open(path) { const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(path); return wb; }
const head = ws => { const h = []; ws.getRow(1).eachCell((c, i) => { h[i] = String(c.value).trim(); }); return h; };
function rowOf(ws, id) { let found = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === id) found = r; }); return found; }

const ozPath = `${SRC}/regions/wizard_oz/region.xlsx`;
const oz = await open(ozPath), oeq = oz.getWorksheet('equipment'), oh = head(oeq);
const rv = await open(from), req = rv.getWorksheet('equipment'), rh = head(req);
let moved = 0;
req.eachRow((r, n) => {
  const id = r.getCell(1).value;
  if (n === 1 || typeof id !== 'string' || !id.startsWith('rv_')) return;
  const dst = rowOf(oeq, id) ?? oeq.addRow([]);
  rh.forEach((k, i) => {
    if (!k) return;
    const j = oh.indexOf(k);
    if (j < 0) throw new Error(`wizard_oz equipment has no column ${k}`);
    dst.getCell(j).value = k === 'region' ? 'wizard_oz' : r.getCell(i).value;
  });
  moved++;
});
await oz.xlsx.writeFile(ozPath);
console.log(`moved ${moved} rainbow_valley equipment rows to ${ozPath}`);
