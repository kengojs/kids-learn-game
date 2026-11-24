// One-time edit of the design tables for the 2026-11-21 skill redesign (GDD §5 技能):
//  - two classes from level 10 (cfg.classLevel): 战士 with four weapon schools (剑术 破甲 / 刀术 连击 / 锤术 眩晕 /
//    弓术 多段) and 魔法师 with five element schools (火 灼烧 / 水 降攻 / 风 暴击 / 土 护盾 / 雷 眩晕), staff in hand;
//  - every school has four tiers: 1 单体小伤害, 2 全体小伤害, 3 单体高伤害, 4 全体高伤害; each tier needs an
//    adventure level, a number of words learnt in the game (never particular words) and study points;
//  - 通用 skills (武器敲击, 火球术, 岩石护盾, 圣光 from the story, 治愈之歌 from 书爷爷) are for everyone;
//  - pets: each form adds one skill. Monster lines: form 2 → its element's tier-2 pet skill (全体小), form 3 → tier 3
//    (单体高). Fairy-tale lines keep their form-2 special and get the tier-3 skill at form 3;
//  - level rewards give no skills any more (slots stay); 书爷爷 teaches only 治愈之歌.
// New skills columns: cls ('' 通用 / warrior / mage / pet), school, tier, words. Safe to run twice.
// usage: node tools/content/patch-skill-classes.mjs
import ExcelJS from 'exceljs';

const head = ws => { const h = []; ws.getRow(1).eachCell((c, i) => { h[i] = String(c.value).trim(); }); return h; };
function rowOf(ws, id) { let found = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === id) found = r; }); return found; }
function addColumn(ws, name) { const h = head(ws); if (!h.includes(name)) ws.getRow(1).getCell(h.length).value = name; }
function upsert(ws, rec) {
  const h = head(ws), r = rowOf(ws, rec[h[1]]) ?? ws.addRow([rec[h[1]]]);
  for (const [k, v] of Object.entries(rec)) {
    const i = h.findIndex(x => x === k || x === k + '{}');
    if (i < 1) throw new Error(`${ws.name}: no column ${k}`);
    r.getCell(i).value = v !== null && typeof v === 'object' ? JSON.stringify(v) : v;
  }
}
function setKey(ws, key, value) { const r = rowOf(ws, key) ?? ws.addRow([key]); r.getCell(2).value = typeof value === 'object' ? JSON.stringify(value) : value; }
function removeRow(ws, id) { const r = rowOf(ws, id); if (r) ws.spliceRows(r.number, 1); }

/* ---- the tiers: level, learnt words, study points, upgrade cost; power and MP by class ---- */
const TIERS = [
  { tier: 1, target: 'single', level: 10, words: 20, points: 100, up: 80 },
  { tier: 2, target: 'all', level: 14, words: 60, points: 200, up: 100 },
  { tier: 3, target: 'single', level: 20, words: 150, points: 400, up: 120 },
  { tier: 4, target: 'all', level: 28, words: 300, points: 700, up: 150 },
];
const POWER = { warrior: [1.45, 0.95, 2.4, 1.6], mage: [1.5, 1, 2.5, 1.7], pet: [0, 0.9, 2.2, 0] };
const MP = { warrior: [5, 9, 13, 20], mage: [7, 12, 17, 26], pet: [0, 12, 16, 0] };
const KIND = ['单体', '全体', '单体', '全体'], SIZE = ['小伤害', '小伤害', '高伤害', '高伤害'];

