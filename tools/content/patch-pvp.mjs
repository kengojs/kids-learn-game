// Idempotent source patch, GDD §12.3.5 实时 PK 竞技场 (2026-12-06, user request). Writes into common.xlsx:
//  - config `pvp`: every number of the arena (switch, invites, rounds, honor, rating, tiers, series gates, bots);
//  - attributes resil (韧性), pvp_dmg (PK 伤害), pvp_shield (PK 开场护盾): they only count in a real-time PK fight;
//  - equipment: the PvP pieces, one series every 30 levels (Lv5 / 35 / 65 / 95), orange quality, base stats = the
//    white-gear budget at that level (the orange statMul lifts them in the game), column `pvp` = series number;
//  - sets: one PvP set per series (2 pieces resil, 4 pieces pvp_dmg, 6 pieces opening shield);
//  - sheet pvp_shop: what the 荣誉商店 sells: base id, price, fixed affixes, the red upgrade's price and extra affix;
//  - sheet pvp_bots: the 陪练勇者 move scripts (fixed order, repeated).
// Needs a content build first (reads public/content/common.json for the level stats and affix table).
// usage: node tools/content/patch-pvp.mjs
import ExcelJS from 'exceljs';
import { readFileSync } from 'node:fs';

const built = JSON.parse(readFileSync('public/content/common.json', 'utf8'));
const path = 'assets/content-src/common.xlsx';
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);

const SERIES = [
  { n: 1, level: 5, name: '晨星', tier: 'wood', wins: 0, redTier: '' },
  { n: 2, level: 35, name: '烈阳', tier: 'silver', wins: 30, redTier: '' },
  { n: 3, level: 65, name: '银月', tier: 'gold', wins: 60, redTier: 'star' },
  { n: 4, level: 95, name: '虹光', tier: 'star', wins: 100, redTier: 'rainbow' },
];
const PVP = {
  roundSec: 60, inviteSec: 30, readySec: 10, reconnectSec: 60, afkRounds: 3, maxRounds: 30,
  levelBand: 5, levelBandWide: 10, ratingBand: 100, ratingBandWide: 250, widenSec: 10, lobbyMax: 30, lobbyActiveMin: 10,
  refuseMax: 2, refuseCoolMin: 30, invitesPerDay: 30, blockMax: 100, reportAutoOff: 3, reportsPerDay: 5,
  honorWin: 30, honorLose: 5, honorDraw: 10, honorDayMax: 300, sameFoeDaily: 3, honorAiWin: 5, honorAiDayMax: 30,
  ratingStart: 1000, ratingK: 32, resilCap: 0.4,
  tiers: [
    { id: 'wood', name: '木剑', emoji: '🪵', min: 0 }, { id: 'bronze', name: '铜剑', emoji: '🥉', min: 1100 },
    { id: 'silver', name: '银剑', emoji: '🥈', min: 1250 }, { id: 'gold', name: '金剑', emoji: '🥇', min: 1400 },
    { id: 'star', name: '星剑', emoji: '⭐', min: 1600 }, { id: 'rainbow', name: '虹剑', emoji: '🌈', min: 1800 },
  ],
  series: SERIES.map(s => ({ n: s.n, level: s.level, name: `${s.name}斗士`, tier: s.tier, wins: s.wins, redTier: s.redTier })),
  seriesPriceStep: 1.5, redPrice: 5000,
  botAfterSec: 8, botLevelMin: -2, botLevelMax: 1, botRatingBelow: 80, botPower: 0.85, botThinkMin: 3, botThinkMax: 15,
  botDaily: 5, botMaxTier: 'gold', botAfterSecHigh: 25,
};
// the first series' prices; later series × seriesPriceStep per step
const PRICE = { weapon: 3500, head: 2000, body: 2500, hands: 2000, feet: 2000, acc: 1500 };
const RESIL = [0.02, 0.03, 0.04, 0.05], PVPDMG = [0.015, 0.025, 0.035, 0.045];

