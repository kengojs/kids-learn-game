/* P1 done-criterion (GDD §13): a simulated 90 days — with skipped days and wrong answers — asks and
   credits items exactly by the rules. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { initFsrs } from '../../src/core/learn/fsrs';
import { nextQuestion, answer, queue, summary, rankIndex, masteredCount, pointsMul } from '../../src/core/learn/engine';
import { buildQuestion, checkArrange } from '../../src/core/learn/questions';
import { makeRng } from '../../src/core/rng';
import { knowledgeItem, G, cfg } from '../../src/core/data/content';

beforeAll(async () => { loadTestContent(); await initFsrs(); });
const DAY = 86400000;

describe('question builder', () => {
  // every item, every stage; the bulk-imported bank (thousands of words) once each, the hand-made items four times
  const bulk = (k: { kind: string; tags?: string[] }) => k.kind === 'word' && !!k.tags?.includes('ecdict');
  it('builds every stage of every item, and the answer is reachable', () => {
    const rng = makeRng(1);
    const all = [...G().knowledge.words, ...G().knowledge.sentences, ...G().knowledge.grammar];
    for (const k of all) for (let st = 1; st <= ({ word: 6, sentence: 4, grammar: 3 })[k.kind]; st++) for (let n = 0; n < (bulk(k) ? 1 : 4); n++) {
      const q = buildQuestion(k, st, 'learning', rng);
      if (q.mode === 'choice') {
        expect(q.options).toContain(q.answer);
        expect(new Set(q.options).size).toBe(q.options!.length);
        expect(q.options!.length).toBeGreaterThanOrEqual(2);
      } else {
        const pool = [...q.tiles!], picked: string[] = [];
        const parts = q.joiner === '' ? [...q.answer] : q.answer.split(' ');
        for (const p of parts) { const i = pool.indexOf(p); expect(i).toBeGreaterThanOrEqual(0); picked.push(pool.splice(i, 1)[0]); }
        expect(checkArrange(q, picked)).toBe(true);
        expect(picked.length).toBe(q.need);
      }
    }
  }, 120000);

  it('accepts "The" and "the" placed either way round in a sentence', () => {
    // arrange: a sentence whose tiles hold the same word twice, once capitalised
    const q = { mode: 'arrange', joiner: ' ', answer: 'The cat sees the dog' } as Parameters<typeof checkArrange>[0];
    // act + assert: the two "the" tiles swapped is still right; a real order mistake is still wrong
    expect(checkArrange(q, ['the', 'cat', 'sees', 'The', 'dog'])).toBe(true);
    expect(checkArrange(q, ['The', 'cat', 'sees', 'the', 'dog'])).toBe(true);
    expect(checkArrange(q, ['The', 'dog', 'sees', 'the', 'cat'])).toBe(false);
  });
});

describe('learning rules', () => {
  it('climbs a stage every 2 correct answers; wrong answers never drop a stage', () => {
    const s = freshSave(), rng = makeRng(2), day = 100;
    const q1 = nextQuestion(s, day, day * DAY, rng)!;
    expect(q1.source).toBe('new');
    answer(s, q1, true, day, day * DAY);
    const q2 = nextQuestion(s, day, day * DAY, rng)!;
    expect(q2.itemId).toBe(q1.itemId); // learning beats new
    answer(s, q2, false, day, day * DAY);
    expect(s.knowledge[q1.itemId].stage).toBe(1);
    answer(s, nextQuestion(s, day, day * DAY, rng)!, true, day, day * DAY);
    expect(s.knowledge[q1.itemId].stage).toBe(2);
  });
  it('rests an item after 3 correct answers today and decays rewards 1 / 0.5 / 0.25', () => {
    const s = freshSave(), rng = makeRng(3), day = 50;
    const pts: number[] = [], want: number[] = []; let id = '';
    for (let i = 0; i < 3; i++) {
      const q = nextQuestion(s, day, day * DAY, rng)!;
      if (i === 0) id = q.itemId; else expect(q.itemId).toBe(id);
      want.push(Math.max(cfg().pointsDifficulty?.min ?? 1, Math.round([cfg().points.new, cfg().points.learning * 0.5, cfg().points.learning * 0.25][i] * pointsMul(knowledgeItem(q.itemId)!, q.type))));
      pts.push(answer(s, q, true, day, day * DAY).points);
    }
    expect(pts).toEqual(want); // new ×1; learning ×0.5; learning ×0.25 (config points, ×2 on 2026-12-13), each × the difficulty (难度积分)
    expect(queue(s, day, day * DAY).some(p => p.item.id === id)).toBe(false);
    expect(queue(s, day + 1, (day + 1) * DAY).some(p => p.item.id === id)).toBe(true);
  });
  it('a wrong node answer falls back 2 nodes and restarts the clock', () => {
    const s = freshSave(), rng = makeRng(4);
    s.knowledge['w:cat'] = { stage: 6, stageCorrect: 0, ladderDone: true, firstDay: 0, lastSeen: 0, review: { node: 3, lastPassDay: 7, dueDay: 14 }, mastered: false, masteredDay: null, rusty: false,
      today: { day: 0, correct: 0, wrong: 0, nodeDone: false, retry: false }, fsrs: null, seen: 10, right: 10 };
    expect(queue(s, 13, 13 * DAY).find(p => p.item.id === 'w:cat')?.source).toBe('practice'); // not due yet
    const q = nextQuestion(s, 14, 14 * DAY, rng)!;
    expect(q.itemId).toBe('w:cat'); expect(q.source).toBe('review');
    const r = answer(s, q, false, 14, 14 * DAY);
    expect(r.events).toContain('nodeFailed');
    expect(s.knowledge['w:cat'].review).toEqual({ node: 1, lastPassDay: 14, dueDay: 16 });
  });
  it('all nodes passed on time on days 1/3/7/14/30 → mastered on day 30, never earlier', () => {
    const s = freshSave(), rng = makeRng(5);
    s.knowledge['w:dog'] = { stage: 6, stageCorrect: 0, ladderDone: true, firstDay: 0, lastSeen: 0, review: { node: 0, lastPassDay: 0, dueDay: 1 }, mastered: false, masteredDay: null, rusty: false,
      today: { day: 0, correct: 0, wrong: 0, nodeDone: false, retry: false }, fsrs: null, seen: 12, right: 12 };
    for (const d of [1, 3, 7, 14, 30]) {
      const q = nextQuestion(s, d, d * DAY, rng, undefined)!;
      expect(q.itemId).toBe('w:dog'); expect(q.source).toBe('review');
      const r = answer(s, q, true, d, d * DAY);
      expect(r.events.includes('mastered')).toBe(d === 30);
    }
    expect(s.knowledge['w:dog'].fsrs).toBeTruthy();
  });
  it('practice on a not-due day does not move the node', () => {
    const s = freshSave(), rng = makeRng(6);
    s.knowledge['w:pig'] = { stage: 6, stageCorrect: 0, ladderDone: true, firstDay: 0, lastSeen: 0, review: { node: 2, lastPassDay: 3, dueDay: 7 }, mastered: false, masteredDay: null, rusty: false,
      today: { day: 0, correct: 0, wrong: 0, nodeDone: false, retry: false }, fsrs: null, seen: 12, right: 12 };
    const q = buildQuestion(knowledgeItem('w:pig')!, 6, 'practice', rng);
    answer(s, q, true, 5, 5 * DAY);
    expect(s.knowledge['w:pig'].review!.node).toBe(2);
  });
});

describe('90-day simulation', () => {
  it('follows the Ebbinghaus mastery rules with skipped days and mistakes', () => {
    const s = freshSave(), rng = makeRng(2026), child = makeRng(99);
    const start = 20000;
    const passes: Record<string, number[]> = {};
    const correctToday: Record<string, number> = {};
    let masteredSeen = 0, rankUps = 0;
    for (let d = 0; d < 90; d++) {
      const day = start + d;
      if (child.chance(0.25)) continue; // skipped day
      for (const k in correctToday) delete correctToday[k];
      const n = child.int(15, 45);
      let last: string | undefined;
      for (let i = 0; i < n; i++) {
        const now = day * DAY + i * 60000;
        const due = queue(s, day, now).filter(p => p.source === 'review' && p.item.id !== last);
        const q = nextQuestion(s, day, now, rng, last)!;
        expect(q).toBeTruthy();
        if (due.length) expect(q.source).toBe('review'); // due nodes always come first
        const st = s.knowledge[q.itemId];
        if (q.source === 'review') { expect(st.review!.dueDay).toBeLessThanOrEqual(day); expect(st.ladderDone).toBe(true); }
        if (q.source === 'learning') expect(st.ladderDone).toBe(false);
        const right = child.chance(0.85);
        const before = st?.review?.node ?? 0;
        const r = answer(s, q, right, day, now);
        if (right && q.source !== 'extra') {
          correctToday[q.itemId] = (correctToday[q.itemId] ?? 0) + 1;
          expect(correctToday[q.itemId]).toBeLessThanOrEqual(3); // daily cap
        }
        if (r.events.includes('nodePassed')) (passes[q.itemId] ??= []).push(day);
        if (r.events.includes('nodeFailed')) expect(s.knowledge[q.itemId].review!.node).toBe(Math.max(0, before - 2));
        if (r.events.includes('mastered')) {
          masteredSeen++;
          const m = s.knowledge[q.itemId];
          expect(day - m.firstDay).toBeGreaterThanOrEqual(30);
          expect(passes[q.itemId].length).toBeGreaterThanOrEqual(5);
          expect(d).toBeGreaterThanOrEqual(30);
        }
        if (r.events.includes('rankUp')) rankUps++;
        last = q.itemId;
      }
    }
    const sum = summary(s, start + 90);
    expect(masteredSeen).toBeGreaterThan(0);
    expect(sum.mastered).toBe(masteredSeen);
    expect(masteredCount(s)).toBe(masteredSeen);
    expect(rankIndex(s)).toBe(s.rank);
    for (const st of Object.values(s.knowledge)) if (st.mastered) expect(st.ladderDone).toBe(true);
    console.log('90 days:', JSON.stringify({ mastered: sum.mastered, reviewing: sum.reviewing, learning: sum.learning, rank: s.rank, rankUps, points: s.currencies.points, byKind: sum.byKind }));
  }, 120000); // ~2000 questions over a 4000-word bank
});
