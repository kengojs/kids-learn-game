/* Learning engine (GDD §4). Pure rules over the save: which item to ask next, and what an answer does.
   - The bank is graded by band (小学低 → 雅思). The child's start band (grade + placement test) decides where new
     items come from; items below it are "probably known": a few a day get one check question — right = known
     (mastered, but not counted for the rank), wrong = learnt normally.
   - Ladder: each stage needs `stageUp` correct answers; a wrong answer never drops a stage. Core words take the
     full 6-stage ladder, the other words a short 3-stage one (meet → fill the blank → meaning in the sentence).
   - Review after the ladder: core items run the Ebbinghaus nodes (node k due `gap[k]` days after the previous
     pass, late is fine, a wrong answer falls back `fallback` nodes) and are mastered once every node is passed
     ≥ masteryDays after the first day. Other words need one next-day check ("light" schedule).
   - Then FSRS keeps it; a lapse marks it "rusty" but the mastered count never drops.
   - A sentence waits until the words in it (its band or below) have reached `requireStage`.
   - Order: due nodes → due FSRS → learning (retry first) → today's checks → new (band by band) → practice.
   - Daily cap: an item answered right `dailyCap` times today is rested until tomorrow; rewards decay 1/0.5/0.25.
   - New-word cap (2026-12-12): at most newWordCap(band) new words a day. Past it no new words come; new sentences
     built on recently started words come first, and recently learnt words are drilled in their example sentences
     (source 'drill': fill the blank / meaning in the sentence / build the sentence).
   - Regrade (2026-12-12): records stay. A half-learnt item below a raised start band is still checked once, but a
     right check keeps it counted as learnt here.
   - 三类混出 (2026-12-12): after cfg.mixRun answers of one kind in a row, the next pick is of another kind.
   - 难度积分 (2026-12-12): every right answer's points × pointsMul (kind, band, question type); a rested-item
     ("extra") round now pays a little too, and a right answer never pays 0. */
import { cfg, G, allKnowledge, knowledgeItem, bandIdx } from '../data/content';
import type { Kind, KnowledgeDef, KnowledgeGate } from '../data/types';
import type { ItemState, SaveData } from '../progress/save';
import { cardDueMs, reviewCard, startCard } from './fsrs';
import { buildQuestion, spellable, SPELL_TYPES, type Question } from './questions';
import type { Rng } from '../rng';

export type Source = 'review' | 'longterm' | 'learning' | 'check' | 'new' | 'practice' | 'extra' | 'drill';

/** new words a day by start band (config newWordCap; defaults: 小学低 8, 小学中 10, 小学高 12, 初中 15, 高中 20,
    四级 / 六级 25, 雅思 30) */
export function newWordCap(band: string): number {
  const d: Record<string, number> = { p1: 8, p2: 10, p3: 12, m: 15, h: 20, c4: 25, c6: 25, ielts: 30 };
  return cfg().newWordCap?.[band] ?? d[band] ?? 15;
}
/** words started (first met) today, not counting checks of easier items */
export function newWordsToday(save: SaveData, day: number): number {
  let n = 0;
  for (const [id, st] of Object.entries(save.knowledge)) if (st.firstDay === day && !st.assumed && !st.relearn && knowledgeItem(id)?.kind === 'word') n++;
  return n;
}
/** how many days back a word counts as "recent" for the sentence drill and for new sentences after the cap */
const RECENT_DAYS = 7;
export const LADDER: Record<Kind, number> = { word: 6, sentence: 4, grammar: 3 };
export const STAGE_NAMES: Record<Kind, string[]> = {
  word: ['认识', '辨别', '拼写', '句中选词', '句中理解', '用它造句'],
  sentence: ['拆词理解', '句意辨别', '填空', '连词成句'],
  grammar: ['例句辨别', '选择题', '造句'],
};
const SHORT_NAMES = ['认识', '句中选词', '句中理解'];
const isShort = (k: KnowledgeDef) => k.kind === 'word' && !k.core;
/** how many ladder stages this item has */
export const ladderOf = (k: KnowledgeDef) => (isShort(k) ? 3 : LADDER[k.kind]);
export const stageName = (k: KnowledgeDef, stage: number) => (isShort(k) ? SHORT_NAMES : STAGE_NAMES[k.kind])[stage - 1] ?? '';
const gapsOf = (k: KnowledgeDef) => (isShort(k) ? G().common.reviewSchedule.light ?? [1] : G().common.reviewSchedule[k.kind]);
const masteryDaysOf = (k: KnowledgeDef) => (isShort(k) ? 1 : cfg().masteryDays);

