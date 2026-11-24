// One-time edit of the design tables for the 2026-11-19 pass (GDD §7.4 合成, §7.5 分解, §8 宠物加点, §10.1 首领):
//  - config: salvageLevelStep / synthLevelStep (shards grow with level), bossDropQuality (bosses drop better colours),
//    petPointMul (a pet point follows the pet's own starting stats);
//  - every storybook boss gets boss moves: 横扫 (sweep, hits everyone), 吸血攻击 (drain), and calls helpers in both
//    phases (the battle code also calls one the moment phase 2 starts).
// Safe to run twice: config keys are upserted and a boss's moves are rewritten from the lists below.
// usage: node tools/content/patch-boss-forge-pets.mjs
import ExcelJS from 'exceljs';

const SRC = 'assets/content-src';
async function open(path) { const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(path); return wb; }
const head = ws => { const h = []; ws.getRow(1).eachCell((c, i) => { h[i] = String(c.value).trim(); }); return h; };
function rowOf(ws, id) { let found = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === id) found = r; }); return found; }
function setKey(ws, key, value) {
  let r = rowOf(ws, key);
  if (!r) r = ws.addRow([key]);
  r.getCell(2).value = typeof value === 'object' ? JSON.stringify(value) : value;
}

const cpath = `${SRC}/common.xlsx`, cb = await open(cpath), config = cb.getWorksheet('config');
setKey(config, 'salvageLevelStep', 4);
setKey(config, 'synthLevelStep', 4);
setKey(config, 'bossDropQuality', { white: 20, green: 40, blue: 30, purple: 10 });
setKey(config, 'petPointMul', [0.5, 1.6]);
await cb.xlsx.writeFile(cpath);
console.log('patched', cpath);

// phase 1: attack / charge / defend + a sweep and a helper; phase 2: harder hits, sweep, drain, howl, more helpers
const moves = (o) => [
  { kind: 'attack', power: 1, weight: 3 },
  { kind: 'charge', power: o.charge, weight: 2 },
  { kind: 'defend', power: 0, weight: 1, value: o.defend },
  { kind: 'sweep', power: o.sweep, weight: 1 },
  { kind: 'summon', power: 0, weight: 1, summon: o.helper },
  { kind: 'attack', power: 1.1, weight: 2, phase: 2 },
  { kind: 'sweep', power: o.sweep + 0.15, weight: 2, phase: 2 },
  { kind: 'drain', power: o.drain, weight: 2, phase: 2, value: 0.5 },
  { kind: 'howl', power: o.howl, weight: 2, phase: 2 },
  { kind: 'summon', power: 0, weight: 2, phase: 2, summon: o.helper },
];
const BOSSES = {
  xinxin_meadow: { faded_wolf: moves({ charge: 2.6, defend: 1.6, sweep: 0.55, drain: 1.1, howl: 3, helper: 'little_wolf' }) },
  three_pigs: { huff_wolf: moves({ charge: 2.2, defend: 1.2, sweep: 0.7, drain: 1.2, howl: 2.6, helper: 'huff_pup' }) },
  jack_beanstalk: { sky_giant: moves({ charge: 2.2, defend: 1.2, sweep: 0.75, drain: 1.2, howl: 2.6, helper: 'giant_hound' }) },
};
for (const [region, list] of Object.entries(BOSSES)) {
  const path = `${SRC}/regions/${region}/region.xlsx`, wb = await open(path), ws = wb.getWorksheet('monsters');
  const ii = head(ws).indexOf('intents{}');
  for (const [id, intents] of Object.entries(list)) {
    const r = rowOf(ws, id);
    if (!r) throw new Error(`${region}: no monster ${id}`);
    r.getCell(ii).value = JSON.stringify(intents);
  }
  await wb.xlsx.writeFile(path);
  console.log('patched', path);
}
