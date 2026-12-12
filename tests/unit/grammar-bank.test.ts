/* Grammar points and the hand-written exam words (GDD §4.7, §4.12). */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent } from './helpers';
import { G, knowledgeItem } from '../../src/core/data/content';
import { buildQuestion } from '../../src/core/learn/questions';
import { makeRng } from '../../src/core/rng';

beforeAll(() => loadTestContent());

describe('grammar points', () => {
  it('covers 小学 to 高中 with about 35 points', () => {
    const g = G().knowledge.grammar;
    expect(g.length).toBeGreaterThanOrEqual(35);
    for (const band of ['p1', 'p2', 'p3', 'm', 'h']) expect(g.some(x => x.band === band), band).toBe(true);
  });

  it('waits for a word of its own band, so a child starting at that band does not get them all at once', () => {
    for (const g of G().knowledge.grammar.filter(x => x.band !== 'p1')) {
      expect(g.requires.length, g.id).toBe(1);
      expect(knowledgeItem(g.requires[0])?.band, g.id).toBe(g.band);
    }
  });
});

describe('grammar help (tip, lesson card, why)', () => {
  it('every point has a tip, a lesson with a 口诀 line, and a why for each wrong sentence, choice and make row', () => {
    for (const g of G().knowledge.grammar) {
      expect(g.tip.length, g.id).toBeGreaterThan(5);
      expect(g.lesson.length, g.id).toBeGreaterThanOrEqual(4);
      expect(g.lesson[0], g.id).toMatch(/^口诀/);
      expect(g.wrongWhy.length, g.id).toBe(g.wrongs.length);
      for (const c of g.choices) expect(c.why, `${g.id}: ${c.q}`).not.toBe('');
      for (const m of g.make) expect(m.why, `${g.id}: ${m.zh}`).not.toBe('');
    }
  });

  it('each grammar question shows the tip, carries the lesson, and explains the answer', () => {
    const rng = makeRng(5);
    for (const g of G().knowledge.grammar) for (const stage of [1, 2, 3]) {
      const q = buildQuestion(g, stage, 'learning', rng);
      expect(q.prompt.explain, `${g.id} ${stage}`).toBe(`💡 ${g.tip}`);
      expect(q.lesson?.lines, `${g.id} ${stage}`).toEqual(g.lesson);
      expect(q.why, `${g.id} ${stage}`).toBeTruthy();
      // pick the right sentence: each wrong option says what is wrong with it
      if (stage === 1) for (const o of q.options!.filter(o => o !== q.answer)) expect(q.whyOf?.[o], `${g.id}: ${o}`).toBeTruthy();
    }
  });
});

describe('hand-written exam words', () => {
  const written = () => G().knowledge.words.filter(w => w.tags.includes('written'));

  it('are in the bank as 中考 / 高考 words', () => {
    expect(written().length).toBeGreaterThan(600);
    for (const w of written()) expect(['p3', 'm', 'h'], w.en).toContain(w.band);
  });

  it('each example has the word where the blank and dictation questions can find it', () => {
    const rng = makeRng(3);
    for (const w of written()) {
      // the fill-the-blank stage falls back to an easier question when the word is not found in the sentence
      const q = buildQuestion(w, w.core ? 4 : 2, 'learning', rng);
      expect(['word.cloze', 'word.form', 'word.listen_cloze'], `${w.en}: ${w.example.en}`).toContain(q.type);
    }
  });
});
