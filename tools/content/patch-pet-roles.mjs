// 宠物定位重做（GDD §8，2026-12-11 用户要求）：每一只宠物按「五大定位 × 细分流派」重写初值、成长、
// 被动和一路进化的技能，并给宠物表加 role / style / rate 三列（定位、流派、物种成长率）。
// 五大定位：physical 物理攻击、magic 魔法、defense 防御、hp 血量、support 辅助。
// 细分流派：
//   physical  combo 连击 / crit 暴击 / pierce 破防 / chase 击杀追击
//   magic     spell_combo 法术连击 / spell_crit 法术暴击 / spell_pen 法术穿透 / spell_aoe 法术群攻
//   defense   tank 减伤 / thorns 反震 / guard 每回合护盾
//   hp        lifesteal 吸血 / regen 再生 / bulwark 血盾
//   support   heal 治疗 / shield 护盾 / atk_up 加攻 / spd_up 加速
// 每条线（109 条，331 个形态）：一阶是基准形状，二阶属性 ×1.65、成长 ×1.27，三阶 ×2.5 / ×1.65
// （沿用 GDD §8.1 的进化倍率）。童话伙伴保留自己的剧情技能，只改数值、定位和被动。
// 幂等：按根形态 id 重算整条线，重复运行结果一样。usage: node tools/content/patch-pet-roles.mjs [xlsx]
import ExcelJS from 'exceljs';

const path = process.argv[2] ?? 'assets/content-src/common.xlsx';
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);

const cell = v => (v && typeof v === 'object' && 'result' in v ? v.result : v);
const head = ws => { const h = []; ws.getRow(1).eachCell((c, i) => { h[i] = String(c.value ?? '').trim(); }); return h; };
const rowsOf = ws => {
  const h = head(ws), out = [];
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const o = { __row: row };
    for (let i = 1; i < h.length; i++) if (h[i]) o[h[i].replace(/(\[\]|\{\})$/, '')] = cell(row.getCell(i).value);
    out.push(o);
  });
  return out;
};
const toJSON = v => { try { return JSON.parse(String(v || '{}')); } catch { return {}; } };

/* ---------------- 一、定位与流派 ---------------- */

const ROLES = {
  physical: { name: '物理攻击', styles: { combo: '连击', crit: '暴击', pierce: '破防', chase: '击杀追击' } },
  magic: { name: '魔法', styles: { spell_combo: '法术连击', spell_crit: '法术暴击', spell_pen: '法术穿透', spell_aoe: '法术群攻' } },
  defense: { name: '防御', styles: { tank: '减伤', thorns: '反震', guard: '护盾' } },
  hp: { name: '血量', styles: { lifesteal: '吸血', regen: '再生', bulwark: '血盾' } },
  support: { name: '辅助', styles: { heal: '治疗', shield: '护盾', atk_up: '加攻', spd_up: '加速' } },
};

// 一阶基准：hp 90 / atk 10 / def 6 / spd 10 / mp 20，每级 hp 22 / atk 2.8 / def 1.9 / spd 0.65 / mp 2
// 乘数 = 相对这个基准。魔法流派另给 matk（基准攻击的倍数）和更高的 mp。
const BASE = { hp: 90, atk: 10, def: 6, spd: 10, mp: 20 };
const BASE_G = { hp: 22, atk: 2.8, def: 1.9, spd: 0.65, mp: 2 };
const M = (hp, atk, def, spd, mp, matk = 0) => ({ hp, atk, def, spd, mp, matk });

// stats / growth 乘数、物种成长率（rate）、流派名
const PROTO = {
  // —— 物理攻击 ——
  combo:   { role: 'physical', stats: M(0.84, 1.12, 0.80, 1.08, 1.00), growth: M(0.84, 1.25, 0.80, 1.10, 1.00), rate: 1.18 },
  crit:    { role: 'physical', stats: M(0.76, 1.28, 0.72, 1.00, 1.00), growth: M(0.76, 1.42, 0.72, 1.00, 1.00), rate: 1.14 },
  pierce:  { role: 'physical', stats: M(0.90, 1.20, 0.86, 0.92, 1.00), growth: M(0.90, 1.32, 0.86, 0.92, 1.00), rate: 1.08 },
  chase:   { role: 'physical', stats: M(0.78, 1.10, 0.70, 1.22, 1.00), growth: M(0.78, 1.20, 0.70, 1.25, 1.00), rate: 1.22 },
  // —— 魔法 ——
  spell_combo: { role: 'magic', stats: M(0.66, 0.82, 0.60, 1.00, 1.20, 1.15), growth: M(0.66, 0.82, 0.60, 1.00, 1.10, 1.25), rate: 1.12 },
  spell_crit:  { role: 'magic', stats: M(0.62, 0.78, 0.58, 0.98, 1.10, 1.30), growth: M(0.62, 0.78, 0.58, 0.98, 1.00, 1.40), rate: 1.15 },
  spell_pen:   { role: 'magic', stats: M(0.70, 0.86, 0.64, 0.96, 1.15, 1.20), growth: M(0.70, 0.86, 0.64, 0.96, 1.05, 1.30), rate: 1.06 },
  spell_aoe:   { role: 'magic', stats: M(0.68, 0.80, 0.62, 1.04, 1.30, 1.18), growth: M(0.68, 0.80, 0.62, 1.04, 1.25, 1.22), rate: 1.04 },
  // —— 防御 ——
  tank:    { role: 'defense', stats: M(1.15, 0.78, 1.80, 0.72, 1.00), growth: M(1.05, 0.75, 1.90, 0.72, 1.00), rate: 0.92 },
  thorns:  { role: 'defense', stats: M(1.10, 0.74, 1.60, 0.78, 1.00), growth: M(1.05, 0.74, 1.70, 0.78, 1.00), rate: 0.90 },
  guard:   { role: 'defense', stats: M(1.20, 0.70, 1.70, 0.70, 1.00), growth: M(1.15, 0.70, 1.80, 0.70, 1.00), rate: 0.88 },
  // —— 血量 ——
  lifesteal: { role: 'hp', stats: M(1.55, 1.00, 0.95, 0.98, 1.00), growth: M(1.60, 1.05, 0.95, 0.98, 1.00), rate: 1.00 },
  regen:     { role: 'hp', stats: M(1.70, 0.80, 1.10, 0.80, 1.00), growth: M(1.75, 0.80, 1.10, 0.80, 1.00), rate: 0.95 },
  bulwark:   { role: 'hp', stats: M(1.95, 0.70, 1.30, 0.68, 1.00), growth: M(2.00, 0.70, 1.30, 0.68, 1.00), rate: 0.85 },
  // —— 辅助 ——
  heal:    { role: 'support', stats: M(1.05, 0.68, 1.00, 1.05, 1.15), growth: M(1.00, 0.68, 1.00, 1.05, 1.10), rate: 1.06 },
  shield:  { role: 'support', stats: M(1.15, 0.65, 1.25, 0.95, 1.10), growth: M(1.10, 0.65, 1.30, 0.95, 1.05), rate: 0.98 },
  atk_up:  { role: 'support', stats: M(0.95, 0.78, 0.95, 1.05, 1.20), growth: M(0.95, 0.78, 0.95, 1.05, 1.15), rate: 1.10 },
  spd_up:  { role: 'support', stats: M(0.86, 0.76, 0.85, 1.35, 1.15), growth: M(0.86, 0.76, 0.85, 1.35, 1.10), rate: 1.24 },
  def_up:  { role: 'support', stats: M(1.10, 0.62, 1.40, 0.90, 1.10), growth: M(1.05, 0.62, 1.45, 0.90, 1.05), rate: 0.96 },
  res_up:  { role: 'support', stats: M(1.00, 0.60, 1.20, 0.95, 1.15), growth: M(0.98, 0.60, 1.25, 0.95, 1.10), rate: 1.00 },
};

