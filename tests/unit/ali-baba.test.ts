/* Story 006: the sixth storybook, 《阿里巴巴与四十大盗》 (ali_baba). A pure content pack built by tools/content/seed-ali-baba.mjs
   (numbers from book-kit.mjs, 3 levels a book: 16–18). These tests pin the shape the story promises (10 chapters, a two-phase
   boss, exploration of all three kinds, a story pet whose jar trap can hold an enemy, every monster a pet line with an egg) and that
   every chapter can be read to the end, wrong turns fail with a reason, and kind choices carry into the ending. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { StoryRun, failOf, fieldUnlockChapter, type Beat } from '../../src/story/story';
import { G, region } from '../../src/core/data/content';
import { regionState } from '../../src/core/progress/save';

beforeAll(loadTestContent);
const R = 'ali_baba';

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
  it('comes sixth, after 不来梅的城市乐队, for levels 16–18, with 10 chapters ending on a two-phase boss', () => {
    const r = region(R), order = G().regions.map(x => x.id);
    expect(order.indexOf(R)).toBe(order.indexOf('bremen_band') + 1);
    expect(r.unlockAfter).toBe('bremen_band');
    expect(r.recLevel).toEqual([16, 18]);
    expect(r.chapters).toHaveLength(10);
    for (const c of r.chapters) expect(c.recLevel, c.knot).toBeGreaterThanOrEqual(16);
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
      expect(m.level, m.id).toBeGreaterThanOrEqual(16);
      expect(m.level, m.id).toBeLessThanOrEqual(18);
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
    expect(fieldUnlockChapter(r, r.battles.af_hill)?.knot).toBe('a1');
    expect(fieldUnlockChapter(r, r.battles.af_caravan)?.knot).toBe('a6');
    expect(fieldUnlockChapter(r, r.battles.af_cave)?.knot).toBe('a9');
  });
  it('gives Marjana when the tale is finished, with a jar trap that hits one enemy and can hold it', () => {
    const r = region(R), pet = G().common.pets[r.storyPet];
    expect(r.storyPet).toBe('marjana');
    const skill = G().common.skills[pet.skill];
    expect(skill.target).toBe('single');
    expect(skill.effects.map(e => e.kind)).toContain('stun');
  });
  it('makes every monster and the story pet a pet line of three forms, and every monster drops its own egg', () => {
    const c = G().common;
    for (const id of [...Object.keys(region(R).monsters), 'marjana']) {
      for (const f of [id, `${id}_2`, `${id}_3`]) expect(c.pets[f], f).toBeTruthy();
      if (id !== 'marjana') expect(c.items['egg_' + id]?.kind, id).toBe('egg');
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
    expect(region(R).inkVars).toEqual(['kind', 'marks']);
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
    expect(play(new StoryRun(R, 'a1', '小明'), ['Say hello']).fail).toContain('躲');
    expect(play(new StoryRun(R, 'a1', '小明'), ['Hide in the tree']).fail).toBeNull();
    expect(play(new StoryRun(R, 'a2', '小明'), ['Open Rice']).fail).toContain('Sesame');
    expect(play(new StoryRun(R, 'a3', '小明'), ['Let him go']).fail).toContain('家人');
    expect(play(new StoryRun(R, 'a4', '小明'), ['Close Sesame']).fail).toContain('open');
    expect(play(new StoryRun(R, 'a5', '小明'), ['Wash our door']).fail).toContain('每扇门');
    expect(play(new StoryRun(R, 'a6', '小明'), ['buy oil tomorrow']).fail).toContain('罐子');
    expect(play(new StoryRun(R, 'a7', '小明'), ['Fifty']).fail).toContain('forty');
    expect(play(new StoryRun(R, 'a8', '小明'), ['Slow']).fail).toContain('quick');
    expect(play(new StoryRun(R, 'a9', '小明'), ['Run deep']).fail).toContain('门口');
  });
  it('what the child chose carries into the ending', () => {
    freshSave();
    const a4 = new StoryRun(R, 'a4', '小明');
    play(a4, ['Open Sesame']);
    a4.saveVars();
    const a5 = new StoryRun(R, 'a5', '小明');
    play(a5, ['same mark on every door']);
    a5.saveVars();
    expect(regionState(R).vars?.kind).toBe(1);
    expect(regionState(R).vars?.marks).toBe(true);
    const kindEnd = play(new StoryRun(R, 'a10', '小明'), ['Give it back']).lines.join('\n');
    regionState(R).vars = { kind: 0, marks: false };
    const plainEnd = play(new StoryRun(R, 'a10', '小明'), ['Keep it all']).lines.join('\n');
    expect(kindEnd).toContain('bread shop');
    expect(kindEnd).toContain('white marks');
    expect(plainEnd).not.toContain('bread shop');
    expect(plainEnd).not.toContain('white marks');
  });
});
