/* Exploration scenes: the step rules, hints after misses, clues, the reward once, and where the chapter goes next. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { ExploreRun, finishExplore, spellTiles, hintAfter } from '../../src/story/explore';
import { chapterStep, chapterScene, finishReading, storyBattleWon } from '../../src/story/story';
import { region } from '../../src/core/data/content';
import { regionState } from '../../src/core/progress/save';
import { makeRng } from '../../src/core/rng';

beforeAll(loadTestContent);
const R = 'xinxin_meadow';
const ex = (id: string) => region(R).explores[id];

describe('explore run', () => {
  it('find steps: wrong taps count, right taps finish the step, a counted step needs every one', () => {
    const run = new ExploreRun(ex('crossroads'));
    expect(run.tap('mushroom')).toBe('wrong');
    expect(run.showHint).toBe(false);
    expect(run.tap('sign')).toBe('wrong');
    expect(run.misses).toBe(hintAfter());
    expect(run.showHint).toBe(true);
    expect(run.tap('bird')).toBe('stepDone');
    expect(run.misses).toBe(0);                     // the next step starts fresh
    expect(run.tap('rabbit')).toBe('stepDone');
    expect(run.tap('f_y1')).toBe('right');
    expect(run.tap('f_y1')).toBe('again');          // the same flower twice does not count
    expect(run.tap('f_r1')).toBe('wrong');          // a red one is not yellow
    expect(run.tap('f_y3')).toBe('right');
    expect(run.tap('f_y2')).toBe('stepDone');
    expect(run.choose(1)).toBe('wrong');
    expect(run.choose(0)).toBe('stepDone');
    expect(run.done).toBe(true);
    expect(run.missesTotal).toBe(4);
  });
  it('spell steps take the letters in order, and the tiles hold the word plus the extras', () => {
    const def = ex('grandma_door'), run = new ExploreRun(def);
    run.tap('fp1'); run.tap('fp2'); run.tap('fp3'); run.tap('glasses');
    const st = run.current!;
    expect(st.kind).toBe('spell');
    if (st.kind !== 'spell') return;
    expect(spellTiles(st.spell, st.extra, makeRng(1)).sort().join('')).toBe([...st.spell, ...st.extra].map(c => c.toUpperCase()).sort().join(''));
    expect(run.letter('X')).toBe('wrong');
    for (const ch of st.spell.slice(0, -1)) expect(run.letter(ch.toUpperCase())).toBe('right');
    expect(run.letter(st.spell.at(-1)!)).toBe('stepDone');
    expect(run.done).toBe(true);
    expect(run.clues).toEqual(['fp1', 'glasses']);  // clue objects found go into the bag
  });
});

describe('explore in the chapter flow', () => {
  it('a chapter with an explore asks for it before its story, and the reward comes once', () => {
    const s = freshSave(), rs = regionState(R);
    rs.chapter = 2; // ch3: crossroads, then the story, then b_tut3
    expect(chapterStep(R)).toBe('explore');
    expect(chapterScene(R)).toEqual({ key: 'Explore', data: { id: 'crossroads' } });
    const gold = s.currencies.gold;
    expect(finishExplore(s, R, ex('crossroads'), makeRng(1))).not.toBeNull();
    expect(s.currencies.gold).toBe(gold + (ex('crossroads').reward.gold ?? 0));
    expect(finishExplore(s, R, ex('crossroads'), makeRng(1))).toBeNull();
    expect(chapterStep(R)).toBe('read');
    finishReading(R);
    expect(chapterScene(R)).toEqual({ key: 'Battle', data: { battle: 'b_tut3' } });
    storyBattleWon(R, 'b_tut3');
    expect(chapterStep(R)).toBe('explore');          // ch4 opens with Grandma's door
  });
  it('a chapter already read does not ask for its explore (older saves)', () => {
    freshSave();
    const rs = regionState(R);
    rs.chapter = 3; rs.flags['read:ch4'] = true;
    expect(chapterStep(R)).toBe('battle');
  });
});

describe('story review', () => {
  it('opens chapters as they are read, explorations once their chapter is reached', async () => {
    const { reviewable } = await import('../../src/story/story');
    freshSave();
    const rs = regionState(R);
    let rows = reviewable(R);
    expect(rows.every(x => !x.story && !x.explore)).toBe(true);
    rs.chapter = 2; rs.flags['explored:crossroads'] = true;
    rows = reviewable(R);
    expect(rows.slice(0, 2).every(x => x.story)).toBe(true);
    expect(rows[2]).toMatchObject({ story: false, explore: true });  // explored, story not read yet
    expect(rows[3]).toMatchObject({ story: false, explore: false });
    rs.cleared = true;                                                  // a finished region: everything
    expect(reviewable(R).filter(x => x.chapter.explore).every(x => x.explore)).toBe(true);
  });
});