// 109 条进化线的根形态 → [定位, 流派]
const PLAN = {
  // 普通宠物 4 条 + 星芽狐
  sprout_bunny: ['physical', 'combo'], ember_kit: ['physical', 'crit'], puddle_pal: ['hp', 'lifesteal'], mist_moth: ['support', 'spd_up'], leaf_star_fox: ['physical', 'combo'],
  // 童话伙伴 10 条
  red_hood: ['support', 'heal'], brick_pig: ['defense', 'guard'], gold_hen: ['support', 'heal'], big_goat: ['physical', 'pierce'], donkey_bard: ['support', 'atk_up'],
  marjana: ['magic', 'spell_pen'], little_swan: ['support', 'shield'], jade_rabbit: ['support', 'heal'], talking_cricket: ['support', 'spd_up'], cowardly_lion: ['support', 'atk_up'],
  // 小红帽
  angry_bunny: ['physical', 'pierce'], dizzy_sheep: ['support', 'spd_up'], firetail_fox: ['physical', 'crit'], puddle_frog: ['hp', 'lifesteal'], mud_pig: ['defense', 'tank'],
  thunder_bull: ['physical', 'pierce'], little_wolf: ['physical', 'chase'], faded_wolf: ['physical', 'chase'], tumble_weed: ['magic', 'spell_aoe'], stick_bug: ['defense', 'tank'],
  // 三只小猪
  huff_pup: ['physical', 'combo'], thief_crow: ['physical', 'chase'], angry_bee: ['physical', 'combo'], huff_wolf: ['physical', 'crit'], field_rat: ['physical', 'combo'],
  road_goat: ['physical', 'pierce'], bean_sprout: ['hp', 'regen'], vine_snake: ['hp', 'lifesteal'], cloud_lamb: ['support', 'shield'], storm_cloud: ['magic', 'spell_aoe'],
  // 杰克与魔豆
  soup_pot: ['magic', 'spell_aoe'], giant_hound: ['physical', 'chase'], guard_goose: ['support', 'def_up'], sky_giant: ['hp', 'bulwark'], grass_locust: ['physical', 'combo'],
  river_crab: ['defense', 'tank'], pebble_imp: ['defense', 'thorns'], ember_fly: ['magic', 'spell_crit'], spark_hog: ['defense', 'thorns'], mist_wisp: ['support', 'heal'],
  bridge_bat: ['hp', 'lifesteal'], river_pike: ['hp', 'lifesteal'], stone_ram: ['defense', 'tank'], bridge_troll: ['hp', 'bulwark'],
  // 不来梅
  sack_mouse: ['physical', 'combo'], straw_scare: ['magic', 'spell_aoe'], lantern_moth: ['magic', 'spell_crit'], night_owl: ['physical', 'crit'], wild_boar: ['physical', 'pierce'],
  thunder_drum: ['support', 'atk_up'], raccoon_thief: ['physical', 'chase'], brass_horn: ['support', 'atk_up'], guard_bear: ['defense', 'guard'], raccoon_chief: ['physical', 'chase'],
  // 一千零一夜
  sand_scorpion: ['defense', 'thorns'], dust_devil: ['magic', 'spell_aoe'], date_monkey: ['physical', 'combo'], sun_lizard: ['magic', 'spell_crit'], gem_beetle: ['support', 'res_up'],
  angry_camel: ['physical', 'pierce'], jackal_thief: ['physical', 'chase'], cave_golem: ['defense', 'guard'], oil_jar: ['hp', 'bulwark'], jackal_chief: ['physical', 'chase'],
  // 丑小鸭
  pond_frog: ['hp', 'lifesteal'], bully_turkey: ['physical', 'crit'], mud_eel: ['hp', 'regen'], marsh_crane: ['support', 'spd_up'], autumn_leaf: ['magic', 'spell_combo'],
  rain_cloud: ['magic', 'spell_aoe'], frost_fox: ['magic', 'spell_crit'], big_hound: ['physical', 'chase'], frozen_pike: ['hp', 'bulwark'], blizzard_spirit: ['magic', 'spell_aoe'],
  // 后羿射日
  cinder_sprite: ['magic', 'spell_combo'], crack_turtle: ['defense', 'tank'], dust_mole: ['physical', 'chase'], heat_mirage: ['magic', 'spell_pen'], flame_bird: ['magic', 'spell_combo'],
  storm_ox: ['physical', 'pierce'], thirst_bat: ['hp', 'lifesteal'], kunlun_tiger: ['physical', 'crit'], gold_crow: ['magic', 'spell_crit'], big_sun: ['magic', 'spell_aoe'],
  // 匹诺曹
  wood_termite: ['physical', 'combo'], ink_blot: ['magic', 'spell_pen'], coin_magpie: ['support', 'spd_up'], wind_mouse: ['physical', 'combo'], candy_imp: ['magic', 'spell_combo'],
  sea_crab: ['defense', 'tank'], jelly_glow: ['magic', 'spell_combo'], show_marionette: ['hp', 'bulwark'], candy_coach: ['defense', 'guard'], great_shark: ['physical', 'chase'],
  // 绿野仙踪
  tornado_imp: ['magic', 'spell_aoe'], field_crow: ['physical', 'chase'], poppy_sprite: ['magic', 'spell_pen'], grey_wolf: ['physical', 'crit'], black_bee: ['physical', 'combo'],
  river_sprite: ['hp', 'regen'], fighting_tree: ['hp', 'regen'], kalidah: ['hp', 'bulwark'], winged_monkey: ['physical', 'combo'], west_witch: ['magic', 'spell_aoe'],
};

