/* Builds one question for a knowledge item at a ladder stage (GDD §4.2). Questions are plain data, so the
   battle screen just draws them: `choice` = tap one option, `arrange` = tap tiles into order. */
import { G } from '../data/content';
import type { Gloss, GrammarDef, Kind, KnowledgeDef, SentenceDef, WordDef } from '../data/types';
import type { Rng } from '../rng';
import type { Source } from './engine';

export interface Question {
  itemId: string; kind: Kind; stage: number; source: Source; type: string;
  mode: 'choice' | 'arrange';
  title: string;
  prompt: { en?: string; zh?: string; emoji?: string; explain?: string; speak?: string; listen?: boolean;
    /** the sentence taken apart: each chunk with its meaning (shown as little cards) */
    gloss?: Gloss[];
    /** a word to underline in the English line */
    focus?: string };
  options?: string[]; optionsAreEmoji?: boolean;
  /** picture options: each picture's Chinese meaning, shown under it (a picture alone can be unclear) */
  optionsZh?: string[];
  tiles?: string[]; joiner?: '' | ' ';
  /** how many tiles the answer uses (the rest are decoys) */
  need?: number;
  answer: string;
  /** what to show (and say) after a wrong answer */
  reveal: string; say?: string;
  /** why the answer is so, shown after a wrong answer (grammar) */
  why?: string;
  /** a wrong option → why it is wrong (pick the right sentence) */
  whyOf?: Record<string, string>;
  /** the 📖 讲解 card behind the question */
  lesson?: { title: string; lines: string[] };
  /** 详解 (2026-12-12, grammar and tense questions): shown after every answer, right or wrong — the right sentence,
      why, what is wrong with the other options, then the rule. Lines starting ✔ / ✘ / 口诀 are styled in the card. */
  detail?: { title: string; lines: string[] };
}

const PUNCT = /[.,?!]+$/;
const core = (s: string) => s.replace(PUNCT, '');
function shuffled<T>(a: T[], rng: Rng, notEqual = true): T[] {
  for (let i = 0; i < 6; i++) {
    const b = rng.shuffle(a);
    if (!notEqual || a.length < 2 || b.join('\u0001') !== a.join('\u0001')) return b;
  }
  return rng.shuffle(a);
}
function distinct(answer: string, pool: string[], n: number, rng: Rng) {
  const seen = new Set([answer.toLowerCase()]), out: string[] = [];
  for (const p of rng.shuffle(pool)) { if (out.length >= n) break; if (!seen.has(p.toLowerCase())) { seen.add(p.toLowerCase()); out.push(p); } }
  return out;
}
/** a picture of a person (👨 👩 👧 👦 👶 👴 👵 🧑 …, also with skin tones or ZWJ parts): drawn as pixel art these are
 *  all the same round face, so two of them in one picture question cannot be told apart (2026-12-15 playtest: 姐姐 /
 *  爸爸 / 妈妈 looked the same). Example: isPersonPic('👩') → true, isPersonPic('🐱') → false */
export function isPersonPic(e: string) {
  const c = e.codePointAt(0) ?? 0;
  return (c >= 0x1f466 && c <= 0x1f478) || (c >= 0x1f481 && c <= 0x1f487) || (c >= 0x1f645 && c <= 0x1f64f) || c === 0x1f926
    || (c >= 0x1f930 && c <= 0x1f939) || (c >= 0x1f9d1 && c <= 0x1f9dd) || c === 0x1f47c || c === 0x1f482;
}
/** the picture decoys for a listen-and-pick-the-picture question: at most one person picture among the options (none
 *  when the answer is a person), the word's own topic first */
function pictureDecoys(w: WordDef, rng: Rng) {
  const person = isPersonPic(w.emoji ?? '');
  const ok = (o: WordDef) => !!o.emoji && o.emoji !== w.emoji && !isPersonPic(o.emoji);
  let pool = otherWords(w, true).filter(ok);
  if (pool.length < 2) pool = G().knowledge.words.filter(x => x.id !== w.id && x.pos !== 'func' && ok(x) && x.band === w.band);
  if (pool.length < 2) pool = G().knowledge.words.filter(x => x.id !== w.id && ok(x));
  const out = distinct(w.emoji ?? '', pool.map(o => o.emoji), 2, rng);
  // a person may still be a decoy for a non-person answer, but only one
  if (!person) { const p = otherWords(w, true).filter(o => o.emoji && isPersonPic(o.emoji)); if (p.length && rng.chance(0.5)) out[1] = rng.pick(p).emoji; }
  return { emojis: out, words: [...pool, ...otherWords(w, true)] };
}
/** decoys: the same topic first, then the same part of speech near the same band */
function otherWords(w: WordDef, needEmoji = false) {
  const all = G().knowledge.words.filter(x => x.id !== w.id && x.pos !== 'func' && (!needEmoji || x.emoji));
  const same = all.filter(x => x.tags.some(t => w.tags.includes(t)));
  if (same.length >= 3) return same;
  const pos = all.filter(x => x.pos === w.pos && x.band === w.band);
  if (pos.length >= 3) return pos;
  const near = all.filter(x => x.pos === w.pos);
  return near.length >= 3 ? near : all;
}
const choice = (answer: string, others: string[], rng: Rng) => shuffled([answer, ...others], rng, false);

/* ---- 迷惑选项 (2026-12-12, user: the options were too easy to tell apart) ----
   A decoy is scored on how easily it is mixed up with the answer: a word that looks alike in English (same start,
   one or two letters off), the same topic and part of speech, a Chinese meaning of the same length or sharing a
   character, a nearby band. The best-scored few are shuffled and `n` taken, so the child has to read the word. */
