// 2026-12-12 (user): 单词 / 句型 / 语法 come mixed, a wrong grammar answer says where it is wrong, and 学识积分 grow
// with difficulty — a right answer (the 魔法试炼 included) never pays 0.
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { G, knowledgeItem } from '../../src/core/data/content';
import { answer, nextQuestion, pointsMul } from '../../src/core/learn/engine';
import { buildQuestion, fixedOf, wrongSpot } from '../../src/core/learn/questions';
import { makeRng } from '../../src/core/rng';
import type { ItemState, SaveData } from '../../src/core/progress/save';

beforeAll(loadTestContent);
const DAY = 86400000;

/** a learnt item, mastered and resting in practice (askable today) */
const mastered = (): ItemState => ({ stage: 3, stageCorrect: 0, ladderDone: true, firstDay: 0, lastSeen: 0, review: null, mastered: true, masteredDay: 1,
  rusty: false, today: { day: 0, correct: 0, wrong: 0, nodeDone: false, retry: false }, fsrs: null, seen: 5, right: 5 });
const firstOf = (kind: 'word' | 'sentence' | 'grammar') => kind === 'word' ? G().knowledge.words[0].id : kind === 'sentence' ? G().knowledge.sentences[0].id : G().knowledge.grammar[0].id;
const log = (s: SaveData, ids: string[]) => ids.forEach(itemId => s.stats.events.push({ itemId, questionType: 'x', correct: true, ms: 2000, at: 0 }));

describe('三类混出', () => {
  it('after two answers of one kind the next question is of another kind', () => {
    const s = freshSave(), day = 40;
    for (const k of ['word', 'sentence', 'grammar'] as const) s.knowledge[firstOf(k)] = mastered();
    const w = G().knowledge.words;
    log(s, [w[1].id, w[2].id]);
    const q = nextQuestion(s, day, day * DAY, makeRng(1))!;
    expect(q.kind).not.toBe('word');
  });
  it('turns to the kind asked longest ago', () => {
    const s = freshSave(), day = 40;
    for (const k of ['word', 'sentence', 'grammar'] as const) s.knowledge[firstOf(k)] = mastered();
    log(s, [firstOf('grammar'), firstOf('sentence'), firstOf('sentence')]);
    const q = nextQuestion(s, day, day * DAY, makeRng(2))!;
    expect(q.kind).toBe('word');
  });
});

describe('难度积分', () => {
  it('a right answer on a rested item (extra round) pays at least 1 point, not 0', () => {
    const s = freshSave(), day = 40, id = firstOf('word');
    s.knowledge[id] = mastered();
    const q = buildQuestion(knowledgeItem(id)!, 1, 'extra', makeRng(3));
    expect(answer(s, q, true, day, day * DAY).points).toBeGreaterThanOrEqual(1);
  });
  it('grammar pays more than a word, and building a sentence more than picking', () => {
    const w = knowledgeItem(firstOf('word'))!, g = knowledgeItem(firstOf('grammar'))!;
    expect(pointsMul(g, 'gram.choice')).toBeGreaterThan(pointsMul(w, 'word.pick_zh'));
    expect(pointsMul(g, 'gram.make')).toBeGreaterThan(pointsMul(g, 'gram.choice'));
  });
  it('the same new-item answer pays more for grammar than for a word of the same band', () => {
    const g = G().knowledge.grammar[0], w = G().knowledge.words.find(x => x.band === g.band)!;
    const pay = (id: string, type: string) => answer(freshSave(), { itemId: id, source: 'new', type } as never, true, 40, 40 * DAY).points;
    expect(pay(g.id, 'gram.choice')).toBeGreaterThan(pay(w.id, 'word.pick_zh'));
  });
  it('a wrong answer still pays nothing', () => {
    const id = firstOf('grammar');
    expect(answer(freshSave(), { itemId: id, source: 'new', type: 'gram.choice' } as never, false, 40, 40 * DAY).points).toBe(0);
  });
});

describe('语法错在哪里', () => {
  it('names the wrong word and its fix', () => {
    expect(wrongSpot('I is happy.', 'I am happy.')).toBe('错在「is」→ 应该是「am」');
    expect(wrongSpot('She cans jump.', 'She can jump.')).toBe('错在「cans」→ 应该是「can」');
    expect(wrongSpot('I see two cat.', 'I see two cats.')).toBe('错在「cat」→ 应该是「cats」');
  });
  it('says what is extra, missing, or out of order', () => {
    expect(wrongSpot('I am a happy.', 'I am happy.')).toBe('多了「a」');
    expect(wrongSpot('She my friend.', 'She is my friend.')).toBe('少了「is」');
    expect(wrongSpot('Happy I am.', 'I am happy.')).toContain('顺序');
  });
  it('finds the fixed sentence in the reason, or the closest example', () => {
    expect(fixedOf('He am big.', 'He 是一个人，要用 is：He is big.', ['I am happy.', 'It is red.'])).toBe('He is big');
    expect(fixedOf('I see two cat.', 'two 是两只，cat 要加 s：two cats', ['I see two cats.', 'I have one dog.'])).toBe('I see two cats');
  });
  it('every wrong sentence of every grammar point gets a 错在 line', () => {
    const miss: string[] = [];
    for (const g of G().knowledge.grammar) g.wrongs.forEach((w, i) => { if (!wrongSpot(w, fixedOf(w, g.wrongWhy[i] ?? '', g.examples))) miss.push(`${g.id}: ${w}`); });
    expect(miss).toEqual([]);
  });
  it('a pick-the-right-sentence question explains each wrong option with where it is wrong', () => {
    const g = G().knowledge.grammar[0], q = buildQuestion(g, 1, 'new', makeRng(5));
    const wrongs = q.options!.filter(o => o !== q.answer);
    for (const o of wrongs) expect(q.whyOf![o]).toMatch(/错在|多了|少了/);
  });
  it('a fill-the-blank grammar question says the blank is wrong and what goes there', () => {
    const g = G().knowledge.grammar[0], q = buildQuestion(g, 2, 'new', makeRng(6));
    for (const o of q.options!.filter(o => o !== q.answer)) expect(q.whyOf![o]).toContain(`应该填「${q.answer}」`);
  });
});