// 童话伙伴：一阶→三阶都保留剧情技能（GDD §8.1）
const STORY = new Set(['red_hood', 'brick_pig', 'gold_hen', 'big_goat', 'donkey_bard', 'marjana', 'little_swan', 'jade_rabbit', 'talking_cricket', 'cowardly_lion']);

// 混合定位（2026-12-12，用户要求）：根形态 → [副定位, 副流派]。主定位占 70% 的形状和成长、副定位占 30%，
// 被动叠加副流派（副流派按一半数值），物种成长率也按 70/30 混合；技能仍按主流派给，宠物就同时有两条路的长处。
const MIX = {
  sprout_bunny: ['hp', 'regen'],        // 物理 · 连击 + 血量 · 再生
  ember_kit: ['magic', 'spell_crit'],   // 物理 · 暴击 + 魔法 · 法术暴击
  brick_pig: ['support', 'def_up'],     // 防御 · 每回合护盾 + 辅助 · 加防
  big_goat: ['defense', 'tank'],        // 物理 · 破防 + 防御 · 减伤
  mist_moth: ['magic', 'spell_aoe'],    // 辅助 · 加速 + 魔法 · 法术群攻
  red_hood: ['defense', 'guard'],       // 辅助 · 治疗 + 防御 · 每回合护盾
};

// 每条线自己的体型系数（0.85–1.35，从旧表的体力形状换算）：首领和巨人比同地图的野怪大一截，
// 和小体型的野怪拉开差距，不至于因为同一流派就完全一样。
const WEIGHT = {
  angry_bee: 0.96, angry_bunny: 0.89, angry_camel: 1.0, autumn_leaf: 0.98, bean_sprout: 0.91, big_goat: 1.07,
  big_hound: 1.21, big_sun: 1.35, black_bee: 1.0, blizzard_spirit: 1.35, brass_horn: 1.19, brick_pig: 1.11,
  bridge_bat: 0.91, bridge_troll: 1.23, bully_turkey: 1.01, candy_coach: 1.28, candy_imp: 0.99, cave_golem: 1.19,
  cinder_sprite: 0.97, cloud_lamb: 0.94, coin_magpie: 1.04, cowardly_lion: 1.11, crack_turtle: 1.01, date_monkey: 0.97,
  dizzy_sheep: 0.98, donkey_bard: 1.11, dust_devil: 0.95, dust_mole: 1.0, ember_fly: 0.89, ember_kit: 0.89,
  faded_wolf: 1.16, field_crow: 1.04, field_rat: 0.87, fighting_tree: 1.05, firetail_fox: 0.91, flame_bird: 0.99,
  frost_fox: 0.98, frozen_pike: 1.23, gem_beetle: 0.96, giant_hound: 0.93, gold_crow: 1.26, gold_hen: 1.0,
  grass_locust: 0.95, great_shark: 1.35, grey_wolf: 1.03, guard_bear: 1.17, guard_goose: 1.16, heat_mirage: 0.96,
  huff_pup: 1.0, huff_wolf: 1.23, ink_blot: 1.0, jackal_chief: 1.3, jackal_thief: 0.95, jade_rabbit: 1.07,
  jelly_glow: 1.04, kalidah: 1.28, kunlun_tiger: 1.29, lantern_moth: 0.9, leaf_star_fox: 0.9, little_swan: 1.09,
  little_wolf: 0.86, marjana: 1.05, marsh_crane: 1.02, mist_moth: 0.95, mist_wisp: 0.95, mud_eel: 0.95,
  mud_pig: 0.97, night_owl: 0.94, oil_jar: 1.21, pebble_imp: 0.93, pond_frog: 1.0, poppy_sprite: 1.01,
  puddle_frog: 0.91, puddle_pal: 0.99, raccoon_chief: 1.28, raccoon_thief: 0.94, rain_cloud: 1.0, red_hood: 0.98,
  river_crab: 0.94, river_pike: 1.16, river_sprite: 1.06, road_goat: 0.91, sack_mouse: 0.9, sand_scorpion: 0.96,
  sea_crab: 1.04, show_marionette: 1.29, sky_giant: 1.22, soup_pot: 1.14, spark_hog: 0.93, sprout_bunny: 0.93,
  stick_bug: 0.99, stone_ram: 1.14, storm_cloud: 0.9, storm_ox: 1.07, straw_scare: 1.0, sun_lizard: 0.96,
  talking_cricket: 1.08, thief_crow: 0.93, thirst_bat: 1.0, thunder_bull: 1.02, thunder_drum: 0.95, tornado_imp: 1.08,
  tumble_weed: 1.0, vine_snake: 0.88, west_witch: 1.35, wild_boar: 0.97, wind_mouse: 1.02, winged_monkey: 1.35,
  wood_termite: 1.03,
};

