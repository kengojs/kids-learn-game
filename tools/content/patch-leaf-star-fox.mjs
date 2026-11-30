// One-time edit of the design tables (2026-11-28): the first pet drawn with PixelLab, 星芽狐 (leaf_star_fox),
// with real idle / walk / attack / cast / hit frames (tools/art-gen/export_pixellab_anim.py, src/ui/chars-anim.ts).
// A starter-tier earth pet (stats like 芽芽兔). It is not in any egg, shop or story yet: for now it only comes into a
// save by hand, for checking the art (GDD §6.2, design/ASSETS.md "PixelLab 试用"). Safe to run twice (upsert by id).
// usage: node tools/content/patch-leaf-star-fox.mjs
import ExcelJS from 'exceljs';

const SRC = 'assets/content-src';
const head = ws => { const h = []; ws.getRow(1).eachCell((c, i) => { h[i] = String(c.value).trim(); }); return h; };
function rowOf(ws, id) { let found = null; ws.eachRow((r, n) => { if (n > 1 && r.getCell(1).value === id) found = r; }); return found; }
/** upsert a row by id (first column); obj keys are header names */
function put(ws, obj) {
  const h = head(ws);
  const r = rowOf(ws, obj.id) ?? ws.addRow([]);
  for (const [k, v] of Object.entries(obj)) {
    const i = h.indexOf(k);
    if (i < 0) throw new Error(`${ws.name} sheet has no column ${k}`);
    r.getCell(i).value = v && typeof v === 'object' ? JSON.stringify(v) : v;
  }
}

const cpath = `${SRC}/common.xlsx`, cb = new ExcelJS.Workbook();
await cb.xlsx.readFile(cpath);
put(cb.getWorksheet('pets'), {
  id: 'leaf_star_fox', name: '星芽狐', emoji: '🦊', element: 'earth',
  'stats{}': { hp: 85, atk: 10, def: 5, spd: 11 }, 'growth{}': { hp: 21, atk: 2.8, def: 1.7, spd: 0.7 },
  'passive{}': { counter_rate: 0.15, crit_rate: 0.05 }, skill: 'seed_shot', 'require{}': '',
  desc: '头顶一株小叶芽，尾巴尖上亮着一颗金星', art: '',
});
// every pet line has 3 forms (GDD §6.3); scaled like 芽芽兔 → 花冠兔 → 森语兔. The two later forms borrow the
// first form's picture (`art`) until they are drawn.
put(cb.getWorksheet('pets'), {
  id: 'leaf_star_fox_2', name: '星叶狐', emoji: '🦊', element: 'earth',
  'stats{}': { hp: 142, atk: 15.5, def: 9, spd: 14 }, 'growth{}': { hp: 27, atk: 3.8, def: 2.3, spd: 0.8 },
  'passive{}': { counter_rate: 0.2, crit_rate: 0.07 }, skill: 'p_earth2', 'require{}': '',
  desc: '星芽狐长大了：叶芽长成两片叶子，尾巴上的金星更亮了', art: 'leaf_star_fox',
});
put(cb.getWorksheet('pets'), {
  id: 'leaf_star_fox_3', name: '星冠狐', emoji: '🦊', element: 'earth',
  'stats{}': { hp: 220, atk: 23, def: 13, spd: 24 }, 'growth{}': { hp: 35, atk: 4.6, def: 3, spd: 1 },
  'passive{}': { counter_rate: 0.25, crit_rate: 0.12 }, skill: 'p_earth3', 'require{}': '',
  desc: '星叶狐走上星光之路：头顶长出一圈叶冠，金星能照亮夜里的森林', art: 'leaf_star_fox',
});
const evos = cb.getWorksheet('pet_evolutions');
put(evos, { id: 'leaf_star_fox>leaf_star_fox_2', from: 'leaf_star_fox', to: 'leaf_star_fox_2', level: 10, rebirth: 0,
  'items{}': { evo_stone: 1 }, gold: 600, points: 80, line: '', desc: '' });
put(evos, { id: 'leaf_star_fox_2>leaf_star_fox_3', from: 'leaf_star_fox_2', to: 'leaf_star_fox_3', level: 30, rebirth: 0,
  'items{}': { evo_stone: 3 }, gold: 4000, points: 300, line: '星光之路', desc: '' });
await cb.xlsx.writeFile(cpath);
console.log('patched', cpath);
