/* The 2026-11-21 skill redesign (GDD §5 职业与技能, §8.1): two classes from cfg.classLevel, four warrior weapon schools
   and five mage element schools of four tiers each (1 单体小, 2 全体小, 3 单体高, 4 全体高), learnt in order with a
   level (10 / 20 / 30 / 40 since 2026-12-03, words learnt no longer count) and study points; pets add one skill per
   evolution; old saves keep their skills as the class skills that replaced them. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { cfg, G, allKnowledge } from '../../src/core/data/content';
import { commonSkills } from '../../src/core/progress/classes';
import { chooseClass, learnCheck, learnSkill, petSkillIds, schoolSkills, schoolsOf, usableClass } from '../../src/core/progress/classes';
import { createBattle, partyOf, canUse, runRound, beginRound, heroOf, petOf, living, type BEvent } from '../../src/core/battle/battle';
import { newEquip, givePet } from '../../src/core/progress/adventure';
import { migrate, SAVE_VERSION, type ItemState, type SaveData } from '../../src/core/progress/save';
import { toggleLoadout, useItem } from '../../src/core/progress/shop';
import { makeRng } from '../../src/core/rng';

beforeAll(loadTestContent);
const SK = (id: string) => G().common.skills[id];
const wear = (s: SaveData, base: string) => { const e = newEquip(s, base, 'white', makeRng(1)); s.inventory.equipment.push(e); s.inventory.equipped.weapon = e.uid; };
/** mark n words as learnt here (ladder done), or as only placement-assumed */
function words(s: SaveData, n: number, from = 0, assumed = false) {
  const ws = allKnowledge().filter(k => k.kind === 'word').slice(from, from + n);
  for (const w of ws) s.knowledge[w.id] = { stage: 6, stageCorrect: 0, ladderDone: true, firstDay: 0, lastSeen: 0, review: null, mastered: assumed, masteredDay: null, rusty: false,
    today: { day: 0, correct: 0, wrong: 0, nodeDone: false, retry: false }, fsrs: null, seen: 1, right: 1, ...(assumed ? { assumed: true } : {}) } as ItemState;
}
const ready = (lv: number) => { const s = freshSave(); s.adventure.level = lv; s.currencies.points = 99999; return s; };
const sure = () => { const r = makeRng(3); r.chance = () => true; return r; };

describe('the tables', () => {
  it('warriors have the four weapon schools, mages the five element schools, each with tiers 1–4', () => {
    expect(schoolsOf('warrior').map(s => s.weapon)).toEqual(['sword', 'blade', 'hammer', 'bow']);
    expect(schoolsOf('mage').map(s => s.element).sort()).toEqual(['earth', 'fire', 'thunder', 'water', 'wind']);
    for (const sc of [...schoolsOf('warrior'), ...schoolsOf('mage')]) {
      const k = schoolSkills(sc.id);
      expect(k.map(x => x.tier), sc.id).toEqual([1, 2, 3, 4]);
      // 2026-12-12: physical (warrior) skills hit at most two enemies, hard; magic goes wide on tiers 2 and 4
      expect(k.map(x => x.target), sc.id).toEqual(sc.cls === 'warrior' ? ['single', 'two', 'single', 'two'] : ['single', 'all', 'single', 'all']);
      expect(k[0].power).toBeGreaterThan(k[1].power); // one enemy > several
      expect(k[2].power).toBeGreaterThan(k[0].power); // high > small
      expect(k[3].power).toBeGreaterThan(k[1].power);
      expect(k.every(x => x.weapon === sc.weapon), sc.id).toBe(true); // mages: staff
      expect(k.map(x => x.unlockLevel), sc.id).toEqual([10, 20, 30, 40]); // level only (2026-12-03)
      expect(k.every(x => !x.words), sc.id).toBe(true);
      for (let i = 1; i < 4; i++) expect(k[i].learnPoints).toBeGreaterThan(k[i - 1].learnPoints);
    }
  });
  it('level rewards give no skills any more; 书爷爷 teaches only 通用 skills', () => {
    expect(G().common.levelRewards.every(r => !r.skill)).toBe(true);
  });
  it('the 通用 skills are only 武器敲击, 火球术, 岩石护盾 and 圣光 (2026-12-03)', () => {
    expect(commonSkills().map(k => k.id).sort()).toEqual(['fireball', 'light_beam', 'stone_wall', 'strike']);
  });
});

