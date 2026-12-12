/* 2026-12-12 stun bugs (GDD §5.1):
   - a stunned pet must not stop its hero from casting a skill that round;
   - a stunned hero does not let the pet act without a question: the pet's command now asks it, and a wrong
     answer makes the pet guard instead. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { givePet } from '../../src/core/progress/adventure';
import { dungeonBattle } from '../../src/core/progress/dungeon';
import { createBattle, beginRound, runRound, roundAsks, heroOf, petOf, partyOf, living, type Commands } from '../../src/core/battle/battle';
import { makeRng } from '../../src/core/rng';

beforeAll(loadTestContent);

function withPet(seed = 1) {
  const s = freshSave();
  s.adventure.level = 20;
  const p = givePet(s, 'guard_goose', 20)!;
  s.activePet = p.uid;
  const rng = makeRng(seed), def = dungeonBattle({ mode: 'endless', floor: 1, wins: 0 }, rng);
  const b = createBattle(s, def.id, rng, [], { def, floor: 1 });
  return { b, rng };
}

describe('stun and commands', () => {
  it('lets the hero cast a skill while the pet is stunned', () => {
    const { b, rng } = withPet();
    const hero = heroOf(b), pet = petOf(b)!, foe = living(b)[0];
    for (const e of living(b)) e.sleep = 9;
    hero.mp = hero.maxMp;
    beginRound(b, rng);
    pet.stun = 1;
    const skill = partyOf(b).skills.find(s => s.power > 0 && !s.weapon)!;
    const cmds: Commands = { [hero.key]: { kind: 'skill', skill: skill.id, target: foe.key } };

    expect(roundAsks(b, cmds)).toBe(true);
    const ev = runRound(b, cmds, { me: true }, rng);

    expect(ev.some(e => e.k === 'cast' && (e as { who: string }).who === hero.key)).toBe(true);
    expect(ev.some(e => e.k === 'stunned' && (e as { who: string }).who === pet.key)).toBe(true);
  });

  it('asks the question for the pet command while the hero is stunned', () => {
    const { b, rng } = withPet();
    const hero = heroOf(b), pet = petOf(b)!, foe = living(b)[0];
    beginRound(b, rng);
    hero.stun = 1;
    const cmds: Commands = { [pet.key]: { kind: 'attack', target: foe.key } };

    expect(roundAsks(b, cmds)).toBe(true);
  });

  it('makes the pet guard on a wrong answer while the hero is stunned', () => {
    const { b, rng } = withPet();
    const hero = heroOf(b), pet = petOf(b)!, foe = living(b)[0];
    for (const e of living(b)) e.sleep = 9;
    beginRound(b, rng);
    hero.stun = 1;

    const ev = runRound(b, { [pet.key]: { kind: 'attack', target: foe.key } }, { me: false }, rng);

    expect(ev.some(e => e.k === 'turn' && (e as { who: string }).who === pet.key)).toBe(false);
    expect(ev.some(e => e.k === 'status' && (e as { to: string; what: string }).to === pet.key && (e as { what: string }).what === 'defend')).toBe(true);
  });

  it('does not ask for a pet attack when the hero can act', () => {
    const { b, rng } = withPet();
    const pet = petOf(b)!, hero = heroOf(b), foe = living(b)[0];
    beginRound(b, rng);
    expect(roundAsks(b, { [hero.key]: { kind: 'defend' }, [pet.key]: { kind: 'attack', target: foe.key } })).toBe(false);
  });
});
