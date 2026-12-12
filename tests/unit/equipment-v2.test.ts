import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave, openFeatures } from './helpers';
import { G, cfg } from '../../src/core/data/content';
import { makeRng } from '../../src/core/rng';
import { dropSetEquip, equipmentName, mergeGems, newEquip, removeGem, rollAffix, socketGem } from '../../src/core/forge/forge';
import { SAVE_VERSION, migrate } from '../../src/core/progress/save';
import { equipScore } from '../../src/core/stats/stats';

beforeAll(loadTestContent);

describe('equipment v2 content and rolls', () => {
  it('has six table-driven affix gates and higher levels unlock higher tiers', () => {
    const gates = cfg().affixTierLevels;
    expect(gates).toEqual([1, 8, 16, 25, 35, 50]);
    for (const level of gates) {
      const a = rollAffix('weapon', 'blue', makeRng(level), [], level)!;
      expect(a).toBeTruthy();
      expect(a.tier).toBeLessThanOrEqual(gates.filter(x => x <= level).length);
      expect(a.prefix).toBeTruthy(); expect(a.suffix).toBeTruthy();
    }
  });

  it('builds a short name from the two strongest affixes', () => {
    const s = freshSave(), e = newEquip(s, 'grass_wand', 'blue', makeRng(8));
    e.affixes = [
      { attr:'atk', value:5, locked:false, tier:1, prefix:'有力的', suffix:'·勇敢' },
      { attr:'spd', value:2, locked:false, tier:1, prefix:'輕快的', suffix:'·星光' },
    ];
    expect(equipmentName(e)).toBe('有力的青草法杖·星光');
  });

  it('creates 90 five-piece sets and gives the source-level series to the current class', () => {
    const sets = Object.values(G().common.sets).filter(x => x.school);
    expect(sets).toHaveLength(90);
    expect(new Set(sets.flatMap(x => x.pieces)).size).toBe(450);
    expect(sets.every(x => x.pieces.length === 5)).toBe(true);
    const s = freshSave(); s.skills.schools = ['fire', 'water', 'wind', 'earth', 'thunder'];
    let e = null;
    for (let seed=1;seed<500&&!e;seed++) e = dropSetEquip(s, 23, 'weapon', makeRng(seed));
    expect(e).not.toBeNull();
    const def = G().common.equipment[e!.base];
    expect(def.level).toBe(21);
    expect(def.setId).toMatch(/^set_03_(fire|water|wind|earth|thunder)$/);
  });

  it('keeps same-level white equipment within the configured score band', () => {
    const all = Object.values(G().common.equipment).filter(x => x.quality === 'white' && x.level <= 100);
    for (const base of all) {
      const e = newEquip(freshSave(), base.id, 'white', makeRng(base.level), { plain: true }); // the base alone: no random affix
      const score = equipScore(e), budget = Object.entries(base.stats).reduce((n,[k,v]) => n + v * (G().common.attributes.find(a=>a.id===k)?.score ?? 0), 0);
      expect(score, base.id).toBeGreaterThanOrEqual(budget * cfg().equipPowerFloor - 1);
      expect(score, base.id).toBeLessThanOrEqual(budget * cfg().equipPowerCeiling + 1);
    }
  });
});

describe('equipment v2 sockets and reset', () => {
  it('sockets gems, removes them intact, and merges three into the next grade', () => {
    const s = openFeatures(freshSave()), e = newEquip(s, 'grass_wand', 'blue', makeRng(2));
    s.inventory.equipment.push(e); e.sockets = [null];
    const gem1 = 'gear_gem_ruby_1'; s.inventory.items[gem1] = 3;
    expect(socketGem(s, e.uid, 0, gem1).ok).toBe(true);
    expect(e.sockets[0]).toBe(gem1);
    expect(removeGem(s, e.uid, 0).ok).toBe(true);
    expect(s.inventory.items[gem1]).toBe(3);
    expect(mergeGems(s, gem1)).toMatchObject({ ok:true, gem:'gear_gem_ruby_2' });
    expect(s.inventory.items[gem1]).toBeUndefined();
    expect(s.inventory.items.gear_gem_ruby_2).toBe(1);
  });

  it('clears all pre-v6 saves and keeps the new save version', () => {
    const s = migrate({ version:5, adventure:{ level:87 }, currencies:{ gold:9999 }, inventory:{ equipment:[], items:{} } });
    expect(SAVE_VERSION).toBe(12);
    expect(s.version).toBe(12);
    expect(s.adventure.level).toBe(1);
    expect(s.currencies.gold).toBe(cfg().startGold);
  });

  it('has one data-driven legendary effect per story region boss', () => {
    const effectIds = new Set(Object.values(G().common.equipEffects).map(x => x.id));
    const legendary = Object.values(G().common.equipment).filter(x => x.effectId);
    expect(legendary).toHaveLength(10);
    for (const e of legendary) {
      expect(effectIds.has(e.effectId!)).toBe(true);
      const region = G().regions.find(r => r.id === e.region)!;
      expect(Object.values(region.monsters).some(m => m.boss && m.drops.some(d => d.item === `equip:${e.id}`))).toBe(true);
    }
  });
});
