// One-time edit of the design tables for the 2026-11-18 second pass (GDD §6.1, §7.1, §7.4, §8.1, §8.2):
// paid point resets, drop enhance + extra affixes, equipment sets, the equipment stat budget, config-driven pet
// evolution with branches, and the two special items. Safe to run twice (every write is an upsert).
// usage: node tools/content/patch-evolve-sets.mjs
import ExcelJS from 'exceljs';

const SRC = 'assets/content-src';
async function open(path) { const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(path); return wb; }
const head = ws => { const h = []; ws.getRow(1).eachCell((c, i) => { h[i] = String(c.value).trim(); }); return h; };
function col(ws, name) {
  const h = head(ws); let i = h.indexOf(name);
  if (i < 0) { i = h.length; ws.getRow(1).getCell(i).value = name; ws.getRow(1).getCell(i).font = { bold: true }; }
  return i;
}
function rowOf(ws, id) { let found = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === id) found = r; }); return found; }
/** upsert a row by id (first column); obj keys are header names */
function put(ws, obj) {
  for (const k of Object.keys(obj)) col(ws, k);
  const hh = head(ws);
  let r = rowOf(ws, obj[hh[1]]);
  if (!r) r = ws.addRow([]);
  for (const [k, v] of Object.entries(obj)) r.getCell(hh.indexOf(k)).value = v && typeof v === 'object' ? JSON.stringify(v) : v;
}
function sheet(wb, name, cols) {
  let ws = wb.getWorksheet(name);
  if (!ws) { ws = wb.addWorksheet(name); cols.forEach((c, i) => { ws.getRow(1).getCell(i + 1).value = c; ws.getRow(1).getCell(i + 1).font = { bold: true }; }); }
  return ws;
}
function setKV(ws, key, value) {
  let r = null; ws.eachRow((row, n) => { if (n > 1 && row.getCell(1).value === key) r = row; });
  if (!r) r = ws.addRow([key]);
  r.getCell(2).value = typeof value === 'object' ? JSON.stringify(value) : value;
}
function delKV(ws, key) { for (let n = ws.rowCount; n >= 2; n--) if (ws.getRow(n).getCell(1).value === key) ws.spliceRows(n, 1); }
const json = v => { try { return v ? JSON.parse(String(v)) : null; } catch { return null; } };

/* ================= common.xlsx ================= */
const cpath = `${SRC}/common.xlsx`, cb = await open(cpath);

// ---- config ----
const conf = cb.getWorksheet('config');
delKV(conf, 'pointResetStones');
const BUDGET = {
  'weapon:staff': { atk: 0.40 }, 'weapon:sword': { atk: 0.44 }, 'weapon:blade': { atk: 0.34, spd: 0.2 },
  'weapon:hammer': { atk: 0.50 }, 'weapon:bow': { atk: 0.38 },
  head: { hp: 0.25, def: 0.38 }, body: { hp: 0.35, def: 0.5 }, hands: { atk: 0.12, def: 0.15 },
  feet: { def: 0.25, spd: 0.12 }, acc: { hp: 0.15, atk: 0.1, def: 0.1, spd: 0.15 },
};
const CONFIG = {
  pointResetGold: 50, pointResetPoints: 5, pointResetItems: { forget_glass: 1 },   // × the character's level
  dropEnhance: { 0: 60, 1: 18, 2: 12, 3: 3, 4: 2, 5: 2, 6: 2, 7: 1 },                // weights of a dropped piece's +N
  dropAffixChance: 0.35, dropAffixCapBase: 1, dropAffixCapStep: 1,                    // extra affixes: cap = base + step × quality index
  equipBudget: BUDGET, equipBudgetTolerance: 0.1,                                     // white piece flat stat = share × hero base stat at its level
};
for (const [k, v] of Object.entries(CONFIG)) setKV(conf, k, v);