/* ---- helpers ---- */
const headOf = ws => { const h = []; ws.getRow(1).eachCell((c, i) => { h[i] = String(c.value ?? '').trim(); }); return h; };
function sheet(name, cols) {
  let ws = wb.getWorksheet(name);
  if (!ws) { ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] }); ws.addRow(cols); ws.getRow(1).font = { bold: true }; }
  const h = headOf(ws);
  for (const c of cols) if (!h.includes(c)) { const i = h.length > 1 ? h.length : 1; ws.getRow(1).getCell(i).value = c; h[i] = c; }
  return ws;
}
const cellOf = v => (v === undefined || v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : v);
/** write (or replace) the row whose `id` column equals o.id; `keep` drops rows matching it first */
function writeRow(ws, o, key = 'id') {
  const h = headOf(ws), ki = h.indexOf(key);
  let row = null;
  ws.eachRow((r, n) => { if (n > 1 && String(r.getCell(ki).value ?? '') === String(o[key])) row = r; });
  if (!row) row = ws.addRow([]);
  h.forEach((c, i) => { if (!c) return; const k = c.replace(/(\[\]|\{\})$/, ''); if (k in o) row.getCell(i).value = Array.isArray(o[k]) && c.endsWith('[]') ? o[k].join('|') : cellOf(o[k]); });
}
function dropRows(ws, test) {
  const h = headOf(ws);
  for (let n = ws.rowCount; n >= 2; n--) { const r = ws.getRow(n), o = {}; h.forEach((c, i) => { if (c) o[c] = r.getCell(i).value; }); if (test(o)) ws.spliceRows(n, 1); }
}

/* ---- config ---- */
{
  const ws = wb.getWorksheet('config');
  let row = null;
  ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === 'pvp') row = r; });
  if (!row) row = ws.addRow(['pvp']);
  row.getCell(2).value = JSON.stringify(PVP);
}

/* ---- attributes ---- */
{
  const ws = sheet('attributes', []);
  const A = (id, name, cap, score) => ({ id, name, kind: 'percent', min: 0, max: 1, cap, group: 'pvp', score, card: '', use: '' });
  writeRow(ws, A('resil', '韧性（PK 减伤）', 0.4, 300));
  writeRow(ws, A('pvp_dmg', 'PK 伤害', 1, 300));
  writeRow(ws, A('pvp_shield', 'PK 开场护盾', 0.5, 100));
}

