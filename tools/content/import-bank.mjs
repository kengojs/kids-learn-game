// Bulk word bank import (GDD §4.7): ECDICT (MIT) words + Tatoeba (CC BY 2.0 FR) English–Chinese example sentences
//   → assets/content-src/knowledge/bank-ecdict.xlsx (words / sentences / gloss sheets, read by build-content.mjs).
// Usage (from the project root):  node tools/content/import-bank.mjs assets/raw-data
//   data-raw holds ecdict.csv, eng_sentences.tsv, cmn_sentences.tsv, eng-cmn_links.tsv (unpacked).
// The raw files are only read as data; nothing from them is shipped except the rows written here.
// Words already in assets/content-src/knowledge.xlsx (hand-made) are never touched or duplicated.
import ExcelJS from 'exceljs';
import { readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { BANK_ZH_FIX, BANK_EX_FIX } from './bank-zh-fixes.mjs';

const RAW = process.argv[2] ?? 'assets/raw-data';
const OUT = 'assets/content-src/knowledge/bank-ecdict.xlsx';

/* ---------- rules ---------- */
// exam tag → band (the easiest exam that lists the word wins)
const TAG_BAND = [['zk', 'm'], ['gk', 'h'], ['cet4', 'c4'], ['cet6', 'c6'], ['ielts', 'ielts']];
const BANDS = ['p1', 'p2', 'p3', 'm', 'h', 'c4', 'c6', 'ielts'];
// core = in the band's exam list AND within this word-frequency rank (ECDICT frq, contemporary corpus)
const CORE_RANK = { p3: 1e9, m: 2000, h: 3000, c4: 4000, c6: 5000, ielts: 6000 };
// very common 中考 words are primary-school words in practice: they go to 小学高年级 (all core there)
const PRIMARY_RANK = 800;
const SENTENCES_PER_BAND = { p3: 40, m: 60, h: 60, c4: 40, c6: 40, ielts: 40 };
// function words the hand-made gloss sheet already explains; never turned into word cards
const FUNC = new Set(`i me my mine you your yours he she it its we our ours they their theirs his her hers us him them am is are was were be been being
do does did done have has had a an the this that these those such some any many much more most every each all both either neither none
what how where who whom whose when why which can could will would shall should must may might not no to in on at of for with by about
from into onto near after before without between under over and or but so if than as there here very too also just then let's let
yes oh ok okay mr mrs ms sir madam`.split(/\s+/));
// plain meanings for the function words above that the hand-made gloss sheet does not have
const FUNC_ZH = { would: '会；将', might: '可能', just: '刚刚；只是', none: '没有一个', both: '两个都', most: '最', mine: '我的', than: '比', any: '任何',
  their: '他们的', them: '他们', were: '是（过去式）', being: '正在是', done: '做完', yours: '你的', ours: '我们的', theirs: '他们的', hers: '她的',
  either: '任一', neither: '都不', whom: '谁', whose: '谁的', shall: '将', over: '在…上方', onto: '到…上', before: '在…之前', as: '作为；像',
  also: '也', yes: '是的', oh: '哦', ok: '好的', okay: '好的', mr: '先生', mrs: '太太', ms: '女士', sir: '先生', madam: '女士' };
// kept out of a children's game: as word cards…
const BAD_WORD = /^(sex|sexy|sexual|sexually|sexuality|rape|rapist|porn|pornography|pornographic|prostitute|prostitution|whore|slut|fuck|fucking|shit|bitch|bastard|damn|crap|ass|arse|cocaine|heroin|marijuana|cannabis|opium|suicide|nude|naked|nudity|condom|erotic|orgasm|penis|vagina|masturbate|brothel|gamble|gambling|gambler|casino|bloody|hell|nigger|fag|faggot|lesbian|gay|homosexual|bisexual)$/;
const BAD_ZH = /\[俚\]|粗话|粗俗|淫|色情|性交|性欲|妓|毒品|脏话|下流|猥亵|卑鄙的人/;
// …and in example sentences (whole tokens, any form)
const BAD_TOK = new Set(`kill kills killed killing killer killers murder murders murdered murderer suicide rape raped sex sexy sexual gun guns shoot shoots shot shooting
bomb bombs bombed bullet bullets blood bloody dead die dies died dying death deaths corpse corpses drunk drunken beer beers wine wines whiskey whisky vodka alcohol alcoholic
cigarette cigarettes smoke smokes smoked smoking tobacco cocaine heroin drug drugs weed naked nude hell damn shit fuck fucking fucked bitch bastard ass stupid idiot idiots
hate hates hated prison jail poison poisoned knife knives stab stabbed weapon weapons war wars terrorist terrorists terror slave slaves divorce divorced pregnant
girlfriend boyfriend kiss kissed kisses kissing sexy hang hanged hanging gamble gambling casino bet lover lovers affair wife's husband's ugly fat fatter dumb
god jesus christ church bible pray prayed allah religion religious muslim christian jewish buddhist politics election vote voted president army soldier soldiers
cop cops police steal stole stolen thief thieves rob robbed robbery crime criminal criminals arrested arrest blood bleed bleeding hurt hurts injured injury cancer funeral`.split(/\s+/));
const BAD_ZH_SENT = /自杀|强奸|毒品|吸毒|裸|尸|妓|杀|死|枪|血|酒|烟|赌|色情|离婚|怀孕|上帝|教堂|政府|总统|选举|警察|监狱|偷|抢/;
// Tatoeba Chinese mixes simplified and traditional; keep only lines with no common traditional-only characters
const TRAD = new Set([...'們這個會說來時對為裡麼國學點還過嗎東車電話開長見頭買賣應讓從後樣請問聽給覺得錢沒無與實現發經歡難幾歲氣愛書寫讀邊間員關進動場機業傳體號門飯館鐘塊們歷舊當變邊條聲聽視讓親顏題種從檢該說認識語誰課調論謝譯護讀貓買費質跟較輕輛農運過還選這遠適邊郵醫錯鏡長門開間閱陽隊際隻雖雙離難電頭題風飛館馬驚體髮鬧鳥麵點黨齒龍與丟並亂乾亞們佔來侖係們倆倫偉側傘備傷傳僅億兒兩冊冰凍劃劇劍務動勝勞勢勵區協單賣衛卻厭參叢吳員問啟喚喬嚇嚴團園圍圖圓圖場塊塵壓壞壯壺壽夢夥夾奪奮奧婦媽嬰學寧寶實寫審對導將專尋層屬岡島峽巖幣帥師帳帶幫幹廣廚廟廠廢彈彎強彥後徑從徵悅惡慣態慮慶憂憶應懷戀戰戲戶拋挾捨掃掛採揚換損搖搶摺撐撥擁擇擊擋擔據擠擬擴擺擾攜敗敘敵數斂斷於時晝暈暫曆曉曠書會朧東條來楊極榮構槍樂樓標樞樣樹橋機橫檢櫃權欄歐歡歲歷歸殘殺殼氣氫決沒沖況洩淚淨淺清減測湯滅滿漁漢潔潛潤澤濃濕濟濤濫灑灣災為烏無煉煙煩燈燒營爐爭爺爾牆牽犧狀猶獄獨獲獵獸獻玻現瑪環產畝畢畫異當疊瘋療癒發皚盡監盤眾睜瞞矯礎確碼礙禍禮禱禪種稱稅穌積穩窩窮竄竊競筆築範篩簡簽籃籌籠籤粵糧糾紀約紅紋純紙級紛素紡索緊累細紳終組結絕絡給統絲經綁綠維綱網綵緒線締編緩緬練縣縫縮總績繁織繞繡繩繪繳繼續纖缺罰罷羅義習聯聲聽職肅脅脈腦腳膚膠臉臘臨興舉舊艙艦艱藝節範藍藏蘇蘭處虛號蟲蠟蠶補裝製複褲襲見規視覽覺覽觀觸訂計訊討訓記訪設許訴診詞詢試詩話該詳誇誌認誕語誠誤說誰課調談請論諸謀謂謎講謝證識譜議護讀變讓豐豬貝負財貢貧貨販貫責貴買貸費貼貿賀資賓賜賞賠賢賣賤賦質賬賭賴購賽贈贊贏趕趨跡踐蹤躍車軌軍軒軟軸較載輔輕輝輩輪輸轉轟辦辭農這連週進遊運過達違遙遞遠適遲遷選遺遼邁還邊鄉鄰醜醫釋針釣鈔鈴鉛銀銅銘鋒鋪鋼錄錢錯鍋鍵鍾鎖鎮鏡鐘鐵鑰長門閃閉開閒間閣閱闆闊闖關陣陳陸陽隊隨險隱隸雖雙雜雞離難雲電霧靈靜面韓頁頂項順須預頓頭頸頻顆題額顏願類顧顯風颱飄飛飯飲飼飽飾餅養餐館餓餘饅饑首馬馭馳駐駕驅驗驚骯體髒鬆鬥鬧魚魯鮮鯨鳥鳴鴨鴿鵝鷹鹽麥麵黃點黨齊齒齡龍龜'].filter(c => !'几干后面清素索累缺首冰'.includes(c)));

/* ---------- small helpers ---------- */
function csvRows(text) { // RFC-4180 style: quoted fields may hold commas and doubled quotes
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f.replace(/\r$/, '')); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}
const tsv = name => readFileSync(join(RAW, name), 'utf8').split('\n').filter(Boolean).map(l => l.split('\t'));
// the same simple endings build-content.mjs uses to link a sentence token to a word
function forms(t) {
  const c = [t];
  if (t.endsWith("'s")) c.push(t.slice(0, -2));
  if (t.endsWith('ies') || t.endsWith('ied')) c.push(t.slice(0, -3) + 'y');
  if (t.endsWith('es')) c.push(t.slice(0, -2));
  if (t.endsWith('s')) c.push(t.slice(0, -1));
  if (t.endsWith('ed')) { c.push(t.slice(0, -2), t.slice(0, -1)); if (/(.)\1ed$/.test(t)) c.push(t.slice(0, -3)); }
  if (t.endsWith('ing')) { c.push(t.slice(0, -3), t.slice(0, -3) + 'e'); if (/(.)\1ing$/.test(t)) c.push(t.slice(0, -4)); }
  return c;
}
const bare = tok => tok.toLowerCase().replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, '');
const POS_MAP = { n: 'n', v: 'v', vt: 'v', vi: 'v', a: 'adj', adj: 'adj', ad: 'adv', adv: 'adv', prep: 'prep', pron: 'pron', num: 'num', int: 'int', interj: 'int', conj: 'func', art: 'func', aux: 'func' };
/** "vt. 放弃, 抛弃\nn. 放任" → { pos, zh } using the first ordinary sense line */
function sense(translation, posCol, senses = 2) {
  const lines = translation.split('\\n').map(l => l.trim()).filter(l => l && !l.startsWith('['));
  // ECDICT's pos column: "n:46/v:54" (share of uses) — the biggest share decides the part of speech
  let main = '';
  if (posCol) main = posCol.split('/').map(p => p.split(':')).sort((a, b) => Number(b[1]) - Number(a[1]))[0][0];
  const parsed = lines.map(l => { const m = l.match(/^([a-z]+)\.\s*(.*)$/); return m ? { p: POS_MAP[m[1]], zh: m[2] } : { p: '', zh: l }; });
  const pick = parsed.find(x => x.p && x.p === POS_MAP[main]) ?? parsed.find(x => x.p) ?? parsed[0];
  if (!pick) return null;
  const parts = pick.zh.replace(/\[[^\]]*\]|\([^)]*\)|（[^）]*）|<[^>]*>/g, '').split(/[,，;；]/).map(s => s.trim())
    .filter(s => s && /[一-鿿]/.test(s) && s.length <= 8);
  if (!parts.length) return null;
  return { pos: pick.p || 'n', zh: [...new Set(parts)].slice(0, senses).join('；') };
}

