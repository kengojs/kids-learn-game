// Idempotent source patch (2026-12-14, user: 「按建议做」): equipment 3.0 step 5 — set affixes and the new legendaries
// (design/skills-equipment-v3.md §6, §7; GDD §7.0.3).
//  - set_affixes: 11 sets (裂锋, 疾风, 溅射, 4 elements, 治护, 坚守, 攻破, 迷梦). A green or better plain piece may carry one
//    (config setAffix: green 5 % … red 30 %, boss sources × 2, at most 60 %), picked among the sets its 方向线 belongs to;
//    it adds one fixed row (`attr`). Worn pieces of one set count up to 6: 2 / 4 / 6 pieces switch on `two`, `four`
//    (+ `fourFx`) and the 6-piece effect `six`. Values grow 15 % per 10-level tier of the lowest-level piece worn.
//  - the 10 legendaries: one per 10-level tier. 晨风分光弓 (sun_split) stays as tier 1; tiers 2–10 are new and only give an
//    effect in battle (none tied to answers). The 9 old book legendaries leave; config legacyLegends maps each to the
//    new one of its tier for save migration 17. A legendary drop gives the tier's legendary of the monster's level.
// Safe to run twice. usage: node tools/content/patch-1214-equip-v3-sets.mjs
import ExcelJS from 'exceljs';
import fs from 'node:fs';

const rowOf = (ws, id) => { let row = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === id) row = r; }); return row; };
const head = ws => ws.getRow(1).values;
const cols = ws => Object.fromEntries(head(ws).map((h, i) => [h, i]).filter(([h]) => h));
const upsert = (ws, values) => { const r = rowOf(ws, values[0]); if (r) values.forEach((v, i) => { r.getCell(i + 1).value = v; }); else ws.addRow(values); };
const J = v => JSON.stringify(v);

const cpath = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(cpath);
const CFG = wb.getWorksheet('config');
const put = (key, value) => upsert(CFG, [key, typeof value === 'string' ? value : J(value)]);

// a new attribute: 物理攻击加成 (攻破 2 件), a share of the physical attack
upsert(wb.getWorksheet('attributes'), ['patk_pct', '物理攻击加成', 'percent', 0, 5, 2, 'combat', 400, 'bonus', 'phys']);

// ---- set affixes ----
const PHYS = 'crit_combo|crit_power|combo_chain|phys_support';
let S = wb.getWorksheet('set_affixes');
if (!S) { S = wb.addWorksheet('set_affixes'); S.addRow(['id', 'name', 'emoji', 'attr', 'two{}', 'four{}', 'fourFx', 'six', 'sixParams{}', 'sixText', 'lines[]', 'element', 'school']); }
const SETS = [
  ['crit', '裂锋', '🗡️', 'crit_rate', { crit_rate: 0.04 }, { crit_dmg: 0.25 }, '', 'crit_burst', { ratio: 0.3 }, '暴击时追加一次 {ratio} 伤害', PHYS, '', 'heavy'],
  ['combo', '疾风', '🌪️', 'combo_rate', { combo_rate: 0.04 }, { combo_count: 1 }, '', 'combo_ramp', { step: 0.1 }, '连击每一段伤害递增 {step}', PHYS, '', 'combo'],
  ['splash', '溅射', '💥', 'splash_rate', { splash_rate: 0.05 }, { splash_dmg: 0.2 }, '', 'splash_crit', {}, '溅射也能暴击', PHYS, '', 'sweep'],
  ['fire', '烈焰', '🔥', 'dmg_fire', { dmg_fire: 0.08 }, { pen_fire: 0.1 }, '', 'aftershock', { ratio: 0.25 }, '火系技能打中被火克制的敌人时，对其他敌人造成 {ratio} 余波', 'wind_fire_thunder|fire_water_wind|magic_heal', 'fire', 'fire'],
  ['water', '潮汐', '💧', 'dmg_water', { dmg_water: 0.08 }, { pen_water: 0.1 }, '', 'aftershock', { ratio: 0.25 }, '水系技能打中被水克制的敌人时，对其他敌人造成 {ratio} 余波', 'water_wind_thunder|fire_water_wind|magic_heal', 'water', 'water'],
  ['wind', '长风', '🍃', 'dmg_wind', { dmg_wind: 0.08 }, { pen_wind: 0.1 }, '', 'aftershock', { ratio: 0.25 }, '风系技能打中被风克制的敌人时，对其他敌人造成 {ratio} 余波', 'wind_fire_thunder|water_wind_thunder|fire_water_wind|magic_heal', 'wind', 'wind'],
  ['thunder', '雷霆', '⚡', 'dmg_thunder', { dmg_thunder: 0.08 }, { pen_thunder: 0.1 }, '', 'aftershock', { ratio: 0.25 }, '雷系技能打中被雷克制的敌人时，对其他敌人造成 {ratio} 余波', 'wind_fire_thunder|water_wind_thunder|magic_heal', 'thunder', 'thunder'],
  ['heal', '治护', '🌿', 'heal_bonus', { heal_bonus: 0.1 }, { shield_up: 0.15 }, '', 'heal_shield', { ratio: 0.2 }, '治疗时附带等于 {ratio} 治疗量的护盾', 'heal_guard|magic_heal', '', 'wood'],
  ['resist', '坚守', '🛡️', 'res_all', { res_all: 0.04 }, { debuff_res: 0.15 }, '', 'weaken_turn', { add: 1 }, '你施放的减攻多持续 {add} 回合', 'resist|phys_support', '', 'earth'],
  ['break', '攻破', '🔨', 'patk', { patk_pct: 0.06 }, { pierce_rate: 0.05 }, '', 'break_boost', { mul: 0.5 }, '你施放的减防效果 +{mul}', 'atk_break|phys_support', '', 'break'],
  ['control', '迷梦', '🌙', 'ctrl_hit', { ctrl_hit: 0.08 }, {}, 'ctrl_turn', 'control_dmg', { bonus: 0.15 }, '被你控制的敌人受到的伤害 +{bonus}', 'control', '', 'sleep'],
];
for (const v of SETS) upsert(S, v.map(x => (x && typeof x === 'object' ? J(x) : x)));
put('setAffix', { rate: { white: 0, green: 0.05, blue: 0.08, purple: 0.12, orange: 0.2, red: 0.3, set: 0 }, bossMul: 2, max: 0.6, tierUp: 0.15, tierSpan: 10, maxPieces: 6, fourFxText: { ctrl_turn: '控制多 1 回合（对首领无效）' } });

