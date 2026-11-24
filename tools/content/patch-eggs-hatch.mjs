// One-time edit of the design tables for the 2026-11-19 egg pass (GDD §8 宠物蛋, §4 魔法阶位):
//  - every region names the eggs its monsters can drop (region sheet key `eggs`, "egg_a|egg_b"): only that map's pets;
//  - config eggDropRate / eggDropRateBoss (chance per monster beaten) and hatchQuestions (answers in a row to hatch);
//  - hatching no longer needs mastered knowledge (pets.require cleared) or a magic rank; egg texts say how it hatches.
// Safe to run twice. usage: node tools/content/patch-eggs-hatch.mjs
import ExcelJS from 'exceljs';

const SRC = 'assets/content-src';
async function open(path) { const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(path); return wb; }
const head = ws => { const h = []; ws.getRow(1).eachCell((c, i) => { h[i] = String(c.value).trim(); }); return h; };
function rowOf(ws, id) { let found = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === id) found = r; }); return found; }
function setKey(ws, key, value) {
  let r = rowOf(ws, key);
  if (!r) r = ws.addRow([key]);
  r.getCell(2).value = typeof value === 'object' ? JSON.stringify(value) : value;
}

const EGGS = { xinxin_meadow: ['egg_ember'], three_pigs: ['egg_moth'], jack_beanstalk: ['egg_puddle'] };

const cpath = `${SRC}/common.xlsx`, cb = await open(cpath);
const config = cb.getWorksheet('config');
setKey(config, 'eggDropRate', 0.02);
setKey(config, 'eggDropRateBoss', 0.25);
setKey(config, 'hatchQuestions', 5);
const pets = cb.getWorksheet('pets'), ri = head(pets).indexOf('require{}');
for (const id of ['ember_kit', 'puddle_pal', 'mist_moth']) { const r = rowOf(pets, id); if (r) r.getCell(ri).value = null; }
const items = cb.getWorksheet('items'), di = head(items).indexOf('desc');
const where = Object.fromEntries(Object.entries(EGGS).flatMap(([reg, list]) => list.map(e => [e, reg])));
const NAME = { xinxin_meadow: '小红帽', three_pigs: '三只小猪', jack_beanstalk: '杰克与魔豆' };
for (const [egg, reg] of Object.entries(where)) {
  const r = rowOf(items, egg);
  if (r) r.getCell(di).value = `《${NAME[reg]}》里打怪偶尔掉落；孵化要连续答对 5 道题，答错了蛋还在，可以再孵`;
}
await cb.xlsx.writeFile(cpath);
console.log('patched', cpath);

for (const [region, list] of Object.entries(EGGS)) {
  const path = `${SRC}/regions/${region}/region.xlsx`, wb = await open(path);
  setKey(wb.getWorksheet('region'), 'eggs', list.join('|'));
  await wb.xlsx.writeFile(path);
  console.log('patched', path);
}