/* ---------- 1. the hand-made bank (never duplicated) ---------- */
const hand = new ExcelJS.Workbook(); await hand.xlsx.readFile('assets/content-src/knowledge.xlsx');
const handWords = new Map(); // en → band
hand.getWorksheet('words').eachRow((r, i) => { if (i > 1) handWords.set(String(r.values[2]).toLowerCase(), String(r.values[7] || 'p1')); });
const handGloss = new Set(); hand.getWorksheet('gloss').eachRow((r, i) => { if (i > 1) handGloss.add(String(r.values[1]).toLowerCase()); });

/* ---------- 2. ECDICT → candidate words ---------- */
console.log('reading ECDICT…');
const ec = csvRows(readFileSync(join(RAW, 'ecdict.csv'), 'utf8'));
const H = Object.fromEntries(ec[0].map((h, i) => [h, i]));
const words = new Map();   // en → { en, zh, pos, band, core, frq }
const lemmaOf = new Map(); // inflected form → lemma (from ECDICT's exchange column), for every tagged word
const zhOf = new Map();    // any tagged lemma → short zh (sentence glosses)
let dropped = { bad: 0, nozh: 0 };
for (const r of ec.slice(1)) {
  const en = r[H.word]; if (!en || !/^[a-z]+$/.test(en)) continue;
  const tags = (r[H.tag] || '').split(' ');
  const t = TAG_BAND.find(([tag]) => tags.includes(tag)); if (!t) continue;
  const s = sense(r[H.translation] || '', r[H.pos]);
  if (s) zhOf.set(en, s.zh);
  for (const x of (r[H.exchange] || '').split('/')) { const [k, v] = x.split(':'); if (v && k !== '0' && k !== '1' && /^[a-z]+$/.test(v) && !lemmaOf.has(v)) lemmaOf.set(v, en); }
  if (handWords.has(en) || FUNC.has(en) || en.length < 2) continue;
  const base = (r[H.exchange] || '').split('/').find(x => x.startsWith('0:'))?.slice(2);
  if (base && base !== en) continue; // an inflected form: the lemma is the word card
  if (BAD_WORD.test(en) || BAD_ZH.test(r[H.translation] || '')) { dropped.bad++; continue; }
  if (!s) { dropped.nozh++; continue; }
  const frq = Number(r[H.frq]) || 0;
  let band = t[1];
  if (band === 'm' && frq > 0 && frq <= PRIMARY_RANK) band = 'p3';
  if (band === 'p3') s.zh = sense(r[H.translation] || '', r[H.pos], 1).zh; // one plain meaning for primary pupils
  const core = band === 'p3' || (frq > 0 && frq <= CORE_RANK[band]);
  words.set(en, { en, zh: s.zh, pos: s.pos, band, core, frq });
}
for (const en of [...words.keys()]) { const l = lemmaOf.get(en); if (l && l !== en && (words.has(l) || handWords.has(l))) words.delete(en); }
// a word a hand-made sentence uses moves down to that sentence's band (so "go" in a 小学中年级 sentence is a 小学中年级 word),
// otherwise the sentence would wait for a harder band
hand.getWorksheet('sentences').eachRow((r, i) => {
  if (i === 1) return;
  const sb = String(r.values[6] || 'p1');
  for (const tok of String(r.values[2]).split(/\s+/).map(bare)) {
    const w = [tok, ...forms(tok), lemmaOf.get(tok)].map(f => f && words.get(f)).find(Boolean);
    if (w && BANDS.indexOf(sb) < BANDS.indexOf(w.band)) { w.band = sb; if (sb.startsWith('p')) w.core = true; }
  }
});
console.log(`ECDICT: ${words.size} candidate words (dropped ${dropped.bad} unsuitable, ${dropped.nozh} without a short Chinese meaning)`);

