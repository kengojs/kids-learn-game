// Idempotent source patch (2026-12-14, user): equipment 3.0 step 4, second pass (design/skills-equipment-v3.md §5, §6, §11-4).
//  - 主属性 are attribute points: 攻击点 / 魔力点 / 体力点 / 防御点 / 速度点 (pt_*: each worth one hero point, heroPointStats)
//    and the flat 体力值 / 魔法值 (hp / mp). Every plain base gets its slot's 5 rows in a fixed order (config
//    mainTemplate); a piece shows the first mainRows.count[colour] (+1 from level 40), so better colours and higher
//    levels show more of them. Each row is worth R points: armour R = the old stats' worth in points / 2 (they had 2
//    rows), weapons R = the old attack / 2 (攻击点 then gives the old 物攻, 魔力点 the old 魔攻); a flat row is R × 12 体力
//    or R × 4 魔力.
//  - 9 regions get a 手 and a 饰品 base each (there were none past 新手草原), at their head's level, R × 0.8
//  - 方向线 final: 暴溅 → 暴伤 (暴击率 + 暴击伤害), 连溅 → 连段 (连击率 + 连击次数), 横扫 counts for 暴连 / 暴伤 / 连段 (splash only works
//    on single-target hits); the magic lines are 风火雷 / 水风雷 / 火水风, each raising all three of its elements
//  - the old sets go: the 90 level/school sets and their 450 pieces leave the equipment sheet; a legacy sheet keeps
//    their slot and level for save migration 16 (they come back as orange plain pieces)
//  - 晨风分光弓: its split now follows 普通攻击, 重击 and 连击 (single-target physical skills), not the removed 弓 school
// Safe to run twice. usage: node tools/content/patch-1214-equip-v3-main.mjs
import ExcelJS from 'exceljs';
import fs from 'node:fs';

const rowOf = (ws, id) => { let row = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === id) row = r; }); return row; };
const head = ws => ws.getRow(1).values;
const col = (ws, name) => { const i = head(ws).indexOf(name); if (i < 0) throw new Error(`${ws.name}: no column ${name}`); return i; };
const json = v => { if (v == null || v === '') return {}; try { return JSON.parse(String(v)); } catch { return {}; } };

const TEMPLATE = {
  weapon: ['pt_atk', 'pt_mp', 'pt_spd', 'hp', 'pt_hp'],
  head: ['pt_hp', 'mp', 'pt_def', 'pt_mp', 'pt_spd'],
  body: ['pt_def', 'hp', 'pt_hp', 'mp', 'pt_atk'],
  hands: ['pt_atk', 'pt_mp', 'pt_def', 'pt_spd', 'hp'],
  feet: ['pt_spd', 'pt_def', 'hp', 'pt_hp', 'mp'],
  acc: ['pt_hp', 'mp', 'pt_atk', 'pt_mp', 'pt_def'],
};
const POINT = { hp: 12, def: 1.5, spd: 0.5, patk: 2, matk: 2, mp: 4 };
const r1 = x => Math.round(x * 10) / 10;
/** the worth of one row, in hero points, from a base's old stats (or its stats already in the new form: then the same R) */
function rowWorth(slot, st) {
  const pts = Object.keys(st).find(k => k.startsWith('pt_'));
  if (pts) return st[pts];
  if (slot === 'weapon') return Math.max(st.atk ?? 0, st.patk ?? 0, st.matk ?? 0) / 2;
  let b = 0;
  for (const [k, v] of Object.entries(st)) if (POINT[k]) b += v / POINT[k];
  return b / 2;
}
/** a row's share of R: the first two rows (what a white piece shows) 1, the extra ones a better colour or level brings
 *  0.5; speed on a weapon 0.25 (a weapon's R is its big attack) */