function freshState(day: number): ItemState {
  return { stage: 1, stageCorrect: 0, ladderDone: false, firstDay: day, lastSeen: -1, review: null, mastered: false, masteredDay: null, rusty: false,
    today: { day, correct: 0, wrong: 0, nodeDone: false, retry: false }, fsrs: null, seen: 0, right: 0 };
}
function rollDay(st: ItemState, day: number) {
  if (st.today.day !== day) st.today = { day, correct: 0, wrong: 0, nodeDone: false, retry: false };
}
const capped = (st: ItemState) => st.today.correct >= cfg().dailyCap;

/** below the start band and never seen: treated as known until checked */
export const isAssumed = (save: SaveData, k: KnowledgeDef) => !save.knowledge[k.id] && bandIdx(k.band) < bandIdx(save.learn.band);
/** an item below the start band that was started before the start band was raised, and not yet checked */
const belowStart = (save: SaveData, k: KnowledgeDef, st: ItemState) => bandIdx(k.band) < bandIdx(save.learn.band) && !st.mastered && !st.relearn;

/** does the child know this item well enough to build on it: assumed (below the start band), mastered, its ladder
    done, or at cfg.requireStage — the same test a sentence uses for its words. 故事屋 books open with it (GDD §10.17).
    @example itemKnown(save, 'w:apple') // true once 'apple' passed its first ladder stage */
export function itemKnown(save: SaveData, id: string) {
  const k = knowledgeItem(id), st = save.knowledge[id];
  if (!k) return false;
  if (!st) return isAssumed(save, k);
  if (belowStart(save, k, st)) return true;
  return st.mastered || st.ladderDone || st.stage >= Math.min(cfg().requireStage, ladderOf(k));
}

function unlocked(save: SaveData, k: KnowledgeDef) {
  if (k.kind === 'word') return true;
  return k.requires.every(r => {
    const st = save.knowledge[r], dep = knowledgeItem(r);
    if (!st) return !!dep && isAssumed(save, dep);
    if (dep && belowStart(save, dep, st)) return true; // half-learnt before the start band was raised: counts as known
    return st.mastered || st.ladderDone || st.stage >= Math.min(cfg().requireStage, dep ? ladderOf(dep) : 3);
  });
}

export interface Pick { item: KnowledgeDef; state: ItemState | null; source: Source }

/** checks of "probably known" items still allowed today */
function checksUsed(save: SaveData, day: number) { return save.learn.checkDay === day ? save.learn.checks : 0; }
function checksLeft(save: SaveData, day: number) {
  const L = save.learn;
  if (L.checkDay !== day) return cfg().checkPerDay;
  return Math.max(0, cfg().checkPerDay - L.checks);
}