/* band of any token: hand words, imported words, function words (= easiest) or unknown (-1) */
const lemma = tok => { for (const f of [tok, ...forms(tok)]) { if (words.has(f) || handWords.has(f) || FUNC.has(f) || handGloss.has(f)) return f; } return lemmaOf.get(tok) ?? null; };
const bandOf = tok => {
  const l = lemma(tok); if (!l) return -1;
  if (FUNC.has(l) || handGloss.has(l)) return 0;
  if (handWords.has(l)) return BANDS.indexOf(handWords.get(l));
  if (words.has(l)) return BANDS.indexOf(words.get(l).band);
  return -1;
};

/* ---------- 3. Tatoeba → clean English/Chinese pairs ---------- */
console.log('reading Tatoeba…');
const cmn = new Map(tsv('cmn_sentences.tsv').map(([id, , text]) => [id, text?.trim()]));
const zhFor = new Map(); // eng id → shortest simplified Chinese translation
for (const [e, c] of tsv('eng-cmn_links.tsv')) {
  const z = cmn.get(c?.trim()); if (!z || [...z].some(ch => TRAD.has(ch)) || BAD_ZH_SENT.test(z)) continue;
  const had = zhFor.get(e); if (!had || z.length < had.length) zhFor.set(e, z);
}
const pairs = [];
for (const line of readFileSync(join(RAW, 'eng_sentences.tsv'), 'utf8').split('\n')) {
  const tab = line.indexOf('\t'); const id = line.slice(0, tab); if (!zhFor.has(id)) continue;
  const en = line.slice(line.lastIndexOf('\t') + 1).trim();
  if (!/^[A-Z][A-Za-z ,'.?!]*[.?!]$/.test(en) || /\s[,.?!]|''|\s'|'\s|\.\.|[?!]{2}/.test(en)) continue;
  const chunks = en.split(/\s+/); if (chunks.length < 4 || chunks.length > 12) continue;
  const toks = chunks.map(bare);
  // no names or other capitals in the middle (only the first word and "I") — names have no gloss and confuse kids
  if (chunks.slice(1).some(c => /^[A-Z]/.test(c) && c !== 'I' && !c.startsWith("I'"))) continue;
  if (toks.some(t => BAD_TOK.has(t) || BAD_TOK.has(lemma(t) ?? ''))) continue;
  if (toks[0] !== 'i' && !toks[0].startsWith("i'") && !lemma(toks[0])) continue; // a name at the start (Tom, Kyoto)
  if (toks[0] !== 'i' && !toks[0].startsWith("i'") && !lemma(toks[0])) continue; // a name at the start (Tom, Kyoto)
  pairs.push({ id, en, zh: zhFor.get(id), chunks, toks, bands: toks.map(bandOf) });
}
console.log(`Tatoeba: ${pairs.length} clean simplified-Chinese pairs`);
const byLemma = new Map();
pairs.forEach((p, i) => p.toks.forEach(t => { for (const f of forms(t)) if (words.has(f)) { (byLemma.get(f) ?? byLemma.set(f, []).get(f)).push(i); } }));

/* ---------- 4. one example per word: easiest, shortest sentence that uses it in a form the game can find ---------- */
const used = new Map();
const rows = [];
let noEx = 0;
for (const w of [...words.values()].sort((a, b) => (a.frq || 1e9) - (b.frq || 1e9))) {
  const b = BANDS.indexOf(w.band);
  let best = null, bestCost = Infinity;
  for (const i of new Set(byLemma.get(w.en) ?? [])) {
    const p = pairs[i];
    const cost = p.bands.reduce((s, x, k) => s + (forms(p.toks[k]).includes(w.en) ? 0 : x < 0 ? 4 : Math.max(0, x - b) * 3), 0)
      + Math.abs(p.chunks.length - 7) * 0.4 + (used.get(i) ?? 0) * 6
      + ([...w.zh.replace(/[；的地得了]/g, '')].some(ch => p.zh.includes(ch)) ? 0 : 6);
    if (cost < bestCost) { bestCost = cost; best = i; }
  }
  if (best === null || bestCost > 14) { noEx++; continue; }
  used.set(best, (used.get(best) ?? 0) + 1);
  rows.push({ ...w, exEn: pairs[best].en, exZh: pairs[best].zh });
}
console.log(`words with a good example: ${rows.length} (left out ${noEx} without one)`);
// hand-checked meanings for primary-school words (ECDICT's first sense is often a noun or rare one: give → 弹性)
for (const r of rows) {
  const f = BANK_ZH_FIX[r.en]; if (f) { r.zh = f[0]; r.pos = f[1]; }
  const e = BANK_EX_FIX[r.en]; if (e) { r.exEn = e[0]; r.exZh = e[1]; }
}
const kept = new Map(rows.map(r => [r.en, r]));

/* ---------- 5. sentence items per band: every word known at or below the band, one core word of the band to blank ---------- */
const sentences = [];
const bandOfKept = tok => { const l = lemma(tok); if (!l) return -1; if (FUNC.has(l) || handGloss.has(l)) return 0; if (handWords.has(l)) return BANDS.indexOf(handWords.get(l)); return kept.has(l) ? BANDS.indexOf(kept.get(l).band) : -1; };
const takenS = new Set([...used.keys()].filter(i => used.get(i) > 0));
for (const [band, n] of Object.entries(SENTENCES_PER_BAND)) {
  const b = BANDS.indexOf(band);
  const cands = [];
  pairs.forEach((p, i) => {
    if (takenS.has(i) || p.chunks.length < 5 || p.chunks.length > 10) return;
    const bs = p.toks.map(bandOfKept);
    if (bs.some(x => x < 0 || x > b)) return;
    const k = p.toks.findIndex((t, j) => bs[j] === b && kept.get(lemma(t))?.core);
    if (k < 0) return;
    cands.push({ i, k, score: p.chunks.length + bs.filter(x => x === b).length * 0.5 });
  });
  cands.sort((x, y) => x.score - y.score);
  const seenWord = new Map();
  for (const c of cands) {
    if (sentences.filter(s => s.band === band).length >= n) break;
    const w = lemma(pairs[c.i].toks[c.k]); if ((seenWord.get(w) ?? 0) >= 1) continue; // spread over many words
    seenWord.set(w, 1); takenS.add(c.i);
    sentences.push({ id: `s:t${pairs[c.i].id}`, en: pairs[c.i].en, zh: pairs[c.i].zh, blank: c.k, band, order: 10000 + sentences.length });
  }
}
console.log(`sentence items: ${sentences.length}`);

/* ---------- 6. glosses for sentence tokens the word cards don't cover ---------- */
const gloss = new Map();
for (const s of sentences) for (const t of s.en.split(/\s+/).map(bare)) {
  if (!t || handGloss.has(t) || handWords.has(t) || kept.has(t)) continue;
  const l = lemma(t);
  if (l && (handGloss.has(l) || handWords.has(l) || kept.has(l))) continue;
  const z = FUNC_ZH[t] ?? FUNC_ZH[l] ?? ((l && zhOf.get(l)) || zhOf.get(t)); if (z && !gloss.has(t)) gloss.set(t, z);
}

/* ---------- 6b. irregular forms in sentence items (brought → bring, feet → foot): the build links them to the word ---------- */
const irregular = new Map();
const known = l => handWords.has(l) || kept.has(l) || handGloss.has(l);
const handSentences = []; hand.getWorksheet('sentences').eachRow((r, i) => { if (i > 1) handSentences.push({ en: String(r.values[2]) }); });
for (const s of [...sentences, ...handSentences]) for (const t of s.en.split(/\s+/).map(bare)) {
  if (!t || forms(t).some(known)) continue;
  const l = lemmaOf.get(t); if (l && known(l)) { irregular.set(t, l); gloss.delete(t); }
}

/* ---------- 7. write ---------- */
mkdirSync('assets/content-src/knowledge', { recursive: true });
const wb = new ExcelJS.Workbook();
const add = (name, head, data) => { const ws = wb.addWorksheet(name); ws.addRow(head); data.forEach(r => ws.addRow(r)); ws.getRow(1).font = { bold: true }; ws.views = [{ state: 'frozen', ySplit: 1 }]; };
add('words', ['id', 'en', 'zh', 'emoji', 'pos', 'tags[]', 'band', 'core', 'order', 'exEn', 'exZh'],
  rows.map(r => [`w:${r.en}`, r.en, r.zh, '', r.pos, 'ecdict', r.band, r.core ? 1 : 0, 10000 + (r.frq || 90000), r.exEn, r.exZh]));
add('sentences', ['id', 'en', 'zh', 'blank', 'requires[]', 'band', 'order'], sentences.map(s => [s.id, s.en, s.zh, s.blank, '', s.band, s.order]));
add('gloss', ['en', 'zh'], [...gloss]);
add('forms', ['form', 'lemma'], [...irregular]);
add('about', ['source', 'licence', 'note'], [
  ['ECDICT (github.com/skywind3000/ECDICT)', 'MIT', 'words, Chinese meanings, exam tags, frequency ranks'],
  ['Tatoeba (tatoeba.org)', 'CC BY 2.0 FR', 'example sentences and their Chinese translations; sentence ids are the Tatoeba ids (s:t<id>)'],
]);
await wb.xlsx.writeFile(OUT);
const per = BANDS.map(b => `${b} ${rows.filter(r => r.band === b).length}(${rows.filter(r => r.band === b && r.core).length})`).join('  ');
console.log(`wrote ${OUT}: ${rows.length} words [${per}], ${sentences.length} sentences, ${gloss.size} glosses, ${irregular.size} irregular forms`);
