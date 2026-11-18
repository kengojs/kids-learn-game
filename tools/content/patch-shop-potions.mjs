// One-time edit of the design tables for the 2026-11-18 shop and potion pass (GDD §6.4 药品, §7.4 商店):
// the potion line (HP / MP in three steps, a cure, a pet revive, a full restore), forge and reroll stones off every
// shop (they only come from battles and rewards), shop lists tidied (the hunter sells gear only, the books go to
// 书爷爷). Safe to run twice: rows are upserted by id and shop lists are overwritten.
// usage: node tools/content/patch-shop-potions.mjs
import ExcelJS from 'exceljs';

const SRC = 'assets/content-src';
async function open(path) { const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(path); return wb; }
const head = ws => { const h = []; ws.getRow(1).eachCell((c, i) => { h[i] = String(c.value).trim(); }); return h; };
function rowOf(ws, id) { let found = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === id) found = r; }); return found; }
/** upsert a row by id (first column); obj keys are header names */
function put(ws, obj) {
  const h = head(ws);
  let r = rowOf(ws, obj.id);
  if (!r) r = ws.addRow([]);
  for (const [k, v] of Object.entries(obj)) {
    const i = h.indexOf(k);
    if (i < 0) throw new Error(`items sheet has no column ${k}`);
    r.getCell(i).value = v && typeof v === 'object' ? JSON.stringify(v) : v;
  }
}

/* ---- common.xlsx: the potions and the two stones ---- */
const cpath = `${SRC}/common.xlsx`, cb = await open(cpath), items = cb.getWorksheet('items');
// short lines (they sit next to two price buttons); the question rule is in the item's info pop-up (ui/info.ts)
const BAG = '背包里喝时勇者和宠物都回复';
const POTIONS = [
  { id: 'potion_s', name: '小回复药', emoji: '🧪', price: 20, value: { heal: 0.3 }, desc: `回复 30% 体力；${BAG}`, quality: 'white' },
  { id: 'potion_m', name: '回复药', emoji: '🍶', price: 60, value: { heal: 0.6 }, desc: `回复 60% 体力；${BAG}`, quality: 'green' },
  { id: 'potion_l', name: '大回复药', emoji: '💖', price: 150, value: { heal: 1 }, desc: `体力回满；${BAG}`, quality: 'blue' },
  { id: 'ether', name: '小魔力水', emoji: '🔷', price: 30, value: { mp: 0.4 }, desc: `回复 40% 魔力；${BAG}`, quality: 'white' },
  { id: 'ether_l', name: '魔力水', emoji: '💧', price: 90, value: { mp: 1 }, desc: `魔力回满；${BAG}`, quality: 'green' },
  { id: 'cure_tea', name: '清心茶', emoji: '🍵', price: 25, value: { cure: 1 }, desc: '解除点燃、眩晕、攻击降低；只能在战斗里用', quality: 'white' },
  { id: 'revive_bell', name: '复苏铃', emoji: '🔔', price: 120, value: { revive: 0.5 }, desc: '叫醒累倒的宠物，带一半体力回来；只能在战斗里用', quality: 'blue' },
  { id: 'rainbow_potion', name: '彩虹药水', emoji: '🌈', price: 300, value: { heal: 1, mp: 1 }, desc: `体力和魔力都回满；${BAG}`, quality: 'purple' },
];
for (const p of POTIONS) put(items, { id: p.id, name: p.name, emoji: p.emoji, kind: 'potion', price: p.price, points: 0, 'value{}': p.value, desc: p.desc, quality: p.quality });
// the gourd's shop line is short too; its full rule is in the item pop-up (ui/info.ts) and GDD §5.6
put(items, { id: 'life_gourd', desc: '存起 10000 点恢复力，每场战斗后自动给勇者和宠物补满' });
// the stones are not sold any more (price 0 = no buy button anywhere)
put(items, { id: 'forge_stone', price: 0, points: 0, desc: '强化装备用。商店不卖：打怪掉落、首领、升级奖励和签到会给' });
put(items, { id: 'reroll_stone', price: 0, points: 0, desc: '洗练装备词条用。商店不卖：打怪掉落、首领和升级奖励会给' });
await cb.xlsx.writeFile(cpath);
console.log('patched', cpath);

/* ---- region shops: potions by region, gear sorted by level, no stones ---- */
const SHOPS = {
  xinxin_meadow: {
    chief: ['book_leaf_blade', 'book_heal_song', 'book_sword_slash', 'book_blade_flurry', 'book_hammer_quake', 'book_arrow_rain'],
    smith: ['equip:wood_wand', 'equip:straw_hat', 'equip:cloth_robe', 'equip:leaf_gloves', 'equip:grass_boots', 'equip:wood_sword', 'equip:thorn_dagger', 'equip:wood_mallet', 'equip:reed_bow'],
    grocer: ['potion_s', 'potion_m', 'ether', 'life_gourd'],
  },
  // 迷雾森林 is retired (patch-remove-misty-forest.mjs): its potions and gear are sold here now
  three_pigs: {
    farmer: ['potion_s', 'potion_m', 'potion_l', 'ether', 'ether_l', 'cure_tea', 'life_gourd', 'revive_bell', 'rainbow_potion'],
    mason: ['equip:twig_wand', 'equip:hay_vest', 'equip:brick_helm', 'equip:straw_bow', 'equip:brick_hammer',
      'equip:moss_hood', 'equip:shell_boots', 'equip:bat_cloak', 'equip:moss_sword', 'equip:night_dagger', 'equip:owl_staff'],
  },
};
for (const [region, shops] of Object.entries(SHOPS)) {
  const path = `${SRC}/regions/${region}/region.xlsx`, wb = await open(path), ws = wb.getWorksheet('npcs');
  const si = head(ws).indexOf('shop[]');
  for (const [npc, list] of Object.entries(shops)) {
    const r = rowOf(ws, npc);
    if (!r) throw new Error(`${region}: no npc ${npc}`);
    r.getCell(si).value = list.join('|');
  }
  await wb.xlsx.writeFile(path);
  console.log('patched', path);
}
