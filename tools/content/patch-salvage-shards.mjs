// One-time edit of common.xlsx for the 2026-12-11 salvage pass (GDD §7.5 分解):
//  - shards from a salvaged piece: max(qualities.shards, ⌈(1 + ⌊level / salvageLevelStep⌋) × salvageQualityMul[quality]⌉),
//    so a better colour counts more the higher the level (it was a flat +shards on top of the level part);
//  - shards sell for a tenth of what they did (itemSellOverride), so salvaging and selling the shards is not worth
//    more than selling the piece.
// Safe to run twice: config keys are upserted.
// usage: node tools/content/patch-salvage-shards.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx';
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const CONFIG = {
  salvageQualityMul: JSON.stringify({ white: 1, green: 1.2, blue: 1.4, purple: 1.6, orange: 2, red: 2.5, set: 1.2 }),
  itemSellOverride: JSON.stringify({ shard_white: 1, shard_green: 2, shard_blue: 4, shard_purple: 10, shard_orange: 25, shard_red: 50 }),
};
const cfg = wb.getWorksheet('config');
for (const [key, value] of Object.entries(CONFIG)) {
  let row = null;
  cfg.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === key) row = r; });
  if (!row) row = cfg.addRow([key, value]); else row.getCell(2).value = value;
}
await wb.xlsx.writeFile(path);
console.log('patched', path);
