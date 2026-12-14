// Idempotent source patch (2026-12-14, user decisions; design/skills-equipment-v3.md §2, §2.1, §9):
//  - hero skills rebuilt as 12 schools × 4 tiers: 重击 / 连击 / 横扫 (physical, all single but 横扫), 火 / 水 / 风 / 雷
//    (pure damage magic, the same power per tier), 土 = 加抗性 + 加攻, 木 = 治护 (heal from max MP + shield from attack),
//    破甲 (减防 / 减抗 / 降攻 on the enemies), 昏睡, 混乱 (control); the old sword / blade / hammer / bow, earth
//    magic, 加速 and 加防 go. Support and control skills carry no element (only 土 and 木 do)
//  - the 3 story skills 火球术 / 岩石护盾 / 圣光 are gone: the story gives 火焰 1 级, 土 1 级 and 破甲 1 级 instead
//  - no school slots and no forgetting: config skillSchools lists the 12 schools with their group
//  - element 木 (wood) added, counter table rebuilt: fire > wood, dark; water > fire, earth; wind > thunder, light;
//    thunder > water, wind; earth / wood / light / dark beat nothing
//  - every tier-2 magic and support skill has two targets (magic at power 1.7, 削弱咒, 沉睡术, 乱心咒: two enemies;
//    土 / 木: two teammates)
//  - 迷糊羊 (the element tutorial) is wood now, so the fire skill still beats it
// Safe to run twice. usage: node tools/content/patch-1214-skills-v3.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);

const LEARN = [100, 200, 400, 700], PPL = [80, 100, 120, 150], LV = [10, 20, 30, 40];
const fx = (kind, value, more = {}) => ({ kind, value, ...more });
const phys = '物理', TGT = { single: '单体', two: '打两个', three: '打三个', all: '全体', ally: '一个队友', ally2: '两个队友' };
const crit = v => [fx('crit', v)], combo = v => [fx('combo', v)];
const heal = (mp, atk, more = []) => [fx('heal', 0, { stat: 'mp', ratio: mp }), fx('shield', 0, { stat: 'atk', ratio: atk, turns: 2 }), ...more];
const RATE = [0.25, 0.4, 0.55, 0.7], HIT = [2.2, 2.9, 3.7, 4.6];
/** 破甲: defence and resistance −v, attack −a, for t rounds (every tier does all three) */
const brk = (v, a, t) => [fx('defDown', v, { turns: t }), fx('resDown', v, { turns: t }), fx('atkDown', a, { turns: t })];

