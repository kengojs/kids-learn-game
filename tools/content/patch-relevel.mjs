// One-time edit (2026-11-24, GDD §10.9): every storybook covers 3 levels, so the world map can hold many more books.
//   小红帽 1–7 → 1–3, 三只小猪 7–14 → 4–6, 杰克与魔豆 14–22 → 7–9, 三只山羊过桥 22–28 → 10–12
// (the next books follow on: 13–15, 16–18, 19–21, 22–24, 25–27, 28–30).
// Every level in a book is mapped linearly from its old band onto the new one, and what grows with level follows:
//   monster stats  × heroStats(L') / heroStats(L) for hp / atk / def (levelStats), so a fight at its recommended level
//                  weighs the same against a hero of that level as before (speed unchanged)
//   monster exp    × (L'/L)²,  gold × L'/L
//   battle / quest / commission rewards: exp × (L'/L)², gold × L'/L, at the battle's level (quests: the book's middle level)
//   gear           level mapped, stats × heroStats(L') / heroStats(L) (keeps the equipBudget share), price × hp ratio
//   level goals of quests and the "等你到 N 级" in their text
//   set bonuses of the book's sets (hp / atk / def / spd) × heroStats ratio at the pieces' average level
// A field battle used to open at the first chapter at or above its level; with 3 levels a book many chapters share a level,
// so before the levels change each field gets `opensAt` = the chapter it opened at (fieldUnlockChapter reads it first).
// Safe to run twice: a book whose recLevel already equals its new band is left alone.
// usage: node tools/content/patch-relevel.mjs   (then npm run content)
import ExcelJS from 'exceljs';
import { readFileSync } from 'node:fs';

const BANDS = {
  // at levels 1–3 a fixed-size potion and the level-1 starter gear weigh more, so the first boss gets 25% more hp to stay a
  // real test (tests/unit/p2.test.ts: thoughtful play wins, mashing loses)
  xinxin_meadow: { from: [1, 7], to: [1, 3], bossHp: 1.25 },
  three_pigs: { from: [7, 14], to: [4, 6] },
  jack_beanstalk: { from: [14, 22], to: [7, 9] },
  billy_goats: { from: [22, 28], to: [10, 12] },
};

const built = JSON.parse(readFileSync('public/content/common.json', 'utf8'));
const hero = L => Object.fromEntries(Object.entries(built.levelStats).map(([k, v]) => [k, v.base + v.perLevel * (L - 1)]));

const mapper = ({ from: [a, b], to: [c, d] }) => L => Math.max(c, Math.min(d, Math.round(c + ((Number(L) - a) * (d - c)) / (b - a))));
const r1 = v => Math.round(v * 10) / 10;
const keepType = (old, v) => (Number.isInteger(old) ? Math.max(1, Math.round(v)) : r1(v));

function scaleReward(rw, L, L2) {
  if (!rw || typeof rw !== 'object') return rw;
  const out = { ...rw };
  if (typeof out.exp === 'number') out.exp = Math.max(1, Math.round(out.exp * (L2 / L) ** 2));
  if (typeof out.gold === 'number') out.gold = Math.max(1, Math.round(out.gold * (L2 / L)));
  return out;
}
function scaleGear(stats, L, L2) {
  const h = hero(L), h2 = hero(L2), out = {};
  for (const [k, v] of Object.entries(stats)) out[k] = h[k] && h2[k] && typeof v === 'number' && Math.abs(v) >= 1 ? keepType(v, (v * h2[k]) / h[k]) : v;
  return out;
}
const levelText = (s, map) => String(s ?? '').replace(/(\d+)\s*级/g, (_, n) => `${map(n)} 级`);

/** a sheet as rows of {header: cell} that write back on set */
function table(ws) {
  const head = {}; ws.getRow(1).eachCell((c, i) => { head[String(c.value).trim()] = i; });
  const rows = [];
  ws.eachRow((row, n) => {
    if (n === 1) return;
    rows.push({
      get: k => { const v = row.getCell(head[k]).value; return v && typeof v === 'object' && 'result' in v ? v.result : v; },
      json: k => { const v = row.getCell(head[k]).value; return v ? JSON.parse(String(v)) : null; },
      set: (k, v) => { if (head[k]) row.getCell(head[k]).value = typeof v === 'object' && v !== null ? JSON.stringify(v) : v; },
      has: k => !!head[k],
    });
  });
  return rows;
}

function relevelGearRows(rows, regionId, map) {
  let n = 0;
  for (const r of rows) {
    if (String(r.get('region') || '') !== regionId) continue;
    const L = Number(r.get('level')) || 1, L2 = map(L);
    if (L2 === L) continue;
    r.set('stats{}', scaleGear(r.json('stats{}') || {}, L, L2));
    const price = Number(r.get('price')) || 0;
    if (price) r.set('price', Math.max(10, Math.round((price * hero(L2).hp) / hero(L).hp / 10) * 10));
    r.set('level', L2);
    n++;
  }
  return n;
}

const cpath = 'assets/content-src/common.xlsx', cb = new ExcelJS.Workbook();
await cb.xlsx.readFile(cpath);
const commonGear = table(cb.getWorksheet('equipment'));
let commonChanged = 0;

