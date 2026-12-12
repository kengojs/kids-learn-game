/* 2026-12-12: a 地宫 fight never drops equipment above the floor's own level (GDD §5.8). Floor 10's boss is a
   storybook boss whose own drop list holds Lv 20+ gear; the floor is Lv 15. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { G } from '../../src/core/data/content';
import { createBattle } from '../../src/core/battle/battle';
import { battleRewards } from '../../src/core/progress/adventure';
import { capDropBase, dungeonBattle, floorLevel, floorRoster } from '../../src/core/progress/dungeon';
import { makeRng } from '../../src/core/rng';

beforeAll(loadTestContent);

describe('dungeon drop cap', () => {
  it('keeps every equipment drop of a floor-10 boss at or below the floor level', () => {
    const s = freshSave();
    s.adventure.level = 15;
    const rng = makeRng(7), floor = 10, boss = floorRoster(floor).boss!;
    const def = dungeonBattle({ mode: 'climb', floor, wins: 2 }, rng);
    const b = createBattle(s, def.id, rng, [], { def, floor });
    b.kills = { [boss]: 200 };

    const g = battleRewards(s, b, rng);

    expect(g.equip.length).toBeGreaterThan(0);
    for (const e of g.equip) expect(G().common.equipment[e.base].level).toBeLessThanOrEqual(floorLevel(floor));
  });

  it('swaps a too-high base for the best white base of the same slot', () => {
    const high = Object.values(G().common.equipment).find(e => e.quality === 'white' && !e.setId && e.level >= 20 && e.slot === 'weapon')!;
    const got = capDropBase(high.id, 15)!;
    const d = G().common.equipment[got];
    expect(d.level).toBeLessThanOrEqual(15);
    expect(d.slot).toBe('weapon');
    expect(d.wtype).toBe(high.wtype);
  });
});
