/* Skills 3.0 (2026-12-14, design/skills-equipment-v3.md §2, §9): 12 schools × 4 tiers, all open to every hero (no
   classes, no school slots, no forgetting). Physical 重击 / 连击 are single-target with a crit / combo bonus up to +70%,
   横扫 hits 2 / 2 / 3 / all; 火 水 风 雷 are pure damage with the same power per tier; 土 = 加抗性 + 加攻, 木 = 治护 (heal
   from max MP + shield from attack), 破甲 (减防 / 减抗 / 降攻), 昏睡, 混乱. The story gives 火焰 / 土 / 破甲 tier 1
   in place of 火球术 / 岩石护盾 / 圣光. Old saves move their skills to the new ones (save migration 12). */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { G, cfg } from '../../src/core/data/content';
import { allSchools, learnCheck, learnSkill, schoolSkills, usableClass } from '../../src/core/progress/classes';
import { createBattle, beginRound, runRound, heroOf, living, debuffsFoes, expectedDamage, type Commands } from '../../src/core/battle/battle';
import { supportAmount } from '../../src/core/battle/support';
import { dungeonBattle } from '../../src/core/progress/dungeon';
import { migrate, SAVE_VERSION } from '../../src/core/progress/save';
import { makeRng } from '../../src/core/rng';

beforeAll(loadTestContent);
const SK = (id: string) => G().common.skills[id];

/** a level-40 hero with these skills learnt and in the loadout, on a level-10 dungeon field */
function battleWith(skills: string[], seed = 1) {
  const s = freshSave(), rng = makeRng(seed);
  s.adventure.level = 40;
  for (const id of skills) { s.skills.owned[id] = 1; if (!s.skills.loadout.includes(id)) s.skills.loadout.push(id); }
  const def = dungeonBattle({ mode: 'endless', floor: 5, wins: 0 }, rng) // plain monsters: a 闯关 fight has the floor's boss since 2026-12-15;
  const b = createBattle(s, def.id, rng, [], { def, floor: 5 });
  const hero = heroOf(b);
  hero.mp = 999;
  beginRound(b, rng);
  return { s, b, rng, hero };
}
const cast = (id: string, target?: string, seed = 1) => {
  const w = battleWith([id], seed);
  const ev = runRound(w.b, { [w.hero.key]: { kind: 'skill', skill: id, target: target ?? living(w.b)[0].key } } as Commands, { me: true }, w.rng);
  return { ...w, ev };
};

describe('the 12 schools', () => {
  it('are 3 physical, 4 magic, 3 support and 2 control, each with tiers 1–4 at levels 10 / 20 / 30 / 40', () => {
    const groups = allSchools().map(s => `${s.id}:${s.group}`);
    expect(groups).toEqual(['heavy:物理', 'combo:物理', 'sweep:物理', 'fire:魔法', 'water:魔法', 'wind:魔法', 'thunder:魔法', 'earth:辅助', 'wood:辅助', 'break:辅助', 'sleep:控制', 'confuse:控制']);
    for (const sc of allSchools()) {
      const ks = schoolSkills(sc.id);
      expect(ks.map(k => k.tier), sc.id).toEqual([1, 2, 3, 4]);
      expect(ks.map(k => k.unlockLevel), sc.id).toEqual([10, 20, 30, 40]);
      expect(ks.map(k => k.learnPoints), sc.id).toEqual([100, 200, 400, 700]);
      for (const k of ks) expect(k.element, k.id).toBe(sc.element);
    }
    // the old schools are gone
    for (const id of ['w_sword1', 'w_bow4', 'm_earth1', 'sleep1', 'spd_buff2', 'res_buff3', 'fireball', 'stone_wall', 'light_beam', 's_dark1', 's_light1']) expect(SK(id), id).toBeUndefined();
    // only 土 and 木 carry an element among the support and control schools: no light or dark hero skill is left
    expect(allSchools().filter(s => s.group === '辅助' || s.group === '控制').map(s => s.element)).toEqual(['earth', 'wood', 'none', 'none', 'none']);
    expect(cfg().skillSchools.map(s => s.id)).not.toContain('spd_buff');
  });
  it('重击 / 连击 are single-target, stronger each tier, crit / combo up to +70%; 横扫 hits 2 / 2 / 3 / all; magic is pure damage', () => {
    for (const [sc, kind] of [['heavy', 'crit'], ['combo', 'combo']] as const) {
      const ks = schoolSkills(sc);
      expect(ks.map(k => k.target), sc).toEqual(['single', 'single', 'single', 'single']);
      expect(ks.map(k => k.effects), sc).toEqual([0.25, 0.4, 0.55, 0.7].map(v => [{ kind, value: v }]));
      expect(ks.map(k => k.power).every((p, i, a) => i === 0 || p > a[i - 1]), sc).toBe(true);
    }
    expect(schoolSkills('sweep').map(k => k.target)).toEqual(['two', 'two', 'three', 'all']);
    for (const el of ['fire', 'water', 'wind', 'thunder']) {
      const ks = schoolSkills(el);
      expect(ks.map(k => [k.target, k.power, k.mpCost]), el).toEqual([['single', 2.1, 7], ['two', 1.7, 12], ['single', 3.8, 15], ['all', 2.55, 22]]);
      for (const k of ks) expect(k.effects, k.id).toEqual([]);
    }
  });
  it('every 木 skill both heals (from max MP) and shields (from attack)', () => {
    for (const k of schoolSkills('wood')) {
      expect(k.effects.find(e => e.kind === 'heal')?.stat, k.id).toBe('mp');
      expect(k.effects.find(e => e.kind === 'shield')?.stat, k.id).toBe('atk');
    }
    // the heal follows 魔力, the shield follows 攻击
    const heal = SK('s_wood1').effects[0], shield = SK('s_wood1').effects[1];
    const low = { level: 20, maxHp: 500, maxMp: 100, stats: { atk: 100 } }, rich = { ...low, maxMp: 200 }, strong = { ...low, stats: { atk: 200 } };
    expect(supportAmount(heal, rich, 500)).toBe(2 * supportAmount(heal, low, 500));
    expect(supportAmount(shield, strong, 500)).toBe(2 * supportAmount(shield, low, 500));
    expect(supportAmount(heal, strong, 500)).toBe(supportAmount(heal, low, 500));
  });
});

