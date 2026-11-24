// One-time edit of the design tables for the 2026-11-19 monster egg pass (GDD §8 宠物蛋):
//  - every battle monster (bosses too) becomes a pet species of the same id, name, element and picture, with an
//    ordinary skill of its element (never calling helpers) and stats shaped by the monster's own stats;
//  - each gets a mystery egg item egg_<id> (神秘的蛋 / 闪亮的神秘蛋: never names the pet inside); a beaten monster drops its own egg (config eggDropRate, bosses eggDropRateBoss);
//  - every pet line gets at least 3 forms: monsters and the story pets 小红帽 / 砖砖 / 金蛋母鸡 gain <id>_2 and <id>_3
//    (column `art` = whose picture the new form borrows until it has its own);
//  - region `eggs` lists are emptied (the old 火花狐/泡泡蛙/雾翅蛾 eggs stay only as 5-level rewards);
//  - config levelEggEvery: every N levels an elite egg of the map ahead (worked out in code, adventure.levelEggFor).
// Safe to run twice. usage: node tools/content/patch-monster-eggs.mjs
import ExcelJS from 'exceljs';
import fs from 'node:fs';

const SRC = 'assets/content-src';
const REGIONS = ['xinxin_meadow', 'three_pigs', 'jack_beanstalk'];
async function open(path) { const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(path); return wb; }
const head = ws => { const h = []; ws.getRow(1).eachCell((c, i) => { h[i] = String(c.value).trim(); }); return h; };
function rowOf(ws, id) { let found = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === id) found = r; }); return found; }
/** write a row by header name (creates it when missing) */
function upsert(ws, rec) {
  const h = head(ws), r = rowOf(ws, rec[h[1]]) ?? ws.addRow([rec[h[1]]]);
  for (const [k, v] of Object.entries(rec)) {
    const i = h.findIndex(x => x === k || x === k + '{}');
    if (i < 1) throw new Error(`${ws.name}: no column ${k}`);
    r.getCell(i).value = v !== null && typeof v === 'object' ? JSON.stringify(v) : v;
  }
}
function setKey(ws, key, value) { const r = rowOf(ws, key) ?? ws.addRow([key]); r.getCell(2).value = value; }

// the monsters, read from the built content (run `npm run content` first)
const monsters = REGIONS.flatMap((id, ri) => Object.values(JSON.parse(fs.readFileSync(`public/content/regions/${id}.json`, 'utf8')).monsters).map(m => ({ ...m, region: id, ri })));
const common = JSON.parse(fs.readFileSync('public/content/common.json', 'utf8'));

// [tier 2 name, tier 3 name] for every line
const NAMES = {
  angry_bunny: ['怒蹄兔', '岩拳兔'], dizzy_sheep: ['软云羊', '风羽羊'], firetail_fox: ['焰尾狐', '九焰狐'],
  puddle_frog: ['溪流蛙', '潮歌蛙'], mud_pig: ['泥甲猪', '石盔猪'], thunder_bull: ['雷蹄牛', '雷霆神牛'],
  little_wolf: ['影牙狼', '月影狼'], faded_wolf: ['夜啸狼', '星夜狼王'],
  tumble_weed: ['旋风草', '龙卷草'], stick_bug: ['青竹螳', '翠竹卫士'], huff_pup: ['呼啸狼', '疾风狼'],
  thief_crow: ['夜羽鸦', '星夜鸦'], angry_bee: ['雷针蜂', '雷霆蜂后'], huff_wolf: ['狂风狼', '风暴狼王'],
  field_rat: ['掘土鼠', '地脉鼠王'], road_goat: ['雷角山羊', '雷峰山羊'], bean_sprout: ['豆藤精', '魔豆树精'],
  vine_snake: ['碧水蛇', '青龙蛇'], cloud_lamb: ['彩云羊', '天云羊'], storm_cloud: ['雷雨云', '雷暴云'],
  soup_pot: ['火锅怪', '熔岩锅'], giant_hound: ['影爪犬', '夜行巨犬'], guard_goose: ['风翼鹅', '天空鹅王'],
  sky_giant: ['云顶巨人', '天穹巨人'],
  red_hood: ['红帽旅人', '红帽骑士'], brick_pig: ['砖墙猪', '城堡猪'], gold_hen: ['金羽鸡', '太阳凤鸡'],
};
// one ordinary skill per element and form (tier 1, 2, 3)
const SKILLS = {
  earth: ['seed_shot', 'bloom_burst', 'vine_bind'], fire: ['ember', 'flame_dash', 'fireball'],
  water: ['bubble', 'splash', 'tide_wave'], wind: ['leaf_blade', 'wind_gust', 'gale_storm'],
  thunder: ['spark', 'thunder_storm', 'thunder_storm'], dark: ['shadow_bite', 'night_howl', 'night_howl'],
};
const BOOK = { xinxin_meadow: '小红帽', three_pigs: '三只小猪', jack_beanstalk: '杰克与魔豆' };
const STORY_SKILLS = { red_hood: ['grandma_cake', 'heal_song'], brick_pig: ['brick_wall', 'brick_wall'], gold_hen: ['golden_egg', 'heal_song'] };
const STORY_ART = { red_hood: 'red_hood', brick_pig: 'pig_brick', gold_hen: 'gold_hen' };
const PASSIVE = { earth: { counter_rate: 0.15 }, fire: { crit_rate: 0.08 }, water: { lifesteal: 0.15 }, wind: { spd: 3 },
  thunder: { crit_rate: 0.05, combo_rate: 0.1 }, dark: { lifesteal: 0.1, crit_rate: 0.05 } };
