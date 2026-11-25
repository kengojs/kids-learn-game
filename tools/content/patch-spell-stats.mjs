import ExcelJS from 'exceljs';

// Idempotent source patch, GDD §5.3 物理与法术 (2026-11-25, user): the combat stats split into a physical set and a
// spell set. Physical (crit, combo, pierce, splash) works only for the plain attack, counters and weapon skills; spell
// (法术暴击 / 法术连击, and each element's 穿透 that ignores part of that element's resistance) only for element skills.
// The attributes table gains a `use` column (phys / spell / blank = both): a staff never rolls physical-only affixes,
// other weapons never roll spell-only ones (src/core/forge/forge.ts).
const path = 'assets/content-src/common.xlsx';
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const sheet = name => wb.getWorksheet(name);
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

// ---- attributes: the physical ones renamed, the spell ones added ----
const A = sheet('attributes');
const phys = { crit_rate: '物理暴击率', crit_dmg: '物理暴击伤害', combo_rate: '物理连击率', combo_count: '物理连击次数',
  pierce_rate: '物理破防率', pierce_depth: '物理破防程度', splash_rate: '溅射率' };
for (const [id, name] of Object.entries(phys)) writeRow(A, 'id', { id, name, use: 'phys' });
const EL = { fire: '火', water: '水', thunder: '雷', wind: '风', earth: '土', light: '光', dark: '暗' };
const added = [
  // id, name, kind, min (also everyone's starting value), cap, score, card
  ['spell_crit_rate', '法术暴击率', 'percent', 0, 0.8, 300, 'skill'],
  ['spell_crit_dmg', '法术暴击伤害', 'percent', 1.5, 5, 100, 'skill'],
  ['spell_combo_rate', '法术连击率', 'percent', 0, 0.6, 300, 'skill'],
  ['spell_combo_count', '法术连击次数', 'flat', 1, 5, 20, 'skill'],
  ...Object.entries(EL).map(([e, zh]) => [`pen_${e}`, `${zh}系穿透`, 'percent', 0, 0.8, 200, 'skill']),
];
for (const [id, name, kind, min, cap, score, card] of added)
  writeRow(A, 'id', { id, name, kind, min, max: cap, cap, group: 'combat', score, card, use: 'spell' });
// 溅射伤害: how much of the hit a splash deals (everyone starts at 30%), physical only
writeRow(A, 'id', { id: 'splash_dmg', name: '溅射伤害', kind: 'percent', min: 0.3, max: 1, cap: 1, group: 'combat', score: 150, card: 'skill', use: 'phys' });

// ---- affixes: six tiers each, like the physical counterparts (patch-equipment-v2.mjs tiers and scales) ----
const tierLevels = [1, 8, 16, 25, 35, 50], scales = [1, 1.35, 1.8, 2.4, 3.1, 4];
const rows = [
  // attr, slots, t1 min, t1 max, prefix, suffix
  ['spell_crit_rate', 'weapon|head|acc', 0.02, 0.05, '灵光的', '慧眼'],
  ['spell_crit_dmg', 'weapon|acc', 0.1, 0.25, '璀璨的', '星辉'],
  ['spell_combo_rate', 'head|acc', 0.02, 0.05, '回响的', '咏唱'],
  ['splash_dmg', 'weapon|hands', 0.05, 0.12, '四溅的', '涟漪'],
  ...Object.entries(EL).map(([e, zh]) => [`pen_${e}`, 'weapon|head', 0.03, 0.06, `穿${zh}的`, `${zh}隙`]),
];
const X = sheet('affixes');
for (const [attr, slots, lo, hi, prefix, suffix] of rows) for (let t = 0; t < 6; t++)
  writeRow(X, 'id', { id: `${attr}_t${t + 1}`, attr, 'slots[]': slots, min: Math.round(lo * scales[t] * 1000) / 1000, max: Math.round(hi * scales[t] * 1000) / 1000,
    weight: Math.max(1, 12 - t), tier: t + 1, levelMin: tierLevels[t], prefix, suffix: `·${suffix}` });

// ---- the hero starts with the same 5% crit and combo for spells as for physical hits (user, 2026-11-25) ----
for (const stat of ['spell_crit_rate', 'spell_combo_rate']) writeRow(sheet('level_stats'), 'stat', { stat, base: 0.05, perLevel: 0 });

await wb.xlsx.writeFile(path);
console.log(`patched spell stats: ${Object.keys(phys).length} renamed, ${added.length + 1} added, ${rows.length * 6} affix tiers`);
