// One-time edit of the design tables for the 2026-11-18 five-systems pass (GDD §2.2, §6, §7, §8):
// weapon types + physical skills, level milestone rewards, attribute points, forge without guard gems,
// pet exp curve and the forge / drop constants moved out of the code. Safe to run twice (it checks first).
// usage: node tools/content/patch-five-systems.mjs
import ExcelJS from 'exceljs';

const SRC = 'assets/content-src';
async function open(path) { const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(path); return wb; }
const head = ws => { const h = []; ws.getRow(1).eachCell((c, i) => { h[i] = String(c.value).trim(); }); return h; };
function col(ws, name, after) {
  const h = head(ws); let i = h.indexOf(name);
  if (i < 0) { i = h.length; ws.getRow(1).getCell(i).value = name; ws.getRow(1).getCell(i).font = { bold: true }; }
  return i;
}
function rowOf(ws, id) { let found = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === id) found = r; }); return found; }
/** upsert a row by id (first column); obj keys are header names */
function put(ws, obj) {
  const h = head(ws), keys = Object.keys(obj);
  for (const k of keys) if (!h.includes(k)) col(ws, k);
  const hh = head(ws);
  let r = rowOf(ws, obj[hh[1]]);
  if (!r) r = ws.addRow([]);
  for (const k of keys) { const v = obj[k]; r.getCell(hh.indexOf(k)).value = v && typeof v === 'object' ? JSON.stringify(v) : v; }
}
function removeRows(ws, pred) {
  for (let n = ws.rowCount; n >= 2; n--) if (pred(ws.getRow(n))) ws.spliceRows(n, 1);
}
function setKV(ws, key, value) {
  let r = null; ws.eachRow((row, n) => { if (n > 1 && row.getCell(1).value === key) r = row; });
  if (!r) r = ws.addRow([key]);
  r.getCell(2).value = typeof value === 'object' ? JSON.stringify(value) : value;
}

/* ================= common.xlsx ================= */
const cpath = `${SRC}/common.xlsx`, cb = await open(cpath);

// config: the constants that were in the code, and the new rules
const conf = cb.getWorksheet('config');
const CONFIG = {
  enhanceLinear: 0.08, enhanceSquare: 0.004,          // enhance stat multiplier 1 + a·lv + b·lv²
  enhanceStoneEvery: 3, enhanceGoldQualityStep: 0.5,  // stones = ceil(target / every); gold × (1 + step × quality index)
  enhanceSafeLevel: 6, enhanceFailDrop: 1,            // a failed try to reach ≤ safe keeps the level; above it drops by failDrop
  affixQualityStep: 0.3,                              // affix value × (1 + step × quality index)
  shardPerEnhance: 3,                                 // salvage: quality shards + floor(enhance / this)
  dropQuality: { white: 70, green: 22, blue: 7, purple: 1 },
  petExpBase: 58, petExpPow: 2, petLevelLead: 5, eggLevelRatio: 0.5,
  pointsPerLevel: 1, petPointsPerLevel: 1,
  pointStats: { hp: 12, atk: 2, def: 1.5, spd: 0.5, mp: 4 },
  pointResetStones: 1, rebirthPointKeep: 0.3,
  gemRefund: { gem_1: 300, gem_2: 1200, gem_3: 4000, gem_4: 12000 },
  skillLevelPower: 0.08,
};
for (const [k, v] of Object.entries(CONFIG)) setKV(conf, k, v);

// items: guard gems go (old saves get their gold back); two more eggs for the level rewards; skill books
const items = cb.getWorksheet('items');
removeRows(items, r => /^gem_\d$/.test(String(r.getCell(1).value)));
put(items, { id: 'egg_puddle', name: '泡泡蛙的蛋', emoji: '🥚', kind: 'egg', price: 0, points: 0, 'value{}': { pet: 'puddle_pal' }, desc: '孵化需要掌握 10 个单词' });
put(items, { id: 'egg_moth', name: '雾翅蛾的蛋', emoji: '🥚', kind: 'egg', price: 0, points: 0, 'value{}': { pet: 'mist_moth' }, desc: '孵化需要掌握 3 个句子' });
const BOOKS = { sword_slash: ['剑气斩', 100, '📕'], blade_flurry: ['疾风连刺', 100, '📙'], hammer_quake: ['震地锤', 160, '📒'], arrow_rain: ['箭雨', 160, '📓'] };
for (const [sk, [name, pts, emoji]] of Object.entries(BOOKS))
  put(items, { id: 'book_' + sk, name: '技能书·' + name, emoji, kind: 'book', price: 0, points: pts, 'value{}': { skill: sk }, desc: '学会' + name });

