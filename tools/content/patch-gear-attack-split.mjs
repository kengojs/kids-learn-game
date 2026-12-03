// One-time edit of the design tables for the 2026-12-03 physical / magic attack split of gear (GDD §7, user request).
// 攻击 on gear becomes 物理攻击 (patk) or 魔法攻击 (matk):
//  - staffs: 魔法攻击 = the old 攻击, plus 物理攻击 = a third of it (rounded, at least 1) for the plain swing;
//  - swords, daggers, hammers, bows: 物理攻击;
//  - gloves, accessories and set bonuses: by the set's school (火焰 / 潮汐 / 疾风 / 大地 / 雷电 = 魔法攻击, the warrior
//    schools = 物理攻击); pieces and sets with no school give 物理攻击 (user: "普通的给物攻");
//  - 赤晶宝石 (攻击 + 物理暴击) gives 物理攻击;
//  - the 攻击 affixes become 物理攻击 and 魔法攻击 affixes with the same numbers (attributes `use`: a staff never rolls
//    物理攻击, other weapons never 魔法攻击, gloves and accessories roll either).
// Gear already owned is converted the same way by save migration 8. Safe to run twice.
// usage: node tools/content/patch-gear-attack-split.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const head = ws => { const h = []; ws.getRow(1).eachCell((c, i) => { h[i] = String(c.value).trim(); }); return h; };
const MAGE = new Set(['fire', 'water', 'wind', 'earth', 'thunder']);
const json = v => { if (!v) return {}; if (typeof v === 'object' && v.richText) v = v.richText.map(x => x.text).join(''); return typeof v === 'string' ? JSON.parse(v) : v; };
/** move `atk` in a stats object to patk / matk; returns whether it changed */
function split(stats, magic, staff) {
  if (!('atk' in stats)) return false;
  const v = Number(stats.atk); delete stats.atk;
  if (staff) { stats.matk = (stats.matk ?? 0) + v; stats.patk = (stats.patk ?? 0) + Math.max(1, Math.round(v / 3)); }
  else if (magic) stats.matk = (stats.matk ?? 0) + v;
  else stats.patk = (stats.patk ?? 0) + v;
  return true;
}

// sets: school per set id, then their bonuses
const sets = wb.getWorksheet('sets'), sh = head(sets), schoolOf = {};
sets.eachRow((r, n) => {
  if (n === 1) return;
  const id = r.getCell(sh.indexOf('id')).value, school = String(r.getCell(sh.indexOf('school')).value ?? '');
  schoolOf[id] = school;
  const bc = r.getCell(sh.indexOf('bonus{}')), bonus = json(bc.value);
  let changed = false;
  for (const tier of Object.values(bonus)) changed = split(tier, MAGE.has(school), false) || changed;
  if (changed) bc.value = JSON.stringify(bonus);
});

const eq = wb.getWorksheet('equipment'), eh = head(eq), counts = {};
eq.eachRow((r, n) => {
  if (n === 1) return;
  const slot = r.getCell(eh.indexOf('slot')).value, wtype = r.getCell(eh.indexOf('wtype')).value || 'staff';
  const setId = r.getCell(eh.indexOf('setId')).value, sc = r.getCell(eh.indexOf('stats{}')), stats = json(sc.value);
  const staff = slot === 'weapon' && wtype === 'staff';
  const magic = slot === 'weapon' ? staff : MAGE.has(schoolOf[setId] ?? '');
  if (split(stats, magic, staff)) { sc.value = JSON.stringify(stats); const k = staff ? 'staff' : magic ? 'magic' : 'phys'; counts[k] = (counts[k] ?? 0) + 1; }
});

// gems live in the items sheet (kind gem, value.stats)
const items = wb.getWorksheet('items'), ih = head(items);
items.eachRow((r, n) => {
  if (n === 1 || r.getCell(ih.indexOf('kind')).value !== 'gem') return;
  const vc = r.getCell(ih.indexOf('value{}')), v = json(vc.value);
  if (v.stats && split(v.stats, false, false)) vc.value = JSON.stringify(v);
});

// affixes: atk_tN → patk_tN and matk_tN
const af = wb.getWorksheet('affixes'), ah = head(af), atkRows = [];
af.eachRow((r, n) => { if (n > 1 && r.getCell(ah.indexOf('attr')).value === 'atk') atkRows.push(r.values.slice(1)); });
const has = id => { let f = false; af.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === id) f = true; }); return f; };
for (const row of atkRows) {
  const tier = String(row[0]).replace('atk_', '');
  const mk = (attr, prefix, suffix) => { const out = [...row]; out[0] = `${attr}_${tier}`; out[1] = attr; out[ah.indexOf('prefix') - 1] = prefix; out[ah.indexOf('suffix') - 1] = suffix; return out; };
  if (!has(`patk_${tier}`)) af.addRow(mk('patk', '有力的', '·力量'));
  if (!has(`matk_${tier}`)) af.addRow(mk('matk', '灵动的', '·魔力'));
}
for (let n = af.rowCount; n > 1; n--) if (af.getRow(n).getCell(ah.indexOf('attr')).value === 'atk') af.spliceRows(n, 1);

await wb.xlsx.writeFile(path);
console.log('patched', path, JSON.stringify(counts), atkRows.length, 'atk affix tiers split');
