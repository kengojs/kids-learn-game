/* Story 008: the eighth storybook, 《后羿射日》 (houyi_suns). A pure content pack built by tools/content/seed-houyi-suns.mjs
   (numbers from book-kit.mjs, 3 levels a book: 22–24). These tests pin the shape the story promises (9 chapters, a two-phase
   boss, exploration of all three kinds, a story pet whose moonlight heals the whole team, every monster a pet line with an egg) and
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
const R = 'houyi_suns';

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
  it('comes eighth, after 丑小鸭, for levels 22–24, with 9 chapters ending on a two-phase boss', () => {
    const r = region(R), order = G().regions.map(x => x.id);
    expect(order.indexOf(R)).toBe(order.indexOf('ugly_duckling') + 1);
    expect(r.unlockAfter).toBe('ugly_duckling');
    expect(r.recLevel).toEqual([22, 24]);
    expect(r.chapters).toHaveLength(9);
    for (const c of r.chapters) expect(c.recLevel, c.knot).toBeGreaterThanOrEqual(22);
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
      expect(m.level, m.id).toBeGreaterThanOrEqual(22);
      expect(m.level, m.id).toBeLessThanOrEqual(24);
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
    expect(fieldUnlockChapter(r, r.battles.hf_village)?.knot).toBe('h1');
    expect(fieldUnlockChapter(r, r.battles.hf_sky)?.knot).toBe('h5');
    expect(fieldUnlockChapter(r, r.battles.hf_field)?.knot).toBe('h7');
  });
  it('gives the little jade rabbit when the tale is finished, with moonlight that heals the whole team', () => {
    const r = region(R), pet = G().common.pets[r.storyPet];
    expect(r.storyPet).toBe('jade_rabbit');
    const skill = G().common.skills[pet.skill];
    expect(skill.target).toBe('all');
    expect(skill.power).toBe(0);
    expect(skill.effects.map(e => e.kind)).toEqual(['heal']);
  });
  it('moonlight heals every hurt teammate, hero and pet alike', () => {
    const s = freshSave(), rng = makeRng(8);
    s.adventure.level = 23;
    givePet(s, 'jade_rabbit');
    s.pets[s.pets.length - 1].level = 23;
    const b = createBattle(s, 'h_b1', rng);
    beginRound(b, rng);
    const h = heroOf(b), pet = petOf(b)!;
    h.hp = Math.round(h.maxHp / 2); pet.hp = Math.round(pet.maxHp / 2);
    const ev = runRound(b, { [h.key]: { kind: 'attack', target: living(b)[0].key }, [pet.key]: { kind: 'petSkill', skill: 'moonlight' } }, { me: true }, rng);
    const healed = ev.filter(e => e.k === 'heal' && !('why' in e && e.why)).map(e => (e as { to: string }).to).sort();
    expect(healed).toEqual([h.key, pet.key].sort());
  });
  it('makes every monster and the story pet a pet line of three forms, and every monster drops its own egg', () => {
    const c = G().common;
    for (const id of [...Object.keys(region(R).monsters), 'jade_rabbit']) {
      for (const f of [id, `${id}_2`, `${id}_3`]) expect(c.pets[f], f).toBeTruthy();
      if (id !== 'jade_rabbit') expect(c.items['egg_' + id]?.kind, id).toBe('egg');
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
    expect(region(R).inkVars).toEqual(['kind', 'stars']);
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
    expect(play(new StoryRun(R, 'h1', '小明'), ['Play outside']).fail).toContain('shade');
    expect(play(new StoryRun(R, 'h1', '小明'), ['Stay in the shade']).fail).toBeNull();
    expect(play(new StoryRun(R, 'h2', '小明'), ['Shoot again']).fail).toContain('昆仑山');
    expect(play(new StoryRun(R, 'h3', '小明'), ['Take the bow']).fail).toContain('please');
    expect(play(new StoryRun(R, 'h4', '小明'), ['Ten, eight']).fail).toContain('nine');
    expect(play(new StoryRun(R, 'h5', '小明'), ['cold, quiet']).fail).toContain('hot');
    expect(play(new StoryRun(R, 'h6', '小明'), ['Pour it']).fail).toContain('浪费');
    expect(play(new StoryRun(R, 'h7', '小明'), ['Shoot the last sun']).fail).toContain('one sun');
    expect(play(new StoryRun(R, 'h8', '小明'), ['Shoot him now']).fail).toContain('Day for the sun');
  });
  it('what the child chose carries into the ending', () => {
    freshSave();
    const h3 = new StoryRun(R, 'h3', '小明');
    play(h3, ['Ask politely']);
    h3.saveVars();
    const h4 = new StoryRun(R, 'h4', '小明');
    play(h4, ['Ten, nine', 'Say goodnight']);
    h4.saveVars();
    expect(regionState(R).vars?.kind).toBe(1);
    expect(regionState(R).vars?.stars).toBe(true);
    const kindEnd = play(new StoryRun(R, 'h9', '小明'), ['Share them']).lines.join('\n');
    regionState(R).vars = { kind: 0, stars: false };
    const plainEnd = play(new StoryRun(R, 'h9', '小明'), ['Eat them all']).lines.join('\n');
    expect(kindEnd).toContain('best Mid-Autumn');
    expect(kindEnd).toContain('nine new stars');
    expect(plainEnd).not.toContain('best Mid-Autumn');
    expect(plainEnd).not.toContain('nine new stars');
  });
});
