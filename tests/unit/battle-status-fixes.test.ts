/* Regression tests for the 2026-12-12 review of the pet-role / support-skill battle rules (GDD §8):
   - a 防御 command (or a wrong answer's guard) ending must put a 加防 buff back, not wipe it;
   - a 反震 (thorns) blow that brings the attacker down stops its chain of combo attacks;
   - 昏睡 / 迷惑 last 2 / 2 / 3 / 3 turns (a hit wakes a sleeper early) and land by chance (昏睡 70/60/90/80%, 迷惑 50/45/75/70%);
   - the tier rules: physical pet attacks single and harder each tier, magic pets go wide (2, 3 全体), pet buffs
     1 one / 2 all / 3 one, hero schools 1 单体 → 2 全体 → 3 单体 → 4 全体;
   - 击杀追击 picks its next target at random, and a 迷惑 kill (even of a teammate) chases too. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { G } from '../../src/core/data/content';
import { givePet } from '../../src/core/progress/adventure';
import { dungeonBattle } from '../../src/core/progress/dungeon';
import { createBattle, beginRound, runRound, heroOf, petOf, partyOf, living, type Commands } from '../../src/core/battle/battle';
import { makeRng } from '../../src/core/rng';

beforeAll(loadTestContent);

/** a level-20 hero with `petId` on the field, in the first endless dungeon floor */
function withPet(petId: string, seed = 1) {
  const s = freshSave();
  s.adventure.level = 20;
  const p = givePet(s, petId, 20)!;
  s.activePet = p.uid;
  const rng = makeRng(seed), def = dungeonBattle({ mode: 'endless', floor: 1, wins: 0 }, rng);
  const b = createBattle(s, def.id, rng, [], { def, floor: 1 });
  return { b, rng };
}

