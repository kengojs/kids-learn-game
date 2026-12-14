/* Equipment 2.0 review fixes (GDD §7): affix tiers follow the item level (only the top cfg.affixTierWindow tiers),
   names rank affixes by worth, set pieces and relics carry the white-gear budget at their level, each relic is worn at
   its book's top level with a play effect of its own, gems only use known attributes, and the streak relics work. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { G, cfg, region } from '../../src/core/data/content';
import { makeRng } from '../../src/core/rng';
import { equipmentName, newEquip, rollLine, specialKind } from '../../src/core/forge/forge';
import { createBattle, beginRound, runRound, heroOf, partyOf } from '../../src/core/battle/battle';
import type { SkillDef } from '../../src/core/data/types';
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
  const budgetScore = (id: string) => {
    const d = G().common.equipment[id], key = d.slot === 'weapon' ? `weapon:${d.wtype || 'staff'}` : d.slot, share = cfg().equipBudget[key];
    const L = d.level, hero = Object.fromEntries(Object.entries(G().common.levelStats).map(([k, v]) => [k, v.base + v.perLevel * (L - 1)]));
    return Object.entries(share).reduce((n, [k, r]) => n + Math.round(r * hero[k]) * (G().common.attributes.find(a => a.id === k)?.score ?? 0), 0);
  };
  // a staff's small 物理攻击 (a third of its 魔法攻击, 2026-12-03) comes on top of its budget
  const score = (id: string) => { const e = G().common.equipment[id]; return Object.entries(e.stats).filter(([k]) => !(e.slot === 'weapon' && e.wtype === 'staff' && k === 'patk')).reduce((n, [k, v]) => n + v * (G().common.attributes.find(a => a.id === k)?.score ?? 0), 0); };
  // the 90 series sets and their pieces are gone (equipment 3.0, 2026-12-14): only the relics keep this budget
  it('carry the white-gear budget of their level', () => {
    const ids = Object.values(G().common.equipment).filter(e => e.effectId && !e.pvp).map(e => e.id); // PvP shop pieces: pvp-core.test.ts
    expect(ids.length).toBe(10);
    for (const id of ids) expect(score(id), id).toBe(budgetScore(id));
    expect(Object.values(G().common.equipment).some(e => e.quality === 'set')).toBe(false);
  });
  it('wear each relic at its book top level, each with a play effect of its own', () => {
    const relics = Object.values(G().common.equipment).filter(e => e.effectId);
    expect(new Set(relics.map(e => e.effectId)).size).toBe(relics.length);
    for (const e of relics) expect(e.level, e.id).toBe(region(e.region).recLevel[1]);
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

describe('streak relics in battle', () => {
  const fight = (effect: string, params: Record<string, number>) => {
    const s = freshSave(); s.adventure.level = 13;
    const rng = makeRng(5), b = createBattle(s, 'p_boss', rng);
    const p = partyOf(b, 'me'), h = heroOf(b, 'me'), boss = b.enemies[0];
    const sk = Object.values(G().common.skills).find(k => k.cls === '' && k.target === 'single' && k.power > 0) as SkillDef;
    p.skills = [{ ...sk, mpCost: 10 }]; p.legendary = [{ id: effect, params }];
    h.mp = h.maxMp = 100; boss.hp = boss.maxHp = 1e6;
    const cast = () => { beginRound(b, rng); h.mp = 50; boss.intent = { kind: 'attack', power: 0.01, weight: 1 }; return runRound(b, { [h.key]: { kind: 'skill', skill: sk.id, target: boss.key } }, { me: true }, rng); };
    return { b, p, h, cast };
  };
  it('真话徽章: every 3rd right answer in a row, that skill costs no mana', () => {
    const { p, h, cast } = fight('answer_skill', { streak: 3 });
    // mana also comes back each round, so compare what each cast took
    const spent = () => { cast(); return 50 - h.mp; };
    const paid = spent(); expect(paid).toBe(10); expect(spent()).toBe(10);
    // the 3rd right answer in a row is counted before the hero acts, so this very skill is free
    expect(spent()).toBe(0); expect(p.freeSkill).toBe(false);
    expect(spent()).toBe(10);
  });
  it('月湾守望坠: the 3rd right answer in a row shields the hero', () => {
    const { h, cast } = fight('moon_guard', { streak: 3, shieldRatio: 0.08 });
    cast(); cast();
    const ev = cast();
    expect(ev.some(e => e.k === 'shield' && (e as { to: string }).to === h.key)).toBe(true);
  });
  it('羽光轻靴: the combo rate grows with the streak and resets on a wrong answer', () => {
    const { b, p, h, cast } = fight('combo_boost', { ratio: 0.04 });
    const base = p.comboBase ?? 0;
    cast(); cast();
    expect(h.stats.combo_rate).toBeCloseTo(base + 0.08, 5);
    beginRound(b, makeRng(9));
    runRound(b, { [h.key]: { kind: 'skill', skill: p.skills[0].id, target: b.enemies[0].key } }, { me: false }, makeRng(9));
    expect(h.stats.combo_rate).toBeCloseTo(base, 5);
  });
});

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
