/* Story 002: the third storybook, 《杰克与魔豆》 (jack_beanstalk). A pure content pack: the build checks every reference,
   these tests pin the shape the story promises (a long tale, a boss, exploration of all three kinds, a story pet) and that
   every chapter can be read to the end, wrong turns fail with a reason, and a kind choice carries into the ending. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { StoryRun, failOf, type Beat } from '../../src/story/story';
import { G, region } from '../../src/core/data/content';
import { regionState } from '../../src/core/progress/save';

beforeAll(loadTestContent);
const R = 'jack_beanstalk';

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

describe('the region', () => {
  it('comes third, after 三只小猪, for levels 7–9, with a long story ending on a two-phase boss', () => {
    const r = region(R), order = G().regions.map(x => x.id);
    expect(order.slice(0, 3)).toEqual(['xinxin_meadow', 'three_pigs', R]);
    expect(r.unlockAfter).toBe('three_pigs');
    expect(r.recLevel).toEqual([7, 9]);
    expect(r.chapters.length).toBeGreaterThanOrEqual(9);
    const boss = r.battles[r.finalBattle].waves.flat().map(id => r.monsters[id]);
    expect(boss).toHaveLength(1);
    expect(boss[0].boss).toBe(true);
    expect(boss[0].phase2At).toBeGreaterThan(0);
    expect(boss[0].intents.some(i => i.phase === 2)).toBe(true);
  });
  it('has 6–10 kinds of monsters, an elite or two, shops, quests, commissions and one set of gear', () => {
    const r = region(R), mons = Object.values(r.monsters);
    expect(mons.length).toBeGreaterThanOrEqual(6);
    expect(mons.length).toBeLessThanOrEqual(10);
    const weakest = Math.min(...mons.map(m => m.stats.hp)); // an elite: an ordinary monster with at least 2.5× the weakest's hp
    expect(mons.filter(m => !m.boss && m.stats.hp >= 2.5 * weakest).length).toBeGreaterThanOrEqual(1);
    expect(Object.values(r.npcs).filter(n => n.shop.length).length).toBeGreaterThanOrEqual(2);
    expect(Object.values(r.quests).length).toBeGreaterThanOrEqual(3);
    expect(r.commissions.length).toBeGreaterThanOrEqual(3);
    expect(r.commissions.length).toBeLessThanOrEqual(5);
    expect(Object.values(G().common.sets).filter(s => !s.id.startsWith('pvp_set_'))).toHaveLength(1); // only 草原新手套: the 90 series sets are gone (equipment 3.0, 2026-12-14; the 荣誉商店's PvP sets aside)
  });
  it('gives the golden hen when the tale is finished', () => {
    const r = region(R), pet = G().common.pets[r.storyPet];
    expect(r.storyPet).toBe('gold_hen');
    expect(G().common.skills[pet.skill]).toBeTruthy();
  });
  it('has exploration scenes with find, choose and spell steps', () => {
    const scenes = Object.values(region(R).explores);
    expect(scenes.length).toBeGreaterThanOrEqual(3);
    const kinds = new Set(scenes.flatMap(s => s.steps.map(st => st.kind)));
    expect([...kinds].sort()).toEqual(['choose', 'find', 'spell']);
    for (const c of region(R).chapters) if (c.explore) expect(region(R).explores[c.explore], c.knot).toBeTruthy();
  });
});

describe('the story', () => {
  it('collects its variables and every chapter but the last has a battle gate', () => {
    expect(region(R).inkVars).toEqual(['kind', 'bread']);
    const cs = region(R).chapters;
    for (const c of cs.slice(0, -1)) expect(c.battle, c.knot).toBeTruthy();
    expect(cs[cs.length - 1].tags).toContain('clear');
  });
  it('reads every chapter to the end when each wrong turn is skipped', () => {
    freshSave();
    for (const c of region(R).chapters) {
      const run = new StoryRun(R, c.knot, '小明');
      let ended = false;
      for (let i = 0; i < 800; i++) {
        const b = run.next();
        if (!b) { ended = true; break; }
        if (failOf(b) !== null) { expect(failOf(b)!.length, c.knot).toBeGreaterThan(5); expect(run.retryNextOption()).toBe(true); continue; }
        if (b.kind === 'choice') run.choose(0);
      }
      expect(ended, c.knot).toBe(true);
    }
  });
  it('a wrong turn fails with its reason; the right ones go on', () => {
    freshSave();
    expect(play(new StoryRun(R, 'j1', '小明'), ['Pat the cow', 'Go straight']).fail).toContain('turn right');
    expect(play(new StoryRun(R, 'j1', '小明'), ['Pat the cow', 'Turn right']).fail).toBeNull();
    expect(play(new StoryRun(R, 'j2', '小明'), ['three coins']).fail).toContain('十个金币');
    expect(play(new StoryRun(R, 'j6', '小明'), ['Open the door now']).fail).toContain('Please');
    expect(play(new StoryRun(R, 'j9', '小明'), ['Grab the harp']).fail).toBeTruthy();
  });
  it('what the child chose carries into the ending', () => {
    freshSave();
    const j1 = new StoryRun(R, 'j1', '小明');
    play(j1, ['Pat the cow', 'Turn right']);
    j1.saveVars();
    expect(regionState(R).vars?.kind).toBe(1);
    regionState(R).vars = { kind: 4, bread: true };
    const kindEnd = play(new StoryRun(R, 'j10', '小明'), ['Leave it']).lines.join('\n');
    regionState(R).vars = { kind: 0, bread: false };
    const plainEnd = play(new StoryRun(R, 'j10', '小明'), ['Cut it down']).lines.join('\n');
    expect(kindEnd).toContain('Milky');
    expect(kindEnd).toContain('kind to everyone');
    expect(plainEnd).not.toContain('kind to everyone');
  });
});