/** every askable item today, in priority order */
export function queue(save: SaveData, day: number, nowMs: number): Pick[] {
  const nodes: [number, Pick][] = [], longterm: [number, Pick][] = [], learning: [number, Pick][] = [], relearn: [number, Pick][] = [], practice: [number, Pick][] = [];
  const oldChecks: Pick[] = [];
  const start = bandIdx(save.learn.band);
  let startAnswersToday = 0; // answers today on items at or above the start band: easier checks come 1 per cfg.checkEvery of these
  for (const [id, st] of Object.entries(save.knowledge)) {
    const item = knowledgeItem(id);
    if (!item) continue;
    rollDay(st, day);
    if (bandIdx(item.band) >= start) startAnswersToday += st.today.correct + st.today.wrong;
    if (capped(st)) continue;
    // started before the start band was raised (e.g. 小学 words, then the child placed at 雅思): one check, not the whole ladder
    if (!st.review && belowStart(save, item, st)) { oldChecks.push({ item, state: st, source: 'check' }); continue; }
    if (st.mastered) {
      if (st.fsrs && cardDueMs(st.fsrs) <= nowMs && st.today.correct === 0 && st.today.wrong === 0) longterm.push([cardDueMs(st.fsrs), { item, state: st, source: 'longterm' }]);
      else practice.push([st.lastSeen, { item, state: st, source: 'practice' }]);
    } else if (st.review) {
      if (st.review.dueDay <= day && !st.today.nodeDone) nodes.push([st.review.dueDay, { item, state: st, source: 'review' }]);
      else practice.push([st.lastSeen, { item, state: st, source: 'practice' }]);
    } else (bandIdx(item.band) < start ? relearn : learning).push([(st.today.retry ? -1e9 : 0) + st.lastSeen, { item, state: st, source: 'learning' }]);
  }
  const by = (a: [number, Pick], b: [number, Pick]) => a[0] - b[0];
  const order = (a: KnowledgeDef, b: KnowledgeDef) => bandIdx(a.band) - bandIdx(b.band) || (a.kind === 'word' ? 1 : 0) - (b.kind === 'word' ? 1 : 0) || a.order - b.order;
  const unseen = allKnowledge().filter(k => !save.knowledge[k.id] && unlocked(save, k));
  // a few easier items a day: from the band just below the start first (most likely to have gaps)
  // closest band first (a 雅思 learner is checked on 六级, not on "cat"); within a band, half-learnt old items first
  const checks = [...oldChecks, ...unseen.filter(k => bandIdx(k.band) < start).map(item => ({ item, state: null, source: 'check' as Source }))]
    .sort((a, b) => bandIdx(b.item.band) - bandIdx(a.item.band) || (a.state ? 0 : 1) - (b.state ? 0 : 1) || a.item.order - b.item.order)
    .slice(0, checksLeft(save, day));
  // the day's new words are capped: past it, new sentences on recent words first, and no new words
  const full = newWordsToday(save, day) >= newWordCap(save.learn.band);
  const recent = new Set(Object.entries(save.knowledge).filter(([id, st]) => day - st.firstDay < RECENT_DAYS && knowledgeItem(id)?.kind === 'word').map(([id]) => id));
  const near = (k: KnowledgeDef) => (k.kind !== 'word' && k.requires.some(r => recent.has(r)) ? 0 : 1);
  const fresh = unseen.filter(k => bandIdx(k.band) >= start && !(full && k.kind === 'word'))
    .sort((a, b) => (full ? near(a) - near(b) : 0) || order(a, b)).map(item => ({ item, state: null, source: 'new' as Source }));
  const picks = (a: [number, Pick][]) => a.sort(by).map(x => x[1]);
  if (full) {
    // past the cap: recently learnt words (ladder done, not due) are drilled in their sentences before the old practice
    const drill: Pick[] = [], rest: [number, Pick][] = [];
    for (const x of practice) (x[1].item.kind === 'word' && recent.has(x[1].item.id) ? drill.push({ ...x[1], source: 'drill' }) : rest.push(x));
    practice.length = 0; practice.push(...rest);
    const lead = [...picks(nodes), ...picks(longterm)];
    return [...lead, ...picks(learning), ...fresh, ...drill.sort((a, b) => (a.state?.lastSeen ?? 0) - (b.state?.lastSeen ?? 0)), ...checks, ...picks(relearn), ...picks(practice)];
  }
  // the start band leads; an easier check is mixed in once per cfg.checkEvery start-band items (and fills in when nothing else is left)
  const checkTurn = checksUsed(save, day) < Math.floor(startAnswersToday / cfg().checkEvery);
  const lead = [...picks(nodes), ...picks(longterm)];
  return checkTurn
    ? [...lead, ...checks, ...picks(learning), ...fresh, ...picks(relearn), ...picks(practice)]
    : [...lead, ...picks(learning), ...fresh, ...checks, ...picks(relearn), ...picks(practice)];
}

/** the next question; `avoid` skips the item just asked when anything else is available */
/* 错题重出 (2026-12-13): a question answered wrong comes back next — the same question, its options shuffled — until it
   is answered right, wherever the next question is asked (battle, chest, egg, trial). Kept for this session only. */
