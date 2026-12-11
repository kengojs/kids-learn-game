// One-time edit of the design tables (2026-12-11, user request):
//  - 小红帽's boss 大灰狼 (faded_wolf, the first tale's chapter boss): hp 745 → 522 (−30%);
//  - story gold (GDD §10.2.1): a right choice, a hands-on moment (tap / drag / timing / read aloud) or a filled word gap
//    in a chapter gives storyMomentGold, finishing reading a main chapter gives storyReadGold; both grow by
//    storyGoldGrowth per chapter number counted across all tales (chapter 1 of 小红帽 = 1).
// Safe to run twice. usage: node tools/content/patch-story-gold.mjs
import ExcelJS from 'exceljs';

{ // the wolf
  const path = 'assets/content-src/regions/xinxin_meadow/region.xlsx', wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(path);
  const ws = wb.getWorksheet('monsters');
  ws.eachRow((r, n) => {
    if (n === 1 || r.getCell(1).value !== 'faded_wolf') return;
    const st = JSON.parse(String(r.getCell(6).value));
    st.hp = 522;
    r.getCell(6).value = JSON.stringify(st);
  });
  await wb.xlsx.writeFile(path);
  console.log('patched', path);
}

{ // config
  const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(path);
  const ws = wb.getWorksheet('config');
  const head = [];
  ws.getRow(1).eachCell((c, i) => { head[i] = String(c.value ?? '').trim(); });
  const descCol = head.findIndex(h => /^(desc|note|说明|备注)$/i.test(h ?? ''));
  const setKey = (key, value, desc) => {
    let row = null;
    ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === key) row = r; });
    if (!row) row = ws.addRow([key]);
    row.getCell(2).value = value;
    if (descCol > 0 && desc) row.getCell(descCol).value = desc;
  };
  setKey('storyMomentGold', 3, '剧情金币：章节里选对一次、完成一次动手（点、拖、看准时机、跟读）或填对一个词，给这么多金币（每处只给一次）');
  setKey('storyReadGold', 20, '剧情金币：读完一章主线故事给这么多金币');
  setKey('storyGoldGrowth', 0.1, '剧情金币：每往后一章（所有故事连起来数）多给 基础 × 这个比例');
  await wb.xlsx.writeFile(path);
  console.log('patched', path);
}