/* ---- the schools ---- */
const SCHOOLS = [
  { id: 'sword', cls: 'warrior', name: '剑术', emoji: '⚔️', weapon: 'sword', element: 'none', trait: '破甲：无视一部分防御',
    fx: ['slash', 'slash', 'heavy', 'slash'],
    skills: [['剑气斩', '🗡️'], ['回旋剑', '🌀'], ['破甲重斩', '💢'], ['万剑归一', '✨']],
    effects: t => [{ kind: 'pierce', value: [0.3, 0.25, 0.6, 0.45][t] }] },
  { id: 'blade', cls: 'warrior', name: '刀术', emoji: '🔪', weapon: 'blade', element: 'none', trait: '连击：更容易多砍一刀',
    fx: ['claw', 'claw', 'claw', 'gust'],
    skills: [['疾风连刺', '🔪'], ['影刃乱舞', '🌪️'], ['千刃突袭', '💨'], ['刀光旋风', '🌀']],
    effects: t => [{ kind: 'combo', value: [0.35, 0.25, 0.5, 0.4][t] }] },
  { id: 'hammer', cls: 'warrior', name: '锤术', emoji: '🔨', weapon: 'hammer', element: 'none', trait: '眩晕：打晕的敌人下回合动不了',
    fx: ['heavy', 'crack', 'heavy', 'crack'],
    skills: [['重锤击', '🔨'], ['震地锤', '💥'], ['山崩锤', '⛰️'], ['地裂天崩', '🌋']],
    effects: t => [{ kind: 'stun', value: 1, turns: 1, chance: [0.25, 0.15, 0.4, 0.25][t] }] },
  { id: 'bow', cls: 'warrior', name: '弓术', emoji: '🏹', weapon: 'bow', element: 'none', trait: '多段：一招分几箭打，每箭都能暴击',
    fx: ['seeds', 'seeds', 'seeds', 'seeds'],
    skills: [['连珠箭', '🏹'], ['箭雨', '🌧️'], ['穿云箭', '☁️'], ['流星箭雨', '☄️']],
    effects: t => [{ kind: 'multi', value: [2, 2, 3, 3][t] }] },
  { id: 'fire', cls: 'mage', name: '火焰', emoji: '🔥', weapon: 'staff', element: 'fire', trait: '灼烧：之后几回合每回合掉血',
    fx: ['fireball', 'ember', 'fireball', 'ember'],
    skills: [['炎爆弹', '🔥'], ['火圈术', '⭕'], ['炎龙破', '🐉'], ['天火陨落', '☄️']],
    effects: t => [{ kind: 'burn', value: [0.06, 0.05, 0.08, 0.07][t], turns: 2, chance: [0.5, 0.35, 0.6, 0.45][t] }] },
  { id: 'water', cls: 'mage', name: '潮汐', emoji: '💧', weapon: 'staff', element: 'water', trait: '降攻：被打中的敌人攻击变低',
    fx: ['bubbles', 'wave', 'bubbles', 'wave'],
    skills: [['水弹术', '💧'], ['水花术', '💦'], ['激流冲', '🌊'], ['怒海狂涛', '🐋']],
    effects: t => [{ kind: 'atkDown', value: [0.2, 0.15, 0.25, 0.2][t], turns: 2, chance: [0.5, 0.35, 0.6, 0.45][t] }] },
  { id: 'wind', cls: 'mage', name: '疾风', emoji: '🌪️', weapon: 'staff', element: 'wind', trait: '暴击：更容易打出暴击',
    fx: ['leaf', 'gust', 'leaf', 'gust'],
    skills: [['风叶刃', '🍃'], ['疾风', '🌬️'], ['真空斩', '🌀'], ['龙卷风暴', '🌪️']],
    effects: t => [{ kind: 'crit', value: [0.25, 0.2, 0.35, 0.3][t] }] },
  { id: 'earth', cls: 'mage', name: '大地', emoji: '🪨', weapon: 'staff', element: 'earth', trait: '护盾：打完给自己加一层护盾',
    fx: ['crack', 'vines', 'crack', 'vines'],
    skills: [['落石术', '🪨'], ['地刺阵', '🌵'], ['巨岩崩', '⛰️'], ['大地震怒', '🌋']],
    effects: t => [{ kind: 'shield', value: [0.15, 0.1, 0.25, 0.2][t], turns: 2 }] },
  { id: 'thunder', cls: 'mage', name: '雷电', emoji: '⚡', weapon: 'staff', element: 'thunder', trait: '眩晕：打晕的敌人下回合动不了',
    fx: ['lightning', 'lightning', 'lightning', 'lightning'],
    skills: [['雷光击', '⚡'], ['连锁闪电', '🔗'], ['雷霆一击', '🌩️'], ['天雷万钧', '⛈️']],
    effects: t => [{ kind: 'stun', value: 1, turns: 1, chance: [0.3, 0.15, 0.4, 0.25][t] }] },
];
const classSkills = SCHOOLS.flatMap(sc => TIERS.map((T, t) => ({
  id: `${sc.cls === 'warrior' ? 'w' : 'm'}_${sc.id}${T.tier}`, name: sc.skills[t][0], emoji: sc.skills[t][1], element: sc.element, target: T.target,
  power: POWER[sc.cls][t], mpCost: MP[sc.cls][t], cooldown: 0, effects: sc.effects(t), unlockRank: 'r0', unlockLevel: T.level,
  pointsPerLevel: T.up, fx: sc.fx[t], weapon: sc.weapon, learnPoints: T.points,
  desc: `${sc.name} ${T.tier} 级：${KIND[t]}${SIZE[t]}。${sc.trait}`, cls: sc.cls, school: sc.id, tier: T.tier, words: T.words,
})));