const NEW_SKILLS = [
  { id: 'shadow_bite', name: '暗影咬', emoji: '🌑', element: 'dark', target: 'single', power: 1.35, mpCost: 8, cooldown: 0, effects: [], unlockRank: 'r0', unlockLevel: 1, pointsPerLevel: 80, fx: 'slash', desc: '暗属性单体，从影子里扑上去咬一口', weapon: '', learnPoints: 0 },
  { id: 'night_howl', name: '夜啸', emoji: '🌙', element: 'dark', target: 'all', power: 1.1, mpCost: 12, cooldown: 0, effects: [], unlockRank: 'r0', unlockLevel: 1, pointsPerLevel: 80, fx: 'mist', desc: '暗属性全体，一声长啸震到所有敌人', weapon: '', learnPoints: 0 },
  { id: 'thunder_storm', name: '雷暴', emoji: '🌩️', element: 'thunder', target: 'all', power: 1.2, mpCost: 13, cooldown: 0, effects: [], unlockRank: 'r0', unlockLevel: 1, pointsPerLevel: 80, fx: 'lightning', desc: '雷属性全体，一阵雷雨落在所有敌人头上', weapon: '', learnPoints: 0 },
];
const TIER = [{ s: 1, g: 1, p: 1 }, { s: 1.65, g: 1.27, p: 1.25 }, { s: 2.5, g: 1.65, p: 1.5 }];
const REF = { stats: { hp: 90, atk: 9, def: 5, spd: 9 }, growth: { hp: 22, atk: 2.6, def: 1.8, spd: 0.6 } }; // 芽芽兔
const KEYS = ['hp', 'atk', 'def', 'spd'];
const r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100;
const scale = (o, k) => Object.fromEntries(Object.entries(o).map(([a, v]) => [a, a === 'hp' ? Math.round(v * k) : r1(v * k)]));
const scaleP = (o, k) => Object.fromEntries(Object.entries(o).map(([a, v]) => [a, a === 'spd' || a === 'def' || a === 'atk' ? Math.round(v * k) : r2(v * k)]));

/** a monster's shape (tanky / quick / hard-hitting) next to the ordinary monsters of its map, 0.6..1.6 per stat, softened */
function shape(m) {
  const peers = monsters.filter(x => x.region === m.region && !x.boss);
  const mean = Object.fromEntries(KEYS.map(k => [k, peers.reduce((a, x) => a + x.stats[k], 0) / peers.length]));
  const r = Object.fromEntries(KEYS.map(k => [k, m.stats[k] / mean[k]]));
  const norm = KEYS.reduce((a, k) => a + r[k], 0) / KEYS.length;
  return Object.fromEntries(KEYS.map(k => [k, Math.pow(Math.min(1.6, Math.max(0.6, r[k] / norm)), 0.6)]));
}