// 一阶/二阶/三阶的技能（童话伙伴不看这张表）
const SKILLS = {
  combo: ['pet_combo_1', 'pet_combo_2', 'pet_combo_3'], crit: ['pet_crit_1', 'pet_crit_2', 'pet_crit_3'],
  pierce: ['pet_pierce_1', 'pet_pierce_2', 'pet_pierce_3'], chase: ['pet_chase_1', 'pet_chase_2', 'pet_chase_3'],
  tank: ['pet_tank_1', 'pet_tank_2', 'pet_tank_3'], thorns: ['pet_thorns_1', 'pet_thorns_2', 'pet_thorns_3'], guard: ['pet_guard_1', 'pet_guard_2', 'pet_guard_3'],
  lifesteal: ['pet_blood_1', 'pet_blood_2', 'pet_blood_3'], regen: ['pet_regen_1', 'pet_regen_2', 'pet_regen_3'], bulwark: ['pet_bulwark_1', 'pet_bulwark_2', 'pet_bulwark_3'],
  heal: ['pet_heal_1', 'pet_heal_2', 'pet_heal_3'], shield: ['pet_shield_1', 'pet_shield_2', 'pet_shield_3'],
  atk_up: ['pet_warcry_1', 'pet_warcry_2', 'pet_warcry_3'], spd_up: ['pet_haste_1', 'pet_haste_2', 'pet_haste_3'],
  def_up: ['pet_defup_1', 'pet_defup_2', 'pet_defup_3'], res_up: ['pet_resup_1', 'pet_resup_2', 'pet_resup_3'],
};

// 魔法宠物：每一阶学本元素的法术（沿用 p_<元素>2/3 的全体 / 单体技能），一阶用元素基础技能
const MAGIC_SKILL = {
  fire: ['ember', 'p_fire2', 'p_fire3'], water: ['p_water1', 'p_water2', 'p_water3'], thunder: ['spark', 'p_thunder2', 'p_thunder3'],
  wind: ['leaf_blade', 'p_wind2', 'p_wind3'], earth: ['seed_shot', 'p_earth2', 'p_earth3'], light: ['p_light1', 'p_light2', 'p_light3'],
  dark: ['shadow_bite', 'p_dark2', 'p_dark3'],
};
// 个别法术系宠物的一阶技能更贴形象（雾蛾的雾纱、女巫的火球之类），保留原来的技能列

// 被动：一阶数值，二阶 ×1.3、三阶 ×1.6
const passiveOf = (style, el) => {
  switch (style) {
    case 'combo': return { combo_rate: 0.18, combo_count: 2, crit_rate: 0.04 };
    case 'crit': return { crit_rate: 0.2, crit_dmg: 1.6 };
    case 'pierce': return { pierce_rate: 0.3, pierce_depth: 0.25 };
    case 'chase': return { kill_chase: 1, combo_rate: 0.08 };
    case 'spell_combo': return { spell_combo_rate: 0.25, spell_combo_count: 2, mp_regen: 2 };
    case 'spell_crit': return { spell_crit_rate: 0.22, spell_crit_dmg: 1.8 };
    case 'spell_pen': { const p = { mp_regen: 2 }; p['pen_' + el] = 0.3; return p; }
    case 'spell_aoe': { const p = { mp_regen: 3 }; p['dmg_' + el] = 0.15; return p; }
    case 'tank': return { dmg_reduce: 0.15, counter_rate: 0.1 };
    case 'thorns': return { thorns: 0.25, counter_rate: 0.12 };
    case 'guard': return { turn_shield: 0.08, res_all: 0.1 };
    case 'lifesteal': return { lifesteal: 0.22 };
    case 'regen': return { regen: 0.045 };
    case 'bulwark': return { dmg_reduce: 0.1, res_all: 0.08 };
    case 'heal': return { heal_bonus: 0.2, mp_regen: 2 };
    case 'shield': return { shield_up: 0.25, mp_regen: 2 };
    case 'atk_up': return { mp_regen: 2, dmg_light: 0.08 };
    case 'spd_up': return { mp_regen: 2, spd: 2 };
    case 'def_up': return { def: 4, res_all: 0.08, mp_regen: 2 };
    case 'res_up': return { res_all: 0.18, mp_regen: 2 };
    default: return {};
  }
};
const PASSIVE_MULT = [1, 1.3, 1.6];

/* ---------------- 二、生成数值 ---------------- */

const r1 = n => Math.round(n * 10) / 10;
const r2 = n => Math.round(n * 100) / 100;
const STAT_MULT = [1, 1.65, 2.5];
const GROWTH_MULT = [1, 1.27, 1.65];

