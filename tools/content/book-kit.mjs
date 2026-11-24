// Shared pieces for the storybook seed scripts (books 5–10, GDD §10.9). A book's seed file holds only its own data and
// calls writeBook(): the region workbook is rewritten from the data, and common.xlsx gets the story pet, its skill, the
// set, and every monster as a pet line of 3 forms with its own mystery egg (same rules as patch-monster-eggs.mjs, GDD §8).
//
// Numbers follow 三只山羊过桥 after the 3-levels-a-book pass (patch-relevel.mjs), as ratios of the hero's own stats at that
// level (common levelStats), so a fight at its recommended level weighs the same in every book:
//   ordinary monster hp 0.57 × hero hp, atk 0.88 × hero atk, def 0.68 × hero def (an elite: hp × 2.9; the boss: hp × 12.4)
//   exp 6.04 × L² (elite 6.8, boss 6.6), gold 4 × L (elite 6.5, boss 32)
//   chapter battle first clear 2.75 × L² exp / 23.5 × L gold, again 0.24 × L² / 2 × L; boss 6.4 × L² / 61 × L, again 0.58 × L² / 6.4 × L;
//   field battle 0.075 × L² / 0.7 × L; quest about 2.6 × L²; commission about 1.8 × L²
// White gear keeps the §7.1 budget: share (config equipBudget) × the hero's base stat at its level.
import ExcelJS from 'exceljs';
import { mkdirSync, readFileSync } from 'node:fs';

const built = JSON.parse(readFileSync('public/content/common.json', 'utf8'));
/** the hero's base stats at level L (common levelStats) */
export const hero = L => Object.fromEntries(Object.entries(built.levelStats).map(([k, v]) => [k, v.base + v.perLevel * (L - 1)]));

/* ---------------- monsters ---------------- */
export const D = (item, rate, min, max) => (min ? { item, rate, min, max } : { item, rate });
export const COMMON_DROPS = [D('evo_stone', 0.02), D('forget_glass', 0.015)];
export const A = (power, weight, phase) => ({ kind: 'attack', power, weight, ...(phase ? { phase } : {}) });
export const S = (name, power, weight, extra = {}) => ({ kind: 'skill', name, power, weight, ...extra });
export const DR = (power, weight, phase) => ({ kind: 'drain', power, value: 0.5, weight, ...(phase ? { phase } : {}) });
export const SW = (power, weight, extra = {}) => ({ kind: 'sweep', power, weight, ...extra });
const ROLE = {
  normal: { hp: 0.57, atk: 0.88, def: 0.68, exp: 6.04, gold: 4 },
  elite: { hp: 1.66, atk: 0.92, def: 0.7, exp: 6.8, gold: 6.5 },
  boss: { hp: 7.08, atk: 0.95, def: 0.8, exp: 6.6, gold: 32 },
};
/** a monster: `k` tunes its shape (hp/atk/def multipliers and its speed); role normal | elite | boss */
export function M(id, name, emoji, element, level, k, res, intents, drops, desc = '', role = 'normal', extra = {}) {
  const r = ROLE[role], h = hero(level);
  return {
    id, name, emoji, element, level,
    stats: { hp: Math.round(r.hp * h.hp * (k.hp ?? 1)), atk: Math.round(r.atk * h.atk * (k.atk ?? 1)), def: Math.round(r.def * h.def * (k.def ?? 1)), spd: k.spd ?? 15 },
    res, intents, drops, exp: Math.round(r.exp * level * level), gold: Math.round(r.gold * level),
    boss: role === 'boss', phase2At: role === 'boss' ? 0.5 : 0, desc, ...extra,
  };
}

