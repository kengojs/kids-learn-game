/* The 2026-11-21 skill redesign (GDD §5 职业与技能, §8.1; since 2026-12-12 no classes: from cfg.classLevel every hero
   picks 3 schools):  four warrior weapon schools
   and five mage element schools of four tiers each (1 单体小, 2 全体小, 3 单体高, 4 全体高), learnt in order with a
   level (10 / 20 / 30 / 40 since 2026-12-03, words learnt no longer count) and study points; pets add one skill per
   evolution; old saves keep their skills as the class skills that replaced them. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { cfg, G } from '../../src/core/data/content';
import { commonSkills } from '../../src/core/progress/classes';
import { learnCheck, learnSkill, petSkillIds } from '../../src/core/progress/classes';
import { createBattle, runRound, beginRound, petOf, living } from '../../src/core/battle/battle';
import { givePet } from '../../src/core/progress/adventure';
import { migrate, SAVE_VERSION, type SaveData } from '../../src/core/progress/save';
import { useItem } from '../../src/core/progress/shop';
import { makeRng } from '../../src/core/rng';

beforeAll(loadTestContent);
const SK = (id: string) => G().common.skills[id];
const sure = () => { const r = makeRng(3); r.chance = () => true; return r; };
const ready = (lv: number) => { const s = freshSave(); s.adventure.level = lv; s.currencies.points = 99999; return s; };

describe('the tables', () => {
  it('level rewards give no skills any more; 书爷爷 teaches only 通用 skills', () => {
    expect(G().common.levelRewards.every(r => !r.skill)).toBe(true);
  });
  it('the only 通用 skill is 普通攻击: the story gives school tier-1 skills since 2026-12-14', () => {
    expect(commonSkills().map(k => k.id)).toEqual(['strike']);
  });
});


describe('learning a tier', () => {
  it('tier n needs level 10n: 19 cannot learn tier 2, 20 can', () => {
    const s = ready(19);
    expect(learnSkill(s, 'm_wind1').ok).toBe(true);
    expect(learnCheck(s, 'm_wind2').ok).toBe(false);
    s.adventure.level = 20;
    expect(learnCheck(s, 'm_wind2').ok).toBe(true);
  });
  it('an old skill book goes through the same gates', () => {
    const s = ready(5); s.inventory.items.book_sword_slash = 1;
    expect(useItem(s, 'book_sword_slash').ok).toBe(false);
    expect(s.inventory.items.book_sword_slash).toBe(1);
  });
});


describe('pets: one more skill per evolution', () => {
  it('a first form knows one skill; each evolution adds the next tier of its own school', () => {
    // 2026-12-11 宠物定位: a line's skills are its 流派's three tiers (暴躁兔 = 物理 · 破防), not an element 2/3 skill
    expect(petSkillIds('angry_bunny')).toEqual(['pet_pierce_1']);
    const two = petSkillIds('angry_bunny_2'), three = petSkillIds('angry_bunny_3');
    expect(two).toEqual(['pet_pierce_1', 'pet_pierce_2']);
    expect(three).toEqual(['pet_pierce_1', 'pet_pierce_2', 'pet_pierce_3']);
    expect(SK(two[1]).tier).toBe(2); expect(SK(three[2]).tier).toBe(3);
    expect(SK(three[2]).power).toBeGreaterThan(SK(two[1]).power);
    expect(three.slice(0, 2)).toEqual(two);
  });
  it('in battle the pet can use any skill it knows', () => {
    const s = ready(20); s.pets = []; s.activePet = null;
    const p = givePet(s, 'angry_bunny_3', 20, makeRng(2))!;
    s.activePet = p.uid;
    const b = createBattle(s, 'f_grass', makeRng(1)), pet = petOf(b)!, rng = sure();
    expect(pet.skills!.map(k => k.id)).toEqual(petSkillIds('angry_bunny_3'));
    beginRound(b, rng);
    pet.mp = pet.maxMp;
    const third = pet.skills![2], mp0 = pet.mp;
    runRound(b, { [pet.key]: { kind: 'petSkill', skill: third.id, target: living(b)[0].key } }, { me: true }, rng);
    expect(mp0 - pet.mp).toBeGreaterThanOrEqual(third.mpCost - cfg().mpRegen);
  });
});


describe('old saves', () => {
  it('starts fresh instead of migrating old skills', () => {
    const old = { version: 3, skills: { owned: { strike: 1, sword_slash: 3, spark: 2, vine_bind: 1, fireball: 1 }, loadout: ['sword_slash', 'vine_bind', 'fireball'], slots: 4 } };
    const s = migrate(old);
    expect(s.skills.owned).toEqual({ strike: 1 });
    expect(s.skills.loadout).toEqual(['strike']);
    expect(s.skills.cls).toBe('');
  });
  it('a whole older save is deliberately discarded for equipment v2', () => {
    const v3 = JSON.parse(JSON.stringify(freshSave())) as Record<string, any>;
    v3.version = 3; delete v3.skills.cls;
    v3.skills.owned = { strike: 2, blade_flurry: 1, arrow_rain: 2, break_spell: 1, splash: 1 }; v3.skills.loadout = ['blade_flurry', 'break_spell', 'splash'];
    v3.adventure.level = 15; v3.currencies.points = 321;
    let s!: SaveData;
    expect(() => { s = migrate(v3); }).not.toThrow();
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.skills.owned).toEqual({ strike: 1 });
    expect(s.skills.loadout).toEqual(['strike']);
    expect(s.adventure.level).toBe(1); expect(s.currencies.points).toBe(0);
  });
});

describe('save migration 7: 治愈之歌 leaves the hero (2026-12-03)', () => {
  it('removes it from the skills, the loadout and the bag and gives the study points back', () => {
    // arrange: a version-7 save that learnt 治愈之歌, raised it to Lv3, has it in battle and still holds an old book
    const s = freshSave() as unknown as Record<string, unknown> & SaveData;
    (s as { version: number }).version = 7;
    s.skills.owned.heal_song = 3; s.skills.loadout = ['heal_song']; s.inventory.items.book_heal_song = 1; s.currencies.points = 10;
    // act
    const m = migrate(JSON.parse(JSON.stringify(s)));
    // assert: 260 to learn + 80 + 160 for the two level-ups + 260 for the book
    expect(m.version).toBe(SAVE_VERSION);
    expect(m.skills.owned.heal_song).toBeUndefined();
    expect(m.skills.loadout).toEqual(['strike']);
    expect(m.inventory.items.book_heal_song).toBeUndefined();
    expect(m.currencies.points).toBe(10 + 260 + 80 + 160 + 260);
  });
});
