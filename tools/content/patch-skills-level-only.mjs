// One-time edit of the design tables for the 2026-12-03 skill pass (GDD §5 职业与技能, user request):
//  - class skills are gated by adventure level only: tier 1/2/3/4 need level 10/20/30/40, no words-learnt gate
//    (study points to learn them stay as they were);
//  - the 通用 skills are only 武器敲击, 火球术, 岩石护盾, 圣光: 治愈之歌 (heal_song) is removed, and 书爷爷 no longer
//    teaches it, and its old skill book item goes too (saves that learnt it or hold the book get the study points
//    back, save migration 7).
// Safe to run twice.
// usage: node tools/content/patch-skills-level-only.mjs
import ExcelJS from 'exceljs';

const SRC = 'assets/content-src';
async function open(path) { const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(path); return wb; }
const head = ws => { const h = []; ws.getRow(1).eachCell((c, i) => { h[i] = String(c.value).trim(); }); return h; };
function rowOf(ws, id) { let found = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === id) found = r; }); return found; }

const TIER_LEVEL = { 1: 10, 2: 20, 3: 30, 4: 40 };
const cpath = `${SRC}/common.xlsx`, cb = await open(cpath);
const skills = cb.getWorksheet('skills'), h = head(skills);
const ci = h.indexOf('cls'), ti = h.indexOf('tier'), li = h.indexOf('unlockLevel'), wi = h.indexOf('words');
if ([ci, ti, li, wi].some(i => i < 0)) throw new Error('skills sheet: missing a column');
let n = 0;
skills.eachRow((r, i) => {
  if (i === 1) return;
  const cls = r.getCell(ci).value, tier = Number(r.getCell(ti).value);
  if ((cls === 'warrior' || cls === 'mage') && TIER_LEVEL[tier]) { r.getCell(li).value = TIER_LEVEL[tier]; r.getCell(wi).value = 0; n++; }
});
const heal = rowOf(skills, 'heal_song');
if (heal) skills.spliceRows(heal.number, 1);
// the old 治愈之歌 skill book (from before 书爷爷 taught skills directly) goes too; saves holding one get its points back
const items = cb.getWorksheet('items'), book = rowOf(items, 'book_heal_song');
if (book) items.spliceRows(book.number, 1);
await cb.xlsx.writeFile(cpath);
console.log('patched', cpath, n, 'class skills', heal ? '- heal_song removed' : '');

const rpath = `${SRC}/regions/xinxin_meadow/region.xlsx`, rb = await open(rpath);
const npcs = rb.getWorksheet('npcs'), si = head(npcs).indexOf('shop[]'), chief = rowOf(npcs, 'chief');
if (!chief) throw new Error('no npc chief');
chief.getCell(si).value = String(chief.getCell(si).value ?? '').split('|').filter(x => x && x !== 'skill:heal_song').join('|') || null;
await rb.xlsx.writeFile(rpath);
console.log('patched', rpath);
