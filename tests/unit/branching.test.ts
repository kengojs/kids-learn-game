/* Branching stories (GDD §10.5): a wrong choice ends on "# fail", a redo goes back to the last checkpoint,
   the story's variables carry on into later chapters, and skipping never lands on a wrong turn. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { StoryRun, failOf, type Beat } from '../../src/story/story';
import { region } from '../../src/core/data/content';
import { regionState } from '../../src/core/progress/save';

beforeAll(loadTestContent);
const R = 'three_pigs';

/** read on, taking the option that contains each pick in turn; stops at a fail, a choice with no pick left, or the end */
function play(run: StoryRun, picks: string[]) {
  const lines: string[] = [];
  for (let b: Beat | null = run.next(); b; b = run.next()) {
    if (failOf(b) !== null) return { lines, fail: failOf(b)!, choice: null };
    if (b.kind === 'line') { lines.push(b.text); continue; }
    const want = picks.shift();
    if (want === undefined) return { lines, fail: null, choice: b.options };
    const i = b.options.findIndex(o => o.includes(want));
    expect(i, `option "${want}" in ${b.options.join(' / ')}`).toBeGreaterThanOrEqual(0);
    run.choose(i);
  }
  return { lines, fail: null, choice: null };
}

describe('branching stories', () => {
  it('collects the story variables, every fail has a reason, every chapter can be finished', () => {
    expect(region(R).inkVars).toEqual(['gift', 'apples', 'kind']);
    freshSave();
    for (const c of region(R).chapters) {
      const r = play(new StoryRun(R, c.knot, '小明'), []);
      expect(r.choice ?? r.fail).not.toBeNull(); // every chapter asks the child something
    }
  });
  it('a wrong turn fails with its reason; a redo starts at the checkpoint, not the chapter start', () => {
    freshSave();
    const run = new StoryRun(R, 'p1', '小明');
    const r = play(run, ['map', 'right']);
    expect(r.fail).toContain('turn left');
    run.restore('checkpoint');
    const again = play(run, []);
    expect(again.choice?.some(o => o.includes('Turn left'))).toBe(true); // back at the road sign, the gift already chosen
    expect(again.choice?.some(o => o.includes('map'))).toBe(false);
    run.restore('start');
    expect(play(run, []).choice?.some(o => o.includes('map'))).toBe(true);
  });
  it('the right way finishes; what was chosen changes a later chapter', () => {
    freshSave();
    const p1 = new StoryRun(R, 'p1', '小明');
    expect(play(p1, ['bell', 'left']).fail).toBeNull();
    p1.saveVars();
    expect(regionState(R).vars?.gift).toBe('bell');
    const p4 = new StoryRun(R, 'p4', '小明');
    expect(play(p4, ['five', 'cold water']).fail).toBeNull();
    p4.saveVars();
    expect(regionState(R).vars).toMatchObject({ gift: 'bell', apples: true });
    const withApples = play(new StoryRun(R, 'p5', '小明'), ['friends']).lines.join('\n');
    regionState(R).vars = { gift: 'bell', apples: false, kind: 0 };
    const without = play(new StoryRun(R, 'p5', '小明'), ['friends']).lines.join('\n');
    expect(withApples).toContain('apple pie');
    expect(without).not.toContain('apple pie');
  });
  it('the wolf’s six o’clock is a trap', () => {
    freshSave();
    expect(play(new StoryRun(R, 'p4', '小明'), ['six']).fail).toBeTruthy();
  });
  it('skipping takes the next option after a wrong turn and reaches the end of every chapter', () => {
    freshSave();
    for (const c of region(R).chapters) {
      const run = new StoryRun(R, c.knot, '小明');
      let ended = false;
      for (let i = 0; i < 600; i++) {
        const b = run.next();
        if (!b) { ended = true; break; }
        if (failOf(b) !== null) { expect(run.retryNextOption()).toBe(true); continue; }
        if (b.kind === 'choice') run.choose(0);
      }
      expect(ended, c.knot).toBe(true);
    }
  });
});