function makeForm(root, depth, proto, style, el, scale = 1, mix = null) {
  // 混合定位：主流派 70% + 副流派 30%（逐项属性、成长、物种成长率），被动叠加副流派的一半
  const p2 = mix ? PROTO[mix[1]] : null, w = 0.3;
  const bl = (a, b) => (b == null ? a : a * (1 - w) + b * w);
  const stats = {}, growth = {};
  for (const k of ['hp', 'atk', 'def', 'spd', 'mp']) {
    stats[k] = r1(BASE[k] * bl(proto.stats[k], p2?.stats[k]) * STAT_MULT[depth] * scale);
    growth[k] = r2(BASE_G[k] * bl(proto.growth[k], p2?.growth[k]) * GROWTH_MULT[depth] * scale);
  }
  if (proto.stats.matk > 0 || (p2?.stats.matk ?? 0) > 0) {
    stats.matk = r1(BASE.atk * bl(proto.stats.matk, p2?.stats.matk ?? 0) * STAT_MULT[depth] * scale);
    growth.matk = r2(BASE_G.atk * bl(proto.growth.matk, p2?.growth.matk ?? 0) * GROWTH_MULT[depth] * scale);
  }
  const pm = PASSIVE_MULT[depth], raw = {};
  const merge = (obj, mul) => { for (const [k, v] of Object.entries(obj)) raw[k] = Math.max(raw[k] ?? 0, v * mul); };
  merge(passiveOf(style, el), 1);
  if (mix) merge(passiveOf(mix[1], el), 0.5);
  const passive = {};
  for (const [k, v] of Object.entries(raw)) {
    // 击杀追击是「有没有」而不是「多少」：上限 1（attributes 的 cap），不随形态放大，否则会被夹掉
    if (k === 'kill_chase') { passive[k] = 1; continue; }
    passive[k] = k === 'combo_count' || k === 'spell_combo_count' || k === 'spd' || k === 'def'
      ? Math.round(v * pm * 10) / 10
      : r2(v * pm);
  }
  return { stats, growth, passive, rate: p2 ? r2(proto.rate * (1 - w) + p2.rate * w) : proto.rate };
}

/* ---------------- 三、写回 pets 表 ---------------- */

const petsWs = wb.getWorksheet('pets'), petsHead = head(petsWs);
const petCol = name => { const i = petsHead.indexOf(name); if (i < 0) throw new Error('pets: no column ' + name); return i; };
const colId = petCol('id'), colStats = petCol('stats{}'), colGrowth = petCol('growth{}'), colPassive = petCol('passive{}'), colSkill = petCol('skill');
const ensureCol = name => {
  let i = petsHead.indexOf(name);
  if (i >= 0) return i;
  i = petsHead.length; // h is 1-based: the next free column number
  petsHead[i] = name; petsWs.getRow(1).getCell(i).value = name;
  return i;
};
const colRole = ensureCol('role'), colStyle = ensureCol('style'), colRate = ensureCol('rate');
// 混合定位：副定位 / 副流派（空 = 单一流派，见 GDD §8 与 design/pet-roles.md）
const colRole2 = ensureCol('role2'), colStyle2 = ensureCol('style2');

const pets = new Map();
petsWs.eachRow((row, n) => {
  if (n === 1) return;
  const id = String(cell(row.getCell(colId).value) ?? '').trim();
  if (id) pets.set(id, row);
});
const evos = rowsOf(wb.getWorksheet('pet_evolutions')).filter(e => e.from && e.to);
const children = {};
for (const e of evos) (children[e.from] ??= []).push(e.to);

const roots = [...pets.keys()].filter(id => !evos.some(e => e.to === id));
let forms = 0;
for (const root of roots) {
  const plan = PLAN[root];
  if (!plan) throw new Error(`no role plan for ${root}`);
  const [role, style] = plan;
  if (!PROTO[style] || PROTO[style].role !== role) throw new Error(`bad plan ${root}: ${role}/${style}`);
  const mix = MIX[root] ?? null;
  if (mix && (!PROTO[mix[1]] || PROTO[mix[1]].role !== mix[0])) throw new Error(`bad mix ${root}: ${mix[0]}/${mix[1]}`);
  const proto = PROTO[style];
  const walk = (id, depth) => {
    const row = pets.get(id);
    if (!row) throw new Error(`unknown pet ${id}`);
    const el = String(cell(row.getCell(petCol('element')).value) ?? 'none');
    const f = makeForm(root, depth, proto, style, el, WEIGHT[root] ?? 1, mix);
    row.getCell(colStats).value = JSON.stringify(f.stats);
    row.getCell(colGrowth).value = JSON.stringify(f.growth);
    row.getCell(colPassive).value = JSON.stringify(f.passive);
    if (!STORY.has(root)) {
      const list = style.startsWith('spell_') ? (MAGIC_SKILL[el] ?? MAGIC_SKILL.earth) : SKILLS[style];
      row.getCell(colSkill).value = list[depth];
    }
    row.getCell(colRole).value = role;
    row.getCell(colStyle).value = style;
    row.getCell(colRate).value = f.rate;
    row.getCell(colRole2).value = mix ? mix[0] : '';
    row.getCell(colStyle2).value = mix ? mix[1] : '';
    forms++;
    for (const child of children[id] ?? []) walk(child, Math.min(2, depth + 1));
  };
  walk(root, 0);
}
if (forms !== 331) throw new Error(`wrote ${forms} forms, expected 331`);

/* ---------------- 四、技能表 ---------------- */

