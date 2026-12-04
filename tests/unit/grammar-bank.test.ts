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
      expect(q.type, `${w.en}: ${w.example.en}`).toBe('word.cloze');
    }
  });
});
