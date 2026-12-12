/* 学识喷泉 (GDD §4): the first right answer to each question type is marked once (effect only, no extra reward). */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { runAction, type ActCtx } from '../../src/core/actions';
import { makeRng } from '../../src/core/rng';
import { cfg } from '../../src/core/data/content';
import { dayOf, type SaveData } from '../../src/core/progress/save';
import { queue } from '../../src/core/learn/engine';
import { markTypeRight, questionTypeName, QUESTION_TYPE_NAMES } from '../../src/core/learn/qtypes';
import { readFileSync } from 'node:fs';

beforeAll(loadTestContent);

const T0 = Date.UTC(2026, 11, 12, 4);
const ctx = (now: number): ActCtx => ({ rng: makeRng(7), now, day: dayOf(now), dev: false });
function answer(s: SaveData, type: string, correct: boolean, now: number) {
  const p = queue(s, dayOf(now), now)[0];
  const out = runAction(s, 'learn.answer', { itemId: p.item.id, source: p.source, questionType: type, correct, ms: 3000 }, ctx(now));
  return { s: out.save, r: out.result as any };
}

describe('first right answer to a question type', () => {
  it('reports the type the first time only and adds no extra points', () => {
    const s0 = freshSave(), before = s0.currencies.points;
    const a = answer(s0, 'word.meet', true, T0);
    expect(a.r.firstType).toBe('word.meet');
    expect(a.r.events).toContain('firstType');
    expect(a.s.currencies.points - before).toBe(cfg().points.new);
    const b = answer(a.s, 'word.meet', true, T0 + 60000);
    expect(b.r.firstType).toBeUndefined();
    expect(b.r.events).not.toContain('firstType');
  });
  it('pays nothing for a wrong answer, and still pays on the first right one after it', () => {
    const a = answer(freshSave(), 'word.listen', false, T0);
    expect(a.r.firstType).toBeUndefined();
    expect(a.s.learn.types ?? []).not.toContain('word.listen');
    expect(answer(a.s, 'word.listen', true, T0 + 60000).r.firstType).toBe('word.listen');
  });
  it('counts each type apart', () => {
    const a = answer(freshSave(), 'word.meet', true, T0);
    expect(answer(a.s, 'word.pick_meaning', true, T0 + 60000).r.firstType).toBe('word.pick_meaning');
  });
  it('seeds an older save from its answer log so known types do not pay again', () => {
    const s = freshSave();
    s.stats.events.push({ itemId: 'x', questionType: 'gram.choice', correct: true, ms: 2000, at: T0 - 1000 });
    expect(markTypeRight(s, 'gram.choice', 'grammar')).toBe(false);
    expect(markTypeRight(s, 'gram.make', 'grammar')).toBe(true);
  });
  it('pays nothing for a made-up type or one that does not fit the item', () => {
    const s = freshSave();
    expect(markTypeRight(s, 'word.fake1', 'word')).toBe(false);
    expect(markTypeRight(s, 'gram.make', 'word')).toBe(false);
    expect(s.learn.types ?? []).toEqual([]);
    const a = answer(freshSave(), 'word.made_up', true, T0);
    expect(a.r.firstType).toBeUndefined();
  });
  it('names every type the question builder makes', () => {
    const src = readFileSync('src/core/learn/questions.ts', 'utf8');
    const types = new Set([...src.matchAll(/'((?:word|sent|gram)\.[a-z_]+)'/g)].map(m => m[1]));
    for (const t of types) expect(QUESTION_TYPE_NAMES[t], t).toBeTruthy();
    expect(questionTypeName('nope.x')).toBe('nope.x');
  });
});
