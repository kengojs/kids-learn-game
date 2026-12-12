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

export function buildQuestion(item: KnowledgeDef, stage: number, source: Source, rng: Rng): Question {
  const base = { itemId: item.id, kind: item.kind, stage, source };
  const q = item.kind === 'word' ? word(item, stage, rng, base) : item.kind === 'sentence' ? sentence(item, stage, rng, base) : grammar(item, stage, rng, base);
  if (q.mode === 'arrange') q.need = q.joiner === '' ? q.answer.length : q.answer.split(' ').length;
  return q;
}
type Base = Pick<Question, 'itemId' | 'kind' | 'stage' | 'source'>;

/* a word's steps. Core words: meet → tell apart → spell → fill the blank → meaning in the sentence → build the
   sentence. Other words: meet → fill the blank → meaning in the sentence (GDD §4.2). */
const CORE_STEPS = ['meet', 'pick', 'spell', 'cloze', 'context', 'compose'] as const;
const SHORT_STEPS = ['meet', 'cloze', 'context'] as const;
type Step = (typeof CORE_STEPS)[number];

function word(w: WordDef, stage: number, rng: Rng, b: Base): Question {
  const step: Step = (w.core ? CORE_STEPS : SHORT_STEPS)[Math.max(0, Math.min(stage, w.core ? 6 : 3) - 1)];
  const others = otherWords(w), em = w.emoji || undefined;
  switch (step) {
    case 'meet': {
      // a short word is copied letter by letter; a long one is met with its meaning and a sentence, then picked
      if (w.en.length <= 8) return { ...b, type: 'word.spell_seen', mode: 'arrange', title: '认识新咒语：照着拼出来', prompt: { en: w.en, zh: w.zh, emoji: em, speak: w.en },
        tiles: shuffled([...w.en], rng), joiner: '', answer: w.en, reveal: w.en, say: w.en };
      return { ...b, type: 'word.meet', mode: 'choice', title: `认识新咒语「${w.en}」：它是什么意思？`, prompt: { en: w.example.en, zh: `${w.en} = ${w.zh}`, focus: w.en, speak: w.en },
        options: choice(firstSense(w.zh), distinct(firstSense(w.zh), others.map(o => firstSense(o.zh)), 2, rng), rng), answer: firstSense(w.zh), reveal: `${w.en} · ${w.zh}`, say: w.en };
    }
    case 'pick': {
      const withPic = otherWords(w, true);
      // 0 meaning, 1 which word, 2 hear it → pick the picture, 3 hear it → pick the meaning
      const subs = [0, 1, ...(em && withPic.length >= 2 && hearable(w.en) ? [2] : []), ...(hearable(w.en) ? [3] : [])];
      const sub = rng.pick(subs);
      if (sub === 3) return { ...b, type: 'word.listen_meaning', mode: 'choice', title: '听一听，它是什么意思？', prompt: { speak: w.en, listen: true },
        options: choice(firstSense(w.zh), distinct(firstSense(w.zh), others.map(o => firstSense(o.zh)), 2, rng), rng), answer: firstSense(w.zh), reveal: `${w.en} · ${w.zh}`, say: w.en };
      if (sub === 0) return { ...b, type: 'word.pick_meaning', mode: 'choice', title: '它是什么意思？', prompt: { en: w.en, speak: w.en },
        options: choice(firstSense(w.zh), distinct(firstSense(w.zh), others.map(o => firstSense(o.zh)), 2, rng), rng), answer: firstSense(w.zh), reveal: `${w.en} · ${w.zh}`, say: w.en };
      // a picture never stands alone: its Chinese meaning goes with it
      if (sub === 1) return { ...b, type: 'word.pick_word', mode: 'choice', title: '这是哪个单词？', prompt: em ? { emoji: em, zh: firstSense(w.zh) } : { zh: w.zh },
        options: choice(w.en, distinct(w.en, others.map(o => o.en), 2, rng), rng), answer: w.en, reveal: `${w.en} · ${w.zh}`, say: w.en };
      const pics = choice(w.emoji, distinct(w.emoji, withPic.map(o => o.emoji), 2, rng), rng);
      const zhOf = (e: string) => firstSense((e === w.emoji ? w : withPic.find(o => o.emoji === e))?.zh ?? '');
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
      if (forms && rng.chance(1 / 3)) return { ...b, type: 'word.form', mode: 'choice', title: `选出「${w.en}」的正确形式`, prompt: { en: shown, zh: ex.zh },
        options: choice(at.form, forms, rng), answer: at.form, reveal: ex.en, say: ex.en };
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
        options: choice(ex.zh, distinct(ex.zh, others.map(o => o.example.zh), 2, rng), rng), answer: ex.zh, reveal: `${ex.en} · ${ex.zh}`, say: ex.en };
      if (at && rng.chance(0.5)) return { ...b, type: 'word.in_context', mode: 'choice', title: `句子里的「${at.form}」是什么意思？`, prompt: { en: ex.en, focus: at.form, speak: ex.en },
        options: choice(firstSense(w.zh), distinct(firstSense(w.zh), others.map(o => firstSense(o.zh)), 2, rng), rng), answer: firstSense(w.zh), reveal: `${w.en} · ${w.zh}`, say: ex.en };
      return { ...b, type: 'word.sentence_meaning', mode: 'choice', title: '这句话是什么意思？', prompt: { en: ex.en, focus: at?.form, speak: ex.en },
        options: choice(ex.zh, distinct(ex.zh, others.map(o => o.example.zh), 2, rng), rng), answer: ex.zh, reveal: `${ex.en} · ${ex.zh}`, say: ex.en };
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
        options: choice(s.zh, distinct(s.zh, [...others.map(o => o.zh), ...G().knowledge.words.map(w => w.example.zh)], 2, rng), rng), answer: s.zh, reveal: `${s.en} · ${s.zh}`, say: s.en };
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
      const whyOf = Object.fromEntries(wrongs.map(w => [w, g.wrongWhy[g.wrongs.indexOf(w)] ?? ''] as const).filter(([, y]) => y));
      return { ...b, type: 'gram.pick_right', mode: 'choice', title: `古语法则：${g.title}　选出正确的句子`, prompt: { explain: tip },
        options: choice(right, wrongs, rng), answer: right, reveal: right, say: right, whyOf, why: g.tip, lesson };
    }
    case 2: {
      const c = rng.pick(g.choices), full = c.q.replace('___', c.answer);
      // the voice reads only the English (a question may carry a Chinese hint: 「鱼在水里：…」「(近处几个)」)
      const spoken = full.replace(/[（(][^)）]*[)）]/g, '').replace(/^[^A-Za-z—]*：/, '').trim();
      return { ...b, type: 'gram.choice', mode: 'choice', title: `古语法则：${g.title}　选出正确的形式`, prompt: { en: c.q, explain: tip },
        options: shuffled(c.options, rng, false), answer: c.answer, reveal: full, say: spoken, why: c.why || g.tip, lesson };
    }
    default: {
      const m = rng.pick(g.make);
      return { ...b, type: 'gram.make', mode: 'arrange', title: `古语法则：${g.title}　用它造句`, prompt: { zh: m.zh, explain: tip },
        tiles: shuffled([...m.chunks, ...m.extra], rng), joiner: ' ', answer: m.chunks.join(' '), reveal: m.chunks.join(' '), say: m.chunks.join(' '), why: m.why || g.tip, lesson };
    }
  }
}

/** two tiles count as the same word when they differ only in capitals: "The" at the start and "the" in the middle
    are the same tile to a child, so swapping them is not a mistake. e.g. sameTile('The', 'the') === true */
export const sameTile = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** checks an arrange answer: tiles may contain extras, so only the order of the picked ones matters.
    Capitals are ignored, so two tiles that differ only in case (The / the) may be placed either way round. */
export const checkArrange = (q: Question, picked: string[]) => sameTile(picked.join(q.joiner ?? ' '), q.answer);
