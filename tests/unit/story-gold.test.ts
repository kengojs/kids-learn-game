/* Story gold (GDD §10.2.1, 2026-12-11): story.moment pays a chapter's moments once each, story.finish pays the chapter read,
   both growing by chapter number; also 小红帽's 大灰狼 at −30% hp. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { runAction, ActError, type ActCtx } from '../../src/core/actions';
import { knotMoments } from '../../src/core/actions/ink';
import { makeRng } from '../../src/core/rng';
import { G, cfg, region } from '../../src/core/data/content';
import { dayOf, type SaveData } from '../../src/core/progress/save';
import { chapterNumber, storyGold, StoryRun } from '../../src/story/story';

beforeAll(loadTestContent);

const T0 = Date.UTC(2026, 11, 11, 4);
const ctx = (): ActCtx => ({ rng: makeRng(7), now: T0, day: dayOf(T0), dev: false });
const run = <R = any>(s: SaveData, name: string, args: unknown) => { const o = runAction(s, name, args, ctx()); return { s: o.save, r: o.result as R }; };
const rs = (s: SaveData, id = 'xinxin_meadow') => (s.regions[id] ??= { chapter: 0, quests: {}, questProgress: {}, bond: {}, cleared: false, flags: {}, wins: {} });

describe('story gold', () => {
  it('storyGold grows with the chapter number and rounds', () => {
    expect(storyGold(3, 0.1, 1)).toBe(3);
    expect(storyGold(3, 0.1, 11)).toBe(6);
    expect(storyGold(20, 0.1, 1)).toBe(20);
    expect(storyGold(0, 0.1, 1)).toBe(1);
  });
  it('chapters are numbered across the tales in reading order', () => {
    expect(chapterNumber('xinxin_meadow', 0)).toBe(1);
    const first = G().regions.reduce((a, b) => (a.order < b.order ? a : b));
    const second = [...G().regions].sort((a, b) => a.order - b.order)[1];
    expect(chapterNumber(second.id, 0)).toBe(first.chapters.length + 1);
  });
  it('knotMoments counts choices and hands-on tags of a chapter', () => {
    expect(knotMoments('xinxin_meadow', 'ch1')).toBeGreaterThan(0);
    expect(knotMoments('xinxin_meadow', 'no_such_knot')).toBeNull();
  });
  it('story.moment pays a moment once and refuses a number past the knot\'s moments', () => {
    const s = freshSave(), gold = s.currencies.gold;
    const { s: s1, r } = run(s, 'story.moment', { regionId: 'xinxin_meadow', knot: 'ch1', n: 0 });
    const want = storyGold(cfg().storyMomentGold, cfg().storyGoldGrowth, 1);
    expect(r.gold).toBe(want);
    expect(s1.currencies.gold).toBe(gold + want);
    const { s: s2, r: again } = run(s1, 'story.moment', { regionId: 'xinxin_meadow', knot: 'ch1', n: 0 });
    expect(again).toBeNull();
    expect(s2.currencies.gold).toBe(gold + want);
    const max = knotMoments('xinxin_meadow', 'ch1')!;
    expect(() => run(s, 'story.moment', { regionId: 'xinxin_meadow', knot: 'ch1', n: max })).toThrow(ActError);
  });
  it('story.moment refuses a chapter not reached yet', () => {
    const s = freshSave();
    expect(() => run(s, 'story.moment', { regionId: 'xinxin_meadow', knot: 'ch4', n: 0 })).toThrow(ActError);
  });
  it('story.finish pays the chapter read once', () => {
    const s = freshSave(), gold = s.currencies.gold;
    rs(s).chapter = 1;
    const { s: s1, r } = run(s, 'story.finish', { regionId: 'xinxin_meadow', knot: 'ch2', vars: {} });
    const want = storyGold(cfg().storyReadGold, cfg().storyGoldGrowth, 2);
    expect(r.gold).toBe(want);
    expect(s1.currencies.gold).toBe(gold + want);
    expect(s1.regions.xinxin_meadow.flags['gold:read:ch2']).toBe(true);
  });
  it('leadsAstray spots a wrong-turn option and leaves the story where it was', () => {
    // 阿里巴巴 a2: "Open Sesame!" is right, "Open Rice!" ends in a # fail
    const runIt = new StoryRun('ali_baba', 'a2', '勇者');
    let b = runIt.next();
    while (b && b.kind !== 'choice') b = runIt.next();
    expect(b?.kind).toBe('choice');
    const opts = (b as { options: string[] }).options;
    const right = opts.findIndex(o => o.includes('Sesame')), wrong = opts.findIndex(o => o.includes('Rice'));
    expect(runIt.leadsAstray(wrong)).toBe(true);
    expect(runIt.leadsAstray(right)).toBe(false);
    expect(runIt.next()?.kind).toBe('choice'); // still on the same choice
  });
  it('小红帽\'s 大灰狼 has 30% less hp (745 → 522)', () => {
    expect(region('xinxin_meadow').monsters.faded_wolf.stats.hp).toBe(522);
  });
});