// ---- items: the two special items (not sold anywhere) ----
const items = cb.getWorksheet('items');
put(items, { id: 'forget_glass', name: '忘却沙漏', emoji: '⏳', kind: 'material', price: 0, points: 0, 'value{}': {}, desc: '重置属性点要用。童话首领必掉，野怪偶尔掉，升级里程碑也会给' });
put(items, { id: 'evo_stone', name: '进化石', emoji: '💎', kind: 'material', price: 0, points: 0, 'value{}': {}, desc: '宠物进化要用。童话首领必掉，野怪偶尔掉，升级里程碑也会给' });

// ---- level rewards: evolution stones every 10 levels, hourglasses at 15 / 35 / 55 / 75 / 95 ----
const lr = cb.getWorksheet('level_rewards'), lh = head(lr), li = lh.indexOf('items{}');
lr.eachRow((r, n) => {
  if (n === 1) return;
  const lv = Number(r.getCell(1).value), it = json(r.getCell(li).value) ?? {};
  if (lv % 10 === 0) it.evo_stone = lv >= 50 ? 2 : 1;
  if ([15, 35, 55, 75, 95].includes(lv)) it.forget_glass = 1;
  if (Object.keys(it).length) r.getCell(li).value = JSON.stringify(it);
});

// ---- skills for the evolved pets ----
const skills = cb.getWorksheet('skills');
const SK = [
  { id: 'flame_dash', name: '烈焰冲', emoji: '🔥', element: 'fire', target: 'single', power: 1.5, mpCost: 9, fx: 'ember', desc: '浑身着火冲向敌人，单体火伤害' },
  { id: 'tide_wave', name: '潮汐浪', emoji: '🌊', element: 'water', target: 'all', power: 1.25, mpCost: 14, fx: 'wave', desc: '掀起一道大浪，打全体敌人' },
  { id: 'gale_storm', name: '风暴卷', emoji: '🌪️', element: 'wind', target: 'all', power: 1.3, mpCost: 14, fx: 'gust', desc: '卷起一阵风暴，打全体敌人' },
];
for (const s of SK) put(skills, { cooldown: 0, 'effects{}': [], unlockRank: 'r0', unlockLevel: 1, pointsPerLevel: 80, weapon: '', ...s });

// ---- pets: the evolved forms; the old evolvesTo / evolveLevel columns go (the evolutions table replaces them) ----
const pets = cb.getWorksheet('pets');
for (const name of ['evolveLevel', 'evolvesTo']) { const i = head(pets).indexOf(name); if (i > 0) pets.spliceColumns(i, 1); }
const petRow = id => { const r = rowOf(pets, id), h = head(pets); return Object.fromEntries(h.map((k, i) => [k, r?.getCell(i).value]).filter(([k]) => k)); };
// evolution needs only level, items, gold and study points (no words): the sprout bunny's old colour-words gate goes
put(pets, { id: 'sprout_bunny', 'require{}': '' });
put(pets, { id: 'bloom_bunny', 'require{}': '' });