function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 9;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
/** the word bank indexed for decoys (rebuilt when the content changes): band positions, words by their first two
    letters, by topic tag, and by part of speech + band */
let deck: { of: unknown; band: Map<string, number>; pre: Map<string, WordDef[]>; tag: Map<string, WordDef[]>; posBand: Map<string, WordDef[]>; top: Map<string, WordDef[]> } | null = null;
function decoyDeck() {
  if (deck?.of === G()) return deck;
  const band = new Map(G().knowledge.bands.map((x, i) => [x.id, i] as const)), pre = new Map<string, WordDef[]>(), tag = new Map<string, WordDef[]>(), posBand = new Map<string, WordDef[]>();
  const push = (m: Map<string, WordDef[]>, k: string, w: WordDef) => { const l = m.get(k); if (l) l.push(w); else m.set(k, [w]); };
  for (const w of G().knowledge.words) {
    if (w.pos === 'func') continue;
    push(pre, w.en.slice(0, 2).toLowerCase(), w);
    for (const t of w.tags) push(tag, t, w);
    push(posBand, w.pos + ':' + w.band, w);
  }
  return (deck = { of: G(), band, pre, tag, posBand, top: new Map() });
}
/** the most confusing words for `w`, best first (worked out once per word, then kept) */
function confusable(w: WordDef): WordDef[] {
  const d = decoyDeck(), hit = d.top.get(w.id);
  if (hit) return hit;
  const cand = new Set<WordDef>([...(d.pre.get(w.en.slice(0, 2).toLowerCase()) ?? []), ...w.tags.flatMap(t => d.tag.get(t) ?? []), ...(d.posBand.get(w.pos + ':' + w.band) ?? [])]);
  cand.delete(w);
  const top = [...cand].map(o => ({ o, sc: confusion(w, o) })).sort((x, y) => y.sc - x.sc).slice(0, 16).map(x => x.o);
  d.top.set(w.id, top);
  return top;
}
/** how easily `o` is mixed up with `w` (higher = more confusing) */
export function confusion(w: WordDef, o: WordDef): number {
  const a = w.en.toLowerCase(), b = o.en.toLowerCase(), za = firstSense(w.zh), zb = firstSense(o.zh);
  let sc = 0;
  const d = editDistance(a, b);
  if (d <= 2) sc += 4 - d; // look-alike spelling: though / through / thought
  let pre = 0; while (pre < a.length && a[pre] === b[pre]) pre++;
  if (pre >= 2) sc += Math.min(3, pre - 1);
  if (o.tags.some(t => w.tags.includes(t))) sc += 3;
  if (o.pos === w.pos) sc += 2;
  if ([...zb].some(ch => za.includes(ch))) sc += 2;
  if (zb.length === za.length) sc += 1;
  const bd = decoyDeck().band;
  if (Math.abs((bd.get(o.band) ?? 0) - (bd.get(w.band) ?? 0)) <= 1) sc += 1;
  return sc;
}
/** `n` confusing meaning decoys for word `w` (first senses, never the answer's), from the best-scored words */
export function meaningDecoys(w: WordDef, n: number, rng: Rng, pool?: WordDef[]): string[] {
  const ans = firstSense(w.zh);
  const ok = (o: WordDef) => { const z = firstSense(o.zh); return z !== ans && !z.includes(ans) && !ans.includes(z); };
  const best = (pool ? [...pool].map(o => ({ o, sc: confusion(w, o) })).sort((x, y) => y.sc - x.sc).map(x => x.o) : confusable(w)).filter(ok).slice(0, Math.max(6, n * 3));
  const out = distinct(ans, best.map(o => firstSense(o.zh)), n, rng);
  // too few confusing ones (a rare word): fill up with the topic's words
  return out.length >= n ? out : [...out, ...distinct(ans, otherWords(w).filter(ok).map(o => firstSense(o.zh)).filter(z => !out.includes(z)), n - out.length, rng)];
}
/** `n` confusing English decoys for word `w` (look-alike spellings first) */
export function wordDecoys(w: WordDef, n: number, rng: Rng): string[] {
  const best = confusable(w).filter(o => o.en.toLowerCase() !== w.en.toLowerCase()).slice(0, Math.max(6, n * 3));
  const out = distinct(w.en, best.map(o => o.en), n, rng);
  return out.length >= n ? out : [...out, ...distinct(w.en, otherWords(w).map(o => o.en).filter(e => !out.includes(e)), n - out.length, rng)];
}
const sentWords = (x: string) => [...new Set(x.toLowerCase().replace(/[^a-z' ]/g, ' ').split(/\s+/).filter(t => t.length > 2))];
/** `n` decoy sentence meanings close to `en`: sentences sharing the most (longer) words with it come first, from
    every example sentence (indexed once by word) */
function sentenceDecoys(en: string, zh: string, n: number, rng: Rng, band?: string): string[] {
  const { list: all, inv } = sentenceIndex(), mine = sentWords(en), shared = new Map<number, number>();
  // decoys come from the sentence's own grade band or easier, one band up at most (2026-12-15 playtest: a 小学 child
  // saw「你怎么能如此狠毒？」from a 初中 word's example next to「你好，你好吗？」)
  const top = band ? bandIndex(band) + 1 : Infinity;
  const list = all.map(x => (x.b <= top ? x : { ...x, zh: '' }));
  for (const t of mine) for (const i of inv.get(t) ?? []) shared.set(i, (shared.get(i) ?? 0) + 1);
  const scored = [...shared].filter(([i]) => list[i].zh && list[i].zh !== zh && list[i].en !== en)
    .map(([i, k]) => ({ zh: list[i].zh, sc: k * 2 + (Math.abs(list[i].zh.length - zh.length) <= 3 ? 1 : 0) + rng() }))
    .sort((x, y) => y.sc - x.sc).slice(0, Math.max(6, n * 3));
  const out = distinct(zh, scored.map(x => x.zh), n, rng);
  return out.length >= n ? out : [...out, ...distinct(zh, list.map(x => x.zh).filter(z => z && !out.includes(z)), n - out.length, rng)];
}
/** a grade band's place in G().knowledge.bands (p1 → 0 …); unknown bands count as the hardest */
const bandIndex = (id: string) => { const i = G().knowledge.bands.findIndex(z => z.id === id); return i < 0 ? 99 : i; };
/** how many decoys an English → Chinese meaning question gets after the first meeting (4 options in all) */
const MEANING_DECOYS = 3;
/** every example sentence (words' examples and the sentence bank) and an index word → sentences, for sentence-meaning decoys */
let sentIdx: { of: unknown; list: { en: string; zh: string; b: number }[]; inv: Map<string, number[]> } | null = null;
function sentenceIndex() {
  if (sentIdx?.of === G()) return sentIdx;
  const list = [...G().knowledge.words.map(w => ({ en: w.example.en, zh: w.example.zh, b: bandIndex(w.band) })), ...G().knowledge.sentences.map(x => ({ en: x.en, zh: x.zh, b: bandIndex(x.band) }))], inv = new Map<string, number[]>();
  list.forEach((s, i) => { for (const t of sentWords(s.en)) { const l = inv.get(t); if (l) l.push(i); else inv.set(t, [i]); } });
  return (sentIdx = { of: G(), list, inv });
}
const LETTERS = 'abcdefghijklmnopqrstuvwxyz';

/** whether `text` can be heard here (a voice clip or the device voice, with the sound on). Listening questions are
   only built when it can; audio.ts sets it, tests leave it at "always". */
let hearable: (text: string) => boolean = () => true;
export const setHearable = (f: (text: string) => boolean) => { hearable = f; };
const firstSense = (zh: string) => zh.split('；')[0];

/** a sentence that uses the word: its own example, or one from the bank */
function contextOf(w: WordDef, rng: Rng): { en: string; zh: string; chunks: string[] } {
  const extra = w.ctx.map(id => G().knowledge.sentences.find(x => x.id === id)).filter(Boolean) as SentenceDef[];
  const pool = [w.example, ...extra.map(x => ({ en: x.en, zh: x.zh, chunks: x.chunks }))];
  return rng.pick(pool);
}
/** where the word sits in the sentence (any of its simple forms), and the form used there */
function findIn(w: WordDef, chunks: string[]) {
  const base = w.en.toLowerCase();
  for (let i = 0; i < chunks.length; i++) {
    const t = core(chunks[i]).replace(/'s$/, '');
    const l = t.toLowerCase();
    if (l === base || (l.startsWith(base.replace(/e$/, '')) && l.length - base.length <= 3)) return { i, form: t };
  }
  return null;
}
/** 词形选择: the wrong forms to offer beside `form` (the form the sentence uses), chosen so that only one fits:
    a verb in the past is offered with its -s and -ing forms (never another tense that could also fit), a participle
    with the base and -ing, the base / -s / -ing with the other two; a noun with its singular / plural; an adjective with
    its -er / -est / plain form. null when the word has no other forms or the sentence's form is none of them.
    Example: "I ___ to school yesterday." (went) → goes, going */
export function formChoices(w: WordDef, form: string): string[] | null {
  const f = w.forms, base = w.en.toLowerCase(), at = form.toLowerCase();
  if (!f) return null;
  const all: Record<string, string> = { b: base, ...f } as Record<string, string>;
  const key = Object.keys(all).find(k => all[k] === at);
  if (!key) return null;
  const pick: Record<string, string[]> = w.pos === 'n' ? { b: ['s'], s: ['b'] } : w.pos === 'adj' ? { b: ['r', 't'], r: ['b', 't'], t: ['b', 'r'] }
    : { p: ['3', 'i'], d: ['b', 'i'], b: ['3', 'i'], '3': ['b', 'i'], i: ['b', '3'] };
  // a regular verb's past and participle are the same word: treat it as the past
  const k = key === 'd' && all.p === at ? 'p' : key;
  const cap = /^[A-Z]/.test(form) ? (x: string) => x[0].toUpperCase() + x.slice(1) : (x: string) => x;
  const out = [...new Set((pick[k] ?? []).map(x => all[x]).filter(x => x && x !== at))].map(cap);
  return out.length ? out : null;
}

/** the decoy in the same form as the answer (apples → pears, visited → helped) */
function sameForm(form: string, w: WordDef, other: string) {
  const tail = form.toLowerCase().startsWith(w.en.toLowerCase()) ? form.slice(w.en.length) : '';
  const o = /^[A-Z]/.test(form) ? other[0].toUpperCase() + other.slice(1) : other;
  if (!tail) return o;
  if (tail === 's' || tail === 'es') return /(s|x|ch|sh)$/.test(o) ? o + 'es' : /[^aeiou]y$/.test(o) ? o.slice(0, -1) + 'ies' : o + 's';
  if (tail === 'ed' || tail === 'd') return o.endsWith('e') ? o + 'd' : o + 'ed';
  if (tail === 'ing') return (o.endsWith('e') ? o.slice(0, -1) : o) + 'ing';
  return o + tail;
}

/** `spell`: ask a word as a spelling question whatever its stage (拼写穿插, engine.ts spellDue) */
export function buildQuestion(item: KnowledgeDef, stage: number, source: Source, rng: Rng, opts: { spell?: boolean } = {}): Question {
  const base = { itemId: item.id, kind: item.kind, stage, source };
  const q = item.kind === 'word' ? word(item, stage, rng, base, opts.spell) : item.kind === 'sentence' ? sentence(item, stage, rng, base) : grammar(item, stage, rng, base);
  if (q.mode === 'arrange') q.need = q.joiner === '' ? q.answer.length : q.answer.split(' ').length;
  return q;
}
type Base = Pick<Question, 'itemId' | 'kind' | 'stage' | 'source'>;

/* a word's steps. Core words: meet → tell apart → spell → fill the blank → meaning in the sentence → build the
   sentence. Other words: meet → fill the blank → meaning in the sentence (GDD §4.2). */
const CORE_STEPS = ['meet', 'pick', 'spell', 'cloze', 'context', 'compose'] as const;
const SHORT_STEPS = ['meet', 'cloze', 'context'] as const;
/** the question types that are spelling (拼写穿插 counts the questions since the last one of these) */
export const SPELL_TYPES = ['word.spell_seen', 'word.spell_meaning', 'word.listen_spell'];
/** a word that can be spelt with tiles: letters only, not too long */
export const spellable = (w: KnowledgeDef) => w.kind === 'word' && /^[a-zA-Z]+$/.test(w.en) && w.en.length <= 12;
type Step = (typeof CORE_STEPS)[number];

function word(w: WordDef, stage: number, rng: Rng, b: Base, spell = false): Question {
  const step: Step = spell ? 'spell' : (w.core ? CORE_STEPS : SHORT_STEPS)[Math.max(0, Math.min(stage, w.core ? 6 : 3) - 1)];
  const others = otherWords(w), em = w.emoji || undefined;
  switch (step) {
    case 'meet': {
      // a short word is copied letter by letter; a long one is met with its meaning and a sentence, then picked
      if (w.en.length <= 8) return { ...b, type: 'word.spell_seen', mode: 'arrange', title: '认识新咒语：照着拼出来', prompt: { en: w.en, zh: w.zh, emoji: em, speak: w.en },
        tiles: shuffled([...w.en], rng), joiner: '', answer: w.en, reveal: w.en, say: w.en };
      return { ...b, type: 'word.meet', mode: 'choice', title: `认识新咒语「${w.en}」：它是什么意思？`, prompt: { en: w.example.en, zh: `${w.en} = ${w.zh}`, focus: w.en, speak: w.en },
        options: choice(firstSense(w.zh), meaningDecoys(w, 2, rng, others), rng), answer: firstSense(w.zh), reveal: `${w.en} · ${w.zh}`, say: w.en };
    }
    case 'pick': {
      const withPic = otherWords(w, true);
      // 0 meaning, 1 which word, 2 hear it → pick the picture, 3 hear it → pick the meaning
      const subs = [0, 1, ...(em && withPic.length >= 2 && hearable(w.en) ? [2] : []), ...(hearable(w.en) ? [3] : [])];
      const sub = rng.pick(subs);
      if (sub === 3) return { ...b, type: 'word.listen_meaning', mode: 'choice', title: '听一听，它是什么意思？', prompt: { speak: w.en, listen: true },
        options: choice(firstSense(w.zh), meaningDecoys(w, MEANING_DECOYS, rng), rng), answer: firstSense(w.zh), reveal: `${w.en} · ${w.zh}`, say: w.en };
      if (sub === 0) return { ...b, type: 'word.pick_meaning', mode: 'choice', title: '它是什么意思？', prompt: { en: w.en, speak: w.en },
        options: choice(firstSense(w.zh), meaningDecoys(w, MEANING_DECOYS, rng), rng), answer: firstSense(w.zh), reveal: `${w.en} · ${w.zh}`, say: w.en };
      // a picture never stands alone: its Chinese meaning goes with it
      if (sub === 1) return { ...b, type: 'word.pick_word', mode: 'choice', title: '这是哪个单词？', prompt: em ? { emoji: em, zh: firstSense(w.zh) } : { zh: w.zh },
        options: choice(w.en, wordDecoys(w, 2, rng), rng), answer: w.en, reveal: `${w.en} · ${w.zh}`, say: w.en };
      const deco = pictureDecoys(w, rng);
      const pics = choice(w.emoji, deco.emojis, rng);
      const zhOf = (e: string) => firstSense((e === w.emoji ? w : deco.words.find(o => o.emoji === e))?.zh ?? '');
      return { ...b, type: 'word.listen', mode: 'choice', title: '听一听，选出图片', prompt: { speak: w.en, listen: true },
        options: pics, optionsAreEmoji: true, optionsZh: pics.map(zhOf), answer: w.emoji, reveal: `${w.emoji} ${w.en} · ${w.zh}`, say: w.en };
    }
    case 'spell': {
      // half the time: hear a sentence, spell the word that is missing from it (in the form it is said there)
      const ex = w.example, at = findIn(w, ex.chunks);
      // (not when the word is said twice: the other one would give the answer away)
      const stem = w.en.toLowerCase().replace(/e$/, '');
      const once = at && ex.chunks.every((c, i) => i === at.i || !c.toLowerCase().includes(stem));
      if (at && once && hearable(ex.en) && rng.chance(0.5)) {
        const ch = ex.chunks[at.i], cut = ch.indexOf(at.form);
        const shown = ex.chunks.map((c, i) => (i === at.i ? c.slice(0, cut) + '___' + c.slice(cut + at.form.length) : c)).join(' ');
        const more = distinct('', [...LETTERS].filter(l => !at.form.toLowerCase().includes(l)), Math.min(2, Math.max(1, 7 - at.form.length)), rng);
        return { ...b, type: 'word.listen_spell', mode: 'arrange', title: '听句子，拼出空着的那个词', prompt: { en: shown, speak: ex.en, listen: true },
          tiles: shuffled([...at.form, ...more], rng), joiner: '', answer: at.form, reveal: `${ex.en} · ${ex.zh}`, say: ex.en };
      }
      const extra = distinct('', [...LETTERS].filter(l => !w.en.toLowerCase().includes(l)), Math.min(2, Math.max(1, 7 - w.en.length)), rng);
      return { ...b, type: 'word.spell_meaning', mode: 'arrange', title: '看意思，拼出单词', prompt: { zh: w.zh, emoji: em },
        tiles: shuffled([...w.en, ...extra], rng), joiner: '', answer: w.en, reveal: w.en, say: w.en };
    }
    case 'cloze': {
      const ex = contextOf(w, rng), at = findIn(w, ex.chunks);
      if (!at) return word(w, w.core ? 2 : 1, rng, b);
      const ch = ex.chunks[at.i], tail = ch.slice(ch.indexOf(at.form) + at.form.length), head = ch.slice(0, ch.indexOf(at.form));
      const shown = ex.chunks.map((c, i) => (i === at.i ? head + '___' + tail : c)).join(' ');
      // decoys of the same part of speech, so the blank tests meaning rather than grammar
      const all = G().knowledge.words.filter(o => o.id !== w.id && o.pos !== 'func');
      const pool = [others.filter(o => o.pos === w.pos), all.filter(o => o.pos === w.pos && o.band === w.band), all.filter(o => o.pos === w.pos), all].find(p => p.length >= 2)!;
      // 词形选择 (2026-12-12): a third of the time, when the word has other forms: which form goes in the blank
      const forms = formChoices(w, at.form);
      if (forms && rng.chance(1 / 3)) {
        const why = formWhy(w, at.form, ex.en);
        return { ...b, type: 'word.form', mode: 'choice', title: `选出「${w.en}」的正确形式`, prompt: { en: shown, zh: ex.zh },
          options: choice(at.form, forms, rng), answer: at.form, reveal: ex.en, say: ex.en, why: why?.why,
          detail: why ? { title: `词形详解：${w.en}`, lines: [`✔ ${ex.en}`, `　${ex.zh}`, `为什么：${why.why}`, ...forms.map(f => `✘ ${f}：${formKindText(w, f) ?? '这里不用这个形式'}`), ...why.rule] } : undefined };
      }
      const decoys = distinct(at.form, pool.map(o => sameForm(at.form, w, o.en)), 2, rng);
      // 听句子补全 (2026-12-12): a third of the time, when it can be heard: the sentence is read out, the Chinese is not shown
      if (hearable(ex.en) && rng.chance(1 / 3)) return { ...b, type: 'word.listen_cloze', mode: 'choice', title: '听句子，选出空里的词', prompt: { en: shown, speak: ex.en, listen: true },
        options: choice(at.form, decoys, rng), answer: at.form, reveal: `${ex.en} · ${ex.zh}`, say: ex.en };
      return { ...b, type: 'word.cloze', mode: 'choice', title: '选词填空：哪个词放进句子里？', prompt: { en: shown, zh: ex.zh },
        options: choice(at.form, decoys, rng), answer: at.form, reveal: ex.en, say: ex.en };
    }
    case 'context': {
      const ex = contextOf(w, rng), at = findIn(w, ex.chunks);
      // a third of the time (when it can be heard): hear the sentence without seeing it, pick what it means
      if (hearable(ex.en) && rng.chance(1 / 3)) return { ...b, type: 'word.listen_sentence', mode: 'choice', title: '听句子，选出它的意思', prompt: { speak: ex.en, listen: true },
        options: choice(ex.zh, sentenceDecoys(ex.en, ex.zh, 2, rng, w.band), rng), answer: ex.zh, reveal: `${ex.en} · ${ex.zh}`, say: ex.en };
      if (at && rng.chance(0.5)) return { ...b, type: 'word.in_context', mode: 'choice', title: `句子里的「${at.form}」是什么意思？`, prompt: { en: ex.en, focus: at.form, speak: ex.en },
        options: choice(firstSense(w.zh), meaningDecoys(w, MEANING_DECOYS, rng), rng), answer: firstSense(w.zh), reveal: `${w.en} · ${w.zh}`, say: ex.en };
      return { ...b, type: 'word.sentence_meaning', mode: 'choice', title: '这句话是什么意思？', prompt: { en: ex.en, focus: at?.form, speak: ex.en },
        options: choice(ex.zh, sentenceDecoys(ex.en, ex.zh, 2, rng, w.band), rng), answer: ex.zh, reveal: `${ex.en} · ${ex.zh}`, say: ex.en };
    }
    default: {
      const ex = w.example;
      return { ...b, type: 'word.sentence_zh', mode: 'arrange', title: `用「${w.en}」造句：看中文，拼出英文句子`, prompt: { zh: ex.zh, emoji: em },
        tiles: shuffled(ex.chunks, rng), joiner: ' ', answer: ex.chunks.join(' '), reveal: ex.en, say: ex.en };
    }
  }
}

function sentence(s: SentenceDef, stage: number, rng: Rng, b: Base): Question {
  const others = G().knowledge.sentences.filter(x => x.id !== s.id && Math.abs(G().knowledge.bands.findIndex(z => z.id === x.band) - G().knowledge.bands.findIndex(z => z.id === s.band)) <= 1);
  switch (stage) {
    case 1: return { ...b, type: 'sent.arrange_seen', mode: 'arrange', title: '先看每个词的意思，再排出这句话', prompt: { zh: s.zh, gloss: s.gloss, speak: s.en },
      tiles: shuffled(s.chunks, rng), joiner: ' ', answer: s.chunks.join(' '), reveal: s.en, say: s.en };
    case 2: {
      // 补全对话 (2026-12-12): a question sentence with a reply (dialogues.json): half the time, pick the reply
      const replies = s.reply ? G().knowledge.sentences.filter(x => x.id !== s.id && x.reply).map(x => x.reply!.en) : [];
      if (s.reply && replies.length >= 2 && rng.chance(0.5)) return { ...b, type: 'sent.dialog', mode: 'choice', title: '补全对话：选出最合适的回答',
        prompt: { en: `A: ${s.en}\nB: ___`, zh: s.zh, speak: s.en }, options: choice(s.reply.en, distinct(s.reply.en, replies, 2, rng), rng), answer: s.reply.en,
        reveal: `${s.en} — ${s.reply.en}（${s.reply.zh}）`, say: s.reply.en };
      // half the time (when it can be heard) the sentence is only heard, not shown
      const ear = hearable(s.en) && rng.chance(0.5);
      return { ...b, type: ear ? 'sent.listen_meaning' : 'sent.meaning', mode: 'choice', title: ear ? '听句子，选出它的意思' : '这句话是什么意思？', prompt: ear ? { speak: s.en, listen: true } : { en: s.en, speak: s.en },
        options: choice(s.zh, sentenceDecoys(s.en, s.zh, 2, rng, s.band), rng), answer: s.zh, reveal: `${s.en} · ${s.zh}`, say: s.en };
    }
    case 3: {
      const chunk = s.chunks[s.blank], ans = core(chunk), tail = chunk.slice(ans.length);
      const shown = s.chunks.map((c, i) => (i === s.blank ? '___' + tail : c)).join(' ');
      const pool = [...others.flatMap(o => o.chunks), ...G().knowledge.words.map(w => w.en)].map(core).filter(x => x && x !== ans);
      // 听句子补全 (2026-12-12): half the time, when it can be heard: the sentence is read out instead of translated
      if (hearable(s.en) && rng.chance(0.5)) return { ...b, type: 'sent.listen_blank', mode: 'choice', title: '听句子，选出空里的词', prompt: { en: shown, speak: s.en, listen: true },
        options: choice(ans, distinct(ans, pool, 2, rng), rng), answer: ans, reveal: `${s.en} · ${s.zh}`, say: s.en };
      return { ...b, type: 'sent.blank', mode: 'choice', title: '选词填空', prompt: { en: shown, zh: s.zh },
        options: choice(ans, distinct(ans, pool, 2, rng), rng), answer: ans, reveal: s.en, say: s.en };
    }
    default: return { ...b, type: 'sent.arrange_zh', mode: 'arrange', title: '看中文，连词成句', prompt: { zh: s.zh },
      tiles: shuffled(s.chunks, rng), joiner: ' ', answer: s.chunks.join(' '), reveal: s.en, say: s.en };
  }
}

function grammar(g: GrammarDef, stage: number, rng: Rng, b: Base): Question {
  const tip = `💡 ${g.tip}`, lesson = { title: g.title, lines: g.lesson };
  switch (stage) {
    case 1: {
      const right = rng.pick(g.examples), wrongs = distinct(right, g.wrongs, 2, rng);
      // each wrong sentence: where it is wrong (the words that differ from its fixed version) and why
      const whyOf = Object.fromEntries(wrongs.map(w => {
        const y = g.wrongWhy[g.wrongs.indexOf(w)] ?? '', spot = wrongSpot(w, fixedOf(w, y, g.examples));
        return [w, `你选的句子${spot ? `${spot}。` : '不对。'}${y}`] as const;
      }));
      return { ...b, type: 'gram.pick_right', mode: 'choice', title: `古语法则：${g.title}　选出正确的句子`, prompt: { explain: tip },
        options: choice(right, wrongs, rng), answer: right, reveal: right, say: right, whyOf, why: g.tip, lesson,
        detail: gramDetail(g, right, g.tip, wrongs.map(x => `✘ ${x}\n　${whyOf[x].replace(/^你选的句子/, '')}`)) };
    }
    case 2: {
      const c = rng.pick(g.choices), full = c.q.replace('___', c.answer);
      // the voice reads only the English (a question may carry a Chinese hint: 「鱼在水里：…」「(近处几个)」)
      const spoken = full.replace(/[（(][^)）]*[)）]/g, '').replace(/^[^A-Za-z—]*：/, '').trim();
      return { ...b, type: 'gram.choice', mode: 'choice', title: `古语法则：${g.title}　选出正确的形式`, prompt: { en: c.q, explain: tip },
        options: shuffled(c.options, rng, false), answer: c.answer, reveal: full, say: spoken, why: c.why || g.tip, lesson,
        // a wrong option: the blank is where it is wrong, and what goes there instead
        whyOf: Object.fromEntries(c.options.filter(o => o !== c.answer).map(o => [o, `错在空格：填「${o}」不对，应该填「${c.answer}」。${c.why || g.tip}`])),
        detail: gramDetail(g, full, c.why || g.tip, c.options.filter(o => o !== c.answer).map(o => `✘ ${c.q.replace('___', o)}\n　错在空格：「${o}」→ 应该是「${c.answer}」`)) };
    }
    default: {
      const m = rng.pick(g.make);
      return { ...b, type: 'gram.make', mode: 'arrange', title: `古语法则：${g.title}　用它造句`, prompt: { zh: m.zh, explain: tip },
        tiles: shuffled([...m.chunks, ...m.extra], rng), joiner: ' ', answer: m.chunks.join(' '), reveal: m.chunks.join(' '), say: m.chunks.join(' '), why: m.why || g.tip, lesson,
        detail: gramDetail(g, `${m.chunks.join(' ')}　${m.zh}`, m.why || g.tip, m.extra.length ? [`✘ 多出来的「${m.extra.join('」「')}」这句用不上`] : []) };
    }
  }
}

/* ---- 错在哪里 (2026-12-12): the words where a wrong sentence differs from the right one ---- */
const words = (s: string) => s.split(/\s+/).map(x => x.replace(/^[^A-Za-z0-9']+|[^A-Za-z0-9']+$/g, '')).filter(Boolean);
type Hunk = { del: string[]; add: string[]; at: number };
/** word-level alignment (longest common subsequence, case ignored): the runs where `wrong` and `right` differ
    (`at` = where the run starts in `right`) */
function hunks(wrong: string[], right: string[]): Hunk[] {
  const n = wrong.length, m = right.length, eq = (i: number, j: number) => wrong[i].toLowerCase() === right[j].toLowerCase();
  const L = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = eq(i, j) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out: Hunk[] = [];
  let cur: Hunk | null = null, i = 0, j = 0;
  const flush = () => { if (cur) out.push(cur); cur = null; };
  while (i < n || j < m) {
    if (i < n && j < m && eq(i, j)) { flush(); i++; j++; }
    else if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) (cur ??= { del: [], add: [], at: j }).add.push(right[j++]);
    else (cur ??= { del: [], add: [], at: j }).del.push(wrong[i++]);
  }
  flush();
  return out;
}
/** word-level edit distance (a swapped word counts once), case ignored */
function lev(a: string[], b: string[]) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1].toLowerCase() === b[j - 1].toLowerCase() ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
const distance = (a: string[], b: string[]) => hunks(a, b).reduce((s, h) => s + h.del.length + h.add.length, 0);
/** the right version of a wrong sentence, from its reason and the grammar point's examples: the reason's English
    after its last 「：」/「→」 (a whole sentence, or a piece patched into the wrong sentence where it fits best), else
    the closest example, else (a reason naming one word, 「→ many」) that word swapped in for the word most like it.
    Returns its words joined by spaces (no punctuation), or undefined when nothing fits. */
export function fixedOf(wrong: string, why: string, examples: string[]): string | undefined {
  const tail = why.split(/[：→]/).pop()?.trim() ?? '', ws = words(wrong), tw = words(tail);
  const english = /[A-Za-z]/.test(tail) && !/[\u4e00-\u9fff]/.test(tail);
  const cands: string[][] = [...(english ? [tw] : []), ...examples.map(words)];
  let best: string[] | undefined, bd = Infinity;
  const consider = (c: string[]) => { const d = distance(ws, c); if (d < bd) { bd = d; best = c; } };
  cands.forEach(consider);
  if (bd > 3 && english && tw.length >= 2 && tw.length < ws.length) {
    // no example is close: the piece replaces the stretch of the wrong sentence closest to it
    let patch: string[] | undefined, pd = Infinity;
    for (let len = Math.max(1, tw.length - 2); len <= tw.length + 2; len++) for (let k = 0; k + len <= ws.length; k++) {
      const d = lev(ws.slice(k, k + len), tw);
      if (d <= pd) { pd = d; patch = [...ws.slice(0, k), ...tw, ...ws.slice(k + len)]; } // a tie goes to the longer stretch
    }
    if (patch) consider(patch);
  }
  if (bd > 2 && english && tw.length === 1) {
    const fix = tw[0].toLowerCase();
    const pre = (x: string) => { let k = 0; while (k < x.length && k < fix.length && x[k].toLowerCase() === fix[k]) k++; return k; };
    const at = ws.reduce((b, x, k) => (pre(x) > pre(ws[b]) ? k : b), 0);
    if (pre(ws[at]) > 0) { best = ws.map((x, k) => (k === at ? tw[0] : x)); bd = 2; }
  }
  return best && bd > 0 && bd <= Math.max(4, ws.length) ? best.join(' ') : undefined;
}
/** where a wrong sentence is wrong, as a short Chinese line.
    @example wrongSpot('I is happy.', 'I am happy.') // '错在「is」→ 应该是「am」' */
export function wrongSpot(wrong: string, right: string | undefined): string {
  if (!right) return '';
  const a = words(wrong), b = words(right), hs = hunks(a, b);
  if (!hs.length) return a.join(' ') === b.join(' ') ? '' : '错在大小写';
  // the same words, moved: a word-order mistake — show the stretch in the right order
  const bag = (x: string[]) => x.map(w => w.toLowerCase()).sort().join(' ');
  if (bag(hs.flatMap(h => h.del)) === bag(hs.flatMap(h => h.add))) {
    const from = hs[0].at, last = hs[hs.length - 1], to = last.at + last.add.length;
    return `错在词的顺序 → 应该是「${(b.length <= 8 ? b : b.slice(from, Math.max(to, from + 1))).join(' ')}」`;
  }
  return hs.map(h => h.del.length && h.add.length ? `错在「${h.del.join(' ')}」→ 应该是「${h.add.join(' ')}」`
    : h.del.length ? `多了「${h.del.join(' ')}」` : `少了「${h.add.join(' ')}」`).join('；');
}

/** a grammar point's 详解 card: the right sentence, why, the wrong options, then the rule (the 讲解 lines) */
function gramDetail(g: GrammarDef, right: string, why: string, wrong: string[]): { title: string; lines: string[] } {
  return { title: `详解：${g.title}`, lines: [`✔ ${right}`, `为什么：${why}`, ...wrong, '【规则】', ...g.lesson] };
}

/* ---- 词形详解 (word.form): what each form is for, and the clue in the sentence that picks the right one ---- */
const FORM_NAME: Record<string, string> = { p: '过去式', d: '过去分词', i: '-ing 形式', '3': '第三人称单数（加 -s）', b: '原形', s: '复数', r: '比较级', t: '最高级' };
const FORM_USE: Record<string, string> = {
  p: '说已经过去的事（yesterday、last week、ago……）', d: '跟在 have / has / had 后面（完成时），或 be 后面表示「被……」',
  i: '跟在 am / is / are / was / were 后面表示「正在……」，或跟在 like、enjoy 等后面', '3': '主语是 he / she / it 或一个人、一样东西，说经常、现在的事',
  b: '跟在 can / will / do / does / did / to 后面，或主语是 I / you / we / they 时说现在的事', s: '两个或更多（two、many、some、these……）',
  r: '两个比较，常带 than', t: '三个或更多里「最……」，常带 the', nb: '一个（a、an、one、this、that……）', ab: '只说样子，不做比较',
};
/** the name of a form: the base of a noun is its 单数, of an adjective its 原级 */
const formName = (w: WordDef, k: string) => (k === 'b' && w.pos === 'n' ? '单数' : k === 'b' && w.pos === 'adj' ? '原级' : FORM_NAME[k] ?? '这个形式');
/** which form `form` is of word `w` ('b' = the base), or undefined */
function formKey(w: WordDef, form: string): string | undefined {
  const at = form.toLowerCase(), all: Record<string, string> = { b: w.en.toLowerCase(), ...(w.forms ?? {}) } as Record<string, string>;
  const k = Object.keys(all).find(x => all[x] === at);
  return k === 'd' && all.p === at ? 'p' : k;
}
/** "goes 是第三人称单数（加 -s）：用于…" for an option of a word-form question */
function formKindText(w: WordDef, form: string): string | undefined {
  const k = formKey(w, form);
  if (!k) return undefined;
  const use = k === 'b' ? (w.pos === 'n' ? FORM_USE.nb : w.pos === 'adj' ? FORM_USE.ab : FORM_USE.b) : FORM_USE[k];
  return `${formName(w, k)}，用在${use}`;
}
const CLUES: Record<string, RegExp> = {
  p: /\b(yesterday|last|ago|just now|once upon a time|in (19|20)\d\d|this morning|then)\b/i,
  d: /\b(have|has|had|been|is|are|was|were|be)\b/i,
  i: /\b(am|is|are|was|were|be|like|likes|love|loves|enjoy|enjoys|keep|keeps|stop|stops|finish|finishes|now|look)\b/i,
  '3': /\b(he|she|it|my|his|her|the|every|always|usually|often)\b/i,
  b: /\b(can|could|will|would|must|should|may|might|do|does|did|don't|doesn't|didn't|to|let's|please|i|you|we|they)\b/i,
  s: /\b(two|three|four|five|six|seven|eight|nine|ten|many|some|these|those|lots of|a lot of|all|both|several)\b/i,
  r: /\bthan\b/i, t: /\b(the)\b/i,
};
/** why `form` is the right form in `sentence`, with the clue word when one is there, and the rule for that form.
    @example formWhy(go, 'went', 'I went to school yesterday.') // { why: '句子里有「yesterday」→ …过去式 went', rule: [...] } */
export function formWhy(w: WordDef, form: string, sentence: string): { why: string; rule: string[] } | null {
  const k = formKey(w, form);
  if (!k) return null;
  const re = k === 'b' && w.pos === 'n' ? /\b(a|an|one|this|that|every|each)\b/i : k === 'b' && w.pos === 'adj' ? null : CLUES[k];
  const clue = re ? sentence.replace(new RegExp(`\\b${form}\\b`, 'i'), ' ').match(re)?.[0] : undefined;
  const name = formName(w, k), use = formKindText(w, form) ?? name;
  const why = clue ? `句子里有「${clue}」→ 这里要用${name}：${form}` : `这里要用${name}：${form}`;
  return { why, rule: ['【规则】', `${form} 是 ${w.en} 的${use}。`, ...(w.forms ? [`${w.en} 的各种形式：${Object.entries({ b: w.en, ...w.forms }).filter(([, v], i, a) => v && a.findIndex(y => y[1] === v) === i).map(([x, v]) => `${formName(w, x)} ${v}`).join('，')}`] : [])] };
}

/** two tiles count as the same word when they differ only in capitals: "The" at the start and "the" in the middle
    are the same tile to a child, so swapping them is not a mistake. e.g. sameTile('The', 'the') === true */
export const sameTile = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** checks an arrange answer: tiles may contain extras, so only the order of the picked ones matters.
    Capitals are ignored, so two tiles that differ only in case (The / the) may be placed either way round. */
export const checkArrange = (q: Question, picked: string[]) => sameTile(picked.join(q.joiner ?? ' '), q.answer);