const NEW = {
  heavy: { cls: 'warrior', element: 'none', name: '重击', emoji: '💢', group: phys, trait: '暴击：单体，技能自带暴击率（最高 +70%）', rows: [
    ['重击', '🗡️', 'single', HIT[0], 5, crit(RATE[0]), 'sword_wave'], ['裂甲重斩', '💢', 'single', HIT[1], 9, crit(RATE[1]), 'sword_break'],
    ['震岳击', '🔨', 'single', HIT[2], 13, crit(RATE[2]), 'hammer_smash'], ['山崩重击', '⛰️', 'single', HIT[3], 20, crit(RATE[3]), 'hammer_rocks']] },
  combo: { cls: 'warrior', element: 'none', name: '连击', emoji: '💨', group: phys, trait: '连击：单体，技能自带连击率（最高 +70%）', rows: [
    ['疾影连击', '🔪', 'single', HIT[0], 5, combo(RATE[0]), 'blade_rush'], ['影步乱舞', '🌪️', 'single', HIT[1], 9, combo(RATE[1]), 'blade_dance'],
    ['千影突袭', '💨', 'single', HIT[2], 13, combo(RATE[2]), 'blade_storm'], ['影舞旋风', '🌀', 'single', HIT[3], 20, combo(RATE[3]), 'blade_cyclone']] },
  sweep: { cls: 'warrior', element: 'none', name: '横扫', emoji: '🌀', group: phys, trait: '群攻：打两个、三个或全体', rows: [
    ['横扫', '🌀', 'two', 1.8, 5, [], 'sword_spin'], ['星雨横扫', '🌧️', 'two', 2.4, 9, [], 'arrow_rain'],
    ['震地横扫', '💥', 'three', 2.6, 13, [], 'hammer_quake'], ['流星火雨', '☄️', 'all', 2.6, 20, [], 'arrow_meteor']] },
  earth: { cls: 'support', element: 'earth', name: '大地', emoji: '🪨', group: '辅助', trait: '守护：给队友加抗性和攻击', rows: [
    ['岩甲术', '🪨', 'ally', 0, 8, [fx('resUp', 0.2, { turns: 2 }), fx('atkUp', 0.4, { turns: 2 })], 'buff_res'],
    ['岩石屏障', '🔮', 'ally2', 0, 12, [fx('resUp', 0.2, { turns: 2 }), fx('atkUp', 0.4, { turns: 2 })], 'buff_res'],
    ['坚岩护体', '🛡️', 'ally', 0, 18, [fx('resUp', 0.4, { turns: 3 }), fx('atkUp', 0.9, { turns: 3 })], 'buff_atk'],
    ['大地守护', '🌈', 'all', 0, 26, [fx('resUp', 0.35, { turns: 3 }), fx('atkUp', 0.8, { turns: 3 })], 'buff_atk']] },
  wood: { cls: 'support', element: 'wood', name: '森林', emoji: '🌿', group: '辅助', trait: '治护：治疗看魔力，同时给护盾，护盾看攻击', rows: [
    ['回春术', '🌱', 'ally', 0, 10, heal(1.6, 1.0), 'pet_heal'], ['双生藤', '🌳', 'ally2', 0, 14, heal(1.3, 0.8), 'pet_regen'],
    ['万木回春', '🍀', 'ally', 0, 18, heal(3.0, 1.2, [fx('cleanse', 1)]), 'pet_heal'], ['森之祝福', '🌲', 'all', 0, 28, heal(2.2, 1.6, [fx('cleanse', 1)]), 'pet_shield']] },
  break: { cls: 'support', element: 'none', name: '破甲', emoji: '✨', group: '辅助', trait: '破甲：每一招都让敌人防御、抗性和攻击一起变低', rows: [
    ['破甲光', '✨', 'single', 0, 8, brk(0.25, 0.2, 2), 'pspell_light'],
    ['削弱咒', '🌀', 'two', 0, 12, brk(0.25, 0.2, 2), 'pspell_dark'],
    ['碎甲圣光', '🌟', 'all', 0, 18, brk(0.3, 0.25, 2), 'pspell_light'],
    ['万象崩解', '💥', 'all', 0, 26, brk(0.35, 0.3, 3), 'pspell_dark']] },
  sleep: { cls: 'support', element: 'none', name: '昏睡', emoji: '😴', group: '控制', trait: '昏睡：让敌人睡几回合，被打会醒（首领更难控制）', rows: [
    ['打盹术', '😴', 'single', 0, 10, [fx('sleep', 1, { turns: 2, chance: 0.7 })], 'sk_sleep'], ['沉睡术', '🌙', 'two', 0, 16, [fx('sleep', 1, { turns: 2, chance: 0.6 })], 'sk_sleep'],
    ['安眠曲', '🎵', 'single', 0, 18, [fx('sleep', 1, { turns: 3, chance: 0.9 })], 'sk_sleep'], ['长眠之歌', '🌌', 'all', 0, 26, [fx('sleep', 1, { turns: 3, chance: 0.8 })], 'sk_sleep']] },
  confuse: { cls: 'support', element: 'none', name: '混乱', emoji: '💫', group: '控制', trait: '混乱：让敌人分不清敌友，乱打人', rows: [
    ['迷魂咒', '💫', 'single', 0, 12, [fx('confuse', 1, { turns: 2, chance: 0.5 })], 'sk_confuse'], ['乱心咒', '🌀', 'two', 0, 18, [fx('confuse', 1, { turns: 2, chance: 0.45 })], 'sk_confuse'],
    ['迷心雾', '🌫️', 'single', 0, 20, [fx('confuse', 1, { turns: 3, chance: 0.75 })], 'sk_confuse'], ['大混乱', '🎭', 'all', 0, 28, [fx('confuse', 1, { turns: 3, chance: 0.7 })], 'sk_confuse']] },
};
const ID = { heavy: 'w_heavy', combo: 'w_combo', sweep: 'w_sweep', earth: 's_earth', wood: 's_wood', break: 's_break', sleep: 's_sleep', confuse: 's_confuse' };
const MAGIC = { fire: ['火焰', '🔥'], water: ['潮汐', '💧'], wind: ['疾风', '🌪️'], thunder: ['雷电', '⚡'] };