for (const [id, band] of Object.entries(BANDS)) {
  const path = `assets/content-src/regions/${id}/region.xlsx`, wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(path);
  const meta = table(wb.getWorksheet('region'));
  const rec = meta.find(r => r.get('key') === 'recLevel');
  const now = JSON.parse(String(rec.get('value')));
  if (JSON.stringify(now) === JSON.stringify(band.to)) { console.log(id, 'already', band.to.join('–')); continue; }
  if (JSON.stringify(now) !== JSON.stringify(band.from)) throw new Error(`${id}: recLevel ${now} is neither the old nor the new band`);
  const map = mapper(band), mid = (band.from[0] + band.from[1]) / 2, mid2 = (band.to[0] + band.to[1]) / 2;
  rec.set('value', JSON.stringify(band.to));

  const chRows = table(wb.getWorksheet('chapters'));
  const oldCh = chRows.map(r => ({ knot: String(r.get('knot')), recLevel: Number(r.get('recLevel')) }));
  for (const r of chRows) r.set('recLevel', map(r.get('recLevel')));
  const bws = wb.getWorksheet('battles');
  let opensCol = 0; bws.getRow(1).eachCell((c, i) => { if (String(c.value).trim() === 'opensAt') opensCol = i; });
  if (!opensCol) { opensCol = bws.getRow(1).cellCount + 1; bws.getRow(1).getCell(opensCol).value = 'opensAt'; bws.getRow(1).getCell(opensCol).font = { bold: true }; }
  for (const r of table(bws)) {
    if (!['true', '1', 'yes', 'TRUE'].includes(String(r.get('field')))) continue;
    const L = Number(r.get('recLevel'));
    r.set('opensAt', (oldCh.find(c => c.recLevel >= L) ?? oldCh[oldCh.length - 1]).knot);
  }

  for (const r of table(wb.getWorksheet('monsters'))) {
    const L = Number(r.get('level')), L2 = map(L), st = r.json('stats{}');
    const h = hero(L), h2 = hero(L2);
    for (const k of ['hp', 'atk', 'def']) if (typeof st[k] === 'number' && h[k]) st[k] = Math.max(1, Math.round((st[k] * h2[k]) / h[k]));
    if (band.bossHp && ['true', '1', 'TRUE'].includes(String(r.get('boss')))) st.hp = Math.round(st.hp * band.bossHp);
    r.set('stats{}', st);
    r.set('exp', Math.max(1, Math.round(Number(r.get('exp')) * (L2 / L) ** 2)));
    r.set('gold', Math.max(1, Math.round(Number(r.get('gold')) * (L2 / L))));
    r.set('level', L2);
  }
  for (const r of table(wb.getWorksheet('battles'))) {
    const L = Number(r.get('recLevel')), L2 = map(L);
    r.set('firstReward{}', scaleReward(r.json('firstReward{}'), L, L2));
    r.set('reward{}', scaleReward(r.json('reward{}'), L, L2));
    r.set('recLevel', L2);
  }
  for (const r of table(wb.getWorksheet('quests'))) {
    const goal = r.json('goal{}');
    if (goal?.kind === 'level') { goal.n = map(goal.n); r.set('goal{}', goal); }
    r.set('desc', levelText(r.get('desc'), map));
    r.set('reward{}', scaleReward(r.json('reward{}'), mid, mid2));
  }
  for (const r of table(wb.getWorksheet('commissions'))) r.set('reward{}', scaleReward(r.json('reward{}'), mid, mid2));
  const gearRows = table(wb.getWorksheet('equipment'));
  const oldLv = Object.fromEntries([...gearRows, ...commonGear].filter(r => String(r.get('region') || '') === id).map(r => [String(r.get('id')), Number(r.get('level')) || 1]));
  for (const r of table(cb.getWorksheet('sets'))) {
    const pcs = String(r.get('pieces[]') || '').split('|').filter(Boolean);
    if (!pcs.length || !pcs.every(x => x in oldLv)) continue;
    const L = pcs.reduce((a, x) => a + oldLv[x], 0) / pcs.length, L2 = pcs.reduce((a, x) => a + map(oldLv[x]), 0) / pcs.length;
    const bonus = r.json('bonus{}') || {}, h = hero(L), h2 = hero(L2);
    for (const b of Object.values(bonus)) for (const k of ['hp', 'atk', 'def', 'spd']) if (typeof b[k] === 'number' && b[k] >= 1) b[k] = Math.max(1, Math.round((b[k] * h2[k]) / h[k]));
    r.set('bonus{}', bonus);
    commonChanged++;
    console.log('  set', r.get('id'), JSON.stringify(bonus));
  }
  const g1 = relevelGearRows(gearRows, id, map);
  const g2 = relevelGearRows(commonGear, id, map);
  commonChanged += g2;
  await wb.xlsx.writeFile(path);
  console.log(id, band.from.join('–'), '→', band.to.join('–'), `(gear ${g1} in the book, ${g2} in common)`);
}
if (commonChanged) await cb.xlsx.writeFile(cpath);
