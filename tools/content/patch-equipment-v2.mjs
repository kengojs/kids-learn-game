import ExcelJS from 'exceljs';
import { existsSync } from 'node:fs';

// Idempotent source patch for GDD §7. Values and generated rows live in common.xlsx.
const path = 'assets/content-src/common.xlsx';
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const sheet = name => wb.getWorksheet(name);
// Clean up the abandoned first draft's duplicate untyped stats column if it exists.
const equipmentSheet = sheet('equipment');
const equipmentHeaders = equipmentSheet.getRow(1).values.slice(1).map(v => String(v ?? '').trim());
if (equipmentHeaders.includes('stats{}') && equipmentHeaders.includes('stats')) equipmentSheet.spliceColumns(equipmentHeaders.indexOf('stats') + 1, 1);
function headers(ws) { return ws.getRow(1).values.slice(1).map(v => String(v ?? '').trim()); }
function ensureHeaders(ws, fields) {
  const h = headers(ws);
  for (const f of fields) if (!h.includes(f)) { const col = h.length + 1; ws.getRow(1).getCell(col).value = f; ws.getRow(1).getCell(col).font = { bold: true }; h.push(f); }
  return headers(ws);
}
function writeRow(ws, key, obj) {
  const h = ensureHeaders(ws, Object.keys(obj));
  let row;
  ws.eachRow((r, n) => { if (n > 1 && String(r.getCell(h.indexOf(key) + 1).value ?? '') === String(obj[key])) row = r; });
  if (!row) row = ws.addRow([]);
  for (const [k, v] of Object.entries(obj)) row.getCell(h.indexOf(k) + 1).value = v && typeof v === 'object' ? JSON.stringify(v) : v;
}
function replaceRows(ws, key, rows) {
  const h = ensureHeaders(ws, [...new Set(rows.flatMap(x => Object.keys(x)))]);
  const ids = new Set(rows.map(x => String(x[key])));
  const remove = [];
  ws.eachRow((r, n) => { if (n > 1 && ids.has(String(r.getCell(h.indexOf(key) + 1).value ?? ''))) remove.push(n); });
  remove.reverse().forEach(n => ws.spliceRows(n, 1));
  rows.forEach(x => writeRow(ws, key, x));
}
function setConfig(key, value) { writeRow(sheet('config'), 'key', { key, value: typeof value === 'object' ? JSON.stringify(value) : value }); }
const qRows = [
  ['white', '白', '0x9aa5ad', 0, 1, 'r0', 1], ['green', '绿', '0x2fa35e', 1, 1.15, 'r1', 2],
  ['blue', '蓝', '0x2f7fc6', 2, 1.35, 'r2', 3], ['purple', '紫', '0x8a5cf6', 3, 1.6, 'r3', 4],
  ['orange', '橙', '0xe8891c', 4, 1.9, 'r5', 6], ['red', '红', '0xd9363d', 5, 2.2, 'r6', 8],
  ['set', '套装', '0x2fa35e', 0, 1.05, 'r0', 3],
];
for (const [id, name, color, affixes, statMul, rank, shards] of qRows) writeRow(sheet('qualities'), 'id', { id, name, color, affixes, statMul, rank, shards });

// Six table-driven affix tiers. Each tier has a level gate, range, short prefix and suffix.
const affixSheet = sheet('affixes');
const old = [];
affixSheet.eachRow((r, n) => { if (n === 1) return; const h = headers(affixSheet); const x = {}; h.forEach((k, i) => x[k.replace(/\[\]$/, '')] = r.getCell(i + 1).value); if (x.id && x.attr) { const id = String(x.id); if (!/_t[2-6]$/.test(id)) { x.id = id.replace(/_t1$/, ''); old.push(x); } } });
const tierLevels = [1, 8, 16, 25, 35, 50], scales = [1, 1.35, 1.8, 2.4, 3.1, 4];
const affixNames = { atk:['有力的','勇敢的'],def:['稳稳的','守护的'],hp:['厚实的','长青的'],spd:['轻快的','飞快的'],crit_rate:['闪耀的','精准的'],crit_dmg:['明亮的','星光的'],combo_rate:['连连的','迅捷的'],dmg_fire:['暖焰的','烈阳的'],dmg_water:['清泉的','潮汐的'],dmg_wind:['轻风的','疾风的'],dmg_earth:['坚石的','大地的'],dmg_thunder:['闪电的','雷鸣的'],res_all:['安心的','勇气的'] };
const tierRows = [];
for (const a of old) for (let t = 0; t < 6; t++) {
  const pair = affixNames[a.attr] ?? ['奇妙的','闪亮的'];
  tierRows.push({ id: `${a.id}_t${t+1}`, attr: a.attr, 'slots[]': Array.isArray(a.slots) ? a.slots.join('|') : a.slots, min: Math.round(Number(a.min) * scales[t] * 1000) / 1000, max: Math.round(Number(a.max) * scales[t] * 1000) / 1000, weight: Math.max(1, 12 - t), tier: t + 1, levelMin: tierLevels[t], prefix: pair[0], suffix: `·${pair[1]}` });
}
// Remove the original untiered rows as well, so every generated affix is tiered.
for (let n = affixSheet.rowCount; n >= 2; n--) affixSheet.spliceRows(n, 1);
tierRows.forEach(x => writeRow(affixSheet, 'id', x));