const FX = {
  p_water1: 'bubbles', p_light1: 'beam',
  p_fire3: 'pspell_fire', p_water3: 'pspell_water', p_thunder3: 'pspell_thunder', p_wind3: 'pspell_wind', p_earth3: 'pspell_earth', p_light3: 'pspell_light', p_dark3: 'pspell_dark',
  combo: 'pet_combo', crit: 'pet_crit', pierce: 'pet_pierce', chase: 'pet_chase', blood: 'pet_blood',
  tank: 'pet_tank', thorns: 'pet_thorns', guard: 'pet_guard', regen: 'pet_regen', bulwark: 'pet_bulwark',
  heal: 'pet_heal', shield: 'pet_shield', warcry: 'buff_atk', haste: 'buff_spd', defup: 'buff_def', resup: 'buff_res',
};
const sup = (kind, stat, flat, perLevel, ratio, turns = 2, extra = {}) => ({ kind, stat, flat, perLevel, ratio, turns, ...extra });
// 2026-12-12 用户要求（技能分级，GDD §8.1）：
//   物理攻击类（连击 / 暴击 / 破防 / 追击 / 吸血）偏向单体高伤害：1、2、3 阶都打一个敌人，攻击系数一阶比一阶高；
//   魔法类偏向大范围：1 阶单体小，2 阶全体，3 阶全体（更强）；
//   护盾 / 回血 / 加攻这类：1 阶给自己或一个队友，2 阶给全队（量小），3 阶给一个队友（量大）。
// 每个流派有自己的技能特效（fx，src/ui/skillfx.ts），阶越高特效越大、越多。
const SKILL_ROW = [
  // [id, name, emoji, element, target, power, mp, effects, desc]
  ['pet_combo_1', '连环爪', '🐾', 'none', 'single', 1.0, 8, [{ kind: 'multi', value: 2 }], '连抓一个敌人两下，物理伤害，每一下都能再触发连击'],
  ['pet_combo_2', '三重爪', '🌀', 'none', 'single', 1.35, 12, [{ kind: 'multi', value: 3 }], '对一个敌人连抓三下，物理伤害'],
  ['pet_combo_3', '千爪乱舞', '💫', 'none', 'single', 1.8, 16, [{ kind: 'multi', value: 4 }, { kind: 'crit', value: 0.1 }], '对一个敌人连抓四下，每一下都可能暴击'],
  ['pet_crit_1', '致命一击', '💥', 'none', 'single', 1.3, 8, [{ kind: 'crit', value: 0.2 }], '瞄准一个敌人的要害，容易暴击'],
  ['pet_crit_2', '裂心一击', '💢', 'none', 'single', 1.65, 12, [{ kind: 'crit', value: 0.3 }], '更重的一击，暴击率更高'],
  ['pet_crit_3', '天罚一击', '☄️', 'none', 'single', 2.1, 16, [{ kind: 'crit', value: 0.4 }], '蓄满全身力气打一个敌人，四成机会暴击'],
  ['pet_pierce_1', '破甲冲', '🗡️', 'none', 'single', 1.2, 8, [{ kind: 'pierce', value: 0.3 }], '撞开一个敌人的护甲，无视三成防御'],
  ['pet_pierce_2', '碎盾撞', '🔨', 'none', 'single', 1.55, 12, [{ kind: 'pierce', value: 0.4 }], '沉重地撞一个敌人，无视四成防御'],
  ['pet_pierce_3', '破城一击', '⛏️', 'none', 'single', 2.0, 16, [{ kind: 'pierce', value: 0.5 }], '像撞开城门一样撞一个敌人，无视一半防御'],
  ['pet_chase_1', '紧咬', '🐺', 'none', 'single', 1.1, 8, [], '咬住一个敌人不放；打倒它以后会追上去再咬下一个'],
  ['pet_chase_2', '追猎撕咬', '🦷', 'none', 'single', 1.45, 12, [], '追猎的撕咬；打倒以后追向下一个敌人'],
  ['pet_chase_3', '猎杀终结', '🌑', 'none', 'single', 1.9, 16, [{ kind: 'crit', value: 0.1 }], '终结一个猎物的重击；打倒以后追向下一个敌人'],
  ['pet_tank_1', '硬化甲壳', '🐚', 'none', 'self', 0, 8, [sup('shield', 'def', 12, 2, 0.9)], '给自己披上一层硬壳护盾（随防御变厚）'],
  ['pet_tank_2', '铁壁', '🛡️', 'none', 'all', 0, 12, [sup('shield', 'def', 15, 2.5, 1.0)], '全队都披上一层薄甲壳（随防御变厚）'],
  ['pet_tank_3', '不动如山', '🏔️', 'none', 'ally', 0, 16, [sup('shield', 'def', 26, 4, 1.8)], '让一个队友像山一样站住，厚厚的护盾（随防御变厚）'],
  ['pet_thorns_1', '尖刺护体', '🌵', 'none', 'self', 0, 8, [sup('shield', 'def', 10, 1.5, 0.6)], '竖起尖刺护住自己（随防御变厚）'],
  ['pet_thorns_2', '荆棘甲', '🌿', 'none', 'all', 0, 12, [sup('shield', 'def', 12, 2, 0.75)], '全队披上薄薄的荆棘甲（随防御变厚）'],
  ['pet_thorns_3', '荆棘王冠', '👑', 'none', 'ally', 0, 16, [sup('shield', 'def', 22, 3.5, 1.3)], '给一个队友戴上荆棘王冠，厚厚的护盾（随防御变厚）'],
  ['pet_guard_1', '守护屏障', '🔰', 'none', 'ally', 0, 8, [sup('shield', 'hp', 15, 2, 0.8)], '给一个队友立起屏障（随体力变厚）'],
  ['pet_guard_2', '群体庇护', '🕊️', 'none', 'all', 0, 12, [sup('shield', 'hp', 20, 3, 1.0)], '给全队立起屏障（随体力变厚）'],
  ['pet_guard_3', '圣光壁垒', '✨', 'light', 'ally', 0, 16, [sup('shield', 'hp', 32, 5, 1.6), sup('heal', 'hp', 10, 2, 0.5)], '给一个队友厚厚的护盾，再回一点血（随体力变厚）'],
  ['pet_blood_1', '嗜血一击', '🩸', 'none', 'single', 1.2, 8, [], '咬出伤口，把伤害的一部分吸回自己的血'],
  ['pet_blood_2', '血之盛宴', '🍷', 'none', 'single', 1.55, 12, [], '大口吸血的一击'],
  ['pet_blood_3', '血海狂潮', '🌊', 'none', 'single', 2.0, 16, [], '对一个敌人掀起血浪，吸回大量体力'],
  ['pet_regen_1', '生命之泉', '💧', 'light', 'ally', 0, 8, [sup('heal', 'hp', 15, 2, 0.8)], '给一个队友回血（随体力变多）'],
  ['pet_regen_2', '大地回春', '🌱', 'light', 'all', 0, 12, [sup('heal', 'hp', 20, 3, 1.0)], '全队一起回血（随体力变多）'],
  ['pet_regen_3', '万物生长', '🌳', 'light', 'ally', 0, 16, [sup('heal', 'hp', 32, 5, 1.6), { kind: 'cleanse', value: 1 }], '给一个队友回大量的血，并清除负面状态'],
  ['pet_bulwark_1', '血盾', '❤️', 'none', 'self', 0, 8, [sup('shield', 'hp', 20, 3, 1.2)], '用厚厚的血气护住自己（随体力变厚）'],
  ['pet_bulwark_2', '厚血护壁', '🧱', 'none', 'all', 0, 12, [sup('shield', 'hp', 24, 3.5, 1.4)], '给全队砌起血之护壁（随体力变厚）'],
  ['pet_bulwark_3', '生命壁垒', '🏰', 'none', 'ally', 0, 16, [sup('shield', 'hp', 40, 6, 2.2)], '给一个队友围上厚厚的生命壁垒（随体力变厚）'],
  ['pet_heal_1', '春风术', '🌬️', 'light', 'ally', 0, 8, [sup('heal', 'mp', 15, 3, 1.0)], '一阵春风给一个队友回血（随魔力变多）'],
  ['pet_heal_2', '春雨', '🌧️', 'light', 'all', 0, 12, [sup('heal', 'mp', 20, 4, 1.2)], '春雨落下，全队回血（随魔力变多）'],
  ['pet_heal_3', '春风化雨', '🌈', 'light', 'ally', 0, 16, [sup('heal', 'mp', 32, 6, 2.0), { kind: 'cleanse', value: 1 }], '给一个队友回大量的血，并清除负面状态'],
  ['pet_shield_1', '羽翼护盾', '🪶', 'light', 'ally', 0, 8, [sup('shield', 'mp', 15, 3, 1.0)], '用光做的羽毛护住一个队友（随魔力变厚）'],
  ['pet_shield_2', '云幕', '☁️', 'light', 'all', 0, 12, [sup('shield', 'mp', 20, 4, 1.2)], '拉下一片云幕护住全队（随魔力变厚）'],
  ['pet_shield_3', '天幕', '🌌', 'light', 'ally', 0, 16, [sup('shield', 'mp', 32, 6, 2.0), sup('heal', 'mp', 8, 1.5, 0.4)], '给一个队友厚厚的护盾，再回一点血'],
  ['pet_warcry_1', '战歌', '🎵', 'light', 'ally', 0, 8, [{ kind: 'atkUp', value: 0.25, turns: 2 }], '给一个队友唱战歌，攻击提高 25%（两回合）'],
  ['pet_warcry_2', '冲锋号', '📯', 'light', 'all', 0, 12, [{ kind: 'atkUp', value: 0.3, turns: 2 }], '吹响冲锋号，全队攻击提高 30%（两回合）'],
  ['pet_warcry_3', '胜利之歌', '🏆', 'light', 'ally', 0, 16, [{ kind: 'atkUp', value: 0.6, turns: 3 }, { kind: 'cleanse', value: 1 }], '一个队友攻击提高 60%（三回合），并清除负面状态'],
  ['pet_haste_1', '轻风', '🍃', 'light', 'ally', 0, 8, [{ kind: 'spdUp', value: 0.2, turns: 2 }], '一阵轻风，一个队友速度提高 20%（两回合）'],
  ['pet_haste_2', '疾风', '💨', 'light', 'all', 0, 12, [{ kind: 'spdUp', value: 0.3, turns: 2 }], '疾风吹过，全队速度提高 30%（两回合）'],
  ['pet_haste_3', '追风', '🌪️', 'light', 'ally', 0, 16, [{ kind: 'spdUp', value: 0.5, turns: 3 }, { kind: 'atkUp', value: 0.2, turns: 3 }], '一个队友速度提高 50%、攻击提高 20%（三回合）'],
  ['pet_defup_1', '铁壁号令', '🔰', 'light', 'ally', 0, 8, [{ kind: 'defUp', value: 0.3, turns: 2 }], '喊一声号令，一个队友防御提高 30%（两回合）'],
  ['pet_defup_2', '铜墙令', '🧱', 'light', 'all', 0, 12, [{ kind: 'defUp', value: 0.4, turns: 2 }], '全队防御提高 40%（两回合）'],
  ['pet_defup_3', '金城汤池', '🏯', 'light', 'ally', 0, 16, [{ kind: 'defUp', value: 0.8, turns: 3 }, sup('shield', 'def', 20, 3, 1.2)], '一个队友防御提高 80%（三回合），再加一层护盾（随防御变厚）'],
  ['pet_resup_1', '抗性祝福', '🌟', 'light', 'ally', 0, 8, [{ kind: 'resUp', value: 0.15, turns: 2 }], '一个队友元素抗性提高 15%（两回合）'],
  ['pet_resup_2', '元素屏障', '🔮', 'light', 'all', 0, 12, [{ kind: 'resUp', value: 0.2, turns: 2 }], '全队元素抗性提高 20%（两回合）'],
  ['pet_resup_3', '万法不侵', '🛡️', 'light', 'ally', 0, 16, [{ kind: 'resUp', value: 0.4, turns: 3 }, { kind: 'cleanse', value: 1 }], '一个队友元素抗性提高 40%（三回合），并清除负面状态'],
  // 魔法宠 3 阶：全体（更强），魔法偏向大范围
  ['p_fire3', '炎爆风暴', '🔥', 'fire', 'all', 1.4, 18, [{ kind: 'burn', value: 0.06, turns: 2, chance: 0.4 }], '宠物 3 级：火属性全体高伤害，可能点燃（进化第 3 形态时学会）'],
  ['p_water3', '激流漩涡', '🌊', 'water', 'all', 1.4, 18, [{ kind: 'atkDown', value: 0.2, turns: 2, chance: 0.4 }], '宠物 3 级：水属性全体高伤害，可能降低攻击（进化第 3 形态时学会）'],
  ['p_thunder3', '万雷降临', '⚡', 'thunder', 'all', 1.4, 18, [{ kind: 'stun', value: 1, turns: 1, chance: 0.25 }], '宠物 3 级：雷属性全体高伤害，可能晕眩（进化第 3 形态时学会）'],
  ['p_wind3', '风暴龙卷', '🌪️', 'wind', 'all', 1.4, 18, [{ kind: 'crit', value: 0.3 }], '宠物 3 级：风属性全体高伤害，容易暴击（进化第 3 形态时学会）'],
  ['p_earth3', '山崩地裂', '⛰️', 'earth', 'all', 1.4, 18, [{ kind: 'shield', value: 0.07, turns: 2, stat: 'hp', flat: 8, perLevel: 1.5, ratio: 0.05 }], '宠物 3 级：土属性全体高伤害，再给自己一层护盾（进化第 3 形态时学会）'],
  ['p_light3', '圣光审判', '✨', 'light', 'all', 1.4, 18, [], '宠物 3 级：光属性全体高伤害（进化第 3 形态时学会）'],
  ['p_dark3', '暗夜吞噬', '🌑', 'dark', 'all', 1.4, 18, [{ kind: 'pierce', value: 0.3 }], '宠物 3 级：暗属性全体高伤害，无视三成防御（进化第 3 形态时学会）'],
  // 水系、光系魔法宠的 1 阶单体小技能（原来的泡泡是全体、圣光威力 1.9，不合 1 阶单体小的规则）
  ['p_water1', '水弹', '💧', 'water', 'single', 1.3, 8, [], '射出一颗水弹，水属性单体法术'],
  ['p_light1', '微光弹', '🔆', 'light', 'single', 1.3, 8, [], '射出一团微光，光属性单体法术'],
];