/* ---- pet tier skills: one tier-2 (全体小) and one tier-3 (单体高) per element ---- */
const PET = {
  fire: { fx: ['ember', 'fireball'], s: [['烈焰环', '⭕'], ['爆炎冲撞', '💥']], fxs: t => [{ kind: 'burn', value: 0.06, turns: 2, chance: t ? 0.5 : 0.3 }] },
  water: { fx: ['wave', 'bubbles'], s: [['泡泡雨', '🫧'], ['激流撞击', '🌊']], fxs: t => [{ kind: 'atkDown', value: 0.2, turns: 2, chance: t ? 0.5 : 0.3 }] },
  wind: { fx: ['gust', 'leaf'], s: [['旋风圈', '🌀'], ['风暴爪', '🌪️']], fxs: t => [{ kind: 'crit', value: t ? 0.3 : 0.2 }] },
  earth: { fx: ['vines', 'crack'], s: [['碎石雨', '🪨'], ['巨岩撞', '⛰️']], fxs: t => [{ kind: 'shield', value: t ? 0.2 : 0.1, turns: 2 }] },
  thunder: { fx: ['lightning', 'lightning'], s: [['雷电网', '🕸️'], ['霹雳冲', '⚡']], fxs: t => [{ kind: 'stun', value: 1, turns: 1, chance: t ? 0.35 : 0.15 }] },
  light: { fx: ['beam', 'beam'], s: [['光之雨', '🌟'], ['圣光冲击', '✨']], fxs: () => [] },
  dark: { fx: ['mist', 'claw'], s: [['暗影潮', '🌑'], ['暗夜獠牙', '🦷']], fxs: () => [{ kind: 'pierce', value: 0.3 }] },
};
const EL_ZH = { fire: '火', water: '水', wind: '风', earth: '土', thunder: '雷', light: '光', dark: '暗' };
const petSkills = Object.entries(PET).flatMap(([el, p]) => [2, 3].map((tier, t) => ({
  id: `p_${el}${tier}`, name: p.s[t][0], emoji: p.s[t][1], element: el, target: tier === 2 ? 'all' : 'single',
  power: POWER.pet[tier - 1], mpCost: MP.pet[tier - 1], cooldown: 0, effects: p.fxs(t), unlockRank: 'r0', unlockLevel: 1, pointsPerLevel: 80,
  fx: p.fx[t], weapon: '', learnPoints: 0, desc: `宠物 ${tier} 级：${EL_ZH[el]}属性${tier === 2 ? '全体小伤害' : '单体高伤害'}（进化第 ${tier} 形态时学会）`,
  cls: 'pet', school: el, tier, words: 0,
})));