// Replace the book-themed set registry with 10 level bands × 9 skill directions.
const schools = [
  ['sword','warrior','剑术','木叶剑衣','剑光'],['blade','warrior','刀术','月牙轻衣','连斩'],['hammer','warrior','锤术','石桥重衣','震地'],['bow','warrior','弓术','云雀行衣','飞箭'],
  ['fire','mage','火焰','暖阳法衣','火花'],['water','mage','潮汐','蓝湾法衣','水花'],['wind','mage','疾风','风铃法衣','旋风'],['earth','mage','大地','苔石法衣','藤蔓'],['thunder','mage','雷电','星雷法衣','闪电'],
];
const slotInfo = [['weapon','杖','🪄',{atk:6}],['head','帽','🧢',{def:2,hp:30}],['body','衣','🥋',{def:3,hp:42}],['hands','手套','🧤',{atk:2,def:1}],['feet','靴','👢',{spd:1,def:2}]];
const sets = [], setEquipment = [];
for (let series = 0; series < 10; series++) for (const [school, cls, direction, stem, effect] of schools) {
  const level = series * 10 + 1, setId = `set_${String(series + 1).padStart(2,'0')}_${school}`;
  const name = `${['嫩芽','晨光','溪石','云桥','星灯','月桂','虹彩','远山','银河','勇者'][series]}${direction}套`;
  const pieces = [];
  for (const [slot, slotName, emoji, stats] of slotInfo) {
    const id = `${setId}_${slot}`; pieces.push(id);
    const scaled = Object.fromEntries(Object.entries(stats).map(([k,v]) => [k, Math.round(v * (1 + series * 0.18))]));
    setEquipment.push({ id, name: `${name}${slotName}`, emoji, slot, quality:'set', 'stats{}':scaled, price:0, region:'', level, spread:slot === 'weapon' ? 0.1 : 0, 'special{}':{}, lore:`${stem}汇成${effect}，强化${direction}技能。`, wtype: slot === 'weapon' ? (school === 'bow' ? 'bow' : school === 'hammer' ? 'hammer' : school === 'blade' ? 'blade' : school === 'sword' ? 'sword' : 'staff') : '', setId });
  }
  const step = series + 1;
  sets.push({ id:setId, name, emoji:'✨', 'pieces[]':pieces.join('|'), 'bonus{}':JSON.stringify({ '2':{hp:step*30}, '4':{hp:step*20,atk:step*4,def:step*3}, '5':{atk:step*2,hp:step*8} }), desc:`${direction}方向套装：2 件强化技能，4 件减少耗魔，5 件有机会让${effect}技能再响一次。`, school, cls, direction, level, skillDamage:0.04+step*0.005, manaReduce:0.04+step*0.003, special:'echo', specialChance:0.03+step*0.002 });
}
// Keep old gear as ordinary usable pieces, remove only obsolete registry entries.
const setSheet = sheet('sets');
for (let n = setSheet.rowCount; n >= 2; n--) setSheet.spliceRows(n, 1);
sets.forEach(x => writeRow(setSheet, 'id', x));
for (const e of setEquipment) writeRow(sheet('equipment'), 'id', e);

// New equipment gems have their own namespace and three mergeable grades.
const gemFamilies = [
  ['ruby','赤晶','🔴',{atk:3,crit_rate:0.01},'red'],['sapphire','潮蓝','🔵',{hp:20,res_water:0.02},'blue'],
  ['amber','琥珀','🟠',{skill_echo:0.02},'orange'],['jade','青玉','🟢',{def:2,res_all:0.01},'green'],
];
const gemRows = [];
for (const [id, name, emoji, baseStats, quality] of gemFamilies) for (let lv=1;lv<=3;lv++) {
  const stats = Object.fromEntries(Object.entries(baseStats).map(([k,v]) => [k, Math.round(v * (1 + (lv-1)*0.7) * 1000)/1000]));
  gemRows.push({ id:`gear_gem_${id}_${lv}`, name:`${name}宝石 ${['小','中','大'][lv-1]}`, emoji, kind:'gem', price:0, points:0, 'value{}':JSON.stringify({ stats, level:lv, color:quality }), desc:'镶入装备后增加属性；可以随时无损拆下，3 颗同级宝石可合成 1 颗高一级宝石。', quality });
}
for (const item of gemRows) writeRow(sheet('items'), 'id', item);

