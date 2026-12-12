/* 打死的怪物不会再被打：同一回合里一只怪物倒下后，宠物（和其他人）的攻击、技能、追击、溅射都换到还活着的敌人身上，
   事件流里不会有对已倒下单位的 cast / hit / turn。 */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { G } from '../../src/core/data/content';
import { givePet } from '../../src/core/progress/adventure';
import { makeRng } from '../../src/core/rng';
import { dungeonBattle } from '../../src/core/progress/dungeon';
import { createBattle, beginRound, runRound, heroOf, petOf, partyOf, living, type Commands, type BEvent } from '../../src/core/battle/battle';

beforeAll(loadTestContent);

describe('no blows on a monster that already fell', () => {
  it('pets and heroes never attack a monster that died earlier in the same round', () => {
    let deadHits = 0, petTurns = 0, kills = 0;
    const first: string[] = [];
    const petIds = Object.keys(G().common.pets);
    for (let seed = 1; seed <= 80; seed++) {
      const s = freshSave();
      s.adventure.level = 20;
      const p = givePet(s, petIds[seed % petIds.length], 20);
      if (p) s.activePet = p.uid;
      const rng = makeRng(seed), def = dungeonBattle({ mode: 'endless', floor: 1 + (seed % 3), wins: seed % 10 }, rng);
      const b = createBattle(s, def.id, rng, [], { def, floor: 1 + (seed % 3) });
      const hero = heroOf(b), pet = petOf(b);
      hero.hp = hero.maxHp = 1e6; hero.stats.combo_rate = 0.5; hero.stats.splash_rate = 0.3;
      if (pet) { pet.hp = pet.maxHp = 1e6; pet.stats.combo_rate = 0.4; }
      for (let r = 0; r < 15 && !b.result; r++) {
        beginRound(b, rng);
        // everyone aims at the weakest monster, so one of them often kills it before the other acts
        const tgt = [...living(b)].sort((x, y) => x.hp - y.hp)[0]?.key;
        const hs = partyOf(b).skills, ps = pet?.skills ?? [];
        const hsk = hs.length && r % 3 ? hs[(seed + r) % hs.length] : undefined;
        if (hsk) hero.mp = hero.maxMp = 1e6;
        const cmds: Commands = { [hero.key]: hsk ? { kind: 'skill', target: tgt, skill: hsk.id } : { kind: 'attack', target: tgt } };
        const psk = ps.length && r % 2 ? ps[(seed + r) % ps.length] : undefined;
        if (pet && psk) pet.mp = pet.maxMp = 1e6;
        if (pet?.alive) cmds[pet.key] = psk ? { kind: 'petSkill', target: tgt, skill: psk.id } : { kind: 'attack', target: tgt };
        const ev = runRound(b, cmds, {}, rng);
        petTurns += ev.filter(e => e.k === 'turn' && e.who === pet?.key).length;
        kills += ev.filter(e => e.k === 'die').length;
        const dead = new Set<string>();
        for (const e of ev as BEvent[]) {
          if (e.k === 'die') dead.add(e.who);
          const bad = (e.k === 'cast' && e.targets.some(t => dead.has(t))) || (e.k === 'hit' && dead.has(e.to)) || (e.k === 'turn' && dead.has(e.who));
          if (bad) { deadHits++; if (first.length < 2) first.push(`seed ${seed} round ${r}: ${JSON.stringify(ev)}`); }
        }
      }
    }
    // the test really had pets acting and monsters dying
    expect(petTurns).toBeGreaterThan(200);
    expect(kills).toBeGreaterThan(100);
    expect(deadHits, first.join('\n')).toBe(0);
  });

});
