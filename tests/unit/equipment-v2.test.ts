import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave, openFeatures } from './helpers';
import { G, cfg } from '../../src/core/data/content';
import { makeRng } from '../../src/core/rng';
import { dropSetEquip, equipmentName, mergeGems, newEquip, removeGem, rollLine, socketGem } from '../../src/core/forge/forge';
import { SAVE_VERSION, migrate } from '../../src/core/progress/save';
import { equipScore, pieceBase } from '../../src/core/stats/stats';

beforeAll(loadTestContent);

describe('equipment v2 content and rolls', () => {
  it('has six table-driven affix gates and higher levels unlock higher tiers', () => {
    const gates = cfg().affixTierLevels;
    expect(gates).toEqual([1, 8, 16, 25, 35, 50]);
    for (const level of gates) {
      const a = rollLine('atk', 'blue', level, makeRng(level))!;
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
    e.rerolls = []; delete e.dir; // only these two lines, and no 方向线 (older ones); with a line the name is 线名·base (equip-v3-lines)
    expect(equipmentName(e)).toBe('有力的青草法杖·星光');
  });

  it('has no series sets left and drops none (equipment 3.0, user 2026-12-14)', () => {
    expect(Object.values(G().common.sets).filter(x => x.school)).toHaveLength(0);
    const s = freshSave(); s.skills.schools = ['fire', 'water', 'wind', 'earth', 'thunder'];
    // equipment 3.0 (user 2026-12-14): the old sets no longer drop
    for (let seed=1;seed<200;seed++) expect(dropSetEquip(s, 23, 'weapon', makeRng(seed))).toBeNull();
  });

  it('keeps same-level white equipment within the configured score band', () => {
    const all = Object.values(G().common.equipment).filter(x => x.quality === 'white' && x.level <= 100);
    for (const base of all) {
      const e = newEquip(freshSave(), base.id, 'white', makeRng(base.level), { plain: true }); // the base alone: no random affix
      const score = equipScore(e), budget = Object.entries(pieceBase(e)).reduce((n,[k,v]) => n + v * (G().common.attributes.find(a=>a.id===k)?.score ?? 0), 0);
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
    expect(SAVE_VERSION).toBe(17);
    expect(s.version).toBe(17);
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