// skills: a weapon column (blank = any weapon); four physical skills
const skills = cb.getWorksheet('skills');
col(skills, 'weapon');
put(skills, { id: 'strike', name: '武器敲击', emoji: '🪄' });
const SK = [
  { id: 'sword_slash', name: '剑气斩', emoji: '⚔️', element: 'none', target: 'single', power: 1.55, mpCost: 6, cooldown: 0, 'effects{}': [], unlockRank: 'r0', unlockLevel: 1, pointsPerLevel: 80, fx: 'slash', desc: '要拿剑。挥出一道剑气，单体伤害', weapon: 'sword' },
  { id: 'blade_flurry', name: '疾风连刺', emoji: '🗡️', element: 'wind', target: 'single', power: 1.35, mpCost: 5, cooldown: 0, 'effects{}': [{ kind: 'pierce', value: 0.3 }], unlockRank: 'r0', unlockLevel: 1, pointsPerLevel: 80, fx: 'leaf', desc: '要拿短刀。快速连刺，无视三成防御', weapon: 'blade' },
  { id: 'hammer_quake', name: '震地锤', emoji: '🔨', element: 'earth', target: 'all', power: 1.0, mpCost: 11, cooldown: 0, 'effects{}': [{ kind: 'stun', value: 1, turns: 1, chance: 0.2 }], unlockRank: 'r0', unlockLevel: 1, pointsPerLevel: 100, fx: 'crack', desc: '要拿锤子。砸地震动全体敌人，可能晕眩', weapon: 'hammer' },
  { id: 'arrow_rain', name: '箭雨', emoji: '🏹', element: 'none', target: 'all', power: 0.95, mpCost: 9, cooldown: 0, 'effects{}': [], unlockRank: 'r0', unlockLevel: 1, pointsPerLevel: 100, fx: 'seeds', desc: '要拿弓。箭像雨一样落下，打全体', weapon: 'bow' },
];
for (const s of SK) put(skills, s);

// equipment: weapon type column; four early weapons (one of each new type)
const eq = cb.getWorksheet('equipment');
col(eq, 'wtype');
put(eq, { id: 'wood_wand', wtype: 'staff' });
put(eq, { id: 'grass_wand', wtype: 'staff' });
const W1 = [
  { id: 'wood_sword', name: '木剑', emoji: '🗡️', slot: 'weapon', quality: 'white', 'stats{}': { atk: 8, crit_rate: 0.03 }, price: 90, region: 'xinxin_meadow', level: 2, wtype: 'sword' },
  { id: 'thorn_dagger', name: '荆棘短刀', emoji: '🔪', slot: 'weapon', quality: 'white', 'stats{}': { atk: 6, spd: 2, combo_rate: 0.04 }, price: 110, region: 'xinxin_meadow', level: 3, spread: 0.1, wtype: 'blade' },
  { id: 'wood_mallet', name: '木槌', emoji: '🔨', slot: 'weapon', quality: 'white', 'stats{}': { atk: 12, pierce_rate: 0.04 }, price: 140, region: 'xinxin_meadow', level: 4, spread: 0.25, wtype: 'hammer' },
  { id: 'reed_bow', name: '芦苇弓', emoji: '🏹', slot: 'weapon', quality: 'white', 'stats{}': { atk: 9, splash_rate: 0.05 }, price: 140, region: 'xinxin_meadow', level: 5, wtype: 'bow' },
];
for (const w of W1) put(eq, w);

