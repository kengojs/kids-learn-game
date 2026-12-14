// Idempotent source patch (2026-12-14): equipment 3.0, step 1 「装备基础」 (design/skills-equipment-v3.md §3, §5, §8, §11-3).
//  - 6 colours: red statMul 3.5 → 4; affixes fixed by colour (white 0 … red 5, affixMax = affixes); new columns
//    rerolls (洗练条数 0 / 1 / 2 / 3 / 4 / 4) and lockMax (最多锁 0 / 0 / 1 / 2 / 3 / 3); 套装 keeps its row for the
//    pieces players already own, but no new set pieces drop (setDropRate / setBossDropRate 0, user 2026-12-14)
//  - two pools (config affixPool / rerollPool): affixes are set when a piece drops, can repeat and never change;
//    the reroll layer is washed in the forge, no attribute twice (an element family counts as one)
//  - reroll rates (crit / combo / splash / spell crit) and 全抗 use the §5 scale: level × rerollRateScale × colour
//    coefficient (res_all half of it); the rest use the T1–T6 affix rows by level as before
//  - lock cost ×(1 + k); synthesis and the 6 shards gone; salvage gives 洗练石; white drops sell themselves
//  - resistance: no 75 % cap any more (a hit on ≥ 100 % does 1 damage), 全抗 res_all capped at 60 %
//  - wood element: dmg_wood / res_wood / pen_wood attributes and affix rows
// Safe to run twice. usage: node tools/content/patch-1214-equip-v3.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const head = ws => ws.getRow(1).values;
const colOf = (ws, name) => { const i = head(ws).indexOf(name); if (i < 0) throw new Error(`${ws.name}: no column ${name}`); return i; };
const ensureCol = (ws, name) => { const h = head(ws); if (h.includes(name)) return h.indexOf(name); const i = h.length; ws.getRow(1).getCell(i).value = name; return i; };
const rowOf = (ws, id) => { let row = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === id) row = r; }); return row; };

// ---- qualities ----
const Q = wb.getWorksheet('qualities');
const cRer = ensureCol(Q, 'rerolls'), cLock = ensureCol(Q, 'lockMax');
const QV = { white: [0, 0, 0, 1], green: [1, 1, 0, 1.5], blue: [2, 2, 1, 2], purple: [3, 3, 2, 2.5], orange: [4, 4, 3, 3], red: [5, 4, 3, 4], set: [0, 0, 0, 2.75] };
Q.eachRow((r, n) => {
  const v = QV[String(r.getCell(1).value)];
  if (n === 1 || !v) return;
  r.getCell(colOf(Q, 'affixes')).value = v[0]; r.getCell(colOf(Q, 'affixMax')).value = v[0];
  r.getCell(cRer).value = v[1]; r.getCell(cLock).value = v[2]; r.getCell(colOf(Q, 'statMul')).value = v[3];
});

// ---- attributes: wood, and the resistance caps ----
const A = wb.getWorksheet('attributes');
for (const kind of ['dmg', 'res', 'pen']) {
  const fire = rowOf(A, `${kind}_fire`).values.slice(1);
  if (!rowOf(A, `${kind}_wood`)) {
    const v = [...fire]; v[0] = `${kind}_wood`; v[1] = String(v[1]).replace('火', '木');
    A.addRow(v);
  }
}
A.eachRow((r, n) => {
  const id = String(r.getCell(1).value);
  // one element's resistance has no cap (≥ 100 %: 1 damage a hit); 全抗 stops at 60 %
  if (/^res_(fire|water|thunder|wind|earth|wood|light|dark)$/.test(id)) r.getCell(colOf(A, 'cap')).value = 10;
  if (id === 'res_all') r.getCell(colOf(A, 'cap')).value = 0.6;
});