describe('battle status fixes (2026-12-12)', () => {
  it('keeps a 加防 buff after the hero defends for a round', () => {
    const { b, rng } = withPet('guard_goose');
    const pet = petOf(b)!, hero = heroOf(b);
    pet.mp = pet.maxMp;
    for (const e of living(b)) e.sleep = 9; // nobody hits back: only the buff is measured
    beginRound(b, rng);
    runRound(b, { [pet.key]: { kind: 'petSkill', skill: 'pet_defup_1', target: hero.key } } as Commands, {}, rng);
    const buff = hero.defUp;
    expect(buff).toBeGreaterThan(0);

    beginRound(b, rng);
    runRound(b, { [hero.key]: { kind: 'defend' } }, {}, rng);

    expect(hero.guard).toBe(false);
    expect(hero.defUp).toBe(buff);
  });

  it('stops the combo chain once 反震 brings the attacker down', () => {
    const { b, rng } = withPet('guard_goose');
    const hero = heroOf(b), foe = living(b)[0];
    for (const e of living(b)) e.sleep = 9;
    foe.stats.thorns = 5; foe.hp = foe.maxHp = 1e7;
    hero.hp = 1;
    hero.stats.combo_rate = 1; hero.stats.combo_count = 5;
    beginRound(b, rng);

    const ev = runRound(b, { [hero.key]: { kind: 'attack', target: foe.key } }, {}, rng);

    const died = ev.findIndex(e => e.k === 'die' && (e as { who: string }).who === hero.key);
    expect(died).toBeGreaterThan(-1);
    const after = ev.slice(died).filter(e => e.k === 'hit' && (e as { from: string }).from === hero.key);
    expect(after).toEqual([]);
  });

  it('gives 昏睡 70/60/90/80% and 迷惑 50/45/75/70% by tier', () => {
    const want = { sleep: [0.7, 0.6, 0.9, 0.8], confuse: [0.5, 0.45, 0.75, 0.7] };
    for (const school of ['sleep', 'confuse'] as const) for (let t = 1; t <= 4; t++) {
      const fx = G().common.skills[`${school}${t}`].effects.find(e => e.kind === school)!;
      expect(fx.chance, `${school}${t}`).toBe(want[school][t - 1]);
    }
  });

  it('keeps a sleeper asleep for its turns, then it wakes by itself', () => {
    const { b, rng } = withPet('guard_goose');
    const hero = heroOf(b), pet = petOf(b)!, [foe, ...rest] = living(b);
    for (const e of rest) e.sleep = 99;
    foe.sleep = 2;
    const idle = { [hero.key]: { kind: 'defend' }, [pet.key]: { kind: 'defend' } } as Commands;
    for (let r = 0; r < 2; r++) {
      beginRound(b, rng);
      const ev = runRound(b, idle, {}, rng);
      expect(ev.some(e => e.k === 'asleep' && (e as { who: string }).who === foe.key), `round ${r + 1}`).toBe(true);
    }
    expect(foe.sleep).toBe(0);

    beginRound(b, rng);
    const ev = runRound(b, idle, {}, rng);

    expect(ev.some(e => e.k === 'asleep' && (e as { who: string }).who === foe.key)).toBe(false);
  });

  it('wakes a sleeper early when it is attacked', () => {
    const { b, rng } = withPet('guard_goose');
    const hero = heroOf(b), pet = petOf(b)!, [foe, ...rest] = living(b);
    for (const e of rest) e.sleep = 99;
    foe.sleep = 3; foe.hp = foe.maxHp = 1e9;
    beginRound(b, rng);

    runRound(b, { [hero.key]: { kind: 'attack', target: foe.key }, [pet.key]: { kind: 'defend' } }, {}, rng);

    expect(foe.sleep).toBe(0);
  });

  it('gives 昏睡 and 迷惑 2 / 2 / 3 / 3 turns by tier', () => {
    for (const school of ['sleep', 'confuse'] as const) for (let t = 1; t <= 4; t++) {
      const fx = G().common.skills[`${school}${t}`].effects.find(e => e.kind === school)!;
      expect(fx.turns, `${school}${t}`).toBe([2, 2, 3, 3][t - 1]);
    }
  });

  it('follows the tier rules: physical pets single and harder each tier, magic pets go wide, buffs 1 one / 2 all / 3 one; hero schools 1 single, 2 all, 3 single, 4 all', () => {
    const sk = G().common.skills;
    const one = (t: string) => t === 'single' || t === 'ally' || t === 'self';
    // 物理攻击类（连击 / 暴击 / 破防 / 追击 / 吸血）: every tier hits one enemy, harder each tier
    for (const style of ['combo', 'crit', 'pierce', 'chase', 'blood']) {
      const [t1, t2, t3] = [1, 2, 3].map(t => sk[`pet_${style}_${t}`]);
      for (const s of [t1, t2, t3]) expect(s.target, s.id).toBe('single');
      expect(t2.power, style).toBeGreaterThan(t1.power);
      expect(t3.power, style).toBeGreaterThan(t2.power);
    }
    // 魔法类 goes wide: tier 1 single, tiers 2 and 3 every enemy, tier 3 harder
    for (const el of ['fire', 'water', 'thunder', 'wind', 'earth', 'light', 'dark']) {
      const t2 = sk[`p_${el}2`], t3 = sk[`p_${el}3`];
      expect(t2.target, t2.id).toBe('all'); expect(t3.target, t3.id).toBe('all');
      expect(t3.power, el).toBeGreaterThan(t2.power);
    }
    for (const d of Object.values(G().common.pets)) {
      if (d.role !== 'magic' || G().common.petEvolutions.some(e => e.to === d.id)) continue;
      const s = sk[d.skill];
      if (s.cls !== 'pet') continue; // a fairy-tale friend's story skill
      expect(s.target, d.id).toBe('single');
      expect(s.power, d.id).toBeLessThanOrEqual(1.6);
    }
    // the support / defence / hp styles: 1 one, 2 the whole team, 3 one (bigger)
    const supportIds = Object.keys(sk).filter(id => /^pet_[a-z]+_[123]$/.test(id) && sk[id].power === 0);
    for (const id of supportIds) {
      const s = sk[id], tier = Number(id.slice(-1));
      if (tier === 2) expect(s.target, id).toBe('all'); else expect(one(s.target), `${id} ${s.target}`).toBe(true);
    }
    for (const sc of G().common.config.skillSchools.filter(x => x.cls === 'support')) for (let t = 1; t <= 4; t++) {
      const s = Object.values(sk).find(k => k.school === sc.id && k.tier === t)!;
      if (t % 2 === 0) expect(s.target, s.id).toBe('all'); else expect(one(s.target), s.id).toBe(true);
    }
  });

  it('lets a confused chase pet that knocks out its own hero chase someone else on the field', () => {
    // a chase pet (kill_chase), confused, with only its hero to hit: the hero falls, then the chase runs on
    let chased = 0;
    for (let seed = 1; seed <= 20 && !chased; seed++) {
      const { b, rng } = withPet('guard_goose', seed);
      const pet = petOf(b)!, hero = heroOf(b);
      pet.stats.kill_chase = 1; pet.stats.atk = 1e6; pet.confuse = 1;
      for (const e of living(b)) { e.sleep = 9; e.hp = e.maxHp = 1e9; }
      hero.hp = 1;
      beginRound(b, rng);
      const ev = runRound(b, { [hero.key]: { kind: 'defend' } }, {}, rng);
      const heroDown = ev.findIndex(e => e.k === 'die' && (e as { who: string }).who === hero.key);
      if (heroDown < 0) continue; // the confused pet swung at an enemy this time
      chased = ev.slice(heroDown).filter(e => e.k === 'hit' && (e as { skill: string }).skill === 'chase').length;
    }
    expect(chased).toBe(1);
  });

  it('spreads normal chase targets over more than one enemy', () => {
    const targets = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      const { b, rng } = withPet('guard_goose', seed);
      if (living(b).length < 3) continue;
      const pet = petOf(b)!, hero = heroOf(b), [first] = living(b);
      pet.stats.kill_chase = 1; pet.stats.atk = 1e6;
      for (const e of living(b)) { e.sleep = 9; e.hp = e.maxHp = 1e9; }
      first.hp = first.maxHp = 1;
      beginRound(b, rng);
      const ev = runRound(b, { [hero.key]: { kind: 'defend' }, [pet.key]: { kind: 'attack', target: first.key } }, {}, rng);
      const chase = ev.find(e => e.k === 'hit' && (e as { skill: string }).skill === 'chase') as { to: string } | undefined;
      if (chase) targets.add(String(living(b).findIndex(u => u.key === chase.to)));
    }
    expect(targets.size).toBeGreaterThan(1);
  });

  it('a warrior 打两个 skill hits the chosen enemy and one other, and just the one when it stands alone', () => {
    const cast = (keep: number) => {
      const s = freshSave();
      s.adventure.level = 30; s.skills.schools = ['sword', 'blade', 'hammer', 'bow']; s.skills.owned.w_sword2 = 1; s.skills.loadout = ['w_sword2']; s.pets = []; s.activePet = null;
      const rng = makeRng(3), def = dungeonBattle({ mode: 'endless', floor: 1, wins: 0 }, rng);
      const b = createBattle(s, def.id, rng, [], { def, floor: 1 }), hero = heroOf(b);
      partyOf(b).weapon = 'sword'; hero.mp = 999;
      beginRound(b, rng);
      for (const e of living(b)) { e.hp = e.maxHp = 1e6; e.stun = 9; }
      living(b).slice(keep).forEach(e => { e.alive = false; e.hp = 0; });
      const chosen = living(b)[0], foes = living(b).length;
      const ev = runRound(b, { [hero.key]: { kind: 'skill', skill: 'w_sword2', target: chosen.key } } as Commands, { me: true }, rng);
      const c = ev.find(e => e.k === 'cast' && (e as { who: string }).who === hero.key) as { targets: string[] } | undefined;
      return { chosen: chosen.key, targets: c?.targets ?? [], foes };
    };
    const many = cast(9);
    expect(many.foes).toBeGreaterThanOrEqual(3);
    expect(many.targets).toHaveLength(2);
    expect(many.targets[0]).toBe(many.chosen);
    expect(many.targets[1]).not.toBe(many.chosen);
    const alone = cast(1);
    expect(alone.targets).toEqual([alone.chosen]);
  });
});
