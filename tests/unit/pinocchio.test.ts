/* Story 009: the ninth storybook, 《木偶奇遇记》 (pinocchio). A pure content pack built by tools/content/seed-pinocchio.mjs
   (numbers from book-kit.mjs, 3 levels a book: 25–27). These tests pin the shape the story promises (10 chapters, a two-phase
   boss, exploration of all three kinds, a story pet whose chirp clears bad states and raises the whole team's attack, every
   monster a pet line with an egg) and that every chapter can be read to the end, wrong turns fail with a reason, and kind and
   honest choices carry into the ending. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { StoryRun, failOf, fieldUnlockChapter, type Beat } from '../../src/story/story';
import { G, region } from '../../src/core/data/content';
import { regionState } from '../../src/core/progress/save';
import { createBattle, beginRound, runRound, heroOf, petOf, living, expectedDamage } from '../../src/core/battle/battle';
import { givePet } from '../../src/core/progress/adventure';
import { makeRng } from '../../src/core/rng';

beforeAll(loadTestContent);
const R = 'pinocchio';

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
  it('comes ninth, after 后羿射日, for levels 25–27, with 10 chapters ending on a two-phase boss', () => {
    const r = region(R), order = G().regions.map(x => x.id);
    expect(order.indexOf(R)).toBe(order.indexOf('houyi_suns') + 1);
    expect(r.unlockAfter).toBe('houyi_suns');
    expect(r.recLevel).toEqual([25, 27]);
    expect(r.chapters).toHaveLength(10);
    for (const c of r.chapters) expect(c.recLevel, c.knot).toBeGreaterThanOrEqual(25);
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
      expect(m.level, m.id).toBeGreaterThanOrEqual(25);
      expect(m.level, m.id).toBeLessThanOrEqual(27);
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
    expect(fieldUnlockChapter(r, r.battles.pf_town)?.knot).toBe('p1');
    expect(fieldUnlockChapter(r, r.battles.pf_toyland)?.knot).toBe('p7');
    expect(fieldUnlockChapter(r, r.battles.pf_beach)?.knot).toBe('p9');
  });
  it('gives the talking cricket when the tale is finished, with a chirp that clears bad states and raises attack', () => {
    const r = region(R), pet = G().common.pets[r.storyPet];
    expect(r.storyPet).toBe('talking_cricket');
    const skill = G().common.skills[pet.skill];
    expect(skill.target).toBe('all');
    expect(skill.power).toBe(0);
    expect(skill.effects.map(e => e.kind)).toEqual(['cleanse', 'atkUp']);
  });
  it('the chirp wakes, puts out and un-weakens every teammate, then raises their attack', () => {
    const s = freshSave(), rng = makeRng(9);
    s.adventure.level = 26;
    givePet(s, 'talking_cricket');
    s.pets[s.pets.length - 1].level = 26;
    const b = createBattle(s, 'n_b1', rng);
    beginRound(b, rng);
    const h = heroOf(b), pet = petOf(b)!;
    h.stun = 1; h.burn = 0.05; h.burnTurns = 2; h.atkDown = 0.3; h.atkDownTurns = 2;
    const ev = runRound(b, { [pet.key]: { kind: 'petSkill', skill: 'conscience_chirp' } }, { me: true }, rng);
    const cured = ev.filter(e => e.k === 'cure').map(e => (e as { to: string }).to).sort();
    const raised = ev.filter(e => e.k === 'status' && e.what === 'atkUp').map(e => (e as { to: string }).to).sort();
    expect(cured).toEqual([h.key, pet.key].sort());
    expect(raised).toEqual([h.key, pet.key].sort());
    expect(h.burnTurns).toBe(0);
    expect(h.atkDown).toBeLessThan(0);
  });
  it('a raised attack hits harder', () => {
    const s = freshSave(), rng = makeRng(10);
    s.adventure.level = 26;
    const b = createBattle(s, 'n_b1', rng);
    const h = heroOf(b), t = living(b)[0];
    const plain = expectedDamage(h, t, 1, h.element).lo;
    h.atkDown = -0.2;
    expect(expectedDamage(h, t, 1, h.element).lo).toBeGreaterThan(plain);
  });
  it('makes every monster and the story pet a pet line of three forms, and every monster drops its own egg', () => {
    const c = G().common;
    for (const id of [...Object.keys(region(R).monsters), 'talking_cricket']) {
      for (const f of [id, `${id}_2`, `${id}_3`]) expect(c.pets[f], f).toBeTruthy();
      if (id !== 'talking_cricket') expect(c.items['egg_' + id]?.kind, id).toBe('egg');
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
    expect(region(R).inkVars).toEqual(['kind', 'honest']);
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
    expect(play(new StoryRun(R, 'p1', '小明'), ['Run out of the door']).fail).toContain('Thank you');
    expect(play(new StoryRun(R, 'p1', '小明'), ['Thank you, Father']).fail).toBeNull();
    expect(play(new StoryRun(R, 'p2', '小明'), ['Be quiet']).fail).toContain('listen');
    expect(play(new StoryRun(R, 'p3', '小明'), ['sell the book']).fail).toContain('外套');
    expect(play(new StoryRun(R, 'p4', '小明'), ['plant them']).fail).toContain('Money does not grow');
    expect(play(new StoryRun(R, 'p5', '小明'), ['I lost them']).fail).toContain('truth');
    expect(play(new StoryRun(R, 'p6', '小明'), ['Throw it away']).fail).toContain('糖');
    expect(play(new StoryRun(R, 'p7', '小明'), ['Stay and play']).fail).toContain('上学');
    expect(play(new StoryRun(R, 'p8', '小明'), ['Forget about him']).fail).toContain('出海');
    expect(play(new StoryRun(R, 'p9', '小明'), ['Stay here and wait']).fail).toContain('游出去');
  });
  it('what the child chose carries into the ending', () => {
    freshSave();
    const p5 = new StoryRun(R, 'p5', '小明');
    play(p5, ['Tell the truth']);
    p5.saveVars();
    const p8 = new StoryRun(R, 'p8', '小明');
    play(p8, ['take a boat']);
    p8.saveVars();
    expect(regionState(R).vars?.kind).toBe(1);
    expect(regionState(R).vars?.honest).toBe(true);
    const kindEnd = play(new StoryRun(R, 'p10', '小明'), ['Work hard']).lines.join('\n');
    regionState(R).vars = { kind: 0, honest: false };
    const plainEnd = play(new StoryRun(R, 'p10', '小明'), ['Play all day']).lines.join('\n');
    expect(kindEnd).toContain('best son');
    expect(kindEnd).toContain('always tell the truth');
    expect(plainEnd).not.toContain('best son');
    expect(plainEnd).not.toContain('always tell the truth');
  });
});
