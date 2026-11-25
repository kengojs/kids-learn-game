/* 每回合每人只出手一次 (GDD §5.1 step 5): speed only sets the order. Counters, combos and follow-up hits happen inside
   someone's action and never give anyone a second turn in the same round. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { makeRng } from '../../src/core/rng';
import { dungeonBattle } from '../../src/core/progress/dungeon';
import { createBattle, beginRound, runRound, heroOf, petOf, living, type Commands } from '../../src/core/battle/battle';

beforeAll(loadTestContent);

describe('one action per unit per round', () => {
  it('a very fast hero who counters and combos every time still takes exactly one turn a round, in speed order', () => {
    const save = freshSave();
    save.adventure.level = 20;
    const rng = makeRng(11);
    const def = dungeonBattle({ mode: 'endless', floor: 6, wins: 30 }, rng); // several monsters
    const b = createBattle(save, def.id, rng, [], { def, floor: 6 });
    const hero = heroOf(b);
    // far faster than everyone, always counters, always combos: the cases that look like "acting twice"
    hero.stats.spd = 9999;
    hero.stats.counter_rate = 1;
    hero.stats.combo_rate = 1;
    hero.hp = hero.maxHp = 1e6;
    const pet = petOf(b);
    if (pet) { pet.hp = pet.maxHp = 1e6; }
    let rounds = 0, counters = 0, combos = 0;
    while (!b.result && rounds < 12) {
      rounds++;
      beginRound(b, rng);
      expect(new Set(b.order).size).toBe(b.order.length); // nobody is in the order twice
      expect(b.order[0]).toBe(hero.key); // fastest goes first
      const cmds: Commands = { [hero.key]: { kind: 'attack', target: living(b)[0]?.key } };
      if (pet?.alive) cmds[pet.key] = { kind: 'attack' };
      const ev = runRound(b, cmds, {}, rng);
      const turns = ev.filter(e => e.k === 'turn').map(e => (e as { who: string }).who);
      const per = turns.reduce<Record<string, number>>((m, k) => ({ ...m, [k]: (m[k] ?? 0) + 1 }), {});
      for (const [k, n] of Object.entries(per)) expect(n, `${k} in round ${rounds}`).toBe(1);
      // turns follow the rolled order
      expect(turns).toEqual(b.order.filter(k => turns.includes(k)));
      counters += ev.filter(e => e.k === 'counter').length;
      combos += ev.filter(e => e.k === 'hit' && (e as { combo: number }).combo > 0).length;
    }
    // the test really exercised counters and combos, not just plain hits
    expect(counters).toBeGreaterThan(0);
    expect(combos).toBeGreaterThan(0);
  });
});