const skWs = wb.getWorksheet('skills'), skHead = head(skWs);
const skCol = name => { const i = skHead.indexOf(name); if (i < 0) throw new Error('skills: no column ' + name); return i; };
const skIds = new Set();
skWs.eachRow((r, n) => { if (n > 1) { const id = String(cell(r.getCell(skCol('id')).value) ?? ''); if (id) skIds.add(id); } });
let added = 0, updated = 0;
for (const [id, name, emoji, element, target, power, mp, effects, desc] of SKILL_ROW) {
  if (skIds.has(id)) {
    // already there: bring it in line with the table (the tier rule changed targets and amounts, 2026-12-12)
    skWs.eachRow((r, n) => {
      if (n === 1 || String(cell(r.getCell(skCol('id')).value) ?? '') !== id) return;
      const set = (k, v) => { r.getCell(skCol(k)).value = v; };
      set('name', name); set('emoji', emoji); set('element', element); set('target', target); set('power', power);
      set('mpCost', mp); set('effects{}', JSON.stringify(effects)); set('desc', desc);
      const st = id.replace(/^pet_/, '').replace(/_\d$/, '');
      if (FX[st] ?? FX[id]) set('fx', FX[st] ?? FX[id]);
      updated++;
    });
    continue;
  }
  const tier = Number(id.slice(-1)), style = id.replace(/^pet_/, '').replace(/_\d$/, '');
  const row = [];
  const put = (col, value) => { row[skCol(col) - 1] = value; };
  put('id', id); put('name', name); put('emoji', emoji); put('element', element); put('target', target);
  put('power', power); put('mpCost', mp); put('cooldown', 0); put('effects{}', JSON.stringify(effects));
  put('unlockRank', 'r0'); put('unlockLevel', 1); put('pointsPerLevel', 80); put('fx', FX[style] ?? FX[id] ?? 'pounce');
  put('desc', desc); put('weapon', ''); put('learnPoints', 0); put('cls', 'pet'); put('school', ''); put('tier', tier); put('words', 0);
  skWs.addRow(row); skIds.add(id); added++;
}
if (added !== SKILL_ROW.length) {
  // rows already there: check count is the same as our table
  const missing = SKILL_ROW.filter(r => !skIds.has(r[0]));
  if (missing.length) throw new Error(`missing skills: ${missing.map(r => r[0]).join(',')}`);
}