// level rewards: milestone items / gold at 5, 10, 15 … 100 (the skill rows stay)
const lr = cb.getWorksheet('level_rewards');
col(lr, 'items{}'); col(lr, 'gold');
const ROT = [
  { 'items{}': { forge_stone: 3 } }, { 'items{}': { reroll_stone: 2 } }, { 'items{}': { egg_puddle: 1 } }, { gold: 500 },
  { 'items{}': { forge_stone: 5 } }, { 'items{}': { reroll_stone: 3 } }, { 'items{}': { egg_moth: 1 } }, { gold: 1500 },
  { 'items{}': { forge_stone: 7 } }, { 'items{}': { reroll_stone: 4 } }, { 'items{}': { egg_ember: 1 } }, { gold: 3000 },
  { 'items{}': { forge_stone: 9 } }, { 'items{}': { reroll_stone: 5 } }, { 'items{}': { forge_stone: 10, reroll_stone: 3 } }, { gold: 5000 },
  { 'items{}': { forge_stone: 12 } }, { 'items{}': { reroll_stone: 6 } }, { 'items{}': { forge_stone: 14, reroll_stone: 4 } }, { gold: 10000 },
];
ROT.forEach((r, i) => put(lr, { level: 5 * (i + 1), ...r }));
await cb.xlsx.writeFile(cpath);
console.log('patched', cpath);

/* ================= regions ================= */
const noGem = s => String(s ?? '').split('|').filter(x => x && !/^gem_\d$/.test(x));
const REG = {
  xinxin_meadow: { shop: { smith: ['equip:wood_sword', 'equip:thorn_dagger', 'equip:wood_mallet', 'equip:reed_bow', 'book_sword_slash', 'book_blade_flurry', 'book_hammer_quake', 'book_arrow_rain'] }, wtype: {}, equip: [] },
  three_pigs: {
    shop: { mason: ['equip:straw_bow', 'equip:brick_hammer'] }, wtype: { twig_wand: 'staff', brick_trowel: 'hammer' },
    equip: [
      { id: 'straw_bow', name: '稻草弓', emoji: '🏹', slot: 'weapon', quality: 'white', 'stats{}': { atk: 17, splash_rate: 0.06 }, price: 420, region: 'three_pigs', level: 7, wtype: 'bow' },
      { id: 'brick_hammer', name: '砖块锤', emoji: '🔨', slot: 'weapon', quality: 'white', 'stats{}': { atk: 26, pierce_rate: 0.05 }, price: 560, region: 'three_pigs', level: 9, spread: 0.25, wtype: 'hammer' },
    ],
  },
  misty_forest: {
    shop: { tinker: ['equip:moss_sword', 'equip:night_dagger'] }, wtype: { owl_staff: 'staff' },
    equip: [
      { id: 'moss_sword', name: '苔石剑', emoji: '🗡️', slot: 'weapon', quality: 'white', 'stats{}': { atk: 24, crit_rate: 0.04 }, price: 640, region: 'misty_forest', level: 10, wtype: 'sword' },
      { id: 'night_dagger', name: '夜风短刀', emoji: '🔪', slot: 'weapon', quality: 'white', 'stats{}': { atk: 20, spd: 3, combo_rate: 0.06 }, price: 700, region: 'misty_forest', level: 11, spread: 0.1, wtype: 'blade' },
    ],
  },
};
for (const [id, p] of Object.entries(REG)) {
  const path = `${SRC}/regions/${id}/region.xlsx`, wb = await open(path);
  // guard gems out of every cell: shops drop them, rewards and boss drops become forge stones
  wb.eachSheet(ws => ws.eachRow((r, n) => { if (n === 1) return; r.eachCell(c => {
    if (typeof c.value !== 'string' || !c.value.includes('gem_')) return;
    c.value = c.value.replace(/\{"item":"gem_\d","rate":1,"min":1,"max":1\}/g, '{"item":"forge_stone","rate":1,"min":3,"max":3}')
      .replace(/"gem_\d":(\d+)/g, (_, k) => `"forge_stone":${2 * Number(k)}`);
  }); }));
  const npcs = wb.getWorksheet('npcs'), hs = head(npcs), si = hs.indexOf('shop[]');
  npcs.eachRow((r, n) => { if (n === 1) return; const list = noGem(r.getCell(si).value), add = p.shop[r.getCell(1).value] ?? [];
    for (const x of add) if (!list.includes(x)) list.push(x);
    r.getCell(si).value = list.join('|'); });
  const eqs = wb.getWorksheet('equipment'); col(eqs, 'wtype');
  for (const [k, v] of Object.entries(p.wtype)) put(eqs, { id: k, wtype: v });
  for (const e of p.equip) put(eqs, e);
  await wb.xlsx.writeFile(path);
  console.log('patched', path);
}