const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
const scale = (o, m) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof m === 'number' ? r1(v * m) : r1(v * (m[k] ?? 1))]));
const passiveUp = (o, m, extra = {}) => { const p = Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v < 1 ? r2(v * m) : Math.round(v * m)])); for (const [k, v] of Object.entries(extra)) p[k] = (p[k] ?? 0) + v; return p; };
const ATK = { stats: { hp: 2.3, atk: 2.6, def: 2.2, spd: 2.5 }, growth: { hp: 1.55, atk: 1.7, def: 1.5, spd: 1.6 } };
const DEF = { stats: { hp: 2.6, atk: 2.3, def: 2.6, spd: 2.3 }, growth: { hp: 1.7, atk: 1.55, def: 1.7, spd: 1.5 } };
// [base, stage 1 (id, name, emoji, skill, desc) | null = already in the table, [line A], [line B]]
const LINES = [
  ['sprout_bunny', null,
    ['grove_bunny', '森语兔', '🌿', 'earth', 'vine_bind', '草木之路', DEF, { def: 10 }, '花冠兔走上草木之路：头上长满叶子和小藤蔓，能听懂森林说话'],
    ['volt_bunny', '雷耳兔', '⚡', 'thunder', 'spark', '雷电之路', ATK, { crit_rate: 0.08 }, '花冠兔走上雷电之路：耳朵尖闪着电光，跑起来噼啪响']],
  ['ember_kit', ['flare_fox', '炎尾狐', '🔥', 'flame_dash', '火花狐长大了：整条尾巴裹着暖暖的火焰'],
    ['blaze_fox', '烈焰狐', '☄️', 'fire', 'fireball', '烈火之路', ATK, { crit_rate: 0.08 }, '炎尾狐走上烈火之路：三条尾巴都在燃烧，勇敢又骄傲'],
    ['sun_fox', '日冕狐', '☀️', 'light', 'light_beam', '日光之路', DEF, { res_dark: 0.15 }, '炎尾狐走上日光之路：脑后有一圈小太阳一样的金环']],
  ['puddle_pal', ['wave_frog', '浪花蛙', '🌊', 'splash', '泡泡蛙长大了：头顶卷着一朵小浪花'],
    ['tide_frog', '潮音蛙', '🐚', 'water', 'tide_wave', '大海之路', DEF, { res_fire: 0.15 }, '浪花蛙走上大海之路：抱着贝壳，能唱出潮水的声音'],
    ['storm_frog', '雷鸣蛙', '🌩️', 'thunder', 'spark', '雷雨之路', ATK, { crit_rate: 0.08 }, '浪花蛙走上雷雨之路：头上飘着一朵小雨云，一叫就打雷']],
  ['mist_moth', ['cloud_moth', '云翼蛾', '☁️', 'wind_gust', '雾翅蛾长大了：翅膀像软软的白云'],
    ['gale_moth', '风暴蛾', '🌪️', 'wind', 'gale_storm', '风暴之路', ATK, { combo_rate: 0.15 }, '云翼蛾走上风暴之路：翅膀一扇就卷起小旋风'],
    ['moon_moth', '月光蛾', '🌙', 'light', 'heal_song', '月光之路', DEF, { res_dark: 0.15 }, '云翼蛾走上月光之路：翅膀上有发光的月牙花纹']],
];
const evo = sheet(cb, 'pet_evolutions', ['id', 'from', 'to', 'level', 'rebirth', 'items{}', 'gold', 'points', 'line', 'desc']);
{ const i = head(evo).indexOf('require{}'); if (i > 0) evo.spliceColumns(i, 1); }
const COST1 = { level: 10, 'items{}': { evo_stone: 1 }, gold: 600, points: 80 }, COST2 = { level: 30, 'items{}': { evo_stone: 3 }, gold: 4000, points: 300 };
for (const [baseId, s1, ...branches] of LINES) {
  const b = petRow(baseId), bs = json(b['stats{}']), bg = json(b['growth{}']), bp = json(b['passive{}']) ?? {};
  let mid = 'bloom_bunny';
  if (s1) {
    const [id, name, emoji, skill, desc] = s1; mid = id;
    put(pets, { id, name, emoji, element: b.element, 'stats{}': scale(bs, 1.6), 'growth{}': scale(bg, 1.3), 'passive{}': passiveUp(bp, 1.25), skill, 'require{}': '', desc });
  }
  put(evo, { id: `${baseId}>${mid}`, from: baseId, to: mid, ...COST1, rebirth: 0, line: '', desc: '' });
  for (const [id, name, emoji, element, skill, line, k, extra, desc] of branches) {
    put(pets, { id, name, emoji, element, 'stats{}': scale(bs, k.stats), 'growth{}': scale(bg, k.growth), 'passive{}': passiveUp(bp, 1.5, extra), skill, 'require{}': '', desc });
    put(evo, { id: `${mid}>${id}`, from: mid, to: id, ...COST2, rebirth: 0, line, desc: '' });
  }
}