const share = (slot, k, i) => (i < 2 ? 1 : slot === 'weapon' && k === 'pt_spd' ? 0.25 : 0.3);
const rowsFor = (slot, R) => Object.fromEntries(TEMPLATE[slot].map((k, i) => { const x = R * share(slot, k, i); return [k, k === 'hp' ? Math.round(x * 12) : k === 'mp' ? Math.round(x * 4) : r1(Math.max(0.5, x))]; }));
/** the overall size of 主属性 against the old stats: tuned with the story balance sim (tools/balance/story-sim.ts) so a
 *  fully geared hero keeps about the old pass rates now that a piece shows up to 5 rows and 魔力点 give 魔力 + 魔法攻击 */
const MAIN_SCALE = 0.75;
/** each base's row worth before MAIN_SCALE (sheet main_worth), so the patch can be rerun with another scale */
const worth = {};
const plain = (q, setId, effectId, pvp, special) => q === 'white' && !setId && !effectId && !pvp && !Object.keys(special).length;

// ---- common.xlsx ----
const cpath = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(cpath);

// attributes: the 5 point attributes, scored as what one hero point gives
const A = wb.getWorksheet('attributes'), score = {};
A.eachRow((r, n) => { if (n > 1) score[r.getCell(1).value] = Number(r.getCell(col(A, 'score')).value ?? 0); });
const CFG = wb.getWorksheet('config');
const get = key => JSON.parse(String(rowOf(CFG, key).getCell(2).value));
const put = (key, value) => { const r = rowOf(CFG, key); const v = typeof value === 'string' ? value : JSON.stringify(value); if (r) r.getCell(2).value = v; else CFG.addRow([key, v]); };
const hps = get('heroPointStats');
const PT = [['pt_atk', '攻击点', 'atk'], ['pt_mp', '魔力点', 'mp'], ['pt_hp', '体力点', 'hp'], ['pt_def', '防御点', 'def'], ['pt_spd', '速度点', 'spd']];
for (const [id, name, k] of PT) {
  const sc = Math.round(Object.entries(hps[k]).reduce((s, [a, v]) => s + v * (score[a] ?? 0), 0) * 100) / 100;
  const v = [id, name, 'flat', 0, 99999, 99999, 'points', sc, '', ''];
  const r = rowOf(A, id); if (r) v.forEach((x, i) => { r.getCell(i + 1).value = x; }); else A.addRow(v);
}
put('mainTemplate', TEMPLATE);
// how many 主属性 rows a piece shows: by colour, +1 from piece level 40, at most 5
put('mainRows', { count: { white: 2, green: 2, blue: 3, purple: 3, orange: 4, red: 5, set: 3 }, levelAdd: [[40, 1]], max: 5 });

// 方向线 final
const DL = wb.getWorksheet('dir_lines');
const LINES = [
  ['crit_combo', '暴连', '物理', 'crit_rate|combo_rate', '', 'heavy|combo|sweep', '暴击率和连击率'],
  ['crit_power', '暴伤', '物理', 'crit_rate|crit_dmg', '', 'heavy|sweep', '暴击率和暴击伤害'],
  ['combo_chain', '连段', '物理', 'combo_rate|combo_count', '', 'combo|sweep', '连击率和连击次数'],
  ['wind_fire_thunder', '风火雷', '魔法', 'dmg_wind|dmg_fire|dmg_thunder', '', 'wind|fire|thunder', '风、火、雷三种元素的伤害'],
  ['water_wind_thunder', '水风雷', '魔法', 'dmg_water|dmg_wind|dmg_thunder', '', 'water|wind|thunder', '水、风、雷三种元素的伤害'],
  ['fire_water_wind', '火水风', '魔法', 'dmg_fire|dmg_water|dmg_wind', '', 'fire|water|wind', '火、水、风三种元素的伤害'],
  ['heal_guard', '治护', '辅助', 'heal_bonus|shield_up', '', 'wood', '治疗加成和护盾增强'],
  ['resist', '抗性', '辅助', 'res_all|debuff_res', '', 'earth', '全抗性和负面抵抗'],
  ['atk_break', '攻破', '辅助', 'patk|pierce_rate', '', 'break', '物理攻击和破防率'],
  ['control', '控制', '控制', 'ctrl_hit|spd', '', 'sleep|confuse', '控制命中和速度'],
  ['phys_support', '物辅', '混搭', 'crit_rate|shield_up', '', 'heavy|combo|sweep|wood', '暴击率和护盾增强'],
  ['magic_heal', '魔治', '混搭', 'dmg_*|heal_bonus', 'fire|water|wind|thunder', 'fire|water|wind|thunder|wood', '一种魔法元素的伤害和治疗加成'],
];
for (let n = DL.rowCount; n >= 2; n--) DL.spliceRows(n, 1); // one by one: a multi-row splice left rows behind
for (const v of LINES) DL.addRow(v);