let retryQ: Question | null = null;
/** tell the engine how a question went: wrong → it is asked again next; right → the retry (if it was this one) is over */
export function noteAnswer(q: Question, correct: boolean): void {
  if (!correct) retryQ = q;
  else if (retryQ && retryQ.itemId === q.itemId) retryQ = null;
}
/** the question waiting to be asked again, if any (for tests) */
export const pendingRetry = () => retryQ;
/** forget the waiting retry (tests, or a different save) */
export const clearRetry = () => { retryQ = null; };
/** the retry question with its options / tiles in a new order */
function reshuffled(q: Question, rng: Rng): Question {
  const mix = <T>(a: T[]) => rng.shuffle(a);
  if (q.options && q.optionsZh && q.optionsZh.length === q.options.length) {
    const pairs = mix(q.options.map((o, i) => [o, q.optionsZh![i]] as const));
    return { ...q, options: pairs.map(p => p[0]), optionsZh: pairs.map(p => p[1]) };
  }
  return { ...q, ...(q.options ? { options: mix(q.options) } : {}), ...(q.tiles ? { tiles: mix(q.tiles) } : {}) };
}

export function nextQuestion(save: SaveData, day: number, nowMs: number, rng: Rng, avoid?: string): Question | null {
  if (retryQ && knowledgeItem(retryQ.itemId)) return reshuffled(retryQ, rng);
  const q = queue(save, day, nowMs);
  let pick = q.find(p => p.item.id !== avoid) ?? q[0];
  const kinds = kindOrder(save);
  if (!pick) {
    // everything is rested for today: an extra round (small reward) so battles never stall; the kind asked longest ago first
    const all = Object.keys(save.knowledge).map(id => knowledgeItem(id)!).filter(Boolean);
    if (!all.length) return null;
    const known = all.filter(k => k.id !== avoid).length ? all.filter(k => k.id !== avoid) : all;
    const kind = kinds.find(k => known.some(x => x.kind === k));
    const item = rng.pick(known.filter(x => x.kind === kind));
    pick = { item, state: save.knowledge[item.id], source: 'extra' };
  }
  // 三类混出: after cfg.mixRun answers of one kind in a row, another kind (the one asked longest ago) when one is askable
  const run = cfg().mixRun ?? 2, ev = save.stats.events;
  let forced = false;
  if (run > 0 && pick.source !== 'extra' && ev.length >= run && ev.slice(-run).every(e => knowledgeItem(e.itemId)?.kind === pick!.item.kind)) {
    for (const k of kinds) {
      if (k === pick.item.kind) continue;
      const other = q.find(p => p.item.id !== avoid && p.item.kind === k);
      if (other) { pick = other; forced = true; break; }
    }
  }
  // 拼写穿插: every cfg.spellEvery questions, a word already met comes back as a spelling question (not when the mix just turned away from words)
  if (spellDue(save) && !(forced && pick.item.kind !== 'word')) {
    const sp = pick.item.kind === 'word' && pick.state && spellable(pick.item) ? pick
      : q.slice(0, 12).find(p => p.item.id !== avoid && p.item.kind === 'word' && p.state && p.source !== 'check' && spellable(p.item));
    if (sp) return questionFor(sp, rng, { spell: true });
  }
  return questionFor(pick, rng);
}
/** the three kinds, the one asked longest ago (or never) first, from the answer log */
export function kindOrder(save: SaveData): Kind[] {
  const ev = save.stats.events, at: Record<Kind, number> = { word: -1, sentence: -1, grammar: -1 };
  ev.forEach((e, i) => { const k = knowledgeItem(e.itemId)?.kind; if (k) at[k] = i; });
  return (['word', 'sentence', 'grammar'] as Kind[]).sort((a, b) => at[a] - at[b]);
}
/** 难度积分 (2026-12-12): how much harder this item / question type is than a plain word question — the kind
    (word 1, sentence 1.5, grammar 2), the band (+bandStep per band above 小学低) and spelling or building a sentence
    (× hardType). The question type is the device's word, so it only ever moves the reward by hardType.
    @example pointsMul(knowledgeItem('g:be_am')!, 'gram.make') // 2 × 1 × 1.3 = 2.6 */
