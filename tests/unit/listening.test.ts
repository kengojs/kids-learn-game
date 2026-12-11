/* Listening questions (GDD §4.2): hear a word → pick the meaning, hear a sentence → pick the meaning,
   hear a sentence → spell the missing word. They hide the English they test, and are never built
   when nothing can be heard (no voice, sound off). */
import { describe, it, expect, afterEach, beforeAll } from 'vitest';
import { loadTestContent } from './helpers';
import { G } from '../../src/core/data/content';
import { buildQuestion, setHearable, checkArrange, type Question } from '../../src/core/learn/questions';
import { makeRng } from '../../src/core/rng';

beforeAll(() => loadTestContent());

const LISTEN = ['word.listen_meaning', 'word.listen_sentence', 'word.listen_spell', 'sent.listen_meaning'];

/** many questions over the hand-made and bulk words and sentences at the stages that can listen */
function sample(): Question[] {
  const rng = makeRng(7), out: Question[] = [];
  const words = G().knowledge.words.filter((_, i) => i % 13 === 0);
  for (const w of words) for (const st of w.core ? [2, 3, 5] : [3]) for (let n = 0; n < 3; n++) out.push(buildQuestion(w, st, 'learning', rng));
  for (const s of G().knowledge.sentences) for (let n = 0; n < 4; n++) out.push(buildQuestion(s, 2, 'learning', rng));
  return out;
}

describe('listening questions', () => {
  afterEach(() => setHearable(() => true));

  it('all three kinds show up, and each one is heard, not read', () => {
    const qs = sample();
    for (const t of LISTEN) expect(qs.some(q => q.type === t), t).toBe(true);
    for (const q of qs.filter(x => LISTEN.includes(x.type))) {
      expect(q.prompt.listen).toBe(true);
      expect(q.prompt.speak).toBeTruthy();
      if (q.type === 'word.listen_spell') {
        // the sentence is shown with the word blanked out; the tiles spell the word heard there
        expect(q.prompt.en).toContain('___');
        expect(q.prompt.en!.toLowerCase().split(/\s+/)).not.toContain(q.answer.toLowerCase());
        expect(q.prompt.speak!.includes(q.answer)).toBe(true);
        const pool = [...q.tiles!], picked = [...q.answer].map(c => pool.splice(pool.indexOf(c), 1)[0]);
        expect(checkArrange(q, picked)).toBe(true);
      } else {
        expect(q.prompt.en).toBeUndefined();
        expect(q.options).toContain(q.answer);
      }
    }
  }, 30000);

  it('a picture always comes with its Chinese meaning (hear → pick the picture, picture → which word)', () => {
    const rng = makeRng(11), qs: Question[] = [];
    for (const w of G().knowledge.words.filter(x => x.core && x.emoji)) for (let n = 0; n < 6; n++) qs.push(buildQuestion(w, 2, 'learning', rng));
    const pics = qs.filter(q => q.type === 'word.listen');
    expect(pics.length).toBeGreaterThan(0);
    for (const q of pics) {
      expect(q.optionsZh).toHaveLength(q.options!.length);
      for (const zh of q.optionsZh!) expect(zh).toBeTruthy();
      const w = G().knowledge.words.find(x => x.id === q.itemId)!;
      expect(q.optionsZh![q.options!.indexOf(q.answer)]).toBe(w.zh.split('；')[0]);
    }
    for (const q of qs.filter(x => x.type === 'word.pick_word' && x.prompt.emoji)) expect(q.prompt.zh).toBeTruthy();
  }, 30000);

  it('is never asked when nothing can be heard', () => {
    setHearable(() => false);
    expect(sample().some(q => LISTEN.includes(q.type) || q.type === 'word.listen')).toBe(false);
  }, 30000);
});