describe('free learning: no classes, no school slots', () => {
  it('a level-10 hero learns tier 1 of any school without picking it first', () => {
    for (const sc of allSchools()) {
      const s = freshSave(); s.adventure.level = 10; s.currencies.points = 1e5;
      const id = schoolSkills(sc.id)[0].id;
      expect(learnCheck(s, id).ok, id).toBe(true);
      expect(learnSkill(s, id).ok, id).toBe(true);
      expect(usableClass(s, SK(id)), id).toBe(true);
    }
  });
  it('still needs the tier before it and the level', () => {
    const s = freshSave(); s.adventure.level = 20; s.currencies.points = 1e5;
    expect(learnCheck(s, 's_sleep2').ok).toBe(false);
    learnSkill(s, 's_sleep1');
    expect(learnCheck(s, 's_sleep2').ok).toBe(true);
    expect(learnCheck(s, 's_sleep3').ok).toBe(false);
    s.adventure.level = 29; learnSkill(s, 's_sleep2');
    expect(learnCheck(s, 's_sleep3').why).toContain('30');
  });
  it('a loadout mixes schools of all four groups and every one of them goes into battle', () => {
    const mix = ['w_heavy1', 'm_fire1', 's_wood1', 's_sleep1', 's_break1', 's_earth1', 's_confuse1'];
    const { b } = battleWith(mix);
    const ids = b.parties[0].skills.map(k => k.id);
    for (const id of mix) expect(ids, id).toContain(id);
  });
});