// the old sets: keep each set piece's slot and level for the save migration, then drop the pieces and the sets
const EQ = wb.getWorksheet('equipment'), c = n => col(EQ, n);
let LG = wb.getWorksheet('legacy_set_pieces');
if (!LG) { LG = wb.addWorksheet('legacy_set_pieces'); LG.addRow(['id', 'slot', 'level']); }
const drop = [];
EQ.eachRow((r, n) => {
  if (n === 1 || r.getCell(c('quality')).value !== 'set') return;
  const id = r.getCell(1).value;
  if (!rowOf(LG, id)) LG.addRow([id, r.getCell(c('slot')).value, Number(r.getCell(c('level')).value ?? 1)]);
  drop.push(n);
});
for (const n of drop.reverse()) EQ.spliceRows(n, 1);
const SETS = wb.getWorksheet('sets');
// only the 90 level/school sets go: 草原新手套 and the 荣誉商店's PvP sets stay
const schoolCol = col(SETS, 'school');
for (let n = SETS.rowCount; n >= 2; n--) if (SETS.getRow(n).getCell(schoolCol).value) SETS.spliceRows(n, 1);
put('setDropRate', '0'); put('setBossDropRate', '0');

// plain bases in common: the template; 晨风分光弓's new text
/** every plain base of the sheet gets its slot's rows; 手 and 饰品 at least 0.8 × the sheet's first head (the 新手草原 ones were tiny) */
const rewrite = (ws, cols) => {
  const rows = [];
  ws.eachRow((r, n) => {
    if (n === 1) return;
    const v = k => (cols[k] ? r.getCell(cols[k]).value : '');
    const slot = v('slot');
    if (TEMPLATE[slot] && plain(v('quality'), v('setId'), v('effectId'), v('pvp'), json(v('special{}')))) rows.push({ r, slot, R: rowWorth(slot, json(v('stats{}'))) });
  });
  for (const x of rows) if (worth[x.r.getCell(1).value] != null) x.R = worth[x.r.getCell(1).value];
  const hat = rows.find(x => x.slot === 'head')?.R ?? 0;
  for (const { r, slot, R } of rows) {
    const R0 = slot === 'hands' || slot === 'acc' ? Math.max(R, 0.8 * hat) : R;
    worth[r.getCell(1).value] = R0;
    r.getCell(cols['stats{}']).value = JSON.stringify(rowsFor(slot, R0 * MAIN_SCALE));
  }
};
const cols = ws => Object.fromEntries(head(ws).map((h, i) => [h, i]).filter(([h]) => h));
let MW = wb.getWorksheet('main_worth');
if (!MW) { MW = wb.addWorksheet('main_worth'); MW.addRow(['id', 'worth']); }
MW.eachRow((r, n) => { if (n > 1) worth[r.getCell(1).value] = Number(r.getCell(2).value); });
rewrite(EQ, cols(EQ));
const sun = rowOf(EQ, 'legend_meadow_sun');
sun.getCell(c('lore')).value = '普通攻击、重击、连击打中后，会分出一支风箭，打旁边的另一只怪（四成伤害）。';