/** plain words for a new skill's card */
function descOf(name, tier, target, power, effects) {
  const bits = [];
  if (power > 0) bits.push(`${TGT[target]}伤害`);
  // 破甲: one line for its three effects
  const dd = effects.find(e => e.kind === 'defDown'), ad = effects.find(e => e.kind === 'atkDown');
  if (dd && ad && effects.some(e => e.kind === 'resDown')) {
    const whom = target === 'all' ? '所有敌人' : target === 'two' ? '两个敌人' : '一个敌人';
    return `${name} ${tier} 级：${whom}防御和抗性 -${Math.round(dd.value * 100)}%，攻击 -${Math.round(ad.value * 100)}%，${dd.turns ?? 2} 回合`;
  }
  for (const e of effects) {
    const p = Math.round(e.value * 100), t = e.turns ?? 2, ch = e.chance !== undefined ? `${Math.round(e.chance * 100)}% ` : '';
    const who = target === 'all' ? '全体' : target === 'ally' ? '一个队友' : target === 'ally2' ? '两个队友' : target === 'two' ? '两个敌人' : '一个敌人';
    if (e.kind === 'crit') bits.push(`这一招暴击率 +${p}%`);
    if (e.kind === 'combo') bits.push(`这一招连击率 +${p}%`);
    if (e.kind === 'resUp') bits.push(`${target === 'all' ? '全队' : who}抗性 +${p}%，${t} 回合`);
    if (e.kind === 'defUp') bits.push(`防御 +${p}%`);
    if (e.kind === 'atkDown') bits.push(`${target === 'all' ? '所有敌人' : who}攻击 -${p}%，${t} 回合`);
    if (e.kind === 'resDown') bits.push(`抗性 -${p}%`);
    if (e.kind === 'defDown') bits.push(`${target === 'all' ? '所有敌人' : who}防御 -${p}%，${t} 回合`);
    if (e.kind === 'atkUp') bits.push(`${target === 'all' ? '全队' : who}攻击 +${p}%，${t} 回合`);
    if (e.kind === 'heal') bits.push(`${target === 'all' ? '全队' : who}回血（看魔力）`);
    if (e.kind === 'shield') bits.push('再给护盾（看攻击）');
    if (e.kind === 'cleanse') bits.push('并清除坏状态');
    if (e.kind === 'sleep') bits.push(`${ch}让${target === 'all' ? '所有敌人' : who}睡 ${t} 回合，被打会醒`);
    if (e.kind === 'confuse') bits.push(`${ch}让${who}迷惑 ${t} 回合，乱打人`);
    if (e.kind === 'stun') bits.push(`${ch}让${who}晕 ${t} 回合`);
  }
  return `${name} ${tier} 级：${bits.join('；')}`;
}