// ---- equipment sets ----
const sets = sheet(cb, 'sets', ['id', 'name', 'emoji', 'pieces[]', 'bonus{}', 'desc']);
put(sets, { id: 'meadow_set', name: '草原新手套', emoji: '🌾', 'pieces[]': 'straw_hat|cloth_robe|leaf_gloves|grass_boots', 'bonus{}': { 2: { hp: 30 }, 4: { atk: 4, def: 3 } }, desc: '新手村的四件套，穿齐了很结实' });
put(sets, { id: 'brick_set', name: '砖屋套', emoji: '🧱', 'pieces[]': 'brick_helm|hay_vest|brick_hammer', 'bonus{}': { 2: { def: 6 }, 3: { hp: 80, res_wind: 0.1 } }, desc: '像砖房子一样，大风也吹不倒' });
put(sets, { id: 'mist_set', name: '迷雾行者套', emoji: '🌫️', 'pieces[]': 'moss_hood|bat_cloak|shell_boots|moss_sword', 'bonus{}': { 2: { spd: 2 }, 3: { hp: 100 }, 4: { crit_rate: 0.05 } }, desc: '在迷雾里走得又快又稳' });

// ---- the stat budget: white, non-legendary pieces get share × hero base stat at their level ----
const ls = {}; cb.getWorksheet('level_stats').eachRow((r, n) => { if (n > 1) ls[r.getCell(1).value] = [Number(r.getCell(2).value), Number(r.getCell(3).value)]; });
const heroAt = (stat, lv) => ls[stat][0] + ls[stat][1] * (lv - 1);
function balance(ws) {
  const h = head(ws), I = k => h.indexOf(k);
  ws.eachRow((r, n) => {
    if (n === 1 || r.getCell(I('quality')).value !== 'white' || Object.keys(json(r.getCell(I('special{}')).value) ?? {}).length) return;
    const lv = Number(r.getCell(I('level')).value), slot = r.getCell(I('slot')).value;
    if (!(lv >= 1)) return;
    const key = slot === 'weapon' ? `weapon:${r.getCell(I('wtype')).value || 'staff'}` : slot, share = BUDGET[key] ?? {};
    const st = json(r.getCell(I('stats{}')).value) ?? {};
    for (const k of Object.keys(st)) if (share[k]) st[k] = Math.max(1, Math.round(share[k] * heroAt(k, lv)));
    r.getCell(I('stats{}')).value = JSON.stringify(st);
  });
}
balance(cb.getWorksheet('equipment'));
await cb.xlsx.writeFile(cpath);
console.log('patched', cpath);

/* ================= regions: special-item drops, stat budget =================
   bosses: both items for sure on the first clear (the boss battle's firstReward), then BOSS_RATE each later win;
   field monsters: FIELD_RATE */
const BOSS_RATE = 0.2, FIELD_RATE = { evo_stone: 0.02, forget_glass: 0.015 };
for (const id of ['xinxin_meadow', 'three_pigs', 'misty_forest']) {
  const path = `${SRC}/regions/${id}/region.xlsx`, wb = await open(path);
  const ms = wb.getWorksheet('monsters'), h = head(ms), di = h.indexOf('drops{}'), bi = h.indexOf('boss'), bosses = new Set();
  ms.eachRow((r, n) => {
    if (n === 1) return;
    const drops = (json(r.getCell(di).value) ?? []).filter(d => d.item !== 'evo_stone' && d.item !== 'forget_glass');
    const boss = !!r.getCell(bi).value && String(r.getCell(bi).value) !== 'false';
    if (boss) { bosses.add(r.getCell(1).value); drops.push({ item: 'evo_stone', rate: BOSS_RATE, min: 1, max: 1 }, { item: 'forget_glass', rate: BOSS_RATE, min: 1, max: 1 }); }
    else drops.push({ item: 'evo_stone', rate: FIELD_RATE.evo_stone }, { item: 'forget_glass', rate: FIELD_RATE.forget_glass });
    r.getCell(di).value = JSON.stringify(drops);
  });
  const bt = wb.getWorksheet('battles'), bh = head(bt), wi = bh.indexOf('waves{}'), fi = bh.indexOf('firstReward{}');
  bt.eachRow((r, n) => {
    if (n === 1 || !(json(r.getCell(wi).value) ?? []).flat().some(m => bosses.has(m))) return;
    const fr = json(r.getCell(fi).value) ?? {};
    fr.items = { ...(fr.items ?? {}), evo_stone: 1, forget_glass: 1 };
    r.getCell(fi).value = JSON.stringify(fr);
  });
  balance(wb.getWorksheet('equipment'));
  await wb.xlsx.writeFile(path);
  console.log('patched', path);
}
