/* Story 004: the fourth storybook, 《三只山羊过桥》 (billy_goats). A pure content pack: the build checks every reference,
   these tests pin the shape the story promises (8 chapters, a two-phase boss, exploration of all three kinds, a story pet,
   every monster a pet line with an egg) and that every chapter can be read to the end, wrong turns fail with a reason,
   and kind choices carry into the ending. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { StoryRun, failOf, type Beat } from '../../src/story/story';
import { G, region } from '../../src/core/data/content';
import { regionState } from '../../src/core/progress/save';

beforeAll(loadTestContent);
const R = 'billy_goats';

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
  it('comes fourth, after 杰克与魔豆, for levels 10–12, with 8 chapters ending on a two-phase boss', () => {
    const r = region(R), order = G().regions.map(x => x.id);
    expect(order.indexOf(R)).toBe(order.indexOf('jack_beanstalk') + 1);
    expect(r.unlockAfter).toBe('jack_beanstalk');
    expect(r.recLevel).toEqual([10, 12]);
    expect(r.chapters).toHaveLength(8);
    const boss = r.battles[r.finalBattle].waves.flat().map(id => r.monsters[id]);
    expect(boss).toHaveLength(1);
    expect(boss[0].boss).toBe(true);
    expect(boss[0].phase2At).toBeGreaterThan(0);
    expect(boss[0].intents.some(i => i.phase === 2)).toBe(true);
  });
  it('has 6–10 kinds of monsters that only attack, an elite or two, shops, quests, commissions and one set of gear', () => {
    const r = region(R), mons = Object.values(r.monsters);
    expect(mons.length).toBeGreaterThanOrEqual(6);
    expect(mons.length).toBeLessThanOrEqual(10);
    for (const m of mons) {
      for (const i of m.intents) expect(['attack', 'skill', 'drain', 'sweep'], `${m.id} ${i.kind}`).toContain(i.kind);
      expect(m.intents.some(i => i.kind !== 'attack'), `${m.id} has a skill attack`).toBe(true);
    }
    const weakest = Math.min(...mons.map(m => m.stats.hp)); // an elite: an ordinary monster with at least 2.5× the weakest's hp
    expect(mons.filter(m => !m.boss && m.stats.hp >= 2.5 * weakest).length).toBeGreaterThanOrEqual(1);
    expect(Object.values(r.npcs).filter(n => n.shop.length).length).toBeGreaterThanOrEqual(2);
    expect(Object.values(r.quests).length).toBeGreaterThanOrEqual(3);
    expect(r.commissions.length).toBeGreaterThanOrEqual(3);
    expect(r.commissions.length).toBeLessThanOrEqual(5);
    expect(Object.values(G().common.sets).filter(s => !s.id.startsWith('pvp_set_'))).toHaveLength(1); // only 草原新手套: the 90 series sets are gone (equipment 3.0, 2026-12-14; the 荣誉商店's PvP sets aside)
  });
  it('gives Big Horn the goat, with a horn charge that pierces, when the tale is finished', () => {
    const r = region(R), pet = G().common.pets[r.storyPet];
    expect(r.storyPet).toBe('big_goat');
    const skill = G().common.skills[pet.skill];
    expect(skill.target).toBe('single');
    expect(skill.effects.map(e => e.kind)).toContain('pierce');
  });
  it('makes every monster and the story pet a pet line of three forms, and every monster drops its own egg', () => {
    const c = G().common;
    for (const id of [...Object.keys(region(R).monsters), 'big_goat']) {
      for (const f of [id, `${id}_2`, `${id}_3`]) expect(c.pets[f], f).toBeTruthy();
      if (id !== 'big_goat') expect(c.items['egg_' + id]?.kind, id).toBe('egg');
    }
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
    expect(region(R).inkVars).toEqual(['kind', 'flower']);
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
    expect(play(new StoryRun(R, 'g1', '小明'), ['Stay here']).fail).toContain('青草');
    expect(play(new StoryRun(R, 'g1', '小明'), ['green grass together', 'Go up the hill']).fail).toContain('go down the hill');
    expect(play(new StoryRun(R, 'g1', '小明'), ['green grass together', 'Go down the hill']).fail).toBeNull();
    expect(play(new StoryRun(R, 'g2', '小明'), ['jump in and swim']).fail).toContain('走桥');
    expect(play(new StoryRun(R, 'g3', '小明'), ['Fight the troll']).fail).toContain('哥哥');
    expect(play(new StoryRun(R, 'g4', '小明'), ['The mouse']).fail).toContain('biggest');
    expect(play(new StoryRun(R, 'g4', '小明'), ['troll is the biggest', 'I am the biggest goat']).fail).toContain('说谎');
    expect(play(new StoryRun(R, 'g5', '小明'), ['Laugh at him']).fail).toBeTruthy();
    expect(play(new StoryRun(R, 'g7', '小明'), ['Break the bridge']).fail).toBeTruthy();
  });
  it('what the child chose carries into the ending', () => {
    freshSave();
    const g5 = new StoryRun(R, 'g5', '小明');
    play(g5, ['Say hello kindly', 'Give him the flower']);
    g5.saveVars();
    expect(regionState(R).vars?.kind).toBe(2);
    expect(regionState(R).vars?.flower).toBe(true);
    const kindEnd = play(new StoryRun(R, 'g8', '小明'), ['fix the bridge']).lines.join('\n');
    regionState(R).vars = { kind: 0, flower: false };
    const plainEnd = play(new StoryRun(R, 'g8', '小明'), ['say goodbye']).lines.join('\n');
    expect(kindEnd).toContain('keeper of this bridge');
    expect(kindEnd).toContain('plant flowers');
    expect(plainEnd).not.toContain('keeper of this bridge');
    expect(plainEnd).not.toContain('plant flowers');
  });
});
