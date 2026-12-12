/* The graded word bank (GDD §4.7–4.9): bands, the start band and checks of easier items, core vs other words,
   sentences that wait for their words, fill-the-blank questions, and the placement test. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { initFsrs } from '../../src/core/learn/fsrs';
import { queue, answer, questionFor, rankIndex, masteredCount, ladderOf, nextQuestion } from '../../src/core/learn/engine';
import { buildQuestion } from '../../src/core/learn/questions';
import { startPlacement, placementQuestion, placementAnswer, DONT_KNOW } from '../../src/core/learn/placement';
import { makeRng } from '../../src/core/rng';
import { G, cfg, knowledgeItem, bandIdx } from '../../src/core/data/content';
import type { WordDef } from '../../src/core/data/types';

beforeAll(async () => { loadTestContent(); await initFsrs(); });
const DAY = 86400000;

describe('graded word bank', () => {
  it('every band has words, from 小学 to 雅思, and the higher bands mix core and other words', () => {
    const bands = G().knowledge.bands.map(b => b.id);
    expect(bands).toEqual(['p1', 'p2', 'p3', 'm', 'h', 'c4', 'c6', 'ielts']);
    for (const b of bands) expect(G().knowledge.words.filter(w => w.band === b).length).toBeGreaterThanOrEqual(15);
    expect(G().knowledge.words.filter(w => w.band.startsWith('p')).every(w => w.core)).toBe(true);
    const m = G().knowledge.words.filter(w => w.band === 'm');
    expect(m.some(w => w.core) && m.some(w => !w.core)).toBe(true);
  });

  it('sentences are linked to their words and taken apart with meanings', () => {
    const s = G().knowledge.sentences.find(x => x.id === 's:by_bus')!;
    expect(s.requires).toEqual(expect.arrayContaining(['w:school', 'w:bus']));
    expect(s.gloss.map(g => g.en)).toEqual(s.chunks);
    expect(s.gloss.every(g => g.zh)).toBe(true);
    // a word knows the bank sentences it appears in
    expect((knowledgeItem('w:bus') as WordDef).ctx).toContain('s:by_bus');
  });

  it('new items come from the start band; a few easier items a day are checked first', () => {
    const s = freshSave(); s.learn.band = 'p3';
    const q = queue(s, 100, 100 * DAY);
    const checks = q.filter(p => p.source === 'check'), fresh = q.filter(p => p.source === 'new');
    expect(checks.length).toBe(cfg().checkPerDay);
    expect(checks.every(p => p.item.band === 'p2')).toBe(true); // the band just below first
    expect(fresh[0].item.band).toBe('p3');
    expect(fresh.every(p => bandIdx(p.item.band) >= bandIdx('p3'))).toBe(true);
  });

  it('a right check = known (mastered but not counted for the rank); a wrong one = learn it', () => {
    const s = freshSave(); s.learn.band = 'p3';
    const rng = makeRng(3), day = 100;
    const [a, b] = queue(s, day, day * DAY).filter(p => p.source === 'check');
    answer(s, questionFor(a, rng), true, day, day * DAY);
    answer(s, questionFor(b, rng), false, day, day * DAY);
    expect(s.knowledge[a.item.id]).toMatchObject({ mastered: true, assumed: true });
    expect(s.knowledge[b.item.id]).toMatchObject({ mastered: false, stage: 1, relearn: true });
    expect(queue(s, day, day * DAY).some(p => p.source === 'check' && p.item.id === b.item.id)).toBe(false); // never checked twice
    expect(masteredCount(s)).toBe(1);
    expect(masteredCount(s, {}, true)).toBe(0);
    expect(rankIndex(s)).toBe(0);
    // the day's checks run out
    expect(queue(s, day, day * DAY).filter(p => p.source === 'check').length).toBe(cfg().checkPerDay - 2);
  });

  it('raising the start band: half-learnt easy items stop leading — the start band comes first, old items are checked once', () => {
    const s = freshSave(), day = 120, now = day * DAY;
    // a child learnt some 小学低 words, then placed higher (小学中: the half-learnt words are the band just below)
    const p1 = G().knowledge.words.filter(w => w.band === 'p1').slice(0, 30);
    for (const w of p1) s.knowledge[w.id] = { stage: 3, stageCorrect: 0, ladderDone: false, firstDay: day - 3, lastSeen: now - DAY, review: null, mastered: false, masteredDay: null,
      rusty: false, today: { day: day - 1, correct: 1, wrong: 0, nodeDone: false, retry: false }, fsrs: null, seen: 3, right: 3 };
    s.learn.band = 'p2';
    const head = queue(s, day, now)[0];
    expect(head.item.band).toBe('p2');
    expect(head.source).toBe('new');
    // after three start-band items, one easier check is mixed in — and the old half-learnt words are checked first
    const rng = makeRng(8);
    for (let i = 0; i < 3; i++) { const p = queue(s, day, now + i)[0]; expect(p.item.band).toBe('p2'); answer(s, questionFor(p, rng), true, day, now + i); }
    const check = queue(s, day, now + 10)[0];
    expect(check.source).toBe('check');
    expect(check.item.band).toBe('p1');
    expect(check.state).not.toBeNull(); // half-learnt ones before unseen ones of the same band
    answer(s, questionFor(check, rng), true, day, now + 10);
    // it was learnt here before the band was raised: it stays counted as learnt (2026-12-12 重新定级 keeps records)
    expect(s.knowledge[check.item.id]).toMatchObject({ mastered: true, assumed: false });
    // a missed check: learn it properly, after the start band's items
    const next = (() => { let p; for (let i = 0; i < 3; i++) { p = queue(s, day, now + 20 + i)[0]; answer(s, questionFor(p, rng), true, day, now + 20 + i); } return queue(s, day, now + 30)[0]; })();
    expect(next.source).toBe('check');
    answer(s, questionFor(next, rng), false, day, now + 30);
    expect(s.knowledge[next.item.id]).toMatchObject({ mastered: false, relearn: true });
    const later = queue(s, day, now + 40);
    expect(later.findIndex(p => p.item.id === next.item.id)).toBeGreaterThan(later.findIndex(p => p.item.band === 'p2'));
    expect(masteredCount(s, {}, true)).toBe(1); // the checked half-learnt word counts as learnt here
    // placed at 雅思 instead: the checks come from the band just below (六级), not from "cat"
    s.learn.band = 'ielts';
    for (let i = 0; i < 3; i++) { const p = queue(s, day + 1, now + DAY + i)[0]; answer(s, questionFor(p, rng), true, day + 1, now + DAY + i); }
    expect(queue(s, day + 1, now + DAY + 10)[0]).toMatchObject({ source: 'check', item: { band: 'c6' } });
  });

  it('other (non-core) words: 3 stages, then one next-day check makes them mastered', () => {
    const s = freshSave(); s.learn.band = 'm';
    const w = G().knowledge.words.find(x => x.band === 'm' && !x.core)!;
    expect(ladderOf(w)).toBe(3);
    const rng = makeRng(4);
    let day = 200;
    for (let i = 0; i < 6; i++) answer(s, buildQuestion(w, s.knowledge[w.id]?.stage ?? 1, s.knowledge[w.id] ? 'learning' : 'new', rng), true, day, day * DAY);
    expect(s.knowledge[w.id].ladderDone).toBe(true);
    day++;
    const p = queue(s, day, day * DAY).find(x => x.item.id === w.id)!;
    expect(p.source).toBe('review');
    answer(s, questionFor(p, rng), true, day, day * DAY);
    expect(s.knowledge[w.id].mastered).toBe(true);
  });

  it('a sentence waits until its words have climbed the ladder (words below the start band count as known)', () => {
    const s = freshSave(); s.learn.band = 'p2';
    const has = () => queue(s, 300, 300 * DAY).some(p => p.item.id === 's:by_bus');
    expect(has()).toBe(false);
    for (const id of knowledgeItem('s:by_bus')!.kind === 'sentence' ? (knowledgeItem('s:by_bus') as { requires: string[] }).requires : []) {
      s.knowledge[id] = { stage: 3, stageCorrect: 0, ladderDone: false, firstDay: 300, lastSeen: 0, review: null, mastered: false, masteredDay: null, rusty: false,
        today: { day: 300, correct: 0, wrong: 0, nodeDone: false, retry: false }, fsrs: null, seen: 1, right: 1 };
    }
    expect(has()).toBe(true);
    const t = freshSave(); t.learn.band = 'p3';
    expect(queue(t, 300, 300 * DAY).some(p => p.item.id === 's:by_bus')).toBe(true);
  });

  it('fill-the-blank questions blank the word in a real sentence, with decoys of the same form', () => {
    const rng = makeRng(5);
    for (const w of G().knowledge.words) {
      const q = buildQuestion(w, w.core ? 4 : 2, 'learning', rng);
      if (q.type !== 'word.cloze') continue;
      expect(q.prompt.en).toContain('___');
      expect(q.reveal.replace(/[^a-z ]/gi, ' ')).toMatch(new RegExp(`\\b${q.answer}\\b`, 'i'));
      expect(new Set(q.options).size).toBe(q.options!.length);
    }
  }, 60000); // every word in a 4000-word bank

  it('nextQuestion starts a primary-school child on primary words', () => {
    const s = freshSave(); s.learn.band = 'p1';
    const q = nextQuestion(s, 100, 100 * DAY, makeRng(6))!;
    expect(knowledgeItem(q.itemId)!.band).toBe('p1');
  });
});

describe('placement test', () => {
  /** a child who knows every band up to `known` (index) and nothing above */
  const run = (grade: string, known: number) => {
    const p = startPlacement(grade), rng = makeRng(known * 10 + grade.length);
    let n = 0;
    while (!p.done && n < 60) {
      const q = placementQuestion(p, rng)!;
      const w = knowledgeItem(q.itemId)!;
      const pick = bandIdx(w.band) <= known ? q.answer : DONT_KNOW;
      placementAnswer(p, pick === q.answer); n++;
    }
    return { start: p.start, asked: n };
  };
  it('moves up from the picked grade until a band is not known', () => {
    expect(run('p1', 2)).toMatchObject({ start: 3 }); // knows all primary: starts at 初中
  });
  it('moves down when the picked grade is too hard', () => {
    expect(run('h', 0)).toMatchObject({ start: 1 }); // a 2nd-grader who picked 高中
  });
  it('stays when the picked grade is right, and never asks too much', () => {
    const r = run('p2', 0);
    expect(r.start).toBe(1);
    expect(r.asked).toBeLessThanOrEqual(10);
    expect(run('c6', 7).start).toBe(7); // knows everything: the top band
    expect(run('p1', -1).start).toBe(0);
  });
});
