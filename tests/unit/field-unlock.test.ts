/* Field battles open with the story: a field opens once the chapter for its level has been read (or passed), and a
   locked field cannot be fought from the village. GDD §10.1. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { fieldUnlockChapter, fieldOpen } from '../../src/story/story';
import { region } from '../../src/core/data/content';
import { regionState } from '../../src/core/progress/save';

beforeAll(loadTestContent);
const R = 'jack_beanstalk';

describe('field battles open with the story', () => {
  it('each field belongs to the first chapter at or above its level', () => {
    const r = region(R);
    expect(fieldUnlockChapter(r, r.battles.jf_road)?.knot).toBe('j1');
    expect(fieldUnlockChapter(r, r.battles.jf_stalk)?.knot).toBe('j3'); // the beanstalk grows in chapter 3
    expect(fieldUnlockChapter(r, r.battles.jf_cloud)?.knot).toBe('j5');
    expect(fieldUnlockChapter(r, r.battles.jf_castle)?.knot).toBe('j9');
  });

  it('a field stays locked until its chapter story has been read', () => {
    freshSave();
    expect(fieldOpen(R, 'jf_road')).toBe(false); // nothing read yet
    regionState(R).flags['read:j1'] = true;
    expect(fieldOpen(R, 'jf_road')).toBe(true);
    expect(fieldOpen(R, 'jf_stalk')).toBe(false);
  });

  it('every field of a chapter already passed is open', () => {
    freshSave();
    regionState(R).chapter = 5; // j1–j5 done
    expect(fieldOpen(R, 'jf_cloud')).toBe(true);
    expect(fieldOpen(R, 'jf_castle')).toBe(false);
  });

  it('a cleared region has every field open', () => {
    freshSave();
    regionState(R).cleared = true;
    expect(fieldOpen(R, 'jf_castle')).toBe(true);
  });

  it('a field above every chapter belongs to the last chapter', () => {
    const r = region(R);
    expect(fieldUnlockChapter(r, { ...r.battles.jf_road, recLevel: 99, opensAt: '' })?.knot).toBe(r.chapters[r.chapters.length - 1].knot);
  });
  it('a field with opensAt opens at that chapter, whatever its level (3-level books share levels across chapters)', () => {
    const r = region(R);
    expect(r.battles.jf_cloud.recLevel).toBe(r.battles.jf_stalk.recLevel);
    expect(fieldUnlockChapter(r, r.battles.jf_cloud)?.knot).toBe('j5');
    expect(fieldUnlockChapter(r, { ...r.battles.jf_cloud, opensAt: '' })?.knot).toBe('j3');
  });
});
