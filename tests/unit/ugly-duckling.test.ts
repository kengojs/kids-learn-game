/* Story 007: the seventh storybook, 《丑小鸭》 (ugly_duckling). A pure content pack built by tools/content/seed-ugly-duckling.mjs
   (numbers from book-kit.mjs, 3 levels a book: 19–21). These tests pin the shape the story promises (9 chapters, a two-phase
   boss, exploration of all three kinds, a story pet whose skill shields the whole team, every monster a pet line with an egg) and
   that every chapter can be read to the end, wrong turns fail with a reason, and kind choices carry into the ending. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { StoryRun, failOf, fieldUnlockChapter, type Beat } from '../../src/story/story';
import { G, region } from '../../src/core/data/content';
import { regionState } from '../../src/core/progress/save';
import { createBattle, beginRound, runRound, heroOf, petOf, living } from '../../src/core/battle/battle';
import { givePet } from '../../src/core/progress/adventure';
import { makeRng } from '../../src/core/rng';

beforeAll(loadTestContent);
const R = 'ugly_duckling';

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
  it('comes seventh, after 阿里巴巴与四十大盗, for levels 19–21, with 9 chapters ending on a two-phase boss', () => {
    const r = region(R), order = G().regions.map(x => x.id);
    expect(order.indexOf(R)).toBe(order.indexOf('ali_baba') + 1);
    expect(r.unlockAfter).toBe('ali_baba');
    expect(r.recLevel).toEqual([19, 21]);
    expect(r.chapters).toHaveLength(9);
    for (const c of r.chapters) expect(c.recLevel, c.knot).toBeGreaterThanOrEqual(19);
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
      expect(m.level, m.id).toBeGreaterThanOrEqual(19);
      expect(m.level, m.id).toBeLessThanOrEqual(21);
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
    expect(fieldUnlockChapter(r, r.battles.df_pond)?.knot).toBe('d1');
    expect(fieldUnlockChapter(r, r.battles.df_autumn)?.knot).toBe('d5');
    expect(fieldUnlockChapter(r, r.battles.df_winter)?.knot).toBe('d7');
  });
  it('gives the little swan when the tale is finished, with a white-feather shield for the whole team', () => {
    const r = region(R), pet = G().common.pets[r.storyPet];
    expect(r.storyPet).toBe('little_swan');
    const skill = G().common.skills[pet.skill];
    expect(skill.target).toBe('all');
    expect(skill.power).toBe(0);
    expect(skill.effects.map(e => e.kind)).toEqual(['shield']);
  });
  it('the white-feather shield lands on every living teammate, hero and pet alike', () => {
    const s = freshSave(), rng = makeRng(7);
    s.adventure.level = 20;
    givePet(s, 'little_swan');
    s.pets[s.pets.length - 1].level = 20;
    const b = createBattle(s, 'd_b1', rng);
    beginRound(b, rng);
    for (const e of living(b)) e.stats.atk = 1; // the shield is the point here, not the frogs (book 7 hits a gearless hero hard)
    const h = heroOf(b), pet = petOf(b)!;
    const ev = runRound(b, { [h.key]: { kind: 'attack', target: living(b)[0].key }, [pet.key]: { kind: 'petSkill', skill: 'white_feather' } }, { me: true }, rng);
    const shielded = ev.filter(e => e.k === 'shield').map(e => (e as { to: string }).to).sort();
    expect(shielded).toEqual([h.key, pet.key].sort());
  });
  it('makes every monster and the story pet a pet line of three forms, and every monster drops its own egg', () => {
    const c = G().common;
    for (const id of [...Object.keys(region(R).monsters), 'little_swan']) {
      for (const f of [id, `${id}_2`, `${id}_3`]) expect(c.pets[f], f).toBeTruthy();
      if (id !== 'little_swan') expect(c.items['egg_' + id]?.kind, id).toBe('egg');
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
    expect(region(R).inkVars).toEqual(['kind', 'dream']);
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
    expect(play(new StoryRun(R, 'd1', '小明'), ['He is ugly']).fail).toContain('different');
    expect(play(new StoryRun(R, 'd1', '小明'), ['Every baby is different']).fail).toBeNull();
    expect(play(new StoryRun(R, 'd2', '小明'), ['Laugh at the turkey']).fail).toContain('Leave him alone');
    expect(play(new StoryRun(R, 'd3', '小明'), ['Go back']).fail).toContain('not alone');
    expect(play(new StoryRun(R, 'd4', '小明'), ['open water']).fail).toContain('tall grass');
    expect(play(new StoryRun(R, 'd5', '小明'), ['I can do nothing']).fail).toContain('swim');
    expect(play(new StoryRun(R, 'd6', '小明'), ['Forget about it']).fail).toContain('dream');
    expect(play(new StoryRun(R, 'd7', '小明'), ['Pull his feet']).fail).toContain('河狸');
    expect(play(new StoryRun(R, 'd8', '小明'), ['hide alone']).fail).toContain('together');
  });
  it('what the child chose carries into the ending', () => {
    freshSave();
    const d2 = new StoryRun(R, 'd2', '小明');
    play(d2, ['Leave him alone']);
    d2.saveVars();
    const d5 = new StoryRun(R, 'd5', '小明');
    play(d5, ['I can swim', 'Give the corn']);
    d5.saveVars();
    const d6 = new StoryRun(R, 'd6', '小明');
    play(d6, ['Keep your dream']);
    d6.saveVars();
    expect(regionState(R).vars?.kind).toBe(2);
    expect(regionState(R).vars?.dream).toBe(true);
    const kindEnd = play(new StoryRun(R, 'd9', '小明'), ['Let\'s be friends']).lines.join('\n');
    regionState(R).vars = { kind: 0, dream: false };
    const plainEnd = play(new StoryRun(R, 'd9', '小明'), ['ugly one']).lines.join('\n');
    expect(kindEnd).toContain('kind heart');
    expect(kindEnd).toContain('kept my dream');
    expect(plainEnd).not.toContain('kind heart');
    expect(plainEnd).not.toContain('kept my dream');
  });
});
