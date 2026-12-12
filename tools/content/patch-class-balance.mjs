// Idempotent source patch, GDD §5 职业与技能 balance pass (2026-12-04, after a simulation of every school at levels
// 10/20/30/40 through the real battle rules):
//  - 弓术 was the weakest school (−15..20% damage): every bow skill gets +20% crit chance, and the bow set weapons get
//    the sword's old 物理攻击 (the battle code now also lets a 多段 skill combo, src/core/battle/battle.ts hit());
//  - 剑术 had the same damage as 锤术 without the stun: the sword weapon budget = the hammer's (0.5), the bow one =
//    the sword's old 0.44 (config equipBudget); every sword and bow (white, relic, set) follows;
//  - 大地 shields covered more than a monster hits in a round (−90% damage taken): 15/10/25/20% → 5/4/7/6% of max HP
//    (and a new shield no longer stacks over a bigger one: battle.ts useSkill keeps the larger);
//  - 魔法师 tiers 3 and 4 fell 20..27% behind and ran out of mana: power 2.5 → 2.75 and 1.7 → 1.85, mana 17 → 15 and 26 → 22;
//  - a hero 魔力 point gave 魔力 +4 and 魔法攻击 +2 while an 攻击 point gave only 物理攻击 +2, so a mage with every point
//    in 魔力 out-hit warriors by 20..30% at level 40: 魔力 point → 魔力 +4, 魔法攻击 +1 (config heroPointStats).
// usage: node tools/content/patch-class-balance.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx';
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const head = ws => { const h = []; ws.getRow(1).eachCell((c, i) => { h[i] = String(c.value ?? '').trim(); }); return h; };

/* skills */
const sk = wb.getWorksheet('skills'), sh = head(sk);
const col = name => { const i = sh.indexOf(name); if (i < 0) throw new Error('skills: no column ' + name); return i; };
const [cPow, cMp, cFx, cCls, cSch, cTier] = ['power', 'mpCost', 'effects{}', 'cls', 'school', 'tier'].map(col);
const EARTH = { 1: 0.05, 2: 0.04, 3: 0.07, 4: 0.06 };
const MAGE = { 3: { power: 3.8, mp: 15 }, 4: { power: 2.55, mp: 22 } }; // 2026-12-12: raised again, patch-skill-power-up.mjs
let n = 0;
sk.eachRow((r, i) => {
  if (i === 1) return;
  const cls = r.getCell(cCls).value, school = r.getCell(cSch).value, tier = Number(r.getCell(cTier).value);
  const fx = JSON.parse(String(r.getCell(cFx).value || '[]'));
  if (school === 'bow') {
    const crit = fx.find(e => e.kind === 'crit');
    if (crit) crit.value = 0.2; else fx.push({ kind: 'crit', value: 0.2 });
  }
  if (school === 'earth' && EARTH[tier]) for (const e of fx) if (e.kind === 'shield') e.value = EARTH[tier];
  if (cls === 'mage' && MAGE[tier]) { r.getCell(cPow).value = MAGE[tier].power; r.getCell(cMp).value = MAGE[tier].mp; }
  if (school === 'bow' || school === 'earth' || (cls === 'mage' && MAGE[tier])) { r.getCell(cFx).value = JSON.stringify(fx); n++; }
});

/* set weapons: sword ← hammer's 物理攻击, bow ← the sword's (read before either is changed, so a second run keeps them) */
const eq = wb.getWorksheet('equipment'), eh = head(eq), cStats = eh.indexOf('stats{}');
if (cStats < 0) throw new Error('equipment: no stats{} column');
const rows = {};
eq.eachRow((r, i) => { const id = String(r.getCell(1).value ?? ''); const m = /^set_(\d+)_(sword|bow|hammer)_weapon$/.exec(id); if (i > 1 && m) (rows[m[1]] ??= {})[m[2]] = r; });
const patkOf = r => JSON.parse(String(r.getCell(cStats).value)).patk;
let w = 0;
for (const [tier, set] of Object.entries(rows)) {
  if (!set.sword || !set.bow || !set.hammer) continue;
  const hammer = patkOf(set.hammer), sword = patkOf(set.sword), bow = patkOf(set.bow);
  if (sword === hammer) continue; // already patched
  const s = JSON.parse(String(set.sword.getCell(cStats).value)), b = JSON.parse(String(set.bow.getCell(cStats).value));
  s.patk = hammer; b.patk = Math.max(bow, sword);
  set.sword.getCell(cStats).value = JSON.stringify(s); set.bow.getCell(cStats).value = JSON.stringify(b);
  w += 2; void tier;
}
/* the weapon budget behind every sword and bow (config equipBudget, GDD §7.1): sword 0.44 → 0.5 (the hammer's),
   bow 0.38 → 0.44 (the sword's old one); the white swords and bows and the bow relics are scaled to match. The set
   weapons above already have exactly these numbers. Runs once: only while the budget still has the old shares. */
const SCALE = { sword: [0.44, 0.5], bow: [0.38, 0.44] };
const cfgWs = wb.getWorksheet('config');
let budgetRow = null;
cfgWs.eachRow((r, i) => { if (i > 1 && r.getCell(1).value === 'equipBudget') budgetRow = r; });
if (!budgetRow) throw new Error('config: no equipBudget');
const budget = JSON.parse(String(budgetRow.getCell(2).value));
const todo = Object.entries(SCALE).filter(([t, [from]]) => budget[`weapon:${t}`]?.atk === from);
let g = 0;
async function scaleWeapons(book) {
  const ws = book.getWorksheet('equipment'); if (!ws) return;
  const h = head(ws), cs = h.indexOf('stats{}'), cw = h.indexOf('wtype'), cset = h.indexOf('setId');
  ws.eachRow((r, i) => {
    if (i === 1) return;
    const t = r.getCell(cw).value, sc = todo.find(([x]) => x === t);
    if (!sc || (cset > 0 && r.getCell(cset).value)) return;
    const stats = JSON.parse(String(r.getCell(cs).value || '{}')), [from, to] = sc[1];
    for (const k of ['atk', 'patk']) if (typeof stats[k] === 'number') stats[k] = Math.round(stats[k] * to / from);
    r.getCell(cs).value = JSON.stringify(stats); g++;
  });
}
if (todo.length) {
  await scaleWeapons(wb);
  for (const [t, [, to]] of todo) budget[`weapon:${t}`].atk = to;
  budgetRow.getCell(2).value = JSON.stringify(budget);
}
/* hero points: 魔力 → 魔力 +4, 魔法攻击 +1 (was +2) */
let pointRow = null;
cfgWs.eachRow((r, i) => { if (i > 1 && r.getCell(1).value === 'heroPointStats') pointRow = r; });
if (!pointRow) throw new Error('config: no heroPointStats');
const points = JSON.parse(String(pointRow.getCell(2).value));
points.mp = { mp: 2, matk: 2 }; // 2026-12-12: patch-school-balance.mjs (魔力 +2, 魔法攻击 +2); kept in step so a rerun does not undo it
pointRow.getCell(2).value = JSON.stringify(points);
await wb.xlsx.writeFile(path);
if (todo.length) {
  const { readdirSync } = await import('node:fs');
  for (const r of readdirSync('assets/content-src/regions')) {
    const p = `assets/content-src/regions/${r}/region.xlsx`, rb = new ExcelJS.Workbook();
    await rb.xlsx.readFile(p); await scaleWeapons(rb); await rb.xlsx.writeFile(p);
  }
}
console.log('patched', path, n, 'skills,', w, 'set weapons,', g, 'swords and bows rescaled', todo.length ? '' : '(budget already new)');
