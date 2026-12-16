import { beforeAll, expect, it } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { G, region } from '../../src/core/data/content';
import { makeRng } from '../../src/core/rng';
import { regionState } from '../../src/core/progress/save';
import { regionOpen } from '../../src/core/progress/quests';
import { wearTitle, titleBonus, titleBonusOf, talesOf } from '../../src/core/progress/tales';
import { petSkillIds } from '../../src/core/progress/classes';
import { battleRewards, grant } from '../../src/core/progress/adventure';
import { SAVE_TAGS, storyFinish, storyTags } from '../../src/core/actions/story';
import { finishExplore } from '../../src/story/explore';
import { chapterStep, failOf, grantStoryPet, storyBattleWon, StoryRun, type Tag } from '../../src/story/story';
import { beginRound, createBattle, heroOf, runRound } from '../../src/core/battle/battle';
import { valleyColors } from '../../src/ui/rainbow';

beforeAll(loadTestContent);
const R = 'rainbow_valley';

function read(knot: string, pick = 0) {
  const run = new StoryRun(R, knot, '小雨'), tags: Tag[] = [], lines: string[] = [];
  for (let beat = run.next(); beat; beat = run.next()) {
    tags.push(...beat.tags);
    if (failOf(beat)) break;
    if (beat.kind === 'choice') run.choose(pick);
    else lines.push(beat.text);
  }
  return { tags, lines: lines.join(' '), vars: run.vars() };
}

it('opens after Oz, requires the final win and awards the bell, pet and title once', () => {
  const s = freshSave(), r = region(R), rs = regionState(R), rng = makeRng(42);
  expect(regionOpen(s, R)).toBe(false);
  regionState('wizard_oz').cleared = true;
  expect(regionOpen(s, R)).toBe(true);
  const ctx = { rng, now: 0, day: 0, dev: false };
  expect(() => storyTags(s, { regionId: R, knot: 'rv9', tags: [{ tag: 'equip', arg: 'rv_bell' }] }, ctx)).toThrow();
  expect(wearTitle(s, 'rv_guardian')).toBe(false);
  expect(valleyColors(rs).filter(Boolean)).toHaveLength(0);
  expect(r.chapters).toHaveLength(9);
  const gear: string[] = [];
  for (const [i, c] of r.chapters.entries()) {
    expect(rs.chapter).toBe(i);
    expect(rs.cleared).toBe(false);
    if (c.explore) {
      expect(chapterStep(R)).toBe('explore');
      finishExplore(s, R, r.explores[c.explore], rng);
    }
    expect(chapterStep(R)).toBe('read');
    const { tags, lines, vars } = read(c.knot, i === 1 ? 1 : 0);
    expect(lines.length).toBeGreaterThan(10);
    expect(tags.some(t => t.tag === 'fail')).toBe(false);
    if (i === 8) {
      expect(lines).toContain('first note');
      expect(tags).toContainEqual({ tag: 'equip', arg: 'rv_bell' });
      const args = { regionId: R, knot: c.knot, tags: tags.filter(t => SAVE_TAGS.includes(t.tag)) };
      storyTags(s, args, ctx);
      storyTags(s, args, ctx);
    }
    storyFinish(s, { regionId: R, knot: c.knot, vars });
    if (c.battle) {
      expect(chapterStep(R)).toBe('battle');
      expect(storyBattleWon(R, c.battle)).toBe(true);
      const fight = createBattle(s, c.battle, rng);
      gear.push(...battleRewards(s, fight, rng).equip.map(e => e.base));
      expect(battleRewards(s, fight, rng).equip).toEqual([]);
    }
    expect(valleyColors(rs).filter(Boolean)).toHaveLength([0,1,2,3,3,4,7,7,7][i]);
  }
  expect(gear).toEqual(G().common.sets.rv_set.pieces);
  expect(chapterStep(R)).toBe('done');
  expect(s.inventory.equipment.filter(e => e.base === 'rv_bell')).toHaveLength(1);
  expect(grantStoryPet(s, R)?.base).toBe('rv_fox');
  expect(grantStoryPet(s, R)).toBeNull();
  expect(petSkillIds('rv_fox_3')).toEqual(['ember', 'pet_shield_2', 'p_fire3']);
  expect(talesOf(s).title).toBe('rv_guardian');
  expect(wearTitle(s, 'rv_guardian')).toBe(true);
  expect(titleBonus(s)).toBe(titleBonusOf(4));
});

it('lets the reader retry the rescue and remembers the other song and maze choices', () => {
  freshSave();
  expect(read('rv2').tags.some(t => t.tag === 'fail')).toBe(true);
  const rs = regionState(R);
  rs.vars = read('rv4', 1).vars;
  expect(read('rv9').lines).toContain('share it');
  rs.vars = read('rv4', 2).vars;
  expect(read('rv9').lines).toContain('Sing with me again');
  rs.vars = read('rv6', 1).vars;
  expect(read('rv7').lines).toContain('rabbits are safe');
});

function encounter(id: string) {
  const s = freshSave(), rng = makeRng(12);
  s.adventure.level = 33;
  for (const skill of ['m_fire1','m_water1','m_wind1']) {
    s.skills.owned[skill] = 1;
    s.skills.loadout.push(skill);
  }
  s.inventory.equipped.acc1 = grant(s, { equip: ['rv_bell'] }, rng).equip[0].uid;
  const b = createBattle(s, id, rng), h = heroOf(b);
  h.mp = h.maxMp = 9999;
  h.maxHp = 10000; h.hp = 5000;
  for (const e of b.enemies) e.hp = e.maxHp = 100000;
  function cast(skill: string, correct = true) {
    beginRound(b, rng);
    for (const e of b.enemies) e.intent = { kind: 'attack', power: .01, weight: 1 };
    return runRound(b, { [h.key]: { kind: 'skill', skill, target: b.enemies[0].key } }, { me: correct }, rng);
  }
  return { b, cast };
}

it('charges only distinct attack elements and resets after a party heal and light burst', () => {
  const { b, cast } = encounter('rv_b1');
  cast('m_fire1'); cast('m_fire1'); cast('m_water1');
  expect(b.parties[0].chime).toEqual(['fire','water']);
  const events = cast('m_wind1');
  expect(events.filter(e => e.k === 'hit' && e.skill === 'rainbow_chime').length).toBeGreaterThanOrEqual(2);
  expect(events).toContainEqual(expect.objectContaining({ k: 'heal', amount: 500 }));
  expect(b.parties[0].chime).toEqual([]);
});

it('the boss raises shadows at half health and Ash helps on correct answers only', () => {
  const { b, cast } = encounter('rv_b8'), boss = b.enemies.find(e => e.monster?.boss)!;
  boss.hp = boss.maxHp / 2;
  cast('m_fire1');
  expect(boss.phase).toBe(2);
  expect(boss.shadows).toBeGreaterThan(0);
  expect(cast('m_water1', false).some(e => e.k === 'hit' && e.skill === 'fox_fire')).toBe(false);
  const events = cast('m_water1');
  expect(events.some(e => e.k === 'shield')).toBe(true);
  expect(events.some(e => e.k === 'hit' && e.skill === 'fox_fire')).toBe(true);
  expect(events.some(e => e.k === 'cast' && e.skill === 'fox_fire')).toBe(true);
  expect(boss.shadows).toBe(0);
});