/* ---------------- 五、属性表：五个新特性 ---------------- */

const attrWs = wb.getWorksheet('attributes'), aHead = head(attrWs);
const aCol = name => { const i = aHead.indexOf(name); if (i < 0) throw new Error('attributes: no column ' + name); return i; };
const aIds = new Set(); attrWs.eachRow((r, n) => { if (n > 1) { const id = String(cell(r.getCell(aCol('id')).value) ?? ''); if (id) aIds.add(id); } });
const NEW_ATTRS = [
  ['dmg_reduce', '受伤减免', 'percent', 0, 0.8, 0.5, 'combat', 0, 'skill', ''],
  ['thorns', '反震', 'percent', 0, 1, 0.5, 'combat', 0, 'skill', ''],
  ['regen', '每回合回复', 'percent', 0, 0.3, 0.15, 'combat', 0, 'skill', ''],
  ['kill_chase', '击杀追击', 'flat', 0, 1, 1, 'combat', 0, 'skill', ''],
  ['shield_up', '护盾增强', 'percent', 0, 1, 0.5, 'combat', 0, 'skill', ''],
];
for (const a of NEW_ATTRS) if (!aIds.has(a[0])) {
  const row = []; ['id', 'name', 'kind', 'min', 'max', 'cap', 'group', 'score', 'card', 'use'].forEach((k, i) => row[aCol(k) - 1] = a[i]);
  attrWs.addRow(row); aIds.add(a[0]);
}

await wb.xlsx.writeFile(path);
console.log(`pet roles: ${roots.length} lines / ${forms} forms rewritten, ${SKILL_ROW.length} pet skills (${added} added, ${updated} updated), ${NEW_ATTRS.length} attributes`);