// ---- legendaries ----
const EQ = wb.getWorksheet('equipment'), ec = cols(EQ);
// a legendary's 主属性: 4 rows of its slot's template at the worth of the plain base of its slot and level (like an orange piece)
const TEMPLATE = JSON.parse(String(rowOf(CFG, 'mainTemplate').getCell(2).value));
const MAIN_SCALE = 0.75; // patch-1214-equip-v3-main.mjs
const worth = {}; wb.getWorksheet('main_worth').eachRow((r, n) => { if (n > 1) worth[r.getCell(1).value] = Number(r.getCell(2).value); });
const plainBases = [];
const collect = (ws) => { const c = cols(ws); ws.eachRow((r, n) => { if (n > 1 && worth[r.getCell(1).value] != null) plainBases.push({ id: r.getCell(1).value, slot: r.getCell(c.slot).value, level: Number(r.getCell(c.level).value) }); }); };
collect(EQ);
const regionBooks = {};
for (const dir of fs.readdirSync('assets/content-src/regions')) {
  const p = `assets/content-src/regions/${dir}/region.xlsx`;
  if (!fs.existsSync(p)) continue;
  const rb = new ExcelJS.Workbook(); await rb.xlsx.readFile(p); regionBooks[dir] = { p, rb };
  if (rb.getWorksheet('equipment')) collect(rb.getWorksheet('equipment'));
}
const r1 = x => Math.round(x * 10) / 10;
const legendStats = (slot, level) => {
  const pick = plainBases.filter(b => b.slot === slot && b.level <= level).sort((a, b) => b.level - a.level)[0] ?? plainBases.filter(b => b.slot === slot).sort((a, b) => a.level - b.level)[0];
  const R = worth[pick.id] * MAIN_SCALE, share = [1, 1, 0.5, 0.5];
  return Object.fromEntries(TEMPLATE[slot].slice(0, 4).map((k, i) => { const x = R * share[i]; return [k, k === 'hp' ? Math.round(x * 12) : k === 'mp' ? Math.round(x * 4) : r1(Math.max(0.5, x))]; }));
};
// tier, id, name, emoji, slot, level, region, effect, params, text
const LEGENDS = [
  [1, 'legend_meadow_sun', '晨风分光弓', '🏹', 'weapon', 3, 'xinxin_meadow', 'sun_split', { ratio: 0.4 }, '普通攻击、重击、连击打中后，会分出一支风箭，打旁边的另一只怪（四成伤害）。'],
  [2, 'legend_t2_grass', '草环', '🌾', 'acc', 12, 'billy_goats', 'regen', { ratio: 0.03 }, '每回合开始时回复 3% 体力。'],
  [3, 'legend_t3_echo', '回声法杖', '🪄', 'weapon', 21, 'ugly_duckling', 'echo_cast', { chance: 0.2, ratio: 0.5 }, '魔法技能有 20% 几率再放一次（五成伤害）。'],
  [4, 'legend_t4_wall', '铁壁肩甲', '🛡️', 'body', 31, '', 'shield_reflect', { ratio: 0.5 }, '护盾被打破时，把它挡下的伤害的一半反震给打破它的敌人。'],
  [5, 'legend_t5_moon', '月影戒', '🌙', 'acc', 41, '', 'kill_mp', { ratio: 0.1 }, '打倒一个敌人，回复 10% 魔力。'],
  [6, 'legend_t6_thunder', '雷鸣靴', '⚡', 'feet', 51, '', 'speed_shield', { mul: 2 }, '每场开始时得到等于 2 倍速度的护盾。'],
  [7, 'legend_t7_stars', '群星冠', '✨', 'head', 61, '', 'overheal_shield', {}, '治疗溢出的部分变成护盾。'],
  [8, 'legend_t8_blades', '千刃护手', '🧤', 'hands', 71, '', 'combo_cap', { add: 1 }, '连击次数上限 +1，连击的最后一段必定暴击。'],
  [9, 'legend_t9_rainbow', '七彩法珠', '🔮', 'weapon', 81, '', 'weak_chain', { bonus: 0.3 }, '打中敌人的弱点后，下一个其他元素的技能伤害 +30%。'],
  [10, 'legend_t10_heart', '永恒之心', '❤️', 'acc', 91, '', 'last_stand', {}, '每场一次，受到致命伤害时保留 1 点体力。'],
];
const OLD = { legend_pig_moon: 1, legend_bean_star: 1, legend_goat_oak: 2, legend_bremen_song: 2, legend_ali_lamp: 2, legend_duck_feather: 3, legend_houyi_sun: 3, legend_pino_truth: 3, legend_oz_rainbow: 3 };
const byTier = Object.fromEntries(LEGENDS.map(l => [l[0], l[1]]));
put('legacyLegends', Object.fromEntries(Object.entries(OLD).map(([id, t]) => [id, byTier[t]])));
put('legendTiers', LEGENDS.map(l => l[1]));
put('legendEffectKinds', LEGENDS.map(l => l[7]));
put('legendDrop', { dungeon: 0.05 });
const drop = [];
EQ.eachRow((r, n) => { if (n > 1 && OLD[r.getCell(1).value] !== undefined) drop.push(n); });
for (const n of drop.reverse()) EQ.spliceRows(n, 1);
for (const [, id, name, emoji, slot, level, region, effect, params, text] of LEGENDS) {
  const row = []; row[ec.id] = id; row[ec.name] = name; row[ec.emoji] = emoji; row[ec.slot] = slot; row[ec.quality] = 'orange';
  row[ec['stats{}']] = J(legendStats(slot, level)); row[ec.price] = 0; row[ec.region] = region; row[ec.level] = level;
  row[ec.spread] = slot === 'weapon' ? 0.12 : 0; row[ec['special{}']] = '{}'; row[ec.lore] = text; row[ec.wtype] = slot !== 'weapon' ? '' : id === 'legend_meadow_sun' ? 'bow' : 'staff'; // 晨风分光弓 is a bow
  row[ec.effectId] = effect; row[ec['effectParams{}']] = J(params);
  upsert(EQ, row.slice(1));
}
await wb.xlsx.writeFile(cpath);

// story bosses: 1–10 级的书掉第 1 段，11–20 级第 2 段，21–30 级第 3 段 (adventure.ts gives the tier of the monster's level anyway)
let swapped = 0;
for (const { p, rb } of Object.values(regionBooks)) {
  const M = rb.getWorksheet('monsters');
  if (!M) continue;
  const mc = cols(M);
  M.eachRow((r, n) => {
    if (n === 1) return;
    let d; try { d = JSON.parse(String(r.getCell(mc['drops{}']).value)); } catch { return; }
    if (!Array.isArray(d)) return;
    const L = Number(r.getCell(mc.level).value);
    let changed = false;
    for (const x of d) if (x.item.startsWith('equip:legend_')) { const want = 'equip:' + byTier[Math.min(10, Math.max(1, Math.ceil(L / 10)))]; if (x.item !== want) { x.item = want; changed = true; } }
    if (changed) { r.getCell(mc['drops{}']).value = J(d); swapped++; }
  });
  await rb.xlsx.writeFile(p);
}
console.log('patched; old legendaries dropped', drop.length, 'boss drops swapped', swapped);