describe('picking a class', () => {
  it('not before cfg.classLevel; the first pick is free, a change costs study points', () => {
    const s = ready(cfg().classLevel - 1);
    expect(chooseClass(s, 'mage').ok).toBe(false);
    s.adventure.level = cfg().classLevel; s.currencies.points = 0;
    expect(chooseClass(s, 'mage').ok).toBe(true);
    expect(s.skills.cls).toBe('mage');
    expect(chooseClass(s, 'warrior').ok).toBe(false); // no points for the change
    s.currencies.points = cfg().classChangePoints;
    expect(chooseClass(s, 'warrior').ok).toBe(true);
    expect(s.currencies.points).toBe(0);
  });
  it('a change keeps the other class skills learnt but takes them out of the loadout', () => {
    const s = ready(12); chooseClass(s, 'mage'); words(s, 30);
    expect(learnSkill(s, 'm_fire1').ok).toBe(true);
    expect(toggleLoadout(s, 'm_fire1')).toBe(true);
    chooseClass(s, 'warrior');
    expect(s.skills.owned.m_fire1).toBe(1);
    expect(s.skills.loadout).not.toContain('m_fire1');
    expect(toggleLoadout(s, 'm_fire1')).toBe(false);
    expect(usableClass(s, SK('m_fire1'))).toBe(false);
    expect(usableClass(s, SK('fireball'))).toBe(true); // 通用
  });
});

describe('learning a tier', () => {
  it('needs the class, the tier before it and the level, no learnt words; then costs study points', () => {
    const s = ready(30);
    expect(learnCheck(s, 'w_sword1').ok).toBe(false); // no class
    chooseClass(s, 'warrior');
    const p0 = s.currencies.points;
    expect(learnSkill(s, 'w_sword1').ok).toBe(true); // no words learnt at all
    expect(p0 - s.currencies.points).toBe(SK('w_sword1').learnPoints);
    expect(learnCheck(s, 'w_sword3').ok).toBe(false); // tier 2 first
    expect(learnSkill(s, 'w_sword2').ok).toBe(true);
    s.adventure.level = SK('w_sword3').unlockLevel - 1;
    expect(learnCheck(s, 'w_sword3').ok).toBe(false); // level
    s.adventure.level = SK('w_sword3').unlockLevel;
    expect(learnSkill(s, 'w_sword3').ok).toBe(true);
    expect(learnCheck(s, 'm_fire1').ok).toBe(false); // the other class
  });
  it('tier n needs level 10n: 19 cannot learn tier 2, 20 can', () => {
    const s = ready(19); chooseClass(s, 'mage');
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

describe('in battle', () => {
  it('only the class skills (and 通用) go into battle; a mage skill needs a staff', () => {
    const s = ready(12); chooseClass(s, 'mage'); words(s, 30); learnSkill(s, 'm_fire1');
    s.skills.loadout = ['strike', 'm_fire1'];
    wear(s, 'wood_sword');
    let b = createBattle(s, 'f_grass', makeRng(1));
    expect(canUse(b, SK('m_fire1'))).toBe(false); // a sword is not a staff (empty hands count as a staff)
    wear(s, 'wood_wand');
    b = createBattle(s, 'f_grass', makeRng(1));
    expect(canUse(b, SK('m_fire1'))).toBe(true);
    s.skills.cls = 'warrior';
    b = createBattle(s, 'f_grass', makeRng(1));
    expect(partyOf(b).skills.map(k => k.id)).toEqual(['strike']);
  });
  const cast = (skill: string, weapon: string, cls: 'warrior' | 'mage') => {
    const s = ready(30); s.skills.cls = cls; s.skills.owned[skill] = 1; s.skills.loadout = [skill]; wear(s, weapon);
    s.pets = []; s.activePet = null;
    const b = createBattle(s, 'f_grass', makeRng(1)), rng = sure();
    beginRound(b, rng);
    const target = living(b)[0];
    target.hp = target.maxHp = 99999;
    const ev = runRound(b, { [heroOf(b).key]: { kind: 'skill', skill, target: target.key } }, { me: true }, rng);
    return { b, target, hits: ev.filter((e): e is Extract<BEvent, { k: 'hit' }> => e.k === 'hit' && e.skill === skill && e.to === target.key) };
  };
  it('多段 splits one cast into that many hits, and a combo (sure here) adds one more after them', () => {
    expect(cast('w_bow1', 'reed_bow', 'warrior').hits).toHaveLength(3);
    const h = cast('w_bow3', 'reed_bow', 'warrior').hits;
    expect(h).toHaveLength(4);
    expect(h.map(x => x.combo)).toEqual([0, 0, 0, 1]); // three arrows of the skill, then combo attack no. 1
    // the combo hit is a comboHitMul share of one arrow (give or take the weapon's ±15% wobble on each)
    const r = h[3].amount / h[0].amount;
    expect(r).toBeGreaterThan(cfg().comboHitMul * 0.85 / 1.15);
    expect(r).toBeLessThan(cfg().comboHitMul * 1.15 / 0.85);
  });
  it('潮汐 lowers the target\'s attack; 大地 gives the caster a shield', () => {
    expect(cast('m_water1', 'wood_wand', 'mage').target.atkDown).toBeGreaterThan(0);
    const e = cast('m_earth1', 'wood_wand', 'mage');
    expect(heroOf(e.b).shield).toBeGreaterThan(0);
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
