// One-time edit for story 001 (production/epics/yuling-yongzhe/story-001-remove-misty-forest.md): 迷雾森林 is retired.
// Before its folder is deleted, the pieces players may own move to 三只小猪 so old saves keep them:
// - its 7 equipment rows move to three_pigs (region → three_pigs); 泥瓦匠阿土 sells the 6 white pieces, so the
//   迷雾行者套 set stays collectable; 迷雾提灯 (orange) is kept for owners but has no source any more
// - the potions only 护林员阿杉 sold (复苏铃, 彩虹药水) go to 李伯伯
// - 雾翅蛾 (a common pet) loses the forest's name in its line
// Safe to run twice: rows are upserted by id and shop lists keep each entry once.
// usage: node tools/content/patch-remove-misty-forest.mjs   (then delete assets/content-src/regions/misty_forest/)
import ExcelJS from 'exceljs';
import { existsSync } from 'node:fs';

const SRC = 'assets/content-src';
async function open(path) { const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(path); return wb; }
const head = ws => { const h = []; ws.getRow(1).eachCell((c, i) => { h[i] = String(c.value).trim(); }); return h; };
function rowOf(ws, id) { let found = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === id) found = r; }); return found; }

const forestPath = `${SRC}/regions/misty_forest/region.xlsx`, pigsPath = `${SRC}/regions/three_pigs/region.xlsx`;
const pigs = await open(pigsPath), peq = pigs.getWorksheet('equipment'), ph = head(peq);

if (existsSync(forestPath)) {
  const forest = await open(forestPath), feq = forest.getWorksheet('equipment'), fh = head(feq);
  feq.eachRow((r, n) => {
    if (n === 1) return;
    const id = r.getCell(1).value;
    const dst = rowOf(peq, id) ?? peq.addRow([]);
    fh.forEach((k, i) => { if (!k) return; const j = ph.indexOf(k); if (j < 0) throw new Error(`three_pigs equipment has no column ${k}`);
      dst.getCell(j).value = k === 'region' ? 'three_pigs' : r.getCell(i).value; });
  });
} else console.log('misty_forest already gone: equipment rows left as they are');

const SHOP_ADD = {
  mason: ['equip:moss_hood', 'equip:shell_boots', 'equip:bat_cloak', 'equip:moss_sword', 'equip:night_dagger', 'equip:owl_staff'],
  farmer: ['revive_bell', 'rainbow_potion'],
};
const npcs = pigs.getWorksheet('npcs'), si = head(npcs).indexOf('shop[]');
for (const [npc, add] of Object.entries(SHOP_ADD)) {
  const r = rowOf(npcs, npc);
  if (!r) throw new Error(`three_pigs: no npc ${npc}`);
  const list = String(r.getCell(si).value ?? '').split('|').filter(Boolean);
  for (const x of add) if (!list.includes(x)) list.push(x);
  r.getCell(si).value = list.join('|');
}
await pigs.xlsx.writeFile(pigsPath);
console.log('patched', pigsPath);

const cpath = `${SRC}/common.xlsx`, cb = await open(cpath), pets = cb.getWorksheet('pets'), di = head(pets).indexOf('desc');
const moth = rowOf(pets, 'mist_moth');
if (moth) moth.getCell(di).value = '雾里的小精灵，会给主人披上雾纱';
await cb.xlsx.writeFile(cpath);
console.log('patched', cpath);