/* ---------------- battles and rewards ---------------- */
const rw = (exp, gold, extra = {}) => ({ exp: Math.round(exp), gold: Math.round(gold), ...extra });
/** a chapter battle at level L (first clear and again); `items` / `equip` go into the first clear */
export const battle = (id, name, waves, L, first = {}) => ({ id, name, waves, recLevel: L, recRank: 'r0', tutorial: '',
  firstReward: rw(2.75 * L * L, 23.5 * L, first), reward: rw(0.24 * L * L, 2 * L), repeatable: 1, field: 0, opensAt: '' });
export const bossBattle = (id, name, waves, L, first = {}) => ({ id, name, waves, recLevel: L, recRank: 'r0', tutorial: '',
  firstReward: rw(6.4 * L * L, 61 * L, first), reward: rw(0.58 * L * L, 6.4 * L), repeatable: 1, field: 0, opensAt: '' });
/** a field battle that opens with chapter `opensAt` */
export const field = (id, name, waves, L, opensAt) => ({ id, name, waves, recLevel: L, recRank: 'r0', tutorial: '',
  firstReward: {}, reward: rw(0.075 * L * L, 0.7 * L), repeatable: 1, field: 1, opensAt });
/** a quest reward worth `k` × the usual at level L (exp 2.6 × L², gold 20 × L) */
export const questReward = (L, k = 1, extra = {}) => rw(2.6 * L * L * k, 20 * L * k, extra);
export const commissionReward = (L, k = 1, extra = {}) => rw(1.8 * L * L * k, 11 * L * k, extra);

/* ---------------- gear ---------------- */
const budget = built.config.equipBudget;
/** white gear stats: the budget share of each key for the slot ("weapon:staff" etc.) × the hero's stat at level L */
export const gear = (slot, L, keys) => Object.fromEntries(keys.map(k => [k, Math.round(budget[slot][k] * hero(L)[k])]));
const PRICE = { head: 47, body: 66, feet: 47, weapon: 85, acc: 420 };
/** a white piece (or orange with `quality`); the price follows its slot and level */
export function piece(regionId, id, name, emoji, slot, L, stats, extra = {}) {
  const base = slot.split(':')[0];
  return { id, name, emoji, slot: base, quality: 'white', stats, price: Math.round((PRICE[base] * L) / 10) * 10, region: regionId, level: L,
    ...(slot.includes(':') ? { wtype: slot.split(':')[1] } : {}), ...extra };
}

/* ---------------- writing ---------------- */
function sheetOf(wb, name, cols, rows) {
  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = cols.map(c => ({ header: c, key: c, width: Math.max(12, c.length + 4) }));
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF3C4' } };
  for (const r of rows) {
    const o = {};
    for (const c of cols) {
      const v = r[c.replace(/(\[\]|\{\})$/, '')];
      o[c] = v === undefined || v === null ? '' : c.endsWith('{}') ? (typeof v === 'string' ? v : JSON.stringify(v)) : Array.isArray(v) ? v.join('|') : v;
    }
    ws.addRow(o);
  }
}
const kv = o => Object.entries(o).map(([key, value]) => ({ key, value: typeof value === 'object' ? JSON.stringify(value) : value }));
const head = ws => { const h = []; ws.getRow(1).eachCell((c, i) => { h[i] = String(c.value).trim(); }); return h; };
function upsert(ws, obj) {
  const h = head(ws);
  let row = null;
  ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === obj.id) row = r; });
  if (!row) row = ws.addRow([]);
  for (const [k, v] of Object.entries(obj)) {
    const i = h.findIndex(x => x === k || x === k + '{}' || x === k + '[]');
    if (i < 0) throw new Error(`${ws.name} has no column ${k}`);
    const col = h[i];
    row.getCell(i).value = v === null ? '' : col.endsWith('{}') && typeof v === 'object' ? JSON.stringify(v) : Array.isArray(v) ? v.join('|') : typeof v === 'object' ? JSON.stringify(v) : v;
  }
}