const sk = wb.getWorksheet('skills');
const head = sk.getRow(1).values, col = name => head.indexOf(name);
const OLD = /^(w_(sword|blade|hammer|bow)[1-4]|m_earth[1-4]|(sleep|confuse|atk_buff|spd_buff|def_buff|res_buff)[1-4]|w_(heavy|combo|sweep)[1-4]|s_(earth|wood|light|dark|atk|break|sleep|confuse)[1-4]|fireball|stone_wall|light_beam)$/;
// drop the old school rows (and an earlier run's new rows), from the bottom up
const drop = [];
sk.eachRow((r, n) => { if (n > 1 && OLD.test(String(r.getCell(col('id')).value ?? ''))) drop.push(n); });
for (const n of drop.reverse()) sk.spliceRows(n, 1);
const put = (r, o) => { for (const [k, v] of Object.entries(o)) r.getCell(col(k === 'effects' ? 'effects{}' : k)).value = v; };
let added = 0;
for (const [school, d] of Object.entries(NEW)) d.rows.forEach((t, i) => {
  const [name, emoji, target, power, mpCost, effects, anim] = t;
  const r = sk.addRow([]);
  put(r, { id: `${ID[school]}${i + 1}`, name, emoji, element: d.element, target, power, mpCost, cooldown: 0, effects: JSON.stringify(effects),
    unlockRank: 'r0', unlockLevel: LV[i], pointsPerLevel: PPL[i], fx: anim, desc: descOf(d.name, i + 1, target, power, effects), weapon: null,
    learnPoints: LEARN[i], cls: d.cls, school, tier: i + 1, words: 0 });
  added++;
});
// magic: pure damage, no burn / atkDown / crit / stun
sk.eachRow((r, n) => {
  if (n === 1) return;
  const id = String(r.getCell(col('id')).value ?? '');
  const m = /^m_(fire|water|wind|thunder)([1-4])$/.exec(id);
  if (m) {
    // 2 级 hits two enemies (2026-12-14, user: every tier-2 magic and support skill has two targets)
    if (m[2] === '2') { r.getCell(col('target')).value = 'two'; r.getCell(col('power')).value = 1.7; }
    put(r, { effects: '[]', desc: `${MAGIC[m[1]][0]} ${m[2]} 级：${TGT[String(r.getCell(col('target')).value)]}${MAGIC[m[1]][1]}伤害，克制的敌人多打一半` });
  }
});

// ---- skill books of the old weapon skills teach the new skill of the same tier (item ids stay: saves hold them) ----
const BOOKS = { book_sword_slash: ['w_heavy1', '重击', '📕', 'green'], book_blade_flurry: ['w_combo1', '疾影连击', '📙', 'green'], book_hammer_quake: ['w_heavy2', '裂甲重斩', '📒', 'blue'], book_arrow_rain: ['w_sweep2', '星雨横扫', '📓', 'blue'] };
const items = wb.getWorksheet('items');
items.eachRow((r, n) => {
  const b = BOOKS[String(r.getCell(1).value)];
  if (n === 1 || !b) return;
  // columns: id, name, emoji, kind, price, points, value{}, desc, quality
  r.getCell(2).value = `技能书·${b[1]}`; r.getCell(3).value = b[2]; r.getCell(7).value = JSON.stringify({ skill: b[0] }); r.getCell(8).value = `学会${b[1]}`; r.getCell(9).value = b[3];
});

// ---- elements: wood, and the new counter table ----
const el = wb.getWorksheet('elements');
const BEATS = { fire: 'wood|dark', water: 'fire|earth', wind: 'thunder|light', thunder: 'water|wind', earth: '', wood: '', light: '', dark: '', none: '' };
let hasWood = false;
el.eachRow((r, n) => {
  if (n === 1) return;
  const id = String(r.getCell(1).value);
  if (id === 'wood') hasWood = true;
  if (id in BEATS) r.getCell(4).value = BEATS[id] || null;
});
if (!hasWood) {
  // keep 无 last: put 木 just before it
  let noneRow = 0; el.eachRow((r, n) => { if (r.getCell(1).value === 'none') noneRow = n; });
  el.insertRow(noneRow || el.rowCount + 1, ['wood', '木', '🌿', null]);
}

