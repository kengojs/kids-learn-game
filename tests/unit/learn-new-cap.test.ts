/* 2026-12-12 learning rules (GDD §4): a daily new-word cap with sentence drills after it, and a 重新定级 that keeps
   what was learnt. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { allKnowledge } from '../../src/core/data/content';
import { answer, learntWords, newWordCap, newWordsToday, nextQuestion, queue } from '../../src/core/learn/engine';
import { makeRng } from '../../src/core/rng';
import { initFsrs } from '../../src/core/learn/fsrs';

beforeAll(async () => { loadTestContent(); await initFsrs(); });
const DAY = 100, NOW = DAY * 86400000;

/** start `n` new words today by answering their first question right */
function learnNew(s: ReturnType<typeof freshSave>, n: number) {
  for (let i = 0; i < n; i++) {
    const p = queue(s, DAY, NOW).find(x => x.source === 'new' && x.item.kind === 'word')!;
    answer(s, { itemId: p.item.id, source: 'new', type: 'word.meet' } as never, true, DAY, NOW + i);
  }
}

describe('daily new-word cap', () => {
  it('offers no new words once the cap is reached', () => {
    const s = freshSave();
    s.learn.band = 'p1';
    learnNew(s, newWordCap('p1'));

    expect(newWordsToday(s, DAY)).toBe(newWordCap('p1'));
    expect(queue(s, DAY, NOW).some(p => p.source === 'new' && p.item.kind === 'word')).toBe(false);
  });

  it('still offers new words below the cap', () => {
    const s = freshSave();
    s.learn.band = 'p1';
    learnNew(s, 2);
    expect(queue(s, DAY, NOW).some(p => p.source === 'new' && p.item.kind === 'word')).toBe(true);
  });

  it('drills recently learnt words in sentence questions past the cap', () => {
    const s = freshSave();
    s.learn.band = 'p1';
    learnNew(s, newWordCap('p1'));
    const id = Object.keys(s.knowledge)[0];
    Object.assign(s.knowledge[id], { ladderDone: true, mastered: true, masteredDay: DAY, today: { day: DAY, correct: 0, wrong: 0, nodeDone: false, retry: false } });

    const drill = queue(s, DAY, NOW).find(p => p.source === 'drill');

    expect(drill?.item.id).toBe(id);
    const q = nextQuestion({ ...s, knowledge: { [id]: s.knowledge[id] } } as never, DAY, NOW, makeRng(1));
    expect(q).not.toBeNull();
  });
});

describe('regrade keeps learnt words', () => {
  it('keeps a half-learnt word counted as learnt after a raised band check', () => {
    const s = freshSave();
    s.learn.band = 'p1';
    const w = allKnowledge().find(k => k.kind === 'word' && k.band === 'p1' && k.core)!;
    answer(s, { itemId: w.id, source: 'new', type: 'word.meet' } as never, true, DAY, NOW);
    s.knowledge[w.id].stage = 3;
    s.learn.band = 'm'; // 重新定级 to 初中

    answer(s, { itemId: w.id, source: 'check', type: 'word.pick_meaning' } as never, true, DAY + 1, NOW + 86400000);

    expect(s.knowledge[w.id].mastered).toBe(true);
    expect(s.knowledge[w.id].assumed).toBe(false);
    expect(learntWords(s)).toBeGreaterThanOrEqual(1);
  });
});