const SKILLS = {
  earth: ['seed_shot', 'bloom_burst', 'vine_bind'], fire: ['ember', 'flame_dash', 'fireball'],
  water: ['bubble', 'splash', 'tide_wave'], wind: ['leaf_blade', 'wind_gust', 'gale_storm'],
  thunder: ['spark', 'thunder_storm', 'thunder_storm'], dark: ['shadow_bite', 'night_howl', 'night_howl'],
  light: ['spark', 'light_beam', 'light_beam'],
};
const PASSIVE = { earth: { counter_rate: 0.15 }, fire: { crit_rate: 0.08 }, water: { lifesteal: 0.15 }, wind: { spd: 3 },
  thunder: { crit_rate: 0.05, combo_rate: 0.1 }, dark: { lifesteal: 0.1, crit_rate: 0.05 }, light: { res_dark: 0.15 } };
const TIER = [{ s: 1, g: 1, p: 1 }, { s: 1.65, g: 1.27, p: 1.25 }, { s: 2.5, g: 1.65, p: 1.5 }];
const REF = { stats: { hp: 90, atk: 9, def: 5, spd: 9 }, growth: { hp: 22, atk: 2.6, def: 1.8, spd: 0.6 } }; // 芽芽兔
const KEYS = ['hp', 'atk', 'def', 'spd'];
const r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100;
const scale = (o, k) => Object.fromEntries(Object.entries(o).map(([a, v]) => [a, a === 'hp' ? Math.round(v * k) : r1(v * k)]));
const scaleP = (o, k) => Object.fromEntries(Object.entries(o).map(([a, v]) => [a, a === 'spd' || a === 'def' || a === 'atk' ? Math.round(v * k) : r2(v * k)]));

/**
 * Write one storybook: assets/content-src/regions/<id>/region.xlsx, and its pieces in common.xlsx.
 * book = { id, title, order (the book's number, for the pet boost), meta, chapters, monsters, battles, npcs, quests, commissions,
 *          equipment, skill (common skills row), pet (common pets row), set (common sets row), evoNames { id: [form2, form3] } }
 */