export function pointsMul(item: KnowledgeDef, type: string): number {
  const d = cfg().pointsDifficulty;
  if (!d) return 1;
  const hard = SPELL_TYPES.includes(type) || /arrange|make|build|spell/.test(type);
  return (d.kind[item.kind] ?? 1) * (1 + d.bandStep * Math.max(0, bandIdx(item.band))) * (hard ? d.hardType : 1);
}
/** a right answer's points after the difficulty: base × pointsMul, at least pointsDifficulty.min */
function scaled(base: number, item: KnowledgeDef, type: string) {
  const min = cfg().pointsDifficulty?.min ?? 0;
  return Math.max(min, Math.round(base * pointsMul(item, type)));
}
/** 拼写穿插 (2026-12-12, user: spelling should come back every few questions): true when the last cfg.spellEvery (4)
    answers had no spelling question in them */
export function spellDue(save: SaveData): boolean {
  const every = cfg().spellEvery ?? 4, ev = save.stats.events;
  if (every <= 0 || ev.length < every) return false;
  for (let i = ev.length - 1; i >= ev.length - every; i--) if (SPELL_TYPES.includes(ev[i].questionType)) return false;
  return true;
}
/** the question for one pick (also used by the trials, which pick their own items) */
export function questionFor(pick: Pick, rng: Rng, opts: { spell?: boolean } = {}): Question {
  const st = pick.state, L = ladderOf(pick.item);
  // a check asks one mid-ladder question; reviews rotate over the upper stages
  // a drill takes the word's sentence steps (core: fill the blank / meaning in the sentence / build it; short: the last two)
  const stage = pick.source === 'check' ? Math.min(L, 2) : !st ? 1 : pick.source === 'learning' ? st.stage
    : pick.source === 'drill' ? (L >= 6 ? 4 + (st.seen % 3) : 2 + (st.seen % 2))
    : Math.max(1, L - 2) + (st.seen % Math.min(3, L));
  return buildQuestion(pick.item, Math.min(L, stage), pick.source, rng, opts);
}

export interface AnswerResult {
  correct: boolean; points: number; source: Source;
  events: ('stageUp' | 'ladderDone' | 'nodePassed' | 'nodeFailed' | 'mastered' | 'rankUp' | 'rusty' | 'new' | 'known' | 'firstType')[];
  stage: number; node: number; rank: number;
  /** 学识喷泉: set (to the question type) when this was the first right answer to that type (shown with a fountain, no extra reward) */
  firstType?: string;
}

