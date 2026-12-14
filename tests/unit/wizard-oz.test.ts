/* Story 010: the tenth storybook, 《绿野仙踪》 (wizard_oz). A pure content pack built by tools/content/seed-wizard-oz.mjs
   (numbers from book-kit.mjs, 3 levels a book: 28–30). These tests pin the shape the story promises (12 chapters, a two-phase
   boss, exploration of all three kinds, a story pet whose roar raises the whole team's attack, every monster a pet line with
   an egg), that the book follows the 1900 text (silver shoes, a bucket of water) and that every chapter can be read to the end,
   wrong turns fail with a reason, and kind and brave choices carry into the ending. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { StoryRun, failOf, fieldUnlockChapter, type Beat } from '../../src/story/story';
import { G, region } from '../../src/core/data/content';
import { regionState } from '../../src/core/progress/save';
import { createBattle, beginRound, runRound, heroOf, petOf } from '../../src/core/battle/battle';
import { givePet } from '../../src/core/progress/adventure';
import { makeRng } from '../../src/core/rng';

beforeAll(loadTestContent);
const R = 'wizard_oz';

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
  it('comes tenth, after 木偶奇遇记, for levels 28–30, with 12 chapters ending on a two-phase boss', () => {
    const r = region(R), order = G().regions.map(x => x.id);
    expect(order.indexOf(R)).toBe(order.indexOf('pinocchio') + 1);
    expect(r.unlockAfter).toBe('pinocchio');
    expect(r.recLevel).toEqual([28, 30]);
    expect(r.chapters).toHaveLength(12);
    for (const c of r.chapters) expect(c.recLevel, c.knot).toBeGreaterThanOrEqual(28);
    const boss = r.battles[r.finalBattle].waves.flat().map(id => r.monsters[id]);
    expect(boss).toHaveLength(1);
    expect(boss[0].boss).toBe(true);
    expect(boss[0].element).toBe('fire');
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
      expect(m.level, m.id).toBeGreaterThanOrEqual(28);
      expect(m.level, m.id).toBeLessThanOrEqual(30);
    }
    const weakest = Math.min(...mons.map(m => m.stats.hp));
    expect(mons.filter(m => !m.boss && m.stats.hp >= 2.5 * weakest).length).toBe(2);
    expect(Object.values(r.npcs).filter(n => n.shop.length).length).toBeGreaterThanOrEqual(2);
    expect(Object.values(r.quests).length).toBeGreaterThanOrEqual(3);
    expect(r.commissions.length).toBeGreaterThanOrEqual(3);
    expect(r.commissions.length).toBeLessThanOrEqual(5);
    expect(Object.values(G().common.sets).filter(s => !s.id.startsWith('pvp_set_'))).toHaveLength(1); // only 草原新手套: the 90 series sets are gone (equipment 3.0, 2026-12-14; the 荣誉商店's PvP sets aside)
    expect(G().common.equipment.silver_shoes.name).toBe('银鞋子');
  });
  it('opens each field battle with the chapter it names', () => {
    const r = region(R);
    expect(fieldUnlockChapter(r, r.battles.ozf_munchkin)?.knot).toBe('z1'); // opens with chapter 1 so its battle has a field to train on (GDD §3.5 战前修整)
    expect(fieldUnlockChapter(r, r.battles.ozf_west)?.knot).toBe('z8');
    expect(fieldUnlockChapter(r, r.battles.ozf_south)?.knot).toBe('z11');
  });
  it("gives the cowardly lion when the tale is finished, with a roar that raises the whole team's attack", () => {
    const r = region(R), pet = G().common.pets[r.storyPet];
    expect(r.storyPet).toBe('cowardly_lion');
    const skill = G().common.skills[pet.skill];
    expect(skill.target).toBe('all');
    expect(skill.power).toBe(0);
    expect(skill.effects.map(e => e.kind)).toEqual(['atkUp']);
  });
  it('the roar raises the attack of every teammate', () => {
    const s = freshSave(), rng = makeRng(11);
    s.adventure.level = 29;
    givePet(s, 'cowardly_lion');
    s.pets[s.pets.length - 1].level = 29;
    const b = createBattle(s, 'oz_b1', rng);
    beginRound(b, rng);
    const h = heroOf(b), pet = petOf(b)!;
    // a bare level-29 hero can fall to the 剧情加强 monsters (GDD §5.9) before the roar: keep both standing, the roar is what is tested
    for (const u of [h, pet]) u.hp = u.maxHp = 1e6;
    const ev = runRound(b, { [pet.key]: { kind: 'petSkill', skill: 'courage_roar' } }, { me: true }, rng);
    const raised = ev.filter(e => e.k === 'status' && e.what === 'atkUp').map(e => (e as { to: string }).to).sort();
    expect(raised).toEqual([h.key, pet.key].sort());
    expect(h.atkDown).toBeCloseTo(-0.25);
    expect(pet.atkDown).toBeCloseTo(-0.25);
  });
  it('makes every monster and the story pet a pet line of three forms, and every monster drops its own egg', () => {
    const c = G().common;
    for (const id of [...Object.keys(region(R).monsters), 'cowardly_lion']) {
      for (const f of [id, `${id}_2`, `${id}_3`]) expect(c.pets[f], f).toBeTruthy();
      if (id !== 'cowardly_lion') expect(c.items['egg_' + id]?.kind, id).toBe('egg');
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
    expect(region(R).inkVars).toEqual(['kind', 'brave']);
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
  it('follows the 1900 book: silver shoes, a bucket of water, and clicking the heels three times', () => {
    freshSave();
    const z2 = play(new StoryRun(R, 'z2', '小明'), ['yellow brick road']).lines.join('\n');
    expect(z2).toContain('silver shoes');
    expect(z2.toLowerCase()).not.toContain('ruby');
    expect(play(new StoryRun(R, 'z11', '小明'), ['Everybody makes mistakes']).lines.join('\n')).toContain('smaller');
    expect(play(new StoryRun(R, 'z12', '小明'), []).lines.join('\n')).toContain('heels together three times');
  });
  it('a wrong turn fails with its reason; the right ones go on', () => {
    freshSave();
    expect(play(new StoryRun(R, 'z1', '小明'), ['Leave Toto']).fail).toContain('hold him tight');
    expect(play(new StoryRun(R, 'z1', '小明'), ['Get Toto']).fail).toBeNull();
    expect(play(new StoryRun(R, 'z2', '小明'), ['dark forest']).fail).toContain('yellow brick road');
    expect(play(new StoryRun(R, 'z3', '小明'), ['Stay here']).fail).toContain('Come with us');
    expect(play(new StoryRun(R, 'z4', '小明'), ['Pour water']).fail).toContain('oil');
    expect(play(new StoryRun(R, 'z5', '小明'), ['A lion who is afraid']).fail).toContain('braver');
    expect(play(new StoryRun(R, 'z6', '小明'), ['Lie down']).fail).toContain('Wake up');
    expect(play(new StoryRun(R, 'z7', '小明'), ['We will not wear']).fail).toContain('glasses');
    expect(play(new StoryRun(R, 'z8', '小明'), ['give up']).fail).toContain('together');
    expect(play(new StoryRun(R, 'z9', '小明'), ['Hide behind']).fail).toContain('roar');
    expect(play(new StoryRun(R, 'z10', '小明'), ['give her the other shoe']).fail).toContain('Stand up');
  });
  it('what the child chose carries into the ending', () => {
    freshSave();
    for (const [knot, pick] of [['z4', 'Put oil'], ['z5', 'braver than you think'], ['z11', 'Everybody makes mistakes']]) {
      const run = new StoryRun(R, knot, '小明');
      play(run, [pick]);
      run.saveVars();
    }
    expect(regionState(R).vars?.kind).toBe(2);
    expect(regionState(R).vars?.brave).toBe(true);
    const kindEnd = play(new StoryRun(R, 'z12', '小明'), []).lines.join('\n');
    regionState(R).vars = { kind: 0, brave: false };
    const plainEnd = play(new StoryRun(R, 'z12', '小明'), []).lines.join('\n');
    expect(kindEnd).toContain('no friend like you');
    expect(kindEnd).toContain('braver than I thought');
    expect(plainEnd).not.toContain('no friend like you');
    expect(plainEnd).not.toContain('braver than I thought');
  });
});