const pets = [], evos = [], eggs = [];
const evoRows = (id, base) => {
  const [n2, n3] = NAMES[id];
  evos.push({ id: `${id}>${id}_2`, from: id, to: `${id}_2`, level: 10, rebirth: 0, items: { evo_stone: 1 }, gold: 600, points: 80, line: '', desc: '' });
  evos.push({ id: `${id}_2>${id}_3`, from: `${id}_2`, to: `${id}_3`, level: 30, rebirth: 0, items: { evo_stone: 3 }, gold: 4000, points: 300, line: '', desc: '' });
  return [n2, n3];
};
for (const m of monsters) {
  const sh = shape(m), boost = (1 + 0.05 * m.ri) * (m.boss ? 1.15 : 1);
  const stats = Object.fromEntries(KEYS.map(k => [k, REF.stats[k] * sh[k] * boost]));
  const growth = Object.fromEntries(KEYS.map(k => [k, REF.growth[k] * sh[k] * boost]));
  const passive = scaleP(PASSIVE[m.element], m.boss ? 1.5 : 1);
  const [n2, n3] = evoRows(m.id);
  const names = [m.name, n2, n3];
  for (let t = 0; t < 3; t++) {
    pets.push({ id: t ? `${m.id}_${t + 1}` : m.id, name: names[t], emoji: m.emoji, element: m.element,
      stats: scale(stats, TIER[t].s), growth: scale(growth, TIER[t].g), passive: scaleP(passive, TIER[t].p),
      skill: SKILLS[m.element][t], require: null, art: t ? m.id : '',
      desc: t === 0 ? `${m.name}的蛋孵出来的小伙伴${m.boss ? '，首领的蛋很难得' : ''}` : `${names[t - 1]}进化后的样子` });
  }
  // a mystery egg (GDD §8): the name and text never say which pet is inside; only hatching shows it
  eggs.push({ id: 'egg_' + m.id, name: m.boss ? '闪亮的神秘蛋' : '神秘的蛋', emoji: '🥚', kind: 'egg', price: 0, points: 0, value: { pet: m.id },
    desc: `${m.boss ? `打败《${BOOK[m.region]}》的首领才可能捡到，很少见` : `在《${BOOK[m.region]}》打怪捡到的蛋`}；不知道里面是谁，孵出来才知道。孵化要连续答对 5 道题，答错了蛋还在`, quality: m.boss ? 'purple' : 'blue' });
}
for (const id of Object.keys(STORY_SKILLS)) {
  const d = common.pets[id], [n2, n3] = evoRows(id), names = [d.name, n2, n3];
  for (let t = 1; t < 3; t++) pets.push({ id: `${id}_${t + 1}`, name: names[t], emoji: d.emoji, element: d.element,
    stats: scale(d.stats, TIER[t].s), growth: scale(d.growth, TIER[t].g), passive: scaleP(d.passive, TIER[t].p),
    skill: STORY_SKILLS[id][t - 1], require: null, art: STORY_ART[id], desc: `${names[t - 1]}进化后的样子` });
}

const cpath = `${SRC}/common.xlsx`, cb = await open(cpath);
const petWs = cb.getWorksheet('pets');
if (!head(petWs).includes('art')) petWs.getRow(1).getCell(head(petWs).length).value = 'art';
for (const p of pets) upsert(petWs, p);
for (const e of evos) upsert(cb.getWorksheet('pet_evolutions'), e);
for (const e of eggs) upsert(cb.getWorksheet('items'), e);
for (const s of NEW_SKILLS) upsert(cb.getWorksheet('skills'), s);
const config = cb.getWorksheet('config');
setKey(config, 'eggDropRate', 0.03);
setKey(config, 'eggDropRateBoss', 0.01);
setKey(config, 'levelEggEvery', 5);
const items = cb.getWorksheet('items'), di = head(items).indexOf('desc');
for (const r of common.levelRewards) for (const egg of Object.keys(r.items ?? {})) if (common.items[egg]?.kind === 'egg') {
  const row = rowOf(items, egg); if (row) row.getCell(head(items).indexOf('name')).value = '神秘的蛋'; if (row) row.getCell(di).value = `升到 ${r.level} 级送的蛋；不知道里面是谁，孵出来才知道。孵化要连续答对 5 道题，答错了蛋还在`;
}
await cb.xlsx.writeFile(cpath);
console.log('patched', cpath, `${pets.length} pets, ${evos.length} evolutions, ${eggs.length} eggs`);

for (const region of REGIONS) {
  const path = `${SRC}/regions/${region}/region.xlsx`, wb = await open(path);
  setKey(wb.getWorksheet('region'), 'eggs', '');
  await wb.xlsx.writeFile(path);
  console.log('patched', path);
}