describe('in battle', () => {
  it('破甲光 lowers an enemy\'s defence and resistance for 2 rounds, so it takes more damage', () => {
    const { b, ev } = cast('s_break1');
    const e = living(b)[0];
    expect(ev.some(x => x.k === 'status' && (x as { what: string }).what === 'defDown')).toBe(true);
    expect(ev.some(x => x.k === 'status' && (x as { what: string }).what === 'resDown')).toBe(true);
    expect(e.defDown).toBe(0.25);
    expect(e.resUp).toBe(-0.25);
    expect(expectedDamage(heroOf(b), e, 2, 'fire').hi).toBeGreaterThan(expectedDamage(heroOf(b), { ...e, resUp: 0 }, 2, 'fire').hi);
    const hero = heroOf(b), withDown = expectedDamage(hero, e, 2, 'none').hi;
    const plain = expectedDamage(hero, { ...e, defDown: 0 }, 2, 'none').hi;
    expect(withDown).toBeGreaterThan(plain);
  });
  it('every 破甲 skill lowers defence, resistance and attack together', () => {
    for (const k of schoolSkills('break')) expect(k.effects.map(e => e.kind), k.id).toEqual(['defDown', 'resDown', 'atkDown']);
  });
  it('削弱咒 lowers the attack of two enemies', () => {
    const { b } = cast('s_break2');
    expect(living(b).filter(e => e.atkDown > 0).length).toBe(Math.min(2, living(b).length));
  });
  it('土 raises resistance and attack: 20%+40% one / 20%+40% two / 40%+90% one / 35%+80% all', () => {
    const ks = schoolSkills('earth');
    expect(ks.map(k => k.target)).toEqual(['ally', 'ally2', 'ally', 'all']);
    expect(ks.map(k => k.effects.map(e => `${e.kind} ${e.value}`))).toEqual([
      ['resUp 0.2', 'atkUp 0.4'], ['resUp 0.2', 'atkUp 0.4'], ['resUp 0.4', 'atkUp 0.9'], ['resUp 0.35', 'atkUp 0.8']]);
    const w = cast('s_earth1', heroOf(battleWith([]).b).key);
    expect(heroOf(w.b).resUp).toBe(0.2);
    expect(heroOf(w.b).atkDown).toBe(-0.4); // 加攻 is kept as a negative atkDown
  });
  it('木: 2 级 heals two, 3 级 one with cleansing, 4 级 everyone with cleansing', () => {
    expect(schoolSkills('wood').map(k => k.target)).toEqual(['ally', 'ally2', 'ally', 'all']);
    expect(schoolSkills('wood').map(k => k.effects.some(e => e.kind === 'cleanse'))).toEqual([false, false, true, true]);
    // the high heals heal more than tier 1
    const heal = (id: string) => SK(id).effects.find(e => e.kind === 'heal')!.ratio!;
    expect(heal('s_wood3')).toBeGreaterThan(heal('s_wood1'));
    expect(heal('s_wood4')).toBeGreaterThan(heal('s_wood1'));
  });
  it('横扫 3 级 hits three enemies when there are three', () => {
    const w = battleWith(['w_sweep3']);
    const foes = living(w.b);
    expect(foes.length).toBeGreaterThanOrEqual(3);
    const ev = runRound(w.b, { [w.hero.key]: { kind: 'skill', skill: 'w_sweep3', target: foes[0].key } } as Commands, { me: true }, w.rng);
    const hit = new Set(ev.filter(x => x.k === 'hit' && (x as { from: string }).from === w.hero.key).map(x => (x as { to: string }).to));
    expect(hit.size).toBe(3);
  });
  it('木 回春术 heals the hero and gives a shield', () => {
    const { b, rng, hero } = battleWith(['s_wood1']);
    hero.hp = 1;
    const ev = runRound(b, { [hero.key]: { kind: 'skill', skill: 's_wood1', target: hero.key } } as Commands, { me: true }, rng);
    expect(ev.some(x => x.k === 'heal' && (x as { to: string }).to === hero.key)).toBe(true);
    expect(ev.some(x => x.k === 'shield' && (x as { to: string }).to === hero.key)).toBe(true);
  });
  it('昏睡, 混乱 and 破甲 go at the enemies; 土 and 木 do not', () => {
    for (const sc of ['sleep', 'confuse', 'break']) for (const k of schoolSkills(sc)) expect(debuffsFoes(k), k.id).toBe(true);
    for (const sc of ['earth', 'wood']) for (const k of schoolSkills(sc)) expect(debuffsFoes(k), k.id).toBe(false);
  });
  it('every tier-2 magic, support and control skill has two targets', () => {
    for (const sc of ['fire', 'water', 'wind', 'thunder', 'break', 'sleep', 'confuse']) expect(schoolSkills(sc)[1].target, sc).toBe('two');
    for (const sc of ['earth', 'wood']) expect(schoolSkills(sc)[1].target, sc).toBe('ally2');
  });
  it('昏睡 only puts to sleep and 混乱 only confuses', () => {
    for (const k of schoolSkills('sleep')) expect(k.effects.map(e => e.kind), k.id).toEqual(['sleep']);
    for (const k of schoolSkills('confuse')) expect(k.effects.map(e => e.kind), k.id).toEqual(['confuse']);
  });
});

describe('save migration 12: skills 3.0', () => {
  const old = (skills: Record<string, unknown>, points = 0) => migrate({ version: 12, adventure: { level: 40 }, currencies: { gold: 0, points }, skills, inventory: { equipment: [], items: {}, equipped: {} } });
  it('moves each old school skill to the same tier of its new school, keeping the higher level', () => {
    const s = old({ owned: { strike: 2, w_sword2: 3, w_hammer2: 5, w_blade1: 1, w_bow4: 2, m_fire3: 4, m_earth1: 2, sleep2: 1, confuse2: 3, atk_buff1: 2, def_buff3: 1, res_buff3: 4, fireball: 1, stone_wall: 3, light_beam: 2 },
      loadout: ['w_sword2', 'w_hammer2', 'm_fire3', 'confuse2', 'fireball', 'light_beam'], slots: 6, cls: '', schools: ['sword', 'hammer', 'fire'] });
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.skills.owned).toEqual({ strike: 2, w_heavy2: 5, w_combo1: 1, w_sweep4: 2, m_fire3: 4, s_earth1: 3, s_sleep2: 1, s_confuse2: 3, s_earth3: 4, m_fire1: 1, s_break1: 2 });
    expect(s.skills.loadout).toEqual(['w_heavy2', 'm_fire3', 's_confuse2', 'm_fire1', 's_break1']);
    expect(s.skills.schools).toBeUndefined();
  });
  it('drops 加速 and gives back what it cost (learning and level-ups)', () => {
    const s = old({ owned: { strike: 1, spd_buff1: 1, spd_buff2: 3 }, loadout: ['spd_buff2'], slots: 3, cls: '' }, 50);
    expect(s.skills.owned).toEqual({ strike: 1 });
    expect(s.skills.loadout).toEqual(['strike']);
    // spd_buff1: 100; spd_buff2: 200 + 100 × 1 + 100 × 2
    expect(s.currencies.points).toBe(50 + 100 + 200 + 100 + 200);
  });
});