// ---- affix rows for the attributes the two pools need ----
const AF = wb.getWorksheet('affixes');
const LV = [1, 8, 16, 25, 35, 50], SCALE = [1, 1.35, 1.8, 2.4, 3.1, 4], W = [12, 11, 10, 9, 8, 7];
const r3 = x => Math.round(x * 1000) / 1000;
const NEW_AFFIX = {
  atk: ['weapon|hands|acc', 2, 6, false], combo_count: ['weapon|hands', 1, 1, true], heal_bonus: ['*', 0.03, 0.06, false],
  mp_regen: ['*', 1, 3, false], shield_up: ['head|body|acc', 0.03, 0.06, false],
};
const NAMES = {
  atk: ['勇猛的|威武的|刚强的|奋战的|勇敢的|英勇的|猛烈的|无畏的|刚毅的|斗志的', '·勇气|·战魂|·猛虎|·烈风|·锋芒|·雄心|·战鼓|·怒涛|·英豪|·斗志'],
  combo_count: ['连环的|迅捷的|紧凑的|接连的|翻飞的|轮转的|追击的|不停的|飞快的|叠浪的', '·连环|·追风|·叠浪|·回旋|·飞燕|·连珠|·接踵|·旋舞|·踏步|·影随'],
  heal_bonus: ['温柔的|治愈的|安心的|暖暖的|慈爱的|抚慰的|和煦的|清新的|柔和的|甘甜的', '·甘露|·春风|·晨光|·清泉|·花语|·暖阳|·月华|·绿荫|·心愈|·暖流'],
  mp_regen: ['灵动的|充盈的|清澈的|涌动的|明亮的|聪慧的|悠长的|流转的|源源的|闪烁的', '·泉涌|·星辉|·灵流|·清思|·月泉|·心湖|·微光|·灵泉|·晨露|·源流'],
  shield_up: ['坚守的|厚实的|稳固的|守望的|庇护的|安稳的|护佑的|牢固的|守卫的|坚定的', '·壁垒|·守望|·坚城|·铁幕|·圆盾|·护佑|·高墙|·盾心|·岩堡|·守心'],
  dmg_wood: ['青翠的|繁茂的|藤缠的|叶舞的|森然的|苍翠的|生长的|蓬勃的|翠绿的|根深的', '·森林|·藤蔓|·新芽|·古树|·青藤|·叶刃|·花海|·林风|·翠影|·春木'],
  pen_wood: ['穿林的|破叶的|透枝的|刺藤的|裂木的|劈林的|钻根的|锐叶的|穿枝的|破藤的', '·穿林|·破叶|·透枝|·刺藤|·裂木|·劈林|·钻根|·锐叶|·穿枝|·破藤'],
  res_wood: ['抗藤的|避叶的|御林的|防刺的|挡枝的|隔藤的|拒木的|护林的|守根的|稳叶的', '·抗藤|·避叶|·御林|·防刺|·挡枝|·隔藤|·拒木|·护林|·守根|·稳叶'],
};
const affixIds = new Set(); AF.eachRow((r, n) => { if (n > 1) affixIds.add(String(r.getCell(1).value)); });
const addTiers = (attr, slots, lo, hi, whole, src) => NAMES[attr] && [0, 1, 2, 3, 4, 5].forEach(i => {
  const id = `${attr}_t${i + 1}`;
  if (affixIds.has(id)) return;
  const [pre, suf] = NAMES[attr].map(s => s.split('|')[0]);
  const min = whole ? lo : r3(lo * SCALE[i]), max = whole ? hi : r3(hi * SCALE[i]);
  AF.addRow(src ? [id, attr, ...src[i].slice(2)] : [id, attr, slots, min, max, W[i], i + 1, LV[i], pre, suf]);
});
for (const [attr, [slots, lo, hi, whole]] of Object.entries(NEW_AFFIX)) addTiers(attr, slots, lo, hi, whole);
for (const kind of ['dmg', 'pen', 'res']) {
  const src = []; AF.eachRow((r, n) => { if (n > 1 && r.getCell(2).value === `${kind}_fire`) src.push(r.values.slice(1)); });
  src.sort((a, b) => a[6] - b[6]);
  src.forEach(v => { v[8] = NAMES[`${kind}_wood`][0].split('|')[0]; v[9] = NAMES[`${kind}_wood`][1].split('|')[0]; });
  addTiers(`${kind}_wood`, null, 0, 0, false, src);
}
const AN = wb.getWorksheet('affix_names');
for (const [attr, [p, s]] of Object.entries(NAMES)) if (!rowOf(AN, attr)) AN.addRow([attr, p, s]);

