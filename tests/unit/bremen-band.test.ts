/* Story 005: the fifth storybook, 《不来梅的城市乐队》 (bremen_band). A pure content pack built by tools/content/seed-bremen-band.mjs
   (numbers from book-kit.mjs, 3 levels a book: 13–15). These tests pin the shape the story promises (9 chapters, a two-phase
   boss, exploration of all three kinds, a story pet whose skill hits everyone, every monster a pet line with an egg) and that
   every chapter can be read to the end, wrong turns fail with a reason, and kind choices carry into the ending. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { StoryRun, failOf, fieldUnlockChapter, type Beat } from '../../src/story/story';
import { G, region } from '../../src/core/data/content';
import { regionState } from '../../src/core/progress/save';

beforeAll(loadTestContent);
const R = 'bremen_band';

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
  it('comes fifth, after 三只山羊过桥, for levels 13–15, with 9 chapters ending on a two-phase boss', () => {
    const r = region(R), order = G().regions.map(x => x.id);
    expect(order.indexOf(R)).toBe(order.indexOf('billy_goats') + 1);
    expect(r.unlockAfter).toBe('billy_goats');
    expect(r.recLevel).toEqual([13, 15]);
    expect(r.chapters).toHaveLength(9);
    for (const c of r.chapters) expect(c.recLevel, c.knot).toBeGreaterThanOrEqual(13);
    const boss = r.battles[r.finalBattle].waves.flat().map(id => r.monsters[id]);
    expect(boss).toHaveLength(1);
    expect(boss[0].boss).toBe(true);
    expect(boss[0].phase2At).toBeGreaterThan(0);
    expect(boss[0].intents.some(i => i.phase === 2)).toBe(true);
  });
  it('has 6–10 kinds of monsters that only attack and use skills, two elites, shops, quests, commissions and one set', () => {
    const r = region(R), mons = Object.values(r.monsters);
    expect(mons.length).toBeGreaterThanOrEqual(6);
    expect(mons.length).toBeLessThanOrEqual(10);
    for (const m of mons) {
      for (const i of m.intents) expect(['attack', 'skill', 'drain', 'sweep'], `${m.id} ${i.kind}`).toContain(i.kind);
      expect(m.intents.some(i => i.kind !== 'attack'), `${m.id} has a skill attack`).toBe(true);
      expect(m.level, m.id).toBeGreaterThanOrEqual(13);
      expect(m.level, m.id).toBeLessThanOrEqual(15);
    }
    const weakest = Math.min(...mons.map(m => m.stats.hp));
    expect(mons.filter(m => !m.boss && m.stats.hp >= 2.5 * weakest).length).toBe(2);
    expect(Object.values(r.npcs).filter(n => n.shop.length).length).toBeGreaterThanOrEqual(2);
    expect(Object.values(r.quests).length).toBeGreaterThanOrEqual(3);
    expect(r.commissions.length).toBeGreaterThanOrEqual(3);
    expect(r.commissions.length).toBeLessThanOrEqual(5);
    expect(Object.values(G().common.sets).filter(s => !s.id.startsWith('pvp_set_'))).toHaveLength(1); // only 草原新手套: the 90 series sets are gone (equipment 3.0, 2026-12-14; the 荣誉商店's PvP sets aside)
  });
  it('opens each field battle with the chapter it names', () => {
    const r = region(R);
    expect(fieldUnlockChapter(r, r.battles.mf_farm)?.knot).toBe('m1');
    expect(fieldUnlockChapter(r, r.battles.mf_forest)?.knot).toBe('m5');
    expect(fieldUnlockChapter(r, r.battles.mf_cottage)?.knot).toBe('m7');
  });
  it('gives the old donkey when the tale is finished, with a concert that hits every enemy and can stun', () => {
    const r = region(R), pet = G().common.pets[r.storyPet];
    expect(r.storyPet).toBe('donkey_bard');
    const skill = G().common.skills[pet.skill];
    expect(skill.target).toBe('all');
    expect(skill.effects.map(e => e.kind)).toContain('stun');
  });
  it('makes every monster and the story pet a pet line of three forms, and every monster drops its own egg', () => {
    const c = G().common;
    for (const id of [...Object.keys(region(R).monsters), 'donkey_bard']) {
      for (const f of [id, `${id}_2`, `${id}_3`]) expect(c.pets[f], f).toBeTruthy();
      if (id !== 'donkey_bard') expect(c.items['egg_' + id]?.kind, id).toBe('egg');
    }
  });
  it('has exploration scenes with find, choose and spell steps', () => {
    const scenes = Object.values(region(R).explores);
    expect(scenes.length).toBe(5);
    const kinds = new Set(scenes.flatMap(s => s.steps.map(st => st.kind)));
    expect([...kinds].sort()).toEqual(['choose', 'find', 'spell']);
    for (const c of region(R).chapters) if (c.explore) expect(region(R).explores[c.explore], c.knot).toBeTruthy();
  });
});

describe('the story', () => {
  it('collects its variables and every chapter but the last has a battle gate', () => {
    expect(region(R).inkVars).toEqual(['kind', 'song']);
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
    expect(play(new StoryRun(R, 'm1', '小明'), ['Hide in the barn']).fail).toContain('嗓门');
    expect(play(new StoryRun(R, 'm1', '小明'), ['You can sing']).fail).toBeNull();
    expect(play(new StoryRun(R, 'm2', '小明'), ['Old dogs cannot']).fail).toContain('打鼓');
    expect(play(new StoryRun(R, 'm3', '小明'), ['very loud song']).fail).toContain('quiet');
    expect(play(new StoryRun(R, 'm4', '小明'), ['Wait for the cook']).fail).toContain('飞');
    expect(play(new StoryRun(R, 'm5', '小明'), ['Turn right']).fail).toContain('left');
    expect(play(new StoryRun(R, 'm6', '小明'), ['Run in']).fail).toContain('办法');
    expect(play(new StoryRun(R, 'm7', '小明'), ['cock at the bottom']).fail).toContain('驴子');
    expect(play(new StoryRun(R, 'm8', '小明'), ['Turn off every light']).fail).toContain('声音');
  });
  it('what the child chose carries into the ending', () => {
    freshSave();
    const m3 = new StoryRun(R, 'm3', '小明');
    play(m3, ['quiet song', 'Give the fish']);
    m3.saveVars();
    const m7 = new StoryRun(R, 'm7', '小明');
    play(m7, ['The dog, then the cat']);
    m7.saveVars();
    expect(regionState(R).vars?.kind).toBe(1);
    expect(regionState(R).vars?.song).toBe(true);
    const kindEnd = play(new StoryRun(R, 'm9', '小明'), ['Give the gold back']).lines.join('\n');
    regionState(R).vars = { kind: 0, song: false };
    const plainEnd = play(new StoryRun(R, 'm9', '小明'), ['go away']).lines.join('\n');
    expect(kindEnd).toContain('first audience');
    expect(kindEnd).toContain('tower song');
    expect(plainEnd).not.toContain('first audience');
    expect(plainEnd).not.toContain('tower song');
  });
});
