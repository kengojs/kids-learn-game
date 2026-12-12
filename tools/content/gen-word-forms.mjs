// 词形选择题的数据 (GDD §4.2, 2026-12-12): each bank word's forms from ECDICT's `exchange` column, kept by part of speech
// (verbs: past / past participle / -ing / -s; nouns: plural; adjectives: -er / -est), written to
// assets/content-src/knowledge/word-forms.json (committed; build-content.mjs merges it into the words).
// Run after the word bank changes:  node tools/content/gen-word-forms.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const KEEP = { v: ['p', 'd', 'i', '3'], n: ['s'], adj: ['r', 't'] };
const bank = JSON.parse(readFileSync('public/content/knowledge.json', 'utf8'));
const want = new Map(bank.words.map(w => [w.en.toLowerCase(), w.pos]));

/** one CSV record at a time (quoted fields may hold commas and newlines) */
function* records(text) {
  let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
    if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f.replace(/\r$/, '')); yield row; row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); yield row; }
}

const csv = readFileSync('assets/raw-data/ecdict.csv', 'utf8');
let head = null, ex = -1;
const out = {};
for (const r of records(csv)) {
  if (!head) { head = r; ex = head.indexOf('exchange'); continue; }
  const en = (r[0] ?? '').toLowerCase(), pos = want.get(en);
  if (!pos || !KEEP[pos] || out[en]) continue;
  const forms = {};
  for (const part of (r[ex] ?? '').split('/')) {
    const [k, v] = part.split(':');
    if (KEEP[pos].includes(k) && /^[a-z]+$/.test(v ?? '') && v !== en) forms[k] = v;
  }
  if (Object.keys(forms).length) out[en] = forms;
}
writeFileSync('assets/content-src/knowledge/word-forms.json', JSON.stringify(out, null, 0).replace(/},"/g, '},\n"') + '\n');
console.log(`word forms: ${Object.keys(out).length} of ${want.size} words`);