// Ten original boss relics; each row carries its unique data-driven effect identifier and parameters.
const relics = [
  ['legend_meadow_sun','晨风分光弓','🏹','weapon','bow','sun_split',{targets:1},'风系技能命中后，微风会再碰到旁边一只怪。'],
  ['legend_pig_moon','月湾守望坠','🌙','acc','', 'moon_guard',{shieldRatio:0.04},'答对三题后，月光会给勇者披上一层护盾。'],
  ['legend_bean_star','星花回响冠','🌟','head','', 'star_echo',{freeEvery:4},'连续答对时，星花偶尔会免费回响一次技能。'],
  ['legend_goat_oak','橡叶守护衣','🍃','body','', 'pet_element',{ratio:0.1},'伙伴攻击会带上勇者武器的元素力量。'],
  ['legend_bremen_song','合唱铃杖','🔔','weapon','staff','answer_heal',{streak:3,heal:0.05},'连续答对三题，铃声会为队伍恢复一点体力。'],
  ['legend_ali_lamp','灯火寻路帽','🪔','head','', 'fire_burst',{ratio:0.08},'火焰技能命中后会向旁边溅出小火花。'],
  ['legend_duck_feather','羽光轻靴','🪶','feet','', 'combo_boost',{ratio:0.08},'答对连续题目时，勇者的连击更容易出现。'],
  ['legend_houyi_sun','逐日长弓','☀️','weapon','bow','element_pet',{ratio:0.12},'宠物攻击会附带主角武器的元素。'],
  ['legend_pino_truth','真话徽章','📘','acc','', 'answer_skill',{streak:3},'连续答对三题后，下一次技能不消耗魔力。'],
  ['legend_oz_rainbow','虹桥法袍','🌈','body','', 'skill_shield',{ratio:0.06},'施放技能后，勇者会得到一层小护盾。'],
];
const regionIds=['xinxin_meadow','three_pigs','jack_beanstalk','billy_goats','bremen_band','ali_baba','ugly_duckling','houyi_suns','pinocchio','wizard_oz'];
for (let i=0;i<relics.length;i++) {
  const [id,name,emoji,slot,wtype,effectId,params,lore]=relics[i];
  writeRow(sheet('equipment'),'id',{id,name,emoji,slot,quality:'orange','stats{}':slot==='weapon'?{atk:12+i*2}:{hp:45+i*12,def:4+i},price:0,region:regionIds[i],level:i*10+1,spread:slot==='weapon'?0.12:0,'special{}':{},lore,wtype,effectId,'effectParams{}':params});
}
for (let i=0;i<relics.length;i++) {
  const folder = `assets/content-src/regions/${regionIds[i]}`, file = `${folder}/region.xlsx`;
  if (!existsSync(file)) throw new Error(`missing region workbook: ${file}`);
  const rw = new ExcelJS.Workbook(); await rw.xlsx.readFile(file); const monsters = rw.getWorksheet('monsters'), h = headers(monsters);
  const bossCol = h.indexOf('boss') + 1, dropsCol = h.indexOf('drops{}') + 1; let bossRow;
  monsters.eachRow((row,n) => { if (n > 1 && (row.getCell(bossCol).value === true || Number(row.getCell(bossCol).value) === 1 || String(row.getCell(bossCol).value).toLowerCase() === 'true')) bossRow = row; });
  if (!bossRow) throw new Error(`${regionIds[i]} has no boss row`);
  const drops = JSON.parse(String(bossRow.getCell(dropsCol).value ?? '[]')).filter(d => d.item !== `equip:${relics[i][0]}`);
  drops.push({ item:`equip:${relics[i][0]}`, rate:0.06 }); bossRow.getCell(dropsCol).value = JSON.stringify(drops);
  await rw.xlsx.writeFile(file);
}
// Config: the code reads all tuning from this table.
setConfig('affixTierLevels',tierLevels); setConfig('affixTierScale',scales); setConfig('affixQualityStep',0.08);
setConfig('gemUpgradeCount',3); setConfig('gemLevelBonus',0.2); setConfig('gemUnequipCost',0); setConfig('gemDropRate',0.04);
setConfig('gemSlotsByQuality',{white:{min:0,max:1,chance:0.2},green:{min:0,max:2,chance:0.4},blue:{min:1,max:2,chance:0.65},purple:{min:1,max:3,chance:0.8},orange:{min:2,max:3,chance:0.9},red:{min:2,max:3,chance:1},set:{min:1,max:2,chance:1}});
setConfig('setSeriesLevelSpan',10); setConfig('setDropRate',0.035); setConfig('setBossDropRate',0.1); setConfig('equipLegendaryRate',0.06);
setConfig('equipPowerFloor',0.8); setConfig('equipPowerCeiling',1.2); setConfig('legendEffectKinds',relics.map(x=>x[5]));
setConfig('shopEquipQuality','white');
await wb.xlsx.writeFile(path);
console.log(`patched equipment v2: ${tierRows.length} affix tiers, ${sets.length} sets, ${setEquipment.length} set pieces, ${gemRows.length} gems, ${relics.length} relics`);
