/* Equipment 2.0 review fixes (GDD §7): affix tiers follow the item level (only the top cfg.affixTierWindow tiers),
   names rank affixes by worth, set pieces and relics carry the white-gear budget at their level, each relic is worn at
   its book's top level with a play effect of its own, gems only use known attributes, and the streak relics work. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { G, cfg } from '../../src/core/data/content';
import { makeRng } from '../../src/core/rng';
import { equipmentName, newEquip, rollLine, specialKind } from '../../src/core/forge/forge';
import { openChest } from '../../src/story/chests';

beforeAll(loadTestContent);

describe('affix tiers and names', () => {
  it('rolls only the top tiers a level reaches', () => {
    const gates = cfg().affixTierLevels, win = cfg().affixTierWindow;
    expect(win).toBe(2);
    for (const level of [1, 8, 30, 50, 100]) {
      const reached = gates.filter(x => x <= level).length;
      for (let seed = 1; seed <= 60; seed++) {
        const a = rollLine('atk', 'blue', level, makeRng(seed * 7 + level))!;
        expect(a.tier, `Lv${level}`).toBeLessThanOrEqual(reached);
        expect(a.tier, `Lv${level}`).toBeGreaterThanOrEqual(Math.max(1, reached - win + 1));
      }
    }
  });
  it('names a piece after its most valuable affixes: +5% crit outranks +12 HP', () => {
    const e = newEquip(freshSave(), 'grass_wand', 'blue', makeRng(1));
    e.rerolls = []; delete e.dir;
    e.affixes = [
      { attr: 'hp', value: 12, locked: false, tier: 1, prefix: '厚实的', suffix: '·长青' },
      { attr: 'crit_rate', value: 0.05, locked: false, tier: 1, prefix: '闪耀的', suffix: '·锋芒' },
    ];
    expect(equipmentName(e)).toBe('闪耀的青草法杖·长青');
    e.affixes = [e.affixes[1]];
    expect(equipmentName(e)).toBe('闪耀的青草法杖');
  });
  it('gives every affix a prefix ending in 的 and a noun suffix', () => {
    for (const a of G().common.affixes) {
      expect(a.prefix, a.id).toMatch(/的$/);
      expect(a.suffix, a.id).toMatch(/^·[^的]+$/);
    }
  });
});

describe('set pieces and relics', () => {
  // the 90 series sets are gone, and the legendaries are one per 10-level tier with 主属性 like an orange piece's
  // (equipment 3.0 §7, 2026-12-14): equip-v3-sets.test.ts
  it('have no set-colour bases left', () => {
    expect(Object.values(G().common.equipment).some(e => e.quality === 'set')).toBe(false);
  });
  it('wear each relic in its own 10-level tier, each with a play effect of its own', () => {
    const relics = Object.values(G().common.equipment).filter(e => e.effectId);
    expect(new Set(relics.map(e => e.effectId)).size).toBe(relics.length);
    expect(relics.filter(e => !cfg().legendTiers.includes(e.id)).map(e => e.id)).toEqual(['rv_bell']);
    relics.filter(e => e.id !== 'rv_bell').forEach(e => expect(cfg().legendTiers.indexOf(e.id), e.id).toBe(Math.ceil(e.level / 10) - 1));
  });
  it('make gems from known attributes only', () => {
    const known = new Set(G().common.attributes.map(a => a.id));
    for (const g of Object.values(G().common.gems)) for (const k of Object.keys(g.stats)) expect(known.has(k), `${g.id}: ${k}`).toBe(true);
    // and each kind has a colour of its own (it was the quality name, which parsed to nothing)
    const colour = (kind: string) => G().common.gems[`gear_gem_${kind}_1`].color;
    expect(new Set(['ruby', 'sapphire', 'amber', 'jade'].map(colour)).size).toBe(4);
    for (const g of Object.values(G().common.gems)) expect(typeof g.color, g.id).toBe('number');
  });
});

// the answer-streak relics (真话徽章, 月湾守望坠, 羽光轻靴 …) are gone (equipment 3.0 §7, 2026-12-14): equip-v3-sets.test.ts

describe('loot reveals', () => {
  it('a chest tells the scene which gem came along, so it can be shown', () => {
    const c = cfg(), was = c.gemDropRate;
    c.gemDropRate = 1;
    try {
      const s = freshSave(), out: { gem?: string } = {};
      const region0 = G().regions[0], scene = Object.keys(region0.explores ?? {})[0];
      expect(openChest(s, region0.id, scene, 0, makeRng(4), out)).not.toBeNull();
      expect(out.gem && G().common.gems[out.gem]).toBeTruthy();
      expect(s.inventory.items[out.gem!]).toBe(1);
    } finally { c.gemDropRate = was; }
  });
  it('tells relics apart from plain gear for the bigger reveal', () => {
    const s = freshSave(), rng = makeRng(2);
    expect(specialKind(newEquip(s, 'grass_wand', 'blue', rng))).toBeNull();
    const relic = Object.values(G().common.equipment).find(e => e.effectId)!;
    expect(specialKind(newEquip(s, relic.id, relic.quality, rng))).toBe('legend');
  });
});