const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const sk = wb.getWorksheet('skills');
for (const c of ['cls', 'school', 'tier', 'words']) addColumn(sk, c);
// the old hero-only skills are replaced by the class schools (old saves are mapped in save.ts); vine_bind and the
// rest stay as pet skills
for (const id of ['sword_slash', 'blade_flurry', 'hammer_quake', 'arrow_rain', 'break_spell']) removeRow(sk, id);
const COMMON = ['strike', 'fireball', 'stone_wall', 'light_beam', 'heal_song'];
sk.eachRow((r, n) => {
  if (n === 1) return;
  const h = head(sk), id = r.getCell(1).value;
  const set = (k, v) => { r.getCell(h.indexOf(k)).value = v; };
  if (COMMON.includes(id)) { set('cls', ''); set('school', ''); set('tier', 0); set('words', 0); }
  else if (!String(id).match(/^[wmp]_/)) { set('cls', 'pet'); set('school', ''); set('tier', 1); set('words', 0); }
});
for (const s of [...classSkills, ...petSkills]) upsert(sk, s);

// pets: form 2 and form 3 learn their element's tier skill (fairy-tale lines keep their form-2 special)
const pets = wb.getWorksheet('pets'), evo = wb.getWorksheet('pet_evolutions');
const ph = head(pets), eh = head(evo);
const from = {}; evo.eachRow((r, n) => { if (n > 1) from[r.getCell(eh.indexOf('to')).value] = r.getCell(eh.indexOf('from')).value; });
const formOf = id => { let n = 1; while (from[id]) { id = from[id]; n++; } return n; };
const rootOf = id => { while (from[id]) id = from[id]; return id; };
const STORY = ['red_hood', 'brick_pig', 'gold_hen'];
pets.eachRow((r, n) => {
  if (n === 1) return;
  const id = r.getCell(ph.indexOf('id')).value, el = r.getCell(ph.indexOf('element')).value, f = formOf(id);
  if (f < 2 || !PET[el]) return;
  if (f === 2 && STORY.includes(rootOf(id))) return;
  r.getCell(ph.indexOf('skill')).value = `p_${el}${Math.min(3, f)}`;
});

// level rewards: no skills any more (the slots stay)
const lr = wb.getWorksheet('level_rewards'), lh = head(lr);
lr.eachRow((r, n) => { if (n > 1) r.getCell(lh.indexOf('skill')).value = null; });

// old skill books teach the class skill that replaced their skill (learning still needs the class and the tier's gates)
const BOOKS = { book_sword_slash: 'w_sword1', book_blade_flurry: 'w_blade1', book_hammer_quake: 'w_hammer2', book_arrow_rain: 'w_bow2', book_leaf_blade: 'm_wind1' };
const items = wb.getWorksheet('items'), ih = head(items);
items.eachRow((r, n) => { const to = n > 1 && BOOKS[r.getCell(1).value]; if (to) r.getCell(ih.findIndex(x => x === 'value' || x === 'value{}')).value = JSON.stringify({ skill: to }); });

const config = wb.getWorksheet('config');
setKey(config, 'classLevel', 10);
setKey(config, 'classChangePoints', 500);
setKey(config, 'classes', [
  { id: 'warrior', name: '战士', emoji: '⚔️', desc: '拿剑、短刀、锤子或弓近身战斗：耗魔力少，体系有破甲、连击、眩晕、多段。' },
  { id: 'mage', name: '魔法师', emoji: '🔮', desc: '拿法杖放元素魔法：耗魔力多，火水风土雷五系，打克制的属性伤害更高。' },
]);
setKey(config, 'skillSchools', SCHOOLS.map(({ id, cls, name, emoji, weapon, element, trait }) => ({ id, cls, name, emoji, weapon, element, trait })));
await wb.xlsx.writeFile(path);

// 书爷爷 teaches only 治愈之歌 now; the class skills are learnt on the skills page
const rp = 'assets/content-src/regions/xinxin_meadow/region.xlsx', rb = new ExcelJS.Workbook();
await rb.xlsx.readFile(rp);
const npcs = rb.getWorksheet('npcs'), nh = head(npcs);
npcs.eachRow((r, n) => { if (n > 1 && r.getCell(nh.indexOf('id')).value === 'chief') r.getCell(nh.indexOf('shop[]')).value = 'skill:heal_song'; });
await rb.xlsx.writeFile(rp);
console.log('patched', path, rp, classSkills.length, 'class skills,', petSkills.length, 'pet skills');