/* ---- equipment, sets, shop ---- */
const hero = L => Object.fromEntries(Object.entries(built.levelStats).map(([k, v]) => [k, v.base + v.perLevel * (L - 1)]));
const budget = built.config.equipBudget;
/** white-budget base stats for a slot key at level L, with 攻击 split the way gear does it (staff: 魔攻 + a third 物攻) */
function baseStats(key, L, magic) {
  const s = {};
  for (const [k, share] of Object.entries(budget[key])) {
    const v = Math.round(share * hero(L)[k]);
    if (k !== 'atk') { s[k] = v; continue; }
    if (key === 'weapon:staff') { s.matk = v; s.patk = Math.max(1, Math.round(v / 3)); } else if (magic) s.matk = v; else s.patk = v;
  }
  return s;
}
const qIdx = built.qualities.findIndex(q => q.id === 'orange'), redIdx = built.qualities.findIndex(q => q.id === 'red');
/** an affix value: the top of the highest tier open at level L, lifted by the quality (as rollAffix does at its best) */
function affixValue(attr, L, qi) {
  const rows = built.affixes.filter(a => a.attr === attr && a.levelMin <= L).sort((a, b) => b.tier - a.tier);
  const r = rows[0] ?? built.affixes.filter(a => a.attr === attr).sort((a, b) => a.tier - b.tier)[0];
  if (!r) throw new Error('no affix row for ' + attr);
  const v = r.max * (1 + built.config.affixQualityStep * qi);
  return Math.round(v * (v < 2 ? 1000 : 1)) / (v < 2 ? 1000 : 1);
}
// the pieces of a series: [id suffix, slot, slot key, name, emoji, wtype, magic?, 2 fixed affixes, the red upgrade's extra]
const PIECES = [
  ['weapon_staff', 'weapon', 'weapon:staff', '法杖', '🪄', 'staff', true, ['matk', 'spell_crit_rate'], 'spell_crit_dmg'],
  ['weapon_sword', 'weapon', 'weapon:sword', '长剑', '🗡️', 'sword', false, ['patk', 'crit_rate'], 'crit_dmg'],
  ['weapon_blade', 'weapon', 'weapon:blade', '短刀', '🔪', 'blade', false, ['patk', 'pierce_rate'], 'crit_dmg'],
  ['weapon_hammer', 'weapon', 'weapon:hammer', '战锤', '🔨', 'hammer', false, ['patk', 'crit_rate'], 'crit_dmg'],
  ['weapon_bow', 'weapon', 'weapon:bow', '长弓', '🏹', 'bow', false, ['patk', 'crit_rate'], 'crit_dmg'],
  ['head', 'head', 'head', '头盔', '🪖', '', false, ['hp', 'def'], 'res_all'],
  ['body', 'body', 'body', '战甲', '🥋', '', false, ['hp', 'def'], 'counter_rate'],
  ['hands_p', 'hands', 'hands', '力量护手', '🧤', '', false, ['patk', 'crit_rate'], 'combo_rate'],
  ['hands_m', 'hands', 'hands', '智慧护手', '🧤', '', true, ['matk', 'hp'], 'spell_crit_rate'],
  ['feet', 'feet', 'feet', '战靴', '👢', '', false, ['spd', 'def'], 'res_all'],
  ['acc_p', 'acc', 'acc', '力量徽章', '🎖️', '', false, ['patk', 'crit_dmg'], 'spd'],
  ['acc_m', 'acc', 'acc', '智慧徽章', '🏅', '', true, ['matk', 'spell_crit_dmg'], 'spd'],
];
const eqWs = sheet('equipment', ['pvp']);
const setWs = sheet('sets', []);
const shopWs = sheet('pvp_shop', ['id', 'series', 'slot', 'price', 'affixes{}', 'redPrice', 'redAffix{}']);
dropRows(eqWs, o => /^pvp\d_/.test(String(o.id ?? '')));
dropRows(setWs, o => /^pvp_set_/.test(String(o.id ?? '')));
dropRows(shopWs, () => true);
for (const s of SERIES) {
  const step = Math.pow(PVP.seriesPriceStep, s.n - 1), ids = [];
  for (const [suf, slot, key, nm, emoji, wtype, magic, fixed, redExtra] of PIECES) {
    const id = `pvp${s.n}_${suf}`; ids.push(id);
    writeRow(eqWs, { id, name: `${s.name}斗士·${nm}`, emoji, slot, quality: 'orange', stats: baseStats(key, s.level, magic), price: 0, region: '', level: s.level,
      spread: slot === 'weapon' ? 0.1 : 0, special: {}, lore: '荣誉商店的 PvP 装备：韧性和 PK 伤害只在实时 PK 里生效。', wtype, setId: `pvp_set_${s.n}`, effectId: '', effectParams: '', pvp: s.n });
    const affixes = Object.fromEntries([...fixed.map(a => [a, affixValue(a, s.level, qIdx)]), ['resil', RESIL[s.n - 1]], ['pvp_dmg', PVPDMG[s.n - 1]]]);
    writeRow(shopWs, { id, series: s.n, slot, price: Math.round(PRICE[slot] * step / 10) * 10, affixes,
      redPrice: s.redTier ? Math.round(PVP.redPrice * step / 10) * 10 : 0, redAffix: s.redTier ? { [redExtra]: affixValue(redExtra, s.level, redIdx) } : {} });
  }
  writeRow(setWs, { id: `pvp_set_${s.n}`, name: `${s.name}斗士套`, emoji: '⚔️', pieces: ids, bonus: { 2: { resil: 0.03 }, 4: { pvp_dmg: 0.03 }, 6: { pvp_shield: 0.1 } },
    desc: 'PvP 套装：2 件韧性 +3%，4 件 PK 伤害 +3%，6 件 PK 开场得到最大生命 10% 的护盾（都只在实时 PK 里生效）。', school: '', cls: '', direction: '', level: s.level, skillDamage: 0, manaReduce: 0, special: '', specialChance: 0 });
}

/* ---- bot scripts ---- */
{
  const ws = sheet('pvp_bots', ['id', 'name', 'hero[]', 'pet[]', 'power', 'petPower']);
  dropRows(ws, () => true);
  const B = (id, name, hero, pet, power = 1.6, petPower = 1.1) => writeRow(ws, { id, name, hero, pet, power, petPower });
  B('steady', '稳扎稳打', ['attack', 'attack', 'skill', 'defend'], ['attack', 'skill', 'attack']);
  B('burst', '先手大招', ['skill', 'defend', 'attack'], ['skill', 'attack', 'attack']);
  B('guard', '慢慢来', ['defend', 'attack', 'skill', 'attack', 'attack'], ['attack', 'attack', 'skill'], 1.8);
  B('rush', '一直攻击', ['attack', 'attack', 'attack', 'skill', 'defend', 'defend'], ['attack', 'attack', 'attack', 'skill'], 1.5);
}

await wb.xlsx.writeFile(path);
console.log('patched pvp:', path);