// ---- config ----
const CFG = wb.getWorksheet('config');
const put = (key, value) => { const r = rowOf(CFG, key); const v = typeof value === 'string' ? value : JSON.stringify(value); if (r) r.getCell(2).value = v; else CFG.addRow([key, v]); };
const drop = key => { let n0 = 0; CFG.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === key) n0 = n; }); if (n0) CFG.spliceRows(n0, 1); };
put('affixPool', ['hp', 'mp', 'atk', 'def', 'patk', 'matk', 'crit_dmg', 'combo_count', 'splash_dmg', 'heal_bonus']);
put('rerollPool', ['crit_rate', 'combo_rate', 'splash_rate', 'spell_crit_rate', 'dmg_*', 'pen_*', 'res_all', 'lifesteal', 'mp_regen', 'shield_up']);
// the elements a dmg_* / pen_* reroll can be: the four damage magics (土 / 木 are support schools, 光 / 暗 monsters only)
put('rerollElements', ['fire', 'water', 'wind', 'thunder']);
put('rerollRate', { attrs: ['crit_rate', 'combo_rate', 'splash_rate', 'spell_crit_rate'], half: ['res_all'], perLevel: 0.0012, spread: [0.8, 1], min: 0.005,
  coef: { green: 0.4, blue: 0.55, purple: 0.7, orange: 0.85, red: 1, set: 0.7 } });
put('salvageStones', { base: 2, perLevel: 0.01, quality: { green: 1, blue: 1, purple: 1.5, orange: 2, red: 3, set: 1.5 } });
put('setDropRate', '0'); put('setBossDropRate', '0');
for (const k of ['resCap', 'synthLoss', 'synthShards', 'synthLevelStep', 'salvageLevelStep', 'salvageQualityMul', 'shardPerEnhance', 'equipRoll', 'equipShapeCut',
  'equipShapeSecondChance', 'equipShapeWeights', 'equipLeanOwn', 'affixLeanCoreMul', 'affixEliteChance', 'affixEliteFrom', 'affixFamilyWeight']) drop(k);
// shards are gone: the boss challenge's first-clear purple shards become reroll stones, the sell overrides go
const bc = rowOf(CFG, 'bossChallenge'), bcv = JSON.parse(String(bc.getCell(2).value));
for (const t of bcv.tiers ?? []) if (t.first?.items?.shard_purple) { t.first.items.reroll_stone = (t.first.items.reroll_stone ?? 0) + t.first.items.shard_purple; delete t.first.items.shard_purple; }
bc.getCell(2).value = JSON.stringify(bcv);
const so = rowOf(CFG, 'itemSellOverride');
if (so) { const v = JSON.parse(String(so.getCell(2).value)); for (const k of Object.keys(v)) if (k.startsWith('shard_')) delete v[k]; so.getCell(2).value = JSON.stringify(v); }

// ---- synthesis and shards: gone ----
if (wb.getWorksheet('synth')) wb.removeWorksheet(wb.getWorksheet('synth').id);
const IT = wb.getWorksheet('items');
const shardRows = []; IT.eachRow((r, n) => { if (n > 1 && /^shard_/.test(String(r.getCell(1).value))) shardRows.push(n); });
for (const n of shardRows.reverse()) IT.spliceRows(n, 1);
const rs = rowOf(IT, 'reroll_stone'); if (rs) rs.getCell(8).value = '洗练装备的洗练属性用。分解绿色及以上的装备、打怪掉落、首领和升级奖励会给';

await wb.xlsx.writeFile(path);
console.log('patched', path, 'shard rows dropped', shardRows.length);