export function answer(save: SaveData, q: Question, correct: boolean, day: number, nowMs: number): AnswerResult {
  const c = cfg();
  const ev: AnswerResult['events'] = [];
  const item = knowledgeItem(q.itemId)!;
  let st = save.knowledge[q.itemId];
  if (q.source === 'check' && !st) {
    // a "probably known" item: right = known; wrong = start learning it
    const L = save.learn;
    if (L.checkDay !== day) { L.checkDay = day; L.checks = 0; }
    L.checks++;
    st = save.knowledge[q.itemId] = freshState(day);
    st.seen = 1; st.lastSeen = nowMs;
    let points = 0;
    if (correct) {
      Object.assign(st, { assumed: true, mastered: true, masteredDay: day, ladderDone: true, stage: ladderOf(item), fsrs: startCard(nowMs), right: 1 });
      st.today.correct = 1; ev.push('known'); points = scaled(c.points.review, item, q.type);
    } else { st.today.wrong = 1; st.today.retry = true; st.relearn = true; ev.push('new'); } // missed: learn it, no more checks
    save.currencies.points += points;
    save.stats.answered++; if (correct) save.stats.correct++;
    return { correct, points, source: 'check', events: ev, stage: st.stage, node: 0, rank: save.rank };
  }
  if (q.source === 'check' && st) {
    // a half-learnt item below the start band: right = known; wrong = learn it properly from where it was
    const L = save.learn;
    if (L.checkDay !== day) { L.checkDay = day; L.checks = 0; }
    L.checks++;
    rollDay(st, day);
    st.seen++; st.lastSeen = nowMs;
    let points = 0;
    if (correct) {
      // learnt here before the start band was raised (right answers or a stage climbed): it still counts as learnt
      const learnt = st.right > 0 || st.stage > 1 || st.ladderDone || !!st.review;
      Object.assign(st, { assumed: !learnt, mastered: true, masteredDay: day, ladderDone: true, review: null, stage: ladderOf(item), fsrs: startCard(nowMs) });
      st.right++; st.today.correct++; ev.push('known'); points = scaled(c.points.review, item, q.type);
    } else { st.relearn = true; st.today.wrong++; st.today.retry = true; }
    save.currencies.points += points;
    save.stats.answered++; if (correct) save.stats.correct++;
    return { correct, points, source: 'check', events: ev, stage: st.stage, node: 0, rank: save.rank };
  }
  if (!st) { st = save.knowledge[q.itemId] = freshState(day); ev.push('new'); }
  rollDay(st, day);
  const decay = c.decay[Math.min(st.today.correct, c.decay.length - 1)];
  let points = 0;
  st.seen++; st.lastSeen = nowMs;
  const L = ladderOf(item);
  const g = gapsOf(item);

  if (q.source === 'extra') {
    if (correct) st.right++;
  } else if (correct) {
    st.today.correct++; st.right++;
    const base = q.source === 'new' ? c.points.new : q.source === 'learning' ? c.points.learning : c.points.review;
    points += base * decay;
    if (q.source === 'new' || q.source === 'learning') {
      st.stageCorrect++;
      if (st.stageCorrect >= c.stageUp) {
        st.stageCorrect = 0;
        if (st.stage < L) { st.stage++; ev.push('stageUp'); }
        else {
          st.ladderDone = true; ev.push('ladderDone');
          st.review = { node: 0, lastPassDay: day, dueDay: day + g[0] };
        }
      }
    } else if (q.source === 'review' && st.review) {
      st.today.nodeDone = true;
      st.review.node++;
      st.review.lastPassDay = day;
      ev.push('nodePassed');
      points += c.points.nodeBase * st.review.node;
      if (st.review.node >= g.length) {
        if (day - st.firstDay >= masteryDaysOf(item)) {
          st.mastered = true; st.masteredDay = day; ev.push('mastered');
          points += c.points.mastered * (isShort(item) ? c.shortMasteredMul : 1);
          st.fsrs = startCard(nowMs);
        } else {
          // every node passed but not yet masteryDays after the first day: one more check on that day
          st.review.node = g.length - 1;
          st.review.dueDay = st.firstDay + masteryDaysOf(item);
        }
      } else st.review.dueDay = day + g[st.review.node];
    } else if (q.source === 'longterm' && st.fsrs) {
      st.fsrs = reviewCard(st.fsrs, true, nowMs);
      st.rusty = false;
    }
  } else {
    st.today.wrong++;
    if (q.source === 'new' || q.source === 'learning') st.today.retry = true;
    else if (q.source === 'review' && st.review) {
      st.today.nodeDone = true;
      st.review.node = Math.max(0, st.review.node - c.fallback);
      st.review.lastPassDay = day;
      st.review.dueDay = day + g[st.review.node];
      ev.push('nodeFailed');
    } else if (q.source === 'longterm' && st.fsrs) {
      st.fsrs = reviewCard(st.fsrs, false, nowMs);
      st.rusty = true; ev.push('rusty');
    }
  }
  if (correct) st.today.retry = false;

  // 难度积分: harder kinds, bands and question types pay more; a rested-item round pays a little; a right answer never pays 0
  if (correct) points = scaled(q.source === 'extra' ? c.pointsDifficulty?.extra ?? 0 : points, item, q.type);
  // rank
  const r = rankIndex(save);
  if (r > save.rank) { save.rank = r; ev.push('rankUp'); points += c.points.rankUp; }
  points = Math.round(points);
  save.currencies.points += points;
  save.stats.answered++; if (correct) save.stats.correct++;
  return { correct, points, source: q.source, events: ev, stage: st.stage, node: st.review?.node ?? 0, rank: save.rank };
}

