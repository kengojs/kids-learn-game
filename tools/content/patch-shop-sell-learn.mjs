// One-time edit of the design tables for the 2026-11-19 shop pass (GDD §7.4 商店):
//  - bag items can be sold: config itemSellRate (share of the gold price), itemSellByQuality (items with no gold price),
//    noSellKinds (story keepsakes, keys, eggs);
//  - 书爷爷 teaches skills directly (shop entry skill:<id>, price = skills.learnPoints) instead of selling scrolls;
//  - set gear is not sold any more (shops keep the plain pieces); the set pieces that only came from a shop drop
//    from 三只小猪 monsters now.
// Safe to run twice: rows are upserted by id, shop lists are overwritten, drops are added only once.
// usage: node tools/content/patch-shop-sell-learn.mjs
import ExcelJS from 'exceljs';

const SRC = 'assets/content-src';
async function open(path) { const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(path); return wb; }
const head = ws => { const h = []; ws.getRow(1).eachCell((c, i) => { h[i] = String(c.value).trim(); }); return h; };
function rowOf(ws, id) { let found = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === id) found = r; }); return found; }
function col(ws, name) {
  const h = head(ws); let i = h.indexOf(name);
  if (i < 0) { i = h.length; ws.getRow(1).getCell(i).value = name; }
  return i;
}
function setKey(ws, key, value) { // config sheet: key | value
  let r = rowOf(ws, key);
  if (!r) r = ws.addRow([key]);
  r.getCell(2).value = typeof value === 'object' ? JSON.stringify(value) : value;
}

/* ---- common.xlsx: selling config, skill learn prices ---- */
const cpath = `${SRC}/common.xlsx`, cb = await open(cpath);
const config = cb.getWorksheet('config');
setKey(config, 'itemSellRate', 0.3);
setKey(config, 'itemSellByQuality', { white: 5, green: 15, blue: 40, purple: 100, orange: 250, red: 500 });
setKey(config, 'noSellKinds', ['key', 'memento', 'egg']);
const LEARN = { leaf_blade: 120, heal_song: 260, sword_slash: 100, blade_flurry: 100, hammer_quake: 160, arrow_rain: 160 };
const skills = cb.getWorksheet('skills'), lp = col(skills, 'learnPoints');
skills.eachRow((r, n) => { if (n > 1) r.getCell(lp).value = LEARN[r.getCell(1).value] ?? 0; });
await cb.xlsx.writeFile(cpath);
console.log('patched', cpath);

/* ---- region shops and drops ---- */
const SHOPS = {
  xinxin_meadow: {
    chief: Object.keys(LEARN).map(k => 'skill:' + k),
    smith: ['equip:wood_wand', 'equip:wood_sword', 'equip:thorn_dagger', 'equip:wood_mallet', 'equip:reed_bow'],
  },
  three_pigs: { mason: ['equip:twig_wand', 'equip:straw_bow', 'equip:night_dagger', 'equip:owl_staff'] },
  jack_beanstalk: { peddler: ['equip:pod_bow', 'equip:jack_axe', 'equip:cloud_dagger', 'equip:spoon_hammer'] },
};
const DROPS = {
  three_pigs: {
    huff_pup: [{ item: 'equip:moss_sword', rate: 0.04 }],
    stick_bug: [{ item: 'equip:shell_boots', rate: 0.04 }],
    thief_crow: [{ item: 'equip:moss_hood', rate: 0.04 }],
    angry_bee: [{ item: 'equip:bat_cloak', rate: 0.04 }],
    huff_wolf: [{ item: 'equip:brick_hammer', rate: 0.15 }],
  },
};
for (const region of Object.keys({ ...SHOPS, ...DROPS })) {
  const path = `${SRC}/regions/${region}/region.xlsx`, wb = await open(path);
  const npcs = wb.getWorksheet('npcs'), si = head(npcs).indexOf('shop[]');
  for (const [npc, list] of Object.entries(SHOPS[region] ?? {})) {
    const r = rowOf(npcs, npc);
    if (!r) throw new Error(`${region}: no npc ${npc}`);
    r.getCell(si).value = list.join('|');
  }
  const mons = wb.getWorksheet('monsters'), di = head(mons).indexOf('drops{}');
  for (const [mon, add] of Object.entries(DROPS[region] ?? {})) {
    const r = rowOf(mons, mon);
    if (!r) throw new Error(`${region}: no monster ${mon}`);
    const drops = JSON.parse(String(r.getCell(di).value || '[]'));
    for (const d of add) if (!drops.some(x => x.item === d.item)) drops.splice(1, 0, d);
    r.getCell(di).value = JSON.stringify(drops);
  }
  await wb.xlsx.writeFile(path);
  console.log('patched', path);
}
