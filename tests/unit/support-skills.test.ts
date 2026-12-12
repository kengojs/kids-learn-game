/* 2026-12-12 用户要求：人物技能增加辅助系（每系 4 级）：
   昏睡、迷惑、加攻、加速、加防、加抗性；同日改：10 级起所有人从全部 15 个系里选 3 个学习（含辅助系，不要转生）；
   转生只提高技能强化上限（未转生 10 级，每转生一次 +10 级）。 */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { G, cfg } from '../../src/core/data/content';
import { addSchool, learnCheck, schoolSkills, schoolsOf, usableClass } from '../../src/core/progress/classes';
import { skillLevelCap, upgradeSkill } from '../../src/core/progress/shop';
import { createBattle, beginRound, runRound, heroOf, living, type Commands } from '../../src/core/battle/battle';
import { dungeonBattle } from '../../src/core/progress/dungeon';
import { makeRng } from '../../src/core/rng';

beforeAll(loadTestContent);
const SK = (id: string) => G().common.skills[id];
const SUPPORT = ['sleep', 'confuse', 'atk_buff', 'spd_buff', 'def_buff', 'res_buff'];

/** a reborn hero with these schools picked and these skills learnt, on the field of a level-10 dungeon fight */
function battleWith(skills: string[], schools?: string[], seed = 1) {
  const s = freshSave(), rng = makeRng(seed);
  s.adventure.level = 20; s.adventure.rebirth = 1;
  // pick the schools the tested skills belong to, then fill up to 3
  const need = [...new Set(skills.map(id => SK(id).school).filter(Boolean))];
  const pick = schools ?? [...need, ...SUPPORT.filter(x => !need.includes(x))].slice(0, 3);
  s.skills.schools = pick; s.currencies.points = 1e6;
  for (const id of skills) { s.skills.owned[id] = 1; if (!s.skills.loadout.includes(id)) s.skills.loadout.push(id); }
  const def = dungeonBattle({ mode: 'climb', floor: 5, wins: 0 }, rng);
  const b = createBattle(s, def.id, rng, [], { def, floor: 5 });
  const hero = heroOf(b);
  hero.mp = 999;
  beginRound(b, rng); // roll this round's order
  return { s, b, rng, hero };
}

describe('the skill level cap: 10 before a rebirth, +10 per rebirth', () => {
  it('stops at the cap and a rebirth lifts it', () => {
    const s = freshSave(); s.currencies.points = 1e9; s.skills.owned.strike = 1;
    expect(skillLevelCap(s)).toBe(cfg().skillLevelCap);
    expect(cfg().skillLevelCap).toBe(10); expect(cfg().skillLevelCapPerRebirth).toBe(10);
    while (upgradeSkill(s, 'strike')) { /* raise it as far as it goes */ }
    expect(s.skills.owned.strike).toBe(10);
    s.adventure.rebirth = 1;
    expect(skillLevelCap(s)).toBe(20);
    while (upgradeSkill(s, 'strike')) { /* again */ }
    expect(s.skills.owned.strike).toBe(20);
  });
});

describe('six support schools, four tiers each', () => {
  it('each support school has 4 tiers and its skills are free of weapon requirements', () => {
    expect(schoolsOf('support').map(s => s.id).sort()).toEqual([...SUPPORT].sort());
    for (const id of SUPPORT) {
      const list = schoolSkills(id);
      expect(list, id).toHaveLength(4);
      expect(list.map(k => k.tier), id).toEqual([1, 2, 3, 4]);
      for (const k of list) { expect(k.cls).toBe('support'); expect(k.power).toBe(0); expect(k.weapon || '').toBe(''); }
    }
  });
  it('the effects are the ones the user asked for', () => {
    expect(SK('sleep1').effects.some(e => e.kind === 'sleep')).toBe(true);
    expect(SK('confuse1').effects.some(e => e.kind === 'confuse')).toBe(true);
    expect(SK('atk_buff1').effects.some(e => e.kind === 'atkUp')).toBe(true);
    expect(SK('spd_buff1').effects.some(e => e.kind === 'spdUp')).toBe(true);
    expect(SK('def_buff1').effects.some(e => e.kind === 'defUp')).toBe(true);
    expect(SK('res_buff1').effects.some(e => e.kind === 'resUp')).toBe(true);
  });
});

