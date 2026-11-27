/* The online server must set up the long-term review scheduler before it runs actions (bug 2026-11-26): it only
   loaded the content, so every answer that masters a word — or reviews a mastered one — threw "call initFsrs() first".
   Those answers were lost, the fight's answer count stayed short, and battle.finish refused a won rematch, which the
   child saw as 这次没打赢. This file never calls initFsrs itself: only the server's own start-up step does. */
import { describe, it, expect, beforeAll } from 'vitest';
import { freshSave } from './helpers';
import { prepareServerRules } from '../../server/content';
import { runAction, type ActCtx } from '../../src/core/actions';
import { makeRng } from '../../src/core/rng';

const DAY = 86400000;
beforeAll(async () => { await prepareServerRules('public/content'); });

describe('server start-up', () => {
  it('counts an answer that masters a word (the review scheduler is ready)', () => {
    const s = freshSave();
    // every review node passed but the last, due on day 30: a right answer today masters it and starts its review card
    s.knowledge['w:dog'] = { stage: 6, stageCorrect: 0, ladderDone: true, firstDay: 0, lastSeen: 0, review: { node: 4, lastPassDay: 14, dueDay: 30 }, mastered: false, masteredDay: null, rusty: false,
      today: { day: 0, correct: 0, wrong: 0, nodeDone: false, retry: false }, fsrs: null, seen: 12, right: 12 };
    const ctx: ActCtx = { rng: makeRng(1), now: 30 * DAY + 3600000, day: 30, dev: false };
    const before = s.stats.answered;
    const out = runAction(s, 'learn.answer', { itemId: 'w:dog', source: 'review', questionType: 'word.pick_meaning', correct: true, ms: 2000 }, ctx).save;
    expect(out.stats.answered).toBe(before + 1);
    expect(out.knowledge['w:dog'].mastered).toBe(true);
    expect(out.knowledge['w:dog'].fsrs).toBeTruthy();
  });
});
