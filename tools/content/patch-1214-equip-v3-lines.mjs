// Idempotent source patch (2026-12-14): equipment 3.0, step 4 「方向线、掉落」 (design/skills-equipment-v3.md §4, §5).
//  - new sheet dir_lines: the 12 方向线 (物理 3, 魔法 3, 辅助 3, 控制 1, 混搭 2), each with its fixed rows, the elements a
//    magic line picks from, and the skill schools that make it likely (60 % of drops follow the hero's loadout)
//  - new attributes 控制命中 ctrl_hit (adds to a sleep / confuse / stun chance) and 负面抵抗 debuff_res (a chance to
//    shrug off any bad state; capped at 60 % like 全抗)
//  - rate rows (crit / combo / splash / pierce / ctrl_hit) use the §5 scale, debuff_res half of it (rerollRate)
//  - drop colours by source (§4), equipment level = monster level ± dropLevelSpread, every 10th 地宫 floor rolls the boss
//    colours, 洗练石 drops in 新手草原 and in the 地宫
// Safe to run twice. usage: node tools/content/patch-1214-equip-v3-lines.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const rowOf = (ws, id) => { let row = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === id) row = r; }); return row; };

// ---- attributes ----
const A = wb.getWorksheet('attributes');
// id, name, kind, min, max, cap, group, score, card, use
const NEW_ATTR = [
  ['ctrl_hit', '控制命中', 'percent', 0, 3, 3, 'combat', 200, 'skill', ''],
  ['debuff_res', '负面抵抗', 'percent', 0, 1, 0.6, 'element', 300, 'bonus', ''],
];
for (const v of NEW_ATTR) { const r = rowOf(A, v[0]); if (r) v.forEach((x, i) => { r.getCell(i + 1).value = x; }); else A.addRow(v); }

// ---- affix names for the two (a line's name comes from its 方向线, but every attribute with rows has names) ----
const AN = wb.getWorksheet('affix_names');
const NAMES = {
  ctrl_hit: ['催眠的|迷离的|恍惚的|摇曳的|朦胧的|幻梦的|轻柔的|低语的|安眠的|迷雾的', '·梦境|·摇篮|·迷雾|·幻影|·低语|·月眠|·星梦|·轻烟|·眠歌|·幻光'],
  debuff_res: ['清醒的|坚韧的|明澈的|安定的|不屈的|澄净的|稳当的|镇静的|专注的|顽强的', '·清醒|·坚韧|·明心|·定神|·不屈|·澄澈|·稳心|·镇静|·专注|·顽石'],
};
for (const [attr, [p, s]] of Object.entries(NAMES)) if (!rowOf(AN, attr)) AN.addRow([attr, p, s]);

// ---- the 12 方向线 ----
let DL = wb.getWorksheet('dir_lines');
if (!DL) { DL = wb.addWorksheet('dir_lines'); DL.addRow(['id', 'name', 'group', 'attrs[]', 'elements[]', 'schools[]', 'desc']); }
const LINES = [
  ['crit_combo', '暴连', '物理', 'crit_rate|combo_rate', '', 'heavy|combo', '暴击率和连击率'],
  ['crit_splash', '暴溅', '物理', 'crit_rate|splash_rate', '', 'heavy|sweep', '暴击率和溅射率'],
  ['combo_splash', '连溅', '物理', 'combo_rate|splash_rate', '', 'combo|sweep', '连击率和溅射率'],
  ['fire_wind_thunder', '风火雷', '魔法', 'dmg_*', 'fire|wind|thunder', 'fire|wind|thunder', '风、火、雷里一种元素的伤害'],
  ['water_wood_earth', '水木土', '魔法', 'dmg_*', 'water|wood|earth', 'water', '水、木、土里一种元素的伤害'],
  ['light_dark_thunder', '光暗雷', '魔法', 'dmg_*', 'light|dark|thunder', 'thunder', '光、暗、雷里一种元素的伤害'],
  ['heal_guard', '治护', '辅助', 'heal_bonus|shield_up', '', 'wood', '治疗加成和护盾增强'],
  ['resist', '抗性', '辅助', 'res_all|debuff_res', '', 'earth|break', '全抗性和负面抵抗'],
  ['atk_break', '攻破', '辅助', 'patk|pierce_rate', '', 'earth|break', '物理攻击和破防率'],
  ['control', '控制', '控制', 'ctrl_hit|spd', '', 'sleep|confuse', '控制命中和速度'],
  ['phys_support', '物辅', '混搭', 'crit_rate|shield_up', '', 'heavy|combo|sweep|wood', '暴击率和护盾增强'],
  ['magic_heal', '魔治', '混搭', 'dmg_*|heal_bonus', 'fire|water|wind|thunder', 'fire|water|wind|thunder|wood', '一种魔法元素的伤害和治疗加成'],
];
// only when the sheet is new: patch-1214-equip-v3-main.mjs owns the final 12 lines (暴伤, 连段, 风火雷 / 水风雷 / 火水风)
if (DL.rowCount <= 1) for (const v of LINES) DL.addRow(v);

// ---- config ----
const CFG = wb.getWorksheet('config');
const get = key => JSON.parse(String(rowOf(CFG, key).getCell(2).value));
const put = (key, value) => { const r = rowOf(CFG, key); const v = typeof value === 'string' ? value : JSON.stringify(value); if (r) r.getCell(2).value = v; else CFG.addRow([key, v]); };
// green and better pieces carry one line; 60 % follow the loadout's schools; a line's own attributes weigh ×3 in a wash
put('dirLine', { from: 'green', loadout: 0.6, rerollWeight: 3 });
put('dropLevelSpread', '2');
const rr = get('rerollRate');
rr.attrs = [...new Set([...rr.attrs, 'pierce_rate', 'ctrl_hit'])]; rr.half = [...new Set([...rr.half, 'debuff_res'])];
rr.min = 0.03; // user 2026-12-14: every trigger-rate line (half-scale ones too) is at least 3 %
put('rerollRate', rr);
put('dropQuality', { white: 55, green: 28, blue: 12, purple: 4, orange: 1, red: 0 });
put('bossDropQuality', { white: 0, green: 30, blue: 35, purple: 22, orange: 10, red: 3 });
const bc = get('bossChallenge');
const top = bc.tiers[bc.tiers.length - 1]; top.quality = { white: 0, green: 0, blue: 20, purple: 35, orange: 30, red: 15 };
put('bossChallenge', bc);
const dg = get('dungeon');
for (const r of dg.floorRewards) if (r.every === 10) r.equip = 'boss';
if (!dg.drops.some(d => d.item === 'reroll_stone')) dg.drops.push({ item: 'reroll_stone', rate: 0.06 });
put('dungeon', dg);
await wb.xlsx.writeFile(path);

// ---- 新手草原: one monster drops 洗练石 like one per region elsewhere ----
const rpath = 'assets/content-src/regions/xinxin_meadow/region.xlsx', rb = new ExcelJS.Workbook();
await rb.xlsx.readFile(rpath);
const M = rb.getWorksheet('monsters'), dropCol = M.getRow(1).values.indexOf('drops{}'), frog = rowOf(M, 'puddle_frog');
const drops = JSON.parse(String(frog.getCell(dropCol).value));
if (!drops.some(d => d.item === 'reroll_stone')) { drops.splice(2, 0, { item: 'reroll_stone', rate: 0.2 }); frog.getCell(dropCol).value = JSON.stringify(drops); }
await rb.xlsx.writeFile(rpath);
console.log('patched', path, 'and', rpath);
