// One-time edit of common.xlsx for the 2026-11-24 data-driven pass (GDD §13 调参表): gameplay numbers that were
// written in the code move into the design table, with the same values, so nothing plays differently.
//   config keys (see the list below) and a `checkin` sheet (the 7-box sign-in week, was CHECKIN_WEEK in checkin.ts).
// Safe to run twice: config keys are upserted, the checkin sheet is rewritten.
// usage: node tools/content/patch-tuning-config.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx';
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);

const CONFIG = {
  startGold: 50,                         // a new save's gold (save.ts newSave)
  monsterBaseStats: JSON.stringify({ crit_rate: 0.05, crit_dmg: 1.5, combo_rate: 0, combo_count: 1, pierce_rate: 0, pierce_depth: 0 }), // monsters' stats unless the monster row says otherwise
  spreadMin: 0.05,                       // every hit swings at least ±this; a weapon's dmg_spread can widen it
  pierceCap: 0.95,                       // defence ignore never goes above this
  enemyMax: 3,                           // a monster only summons while fewer than this many enemies stand
  atkDownDefault: 0.2, atkDownTurns: 2,  // a monster's weakening move: attack −20% for 2 turns unless its row gives a value
  drainDefault: 0.5,                     // a monster's drain heals this share of the damage unless its row gives a value
  checkEvery: 3,                         // one easier check per this many start-band answers (learn engine)
  shortMasteredMul: 0.4,                 // a short-ladder (non-core) word's mastery points, × points.mastered
  placementPer: 5, placementPass: 4,     // placement test: questions per band, right answers that pass the band
  fsrsRetention: 0.9, fsrsMaxDays: 365,  // long-term review after mastery (ts-fsrs)
  bondLevels: JSON.stringify([10, 30, 60, 100]), // bond points for bond Lv 1, 2, 3, 4
  sellRate: 0.3, sellEnhanceStep: 0.2,   // equipment sells for price × sellRate × (1 + quality index) × (1 + enhance × step)
  trialRounds: 8,                        // questions in one 场景试炼
  exploreHintAfter: 2,                   // explore scenes: wrong taps before the hint shows
  speakPass: 0.5, speakTries: 2,         // read-aloud: share of words that counts as said; tries before it passes anyway
  dodgeMs: 1700, dodgeGreen: 0.72,       // cutscene dodge: the charge time (ms) and where its green window starts (share of it)
};
const cfg = wb.getWorksheet('config');
for (const [key, value] of Object.entries(CONFIG)) {
  let row = null;
  cfg.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === key) row = r; });
  if (!row) row = cfg.addRow([key, value]); else row.getCell(2).value = value;
}

const WEEK = [
  { gold: 50 },
  { items: { potion_s: 2 } },
  { gold: 80, items: { ether: 2 } },
  { items: { forge_stone: 2 } },
  { points: 30, items: { potion_m: 1 } },
  { gold: 150 },
  { gold: 100, items: { forge_stone: 2, magic_seed: 1 } },
];
if (wb.getWorksheet('checkin')) wb.removeWorksheet(wb.getWorksheet('checkin').id);
const ws = wb.addWorksheet('checkin');
ws.addRow(['day', 'gold', 'points', 'items{}']);
WEEK.forEach((r, i) => ws.addRow([i + 1, r.gold ?? '', r.points ?? '', r.items ? JSON.stringify(r.items) : '']));
await wb.xlsx.writeFile(path);
console.log('patched', path);