// ---- regions: the template, and one 手 and one 饰品 base each ----
const NEW = {
  ali_baba: [['desert_gloves', '沙漠护手', '🧤'], ['lamp_pendant', '神灯吊坠', '📿']],
  billy_goats: [['wool_mittens', '羊毛手套', '🧤'], ['bell_collar', '铃铛项圈', '🔔']],
  bremen_band: [['drummer_cuffs', '鼓手护腕', '🥁'], ['note_brooch', '音符胸针', '🎵']],
  houyi_suns: [['archer_bracer', '射日护臂', '🧤'], ['sun_emblem', '太阳纹章', '🌞']],
  jack_beanstalk: [['vine_gloves', '豆藤手套', '🧤'], ['golden_egg_pendant', '金蛋吊坠', '🥚']],
  pinocchio: [['puppet_gloves', '木偶手套', '🧤'], ['cricket_badge', '蟋蟀徽章', '🦗']],
  three_pigs: [['mason_gloves', '砖匠手套', '🧤'], ['straw_charm', '稻草护符', '🌾']],
  ugly_duckling: [['feather_cuffs', '羽毛护腕', '🪶'], ['swan_necklace', '天鹅项链', '🦢']],
  wizard_oz: [['emerald_gloves', '翡翠手套', '🧤'], ['ruby_ring', '红宝石戒指', '💍']],
};
for (const dir of fs.readdirSync('assets/content-src/regions')) {
  const p = `assets/content-src/regions/${dir}/region.xlsx`;
  if (!fs.existsSync(p)) continue;
  const rb = new ExcelJS.Workbook(); await rb.xlsx.readFile(p);
  const E = rb.getWorksheet('equipment');
  if (!E) continue;
  const ec = cols(E);
  rewrite(E, ec);
  if (NEW[dir]) {
    let hat = null;
    E.eachRow((r, n) => { if (n > 1 && r.getCell(ec.slot).value === 'head' && r.getCell(ec.quality).value === 'white' && !hat) hat = r; });
    const L = Number(hat.getCell(ec.level).value), price = Number(hat.getCell(ec.price).value), R = worth[hat.getCell(ec.id).value] * 0.8;
    for (const [[id, name, emoji], slot] of NEW[dir].map((x, i) => [x, i ? 'acc' : 'hands'])) {
      if (rowOf(E, id)) continue;
      const row = []; row[ec.id] = id; row[ec.name] = name; row[ec.emoji] = emoji; row[ec.slot] = slot; row[ec.quality] = 'white';
      row[ec['stats{}']] = JSON.stringify(rowsFor(slot, R * MAIN_SCALE)); worth[id] = R; row[ec.price] = price; row[ec.region] = dir; row[ec.level] = L;
      E.addRow(row.slice(1));
    }
    // two ordinary monsters drop them
    const M = rb.getWorksheet('monsters'), mc = cols(M), mons = [];
    M.eachRow((r, n) => { if (n > 1 && !r.getCell(mc.boss).value) mons.push(r); });
    NEW[dir].forEach(([id], i) => {
      const m = mons[i % mons.length], d = json(m.getCell(mc['drops{}']).value);
      const list = Array.isArray(d) ? d : [];
      if (!list.some(x => x.item === 'equip:' + id)) { list.push({ item: 'equip:' + id, rate: 0.04 }); m.getCell(mc['drops{}']).value = JSON.stringify(list); }
    });
  }
  await rb.xlsx.writeFile(p);
}
for (const [id, R] of Object.entries(worth)) { const r = rowOf(MW, id); if (r) r.getCell(2).value = R; else MW.addRow([id, R]); }
await wb.xlsx.writeFile(cpath);
console.log('patched', cpath, 'and the regions; set pieces dropped', drop.length);