/* ---- counts, ranks and gates ---- */
/** mastered items; `learnt` leaves out the ones only checked as already known (the rank counts what was learnt here) */
export function masteredCount(save: SaveData, gate: { kind?: Kind; tag?: string; band?: string } = {}, learnt = false) {
  let n = 0;
  for (const [id, st] of Object.entries(save.knowledge)) {
    if (!st.mastered || (learnt && st.assumed)) continue;
    const k = knowledgeItem(id);
    if (!k || (gate.kind && k.kind !== gate.kind) || (gate.band && k.band !== gate.band) || (gate.tag && !(k.kind === 'word' && k.tags.includes(gate.tag)))) continue;
    n++;
  }
  return n;
}
/** words learnt in this game: through the learning ladder (or further), never the ones only checked or assumed as
   already known from the placement. Skill gates count this number only, never particular words (GDD §5), so a child
   who starts at a higher band is not held back or pushed ahead by which words that band already covers. */
export function learntWords(save: SaveData) {
  let n = 0;
  for (const [id, st] of Object.entries(save.knowledge)) {
    if (st.assumed || !(st.ladderDone || st.review || st.mastered)) continue;
    if (knowledgeItem(id)?.kind === 'word') n++;
  }
  return n;
}
export function rankIndex(save: SaveData) {
  const w = masteredCount(save, { kind: 'word' }, true), s = masteredCount(save, { kind: 'sentence' }, true), g = masteredCount(save, { kind: 'grammar' }, true);
  let r = 0;
  G().common.ranks.forEach((rk, i) => { if (w >= rk.words && s >= rk.sentences && g >= rk.grammar) r = i; });
  return r;
}
export const rankName = (i: number) => G().common.ranks[i]?.name ?? '';
export const rankIdx = (id: string) => Math.max(0, G().common.ranks.findIndex(r => r.id === id));
export function gateMet(save: SaveData, gate: KnowledgeGate | null) {
  return !gate || masteredCount(save, gate) >= gate.mastered;
}
export function gateText(gate: KnowledgeGate | null) {
  if (!gate) return '';
  const what = gate.tag ? ({ animals: '动物', colors: '颜色', numbers: '数字', greetings: '问候', nature: '自然', food: '食物', feelings: '感受', actions: '动作' }[gate.tag] ?? gate.tag) + '单词'
    : gate.kind === 'sentence' ? '句型' : gate.kind === 'grammar' ? '语法' : '单词';
  return `需要掌握 ${gate.mastered} 个${what}`;
}

/** progress for the learning screen: what the child sees grow every day before anything is mastered */
export function summary(save: SaveData, day: number) {
  const out = { learning: 0, reviewing: 0, mastered: 0, dueToday: 0, nodes: [0, 0, 0, 0, 0, 0], byKind: { word: [0, 0, 0], sentence: [0, 0, 0], grammar: [0, 0, 0] } as Record<Kind, number[]> };
  for (const [id, st] of Object.entries(save.knowledge)) {
    const k = knowledgeItem(id);
    if (!k) continue;
    const bucket = st.mastered ? 2 : st.review ? 1 : 0;
    out.byKind[k.kind][bucket]++;
    if (st.mastered) out.mastered++;
    else if (st.review) { out.reviewing++; out.nodes[Math.min(5, st.review.node)]++; if (st.review.dueDay <= day) out.dueToday++; }
    else out.learning++;
  }
  return out;
}
/** each band: items in it, mastered (learnt + known), being learnt, and still "probably known" */
export function bandProgress(save: SaveData) {
  return G().knowledge.bands.map(b => {
    const items = allKnowledge().filter(k => k.band === b.id);
    let mastered = 0, learning = 0, assumed = 0;
    for (const k of items) { const st = save.knowledge[k.id]; if (st?.mastered) mastered++; else if (st) learning++; else if (isAssumed(save, k)) assumed++; }
    return { band: b, total: items.length, mastered, learning, assumed };
  });
}
export const nextRank = (save: SaveData) => G().common.ranks[save.rank + 1] ?? null;