describe('support schools are open from level 10, like every school', () => {
  it('a level-10 hero who never was reborn may pick and learn a support school', () => {
    const s = freshSave(); s.adventure.level = 10; s.currencies.points = 1e6;
    expect(learnCheck(s, 'sleep1').ok).toBe(false); // not picked yet
    expect(addSchool(s, 'sleep').ok).toBe(true);
    expect(usableClass(s, SK('sleep1'))).toBe(true);
    expect(usableClass(s, SK('m_fire1'))).toBe(false);
    expect(learnCheck(s, 'sleep1').ok).toBe(true);
    expect(learnCheck(s, 'sleep2').ok).toBe(false); // tier 2: learn tier 1 first and reach level 20
  });
  it('warrior, mage and support schools mix in the three slots', () => {
    const s = freshSave(); s.adventure.level = 25;
    for (const id of ['sword', 'fire', 'sleep']) expect(addSchool(s, id).ok).toBe(true);
    expect(usableClass(s, SK('w_sword1'))).toBe(true);
    expect(usableClass(s, SK('m_fire1'))).toBe(true);
    expect(usableClass(s, SK('sleep1'))).toBe(true);
  });
});

/** cast a chance-based control skill (昏睡 / 迷惑 land 50–80% of the time) on the first enemy, trying seeds until it lands */
function castUntilLands(id: string, what: 'sleep' | 'confuse') {
  for (let seed = 1; seed <= 20; seed++) {
    const { b, rng, hero } = battleWith([id], undefined, seed);
    const e = living(b)[0];
    const ev = runRound(b, { [hero.key]: { kind: 'skill', skill: id, target: e.key } } as Commands, { me: true }, rng);
    if (ev.some(x => x.k === 'status' && (x as { what: string }).what === what && (x as { to: string }).to === e.key)) return { b, rng, hero, e };
  }
  throw new Error(`${id} never landed in 20 seeds`);
}

describe('the new support skills work in battle', () => {
  it('昏睡 puts an enemy to sleep, it cannot act, and a hit wakes it', () => {
    const { b, rng, hero, e } = castUntilLands('sleep1', 'sleep');
    // a sleeping enemy loses its turn (the state is spent when it acts)
    e.sleep = 1;
    beginRound(b, rng);
    const ev2 = runRound(b, {}, {}, rng);
    expect(ev2.some(x => x.k === 'asleep' && (x as { who: string }).who === e.key)).toBe(true);
    // a hit wakes it
    e.sleep = 2;
    const before = e.hp;
    runRound(b, { [hero.key]: { kind: 'attack', target: e.key } } as Commands, { me: true }, rng);
    expect(e.sleep).toBe(0);
    expect(e.hp).toBeLessThanOrEqual(before);
  });
  it('迷惑 makes an enemy attack someone on the field, friend or foe', () => {
    const { b, rng, e } = castUntilLands('confuse1', 'confuse');
    e.confuse = 1;
    beginRound(b, rng);
    const ev = runRound(b, {}, {}, rng);
    expect(ev.some(x => x.k === 'confused' && (x as { who: string }).who === e.key)).toBe(true);
  });
  it('the buff schools raise the whole party', () => {
    for (const [id, what] of [['atk_buff2', 'atkUp'], ['spd_buff2', 'spdUp'], ['def_buff2', 'defUp'], ['res_buff2', 'resUp']] as const) {
      const { b, rng, hero } = battleWith([id]);
      const ev = runRound(b, { [hero.key]: { kind: 'skill', skill: id } } as Commands, { me: true }, rng);
      expect(ev.some(x => x.k === 'status' && (x as { what: string }).what === what), id).toBe(true);
      if (what === 'spdUp') expect(hero.spdUp).toBeGreaterThan(0);
      if (what === 'defUp') expect(hero.defUp).toBeGreaterThan(0);
      if (what === 'resUp') expect(hero.resUp).toBeGreaterThan(0);
    }
  });
});

describe('the old skills page still works', () => {
  it('the nine class schools keep four tiers each', () => {
    expect(cfg().skillSchools.filter(s => s.cls === 'warrior' || s.cls === 'mage')).toHaveLength(9);
    for (const id of ['sword', 'fire']) expect(schoolSkills(id)).toHaveLength(4);
  });
});
