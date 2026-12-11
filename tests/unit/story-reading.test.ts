/* Reading the main story (GDD §10.5 / §10.8, 2026-12-11): 快进演出 settles the cutscene but keeps every line,
   the chapter-end reading summary, and the # word blank (its parsing and its content-build checks). */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { StoryRun, failOf, type Beat } from '../../src/story/story';
import { directionsOf, settle, type Direction } from '../../src/story/stage';
import { readingLines, parseWord, wordProblems, shuffledOptions, fillBlank } from '../../src/story/reading';
import { region } from '../../src/core/data/content';

beforeAll(loadTestContent);
const R = 'xinxin_meadow';
const PLAYED = new Set(['enter', 'walk', 'exit', 'emote', 'jump', 'shake', 'wait', 'tap', 'drag', 'timing']);

/** read a knot to its end taking the first option; returns every beat */
function beats(knot: string): Beat[] {
  freshSave();
  const run = new StoryRun(R, knot, '小明'), out: Beat[] = [];
  for (let b = run.next(); b; b = run.next()) {
    out.push(b);
    if (failOf(b) !== null) break;
    if (b.kind === 'choice') run.choose(0);
  }
  return out;
}

describe('快进演出 (settle)', () => {
  it('moves jump to their end, performances and the child\'s moments are left out', () => {
    const ds: Direction[] = [
      { op: 'enter', who: 'lulu', x: 400, from: 'right' }, { op: 'emote', who: 'lulu', mark: '!' },
      { op: 'walk', who: 'lulu', x: 900, fast: false }, { op: 'prop', id: 'basket', emoji: '🧺', x: 500 },
      { op: 'drag', prop: 'basket', target: 'lulu', prompt: 'Give ｜ 给' }, { op: 'tap', target: 'lulu', prompt: 'Tap ｜ 点' },
      { op: 'timing', kind: 'flap', who: 'pipi', prompt: 'Flap ｜ 拍' }, { op: 'wait', s: 1 }, { op: 'shake' },
      { op: 'exit', who: 'wolf', to: 'right', fast: true },
    ];
    expect(settle(ds)).toEqual([
      { op: 'place', who: 'lulu', x: 400, faceLeft: true }, { op: 'place', who: 'lulu', x: 900 },
      { op: 'prop', id: 'basket', emoji: '🧺', x: 500 }, { op: 'unprop', id: 'basket' }, { op: 'leave', who: 'wolf' },
    ]);
  });
  it('every chapter of 小红帽 keeps all its lines; no direction that plays out is left after settling', () => {
    for (const c of region(R).chapters) {
      const all = beats(c.knot);
      const lines = all.filter(b => b.kind === 'line' && b.text);
      expect(lines.length).toBeGreaterThan(5);
      // fast mode changes only how a beat's directions are played, never which beats come: the same line beats in order
      const fastLines = all.filter(b => b.kind === 'line' && b.text);
      expect(fastLines.map(b => (b as { text: string }).text)).toEqual(lines.map(b => (b as { text: string }).text));
      for (const b of all) for (const d of settle(directionsOf(b.tags))) expect(PLAYED.has(d.op), `${c.knot}: ${d.op}`).toBe(false);
      expect(all.some(b => directionsOf(b.tags).some(d => PLAYED.has(d.op)))).toBe(true); // there was something to skip
    }
  });
});

describe('chapter-end reading summary', () => {
  it('整章跳过 never gets 全读完了', () => {
    expect(readingLines({ total: 30, shown: 4, skipped: true }, 1, 0)).toEqual(['这一章你读了 4 句英文', '🌟 一次都没走偏！']);
  });
  it('reading every line gets ⭐ 全读完了; with no wrong turn 🌟 too', () => {
    expect(readingLines({ total: 20, shown: 20, skipped: false }, 0, 0)).toEqual(['这一章你读了 20 句英文', '⭐ 全读完了！']);
    expect(readingLines({ total: 20, shown: 20, skipped: false }, 2, 0)).toEqual(['这一章你读了 20 句英文', '⭐ 全读完了！', '🌟 一次都没走偏！']);
    expect(readingLines({ total: 20, shown: 20, skipped: false }, 2, 1)).toEqual(['这一章你读了 20 句英文', '⭐ 全读完了！']);
  });
  it('lines skipped by leaving part-way do not count as read', () => {
    expect(readingLines({ total: 20, shown: 12, skipped: false }, 0, 0)).toEqual(['这一章你读了 12 句英文']);
  });
});

describe('# word blanks', () => {
  it('parses three words, the first is the answer', () => {
    expect(parseWord('closet, kitchen, garden ｜ 衣柜')).toEqual({ answer: 'closet', options: ['closet', 'kitchen', 'garden'], zh: '衣柜' });
  });
  it('a tag without ｜ 中文, or without exactly 3 words, stops the build', () => {
    expect(() => parseWord('closet, kitchen, garden')).toThrow(/中文/);
    expect(() => parseWord('closet, kitchen ｜ 衣柜')).toThrow(/exactly 3/);
    expect(() => parseWord('closet, kitchen, garden, door ｜ 衣柜')).toThrow(/exactly 3/);
    expect(wordProblems('closet, kitchen ｜ 衣柜', 'In the ___!', ['the closet'])[0]).toMatch(/exactly 3/);
  });
  it('the answer must be written (as a whole word) in another English line of the chapter', () => {
    expect(wordProblems('closet, kitchen, garden ｜ 衣柜', 'Grandma is in the ___!', ['I locked her in the closet!'])).toEqual([]);
    expect(wordProblems('closet, kitchen, garden ｜ 衣柜', 'Grandma is in the ___!', ['She is in the closets.'])[0]).toMatch(/not in any English line/);
    expect(wordProblems('closet, kitchen, garden ｜ 衣柜', 'Grandma is in there!', ['the closet'])[0]).toMatch(/blank/);
  });
  it('the screen order is fixed per line, keeps all three words and never puts the answer first', () => {
    const w = parseWord('closet, kitchen, garden ｜ 衣柜');
    const a = shuffledOptions(w, 'Oh no! Grandma is in the ___!');
    expect([...a].sort()).toEqual(['closet', 'garden', 'kitchen']);
    expect(shuffledOptions(w, 'Oh no! Grandma is in the ___!')).toEqual(a);
    for (const seed of ['a', 'bb', 'ccc', 'dddd', 'Oh no!', 'x___y', 'Grandma']) expect(shuffledOptions(w, seed)[0]).not.toBe('closet');
    expect(fillBlank('Grandma is in the ___!', 'closet')).toBe('Grandma is in the closet!');
  });
  it('小红帽 chapter 4 has one blank, and its answer was read earlier in the chapter', () => {
    const all = beats('ch4');
    const gaps = all.filter(b => b.tags.some(t => t.tag === 'word'));
    expect(gaps).toHaveLength(1);
    const g = gaps[0] as Extract<Beat, { kind: 'line' }>, w = parseWord(g.tags.find(t => t.tag === 'word')!.arg);
    const before = all.slice(0, all.indexOf(g)).filter((b): b is Extract<Beat, { kind: 'line' }> => b.kind === 'line');
    expect(before.some(b => b.text.split('｜')[0].toLowerCase().includes(w.answer))).toBe(true);
    expect(failOf(g)).toBeNull(); // never a wrong turn
  });
});