// ---- monsters: 迷糊羊 is wood ----
let sheep = 0;
for (const ws of wb.worksheets) {
  const h = ws.getRow(1).values; const ci = h.indexOf('id'), ce = h.indexOf('element');
  if (ci < 0 || ce < 0) continue;
  ws.eachRow((r, n) => { if (n > 1 && r.getCell(ci).value === 'dizzy_sheep') { r.getCell(ce).value = 'wood'; sheep++; } });
}

// ---- config: the 12 schools, no slots ----
const cfgWs = wb.getWorksheet('config');
const rowOf = key => { let row = null; cfgWs.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === key) row = r; }); return row ?? cfgWs.addRow([key]); };
const schools = [
  ...['heavy', 'combo', 'sweep'].map(id => ({ id, cls: 'warrior', group: phys, name: NEW[id].name, emoji: NEW[id].emoji, weapon: '', element: 'none', trait: NEW[id].trait })),
  { id: 'fire', cls: 'mage', group: '魔法', name: '火焰', emoji: '🔥', weapon: '', element: 'fire', trait: '火：克制木和暗' },
  { id: 'water', cls: 'mage', group: '魔法', name: '潮汐', emoji: '💧', weapon: '', element: 'water', trait: '水：克制火和土' },
  { id: 'wind', cls: 'mage', group: '魔法', name: '疾风', emoji: '🌪️', weapon: '', element: 'wind', trait: '风：克制雷和光' },
  { id: 'thunder', cls: 'mage', group: '魔法', name: '雷电', emoji: '⚡', weapon: '', element: 'thunder', trait: '雷：克制水和风' },
  ...['earth', 'wood', 'break', 'sleep', 'confuse'].map(id => ({ id, cls: 'support', group: NEW[id].group, name: NEW[id].name, emoji: NEW[id].emoji, weapon: '', element: NEW[id].element, trait: NEW[id].trait })),
];
rowOf('skillSchools').getCell(2).value = JSON.stringify(schools);

await wb.xlsx.writeFile(path);

// 迷糊羊 lives in the meadow's own table
const rpath = 'assets/content-src/regions/xinxin_meadow/region.xlsx', rwb = new ExcelJS.Workbook();
await rwb.xlsx.readFile(rpath);
for (const ws of rwb.worksheets) {
  const h = ws.getRow(1).values; const ci = h.indexOf('id'), ce = h.indexOf('element');
  if (ci < 0 || ce < 0) continue;
  ws.eachRow((r, n) => {
    if (n === 1 || r.getCell(ci).value !== 'dizzy_sheep') return;
    r.getCell(ce).value = 'wood'; sheep++;
    r.eachCell(c => { if (typeof c.value === 'string' && c.value.includes('旋风')) c.value = c.value.replaceAll('旋风冲撞', '羊角冲撞').replaceAll('旋风削弱击', '迷糊削弱击'); });
  });
  // 雷角牛: the starter pet 芽芽兔 (earth) no longer beats thunder, so the bull has 10% less HP (123 → 111) to keep
  // 雷鸣岗 at its old pass rate (tests/unit/p2.test.ts field battles)
  const hs = ws.getRow(1).values, cs = hs.indexOf('stats{}');
  if (cs > 0) ws.eachRow((r, n) => {
    if (n === 1 || r.getCell(ci).value !== 'thunder_bull') return;
    const st = JSON.parse(String(r.getCell(cs).value));
    if (st.hp === 123) { st.hp = 111; r.getCell(cs).value = JSON.stringify(st); }
  });
}
await rwb.xlsx.writeFile(rpath);
console.log('patched', path, `dropped ${drop.length} old rows, added ${added} school skills, wood ${hasWood ? 'kept' : 'added'}, sheep rows ${sheep}`);
