// 中考 / 高考 words that had no usable Tatoeba example (GDD §4.7, §4.12): meanings and examples are hand-written in
// tools/content/written-words/*.mjs; this script gives each word its band, core flag and learning order by the same
// rules as import-bank.mjs (ECDICT exam tags and frequency), checks every example, and writes
// assets/content-src/knowledge/bank-written.xlsx, which the content build merges in.
// Usage (from the project root):  node tools/content/seed-written-words.mjs [assets/raw-data]
import ExcelJS from 'exceljs';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const RAW = process.argv[2] ?? 'assets/raw-data';
const OUT = 'assets/content-src/knowledge/bank-written.xlsx';
const POS = new Set(['n', 'v', 'adj', 'adv', 'num', 'int', 'prep', 'pron']);
// the same thresholds as import-bank.mjs
const PRIMARY_RANK = 800, CORE_RANK = { m: 2000, h: 3000 };

const written = {};
const dir = 'tools/content/written-words';
for (const f of readdirSync(dir).filter(f => f.endsWith('.mjs')).sort()) Object.assign(written, (await import(pathToFileURL(join(dir, f)).href)).default);

function csvRows(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f.replace(/\r$/, '')); rows.push(row); row = []; f = ''; } else f += c;
  }
  return rows;
}
if (!existsSync(join(RAW, 'ecdict.csv'))) { console.error(`needs ${RAW}/ecdict.csv (see design/ASSETS.md)`); process.exit(1); }
const ec = csvRows(readFileSync(join(RAW, 'ecdict.csv'), 'utf8'));
const H = Object.fromEntries(ec[0].map((h, i) => [h, i]));
const info = new Map();
for (const r of ec.slice(1)) {
  const en = r[H.word]; if (!(en in written) || info.has(en)) continue;
  const tags = (r[H.tag] || '').split(' '), frq = Number(r[H.frq]) || 0;
  let band = tags.includes('zk') ? 'm' : 'h';
  if (band === 'm' && frq > 0 && frq <= PRIMARY_RANK) band = 'p3';
  info.set(en, { band, core: band === 'p3' || (frq > 0 && frq <= CORE_RANK[band]), order: 10000 + (frq || 90000) });
}

/** the word is in the example in a form the game finds (questions.ts findIn: the word, or it plus a short ending) */
const findable = (en, ex) => ex.split(/\s+/).some(c => {
  const l = c.replace(/[.,?!"']+$/, '').replace(/^["']/, '').replace(/'s$/, '').toLowerCase();
  return l === en || (l.startsWith(en.replace(/e$/, '')) && l.length - en.length <= 3);
});
const errors = [];
const rows = Object.entries(written).map(([en, [pos, zh, exEn, exZh]]) => {
  const i = info.get(en);
  if (!i) errors.push(`${en}: not a 中考 / 高考 word in ECDICT`);
  if (!POS.has(pos)) errors.push(`${en}: unknown part of speech ${pos}`);
  if (!findable(en, exEn)) errors.push(`${en}: the example does not use the word ("${exEn}")`);
  if (!/^[A-Z"]/.test(exEn) || !/[.?!]["']?$/.test(exEn)) errors.push(`${en}: the example should be a sentence ("${exEn}")`);
  if (exEn.split(/\s+/).length > 12) errors.push(`${en}: the example is longer than 12 words`);
  if (!/[。？！]」?$/.test(exZh)) errors.push(`${en}: the Chinese example should end with 。？！`);
  return [`w:${en}`, en, zh, '', pos, 'ecdict|written', i?.band ?? 'h', i?.core ? 1 : 0, i?.order ?? 99999, exEn, exZh];
});
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }

const wb = new ExcelJS.Workbook();
const ws = wb.addWorksheet('words');
ws.addRow(['id', 'en', 'zh', 'emoji', 'pos', 'tags[]', 'band', 'core', 'order', 'exEn', 'exZh']);
rows.forEach(r => ws.addRow(r));
ws.getRow(1).font = { bold: true }; ws.views = [{ state: 'frozen', ySplit: 1 }];
await wb.xlsx.writeFile(OUT);
const per = ['p3', 'm', 'h'].map(b => `${b} ${rows.filter(r => r[6] === b).length}(${rows.filter(r => r[6] === b && r[7]).length})`).join('  ');
console.log(`wrote ${OUT}: ${rows.length} hand-written words [${per}]`);