export async function writeBook(book) {
  const DIR = `assets/content-src/regions/${book.id}`, SRC = 'assets/content-src';
  const wb = new ExcelJS.Workbook();
  sheetOf(wb, 'region', ['key', 'value'], kv(book.meta));
  sheetOf(wb, 'chapters', ['knot', 'title', 'recLevel'], book.chapters);
  sheetOf(wb, 'monsters', ['id', 'name', 'emoji', 'element', 'level', 'stats{}', 'res{}', 'intents{}', 'drops{}', 'exp', 'gold', 'boss', 'phase2At', 'desc'], book.monsters);
  sheetOf(wb, 'battles', ['id', 'name', 'waves{}', 'recLevel', 'recRank', 'tutorial', 'firstReward{}', 'reward{}', 'repeatable', 'field', 'opensAt'], book.battles);
  sheetOf(wb, 'npcs', ['id', 'name', 'emoji', 'role', 'shop[]', 'knot', 'companion'], book.npcs);
  sheetOf(wb, 'quests', ['id', 'type', 'giver', 'title', 'desc', 'goal{}', 'reward{}', 'requires', 'bond{}'], book.quests);
  sheetOf(wb, 'commissions', ['id', 'target', 'min', 'max', 'reward{}'], book.commissions);
  sheetOf(wb, 'equipment', ['id', 'name', 'emoji', 'slot', 'quality', 'stats{}', 'price', 'region', 'level', 'spread', 'special{}', 'lore', 'wtype'], book.equipment);
  sheetOf(wb, 'items', ['id', 'name', 'emoji', 'kind', 'price', 'points', 'value{}', 'desc', 'quality'], []);
  mkdirSync(DIR, { recursive: true });
  await wb.xlsx.writeFile(`${DIR}/region.xlsx`);
  console.log('wrote', `${DIR}/region.xlsx`);

  const cpath = `${SRC}/common.xlsx`, cb = new ExcelJS.Workbook();
  await cb.xlsx.readFile(cpath);
  upsert(cb.getWorksheet('skills'), book.skill);
  upsert(cb.getWorksheet('pets'), book.pet);
  upsert(cb.getWorksheet('sets'), book.set);
  const pets = cb.getWorksheet('pets'), evos = cb.getWorksheet('pet_evolutions'), items = cb.getWorksheet('items');
  const evoRows = id => {
    upsert(evos, { id: `${id}>${id}_2`, from: id, to: `${id}_2`, level: 10, rebirth: 0, items: { evo_stone: 1 }, gold: 600, points: 80, line: '', desc: '' });
    upsert(evos, { id: `${id}_2>${id}_3`, from: `${id}_2`, to: `${id}_3`, level: 30, rebirth: 0, items: { evo_stone: 3 }, gold: 4000, points: 300, line: '', desc: '' });
    if (!book.evoNames[id]) throw new Error(`evoNames has no ${id}`);
    return book.evoNames[id];
  };
  const peers = book.monsters.filter(m => !m.boss);
  const mean = Object.fromEntries(KEYS.map(k => [k, peers.reduce((a, x) => a + x.stats[k], 0) / peers.length]));
  const shape = m => {
    const r = Object.fromEntries(KEYS.map(k => [k, m.stats[k] / mean[k]]));
    const norm = KEYS.reduce((a, k) => a + r[k], 0) / KEYS.length;
    return Object.fromEntries(KEYS.map(k => [k, Math.pow(Math.min(1.6, Math.max(0.6, r[k] / norm)), 0.6)]));
  };
  const RI = book.order - 1; // +5% per book after the first, as patch-monster-eggs.mjs
  for (const m of book.monsters) {
    const sh = shape(m), boost = (1 + 0.05 * RI) * (m.boss ? 1.15 : 1);
    const stats = Object.fromEntries(KEYS.map(k => [k, REF.stats[k] * sh[k] * boost]));
    const growth = Object.fromEntries(KEYS.map(k => [k, REF.growth[k] * sh[k] * boost]));
    const passive = scaleP(PASSIVE[m.element], m.boss ? 1.5 : 1);
    const names = [m.name, ...evoRows(m.id)];
    for (let t = 0; t < 3; t++) upsert(pets, { id: t ? `${m.id}_${t + 1}` : m.id, name: names[t], emoji: m.emoji, element: m.element,
      stats: scale(stats, TIER[t].s), growth: scale(growth, TIER[t].g), passive: scaleP(passive, TIER[t].p),
      skill: SKILLS[m.element][t], require: null, art: t ? m.id : '',
      desc: t === 0 ? `${m.name}的蛋孵出来的小伙伴${m.boss ? '，首领的蛋很难得' : ''}` : `${names[t - 1]}进化后的样子` });
    upsert(items, { id: 'egg_' + m.id, name: m.boss ? '闪亮的神秘蛋' : '神秘的蛋', emoji: '🥚', kind: 'egg', price: 0, points: 0, value: { pet: m.id },
      desc: `${m.boss ? `打败《${book.title}》的首领才可能捡到，很少见` : `在《${book.title}》打怪捡到的蛋`}；不知道里面是谁，孵出来才知道。孵化要连续答对 5 道题，答错了蛋还在`, quality: m.boss ? 'purple' : 'blue' });
  }
  { const p = book.pet, names = [p.name, ...evoRows(p.id)];
    for (let t = 1; t < 3; t++) upsert(pets, { id: `${p.id}_${t + 1}`, name: names[t], emoji: p.emoji, element: p.element,
      stats: scale(p.stats, TIER[t].s), growth: scale(p.growth, TIER[t].g), passive: scaleP(p.passive, TIER[t].p),
      skill: p.skill, require: null, art: p.id, desc: `${names[t - 1]}进化后的样子` }); }
  await cb.xlsx.writeFile(cpath);
  console.log('patched', cpath);
}
