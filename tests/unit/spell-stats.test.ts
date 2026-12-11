/* Physical and spell stats (GDD §5.3, 2026-11-25): the plain attack, counters and weapon skills use 物理暴击 / 连击 /
   破防 / 溅射; element skills use 法术暴击 / 法术连击 and their element's 穿透, and never splash. A staff never rolls
   physical-only affixes, other weapons never spell-only ones. Old saves: a staff's crit / combo affixes become spell ones. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { createBattle, beginRound, runRound, heroOf, living, expectedDamage, hitStats, isSpell, type BEvent } from '../../src/core/battle/battle';
import { makeRng } from '../../src/core/rng';
import { G } from '../../src/core/data/content';
import { rollAffix, offUseAttrs } from '../../src/core/forge/forge';
import { migrate, REVIVE_BELL_PRICE } from '../../src/core/progress/save';
import type { SaveData } from '../../src/core/progress/save';

beforeAll(loadTestContent);

const PHYS = { crit_rate: 1, crit_dmg: 3, combo_rate: 1, combo_count: 2, pierce_rate: 1, pierce_depth: 0.9, splash_rate: 1, splash_dmg: 0.8 };
const NO_SPELL = { spell_crit_rate: 0, spell_crit_dmg: 1.5, spell_combo_rate: 0, spell_combo_count: 1 };

function hero(): SaveData {
  const s = freshSave();
  s.adventure.level = 6;
  for (const k of ['strike', 'fireball']) s.skills.owned[k] = 1;
  s.skills.loadout = ['strike', 'fireball'];
  return s;
}
/** one round in a battle with at least two enemies, the hero's stats set by `stats`; the hero's own hits */
function round(cmd: 'attack' | 'fireball', stats: Record<string, number>, seed: number) {
  const rng = makeRng(seed), b = createBattle(hero(), 'f_hill', rng);
  beginRound(b, rng);
  const h = heroOf(b), t = living(b)[0];
  Object.assign(h.stats, { lifesteal: 0 }, stats);
  h.mp = h.maxMp = 999;
  for (const e of living(b)) { e.stats.counter_rate = 0; e.hp = e.maxHp = 99999; }
  const others = living(b).length - 1;
  const c = cmd === 'attack' ? { kind: 'attack' as const, target: t.key } : { kind: 'skill' as const, skill: 'fireball', target: t.key };
  const ev = runRound(b, { [h.key]: c }, { me: true }, rng);
  const mine = ev.filter((e): e is Extract<BEvent, { k: 'hit' }> => e.k === 'hit' && e.from === h.key);
  return { mine, others };
}

describe('physical and spell stats', () => {
  it('tells spells from physical skills by their element', () => {
    const sk = G().common.skills;
    expect(isSpell(sk.fireball)).toBe(true);
    expect(isSpell(sk.strike)).toBe(false);
  });
  it('lets the plain attack crit, combo, pierce and splash with the physical stats', () => {
    const { mine, others } = round('attack', { ...PHYS, ...NO_SPELL }, 1);
    const main = mine.filter(e => e.skill === 'attack');
    expect(main.length).toBe(3);                         // one hit plus a combo of 2
    expect(main.every(e => e.crit && e.pierce)).toBe(true);
    expect(others).toBeGreaterThan(0);
    expect(mine.filter(e => e.skill === 'splash_hit').length).toBe(others);
  });
  it('gives a spell none of the physical crit, combo, pierce or splash', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const { mine } = round('fireball', { ...PHYS, ...NO_SPELL }, seed);
      expect(mine.length).toBe(1);
      expect(mine[0].crit || mine[0].pierce).toBe(false);
    }
  });
  it('lets a spell crit and combo with the spell stats', () => {
    const { mine } = round('fireball', { crit_rate: 0, combo_rate: 0, splash_rate: 0, spell_crit_rate: 1, spell_crit_dmg: 2, spell_combo_rate: 1, spell_combo_count: 2 }, 3);
    expect(mine.length).toBe(3);
    expect(mine.every(e => e.crit && !e.pierce)).toBe(true);
    expect(mine.some(e => e.skill === 'splash_hit')).toBe(false);
  });
  it('chains combo attacks one by one, numbered, and stops at 连击次数', () => {
    const { mine } = round('attack', { ...PHYS, ...NO_SPELL, combo_count: 4, splash_rate: 0 }, 2);
    expect(mine.filter(e => e.skill === 'attack').map(e => e.combo)).toEqual([0, 1, 2, 3, 4]); // sure combo: capped at 4
  });
  it('rolls the combo again after every combo attack, so a lower rate stops the chain early', () => {
    const lens = new Set<number>();
    for (let seed = 1; seed <= 60; seed++) {
      const { mine } = round('attack', { ...PHYS, ...NO_SPELL, combo_rate: 0.5, combo_count: 5, splash_rate: 0 }, seed);
      const n = mine.filter(e => e.skill === 'attack').length;
      expect(n).toBeGreaterThanOrEqual(1); expect(n).toBeLessThanOrEqual(6);
      lens.add(n);
    }
    expect(lens.size).toBeGreaterThan(3); // 1, 2, 3 … attacks, not all-or-nothing
  });
  it('lets each combo attack roll its own crit and 破防', () => {
    let mixedCrit = false, mixedPierce = false;
    for (let seed = 1; seed <= 40; seed++) {
      const { mine } = round('attack', { ...PHYS, ...NO_SPELL, crit_rate: 0.5, pierce_rate: 0.5, combo_count: 5, splash_rate: 0 }, seed);
      const m = mine.filter(e => e.skill === 'attack');
      if (new Set(m.map(e => e.crit)).size > 1) mixedCrit = true;
      if (new Set(m.map(e => e.pierce)).size > 1) mixedPierce = true;
    }
    expect(mixedCrit && mixedPierce).toBe(true);
  });
  it('splashes for 溅射伤害 of the damage dealt', () => {
    const { mine, others } = round('attack', { ...PHYS, combo_rate: 0, crit_rate: 0, splash_dmg: 0.5 }, 4);
    expect(others).toBeGreaterThan(0);
    const dealt = mine.filter(e => e.skill === 'attack').reduce((n, e) => n + e.amount + e.absorbed, 0);
    for (const sp of mine.filter(e => e.skill === 'splash_hit')) expect(sp.amount + sp.absorbed).toBe(Math.max(1, Math.round(dealt * 0.5)));
  });
  it('makes 穿透 ignore part of that element\'s resistance only', () => {
    const from = { stats: { atk: 50, ...NO_SPELL } as Record<string, number>, element: 'none' as const };
    const to = { stats: { def: 10, res_fire: 0.5 } as Record<string, number>, element: 'none' as const };
    const plain = expectedDamage(from, to, 1, 'fire', 0, true).hi;
    from.stats.pen_fire = 1;  // capped at pierceCap
    const pen = expectedDamage(from, to, 1, 'fire', 0, true).hi;
    from.stats.pen_fire = 0; from.stats.pen_water = 1;
    expect(expectedDamage(from, to, 1, 'fire', 0, true).hi).toBe(plain); // another element's 穿透 does nothing
    expect(pen).toBeGreaterThan(plain * 1.7);
    expect(hitStats(from.stats, false, 'fire').pen).toBe(0);           // physical hits never use 穿透
  });
  it('never rolls physical-only affixes on a staff, nor spell-only ones on other weapons', () => {
    const eq = Object.values(G().common.equipment);
    const staff = eq.find(e => e.slot === 'weapon' && (e.wtype || 'staff') === 'staff' && !e.setId && !e.effectId)!;
    const sword = eq.find(e => e.slot === 'weapon' && e.wtype === 'sword' && !e.setId && !e.effectId)!;
    const use = (id: string) => G().common.attributes.find(a => a.id === id)?.use;
    expect(offUseAttrs(staff.id)).toContain('crit_rate');
    expect(offUseAttrs(sword.id)).toContain('spell_crit_rate');
    for (let seed = 1; seed <= 300; seed++) {
      const a = rollAffix('weapon', 'purple', makeRng(seed), [], 50, staff.id), b = rollAffix('weapon', 'purple', makeRng(seed), [], 50, sword.id);
      expect(use(a!.attr)).not.toBe('phys');
      expect(use(b!.attr)).not.toBe('spell');
    }
  });
  it('turns an old save\'s staff crit and combo affixes into spell ones and keeps other gear', () => {
    const eq = Object.values(G().common.equipment);
    const staff = eq.find(e => e.slot === 'weapon' && (e.wtype || 'staff') === 'staff')!, ring = eq.find(e => e.slot === 'acc')!;
    const s = freshSave() as unknown as Record<string, unknown> & { inventory: { equipment: unknown[] } };
    s.version = 6;
    s.inventory.equipment = [
      { uid: 'e1', base: staff.id, quality: 'blue', enhance: 0, affixes: [{ attr: 'crit_rate', value: 0.05, locked: false }, { attr: 'atk', value: 4, locked: false }] },
      { uid: 'e2', base: ring.id, quality: 'blue', enhance: 0, affixes: [{ attr: 'crit_rate', value: 0.05, locked: false }] },
    ];
    const m = migrate(JSON.parse(JSON.stringify(s)));
    expect(m.version).toBe(11);
    expect(m.inventory.equipment[0].affixes.map(a => a.attr)).toEqual(['spell_crit_rate', 'matk']); // 攻击 → 魔法攻击 (migration 8)
    expect(m.inventory.equipment[1].affixes[0].attr).toBe('crit_rate');
  });
  it("turns an old save's 攻击 affixes into 物理攻击 or 魔法攻击 by the piece (staff, other weapon, set school)", () => {
    const s = freshSave() as unknown as Record<string, unknown> & { inventory: { equipment: unknown[] } };
    s.version = 8;
    const atk = () => [{ attr: 'atk', value: 5, locked: true, tier: 1, prefix: '锋利的' }];
    s.inventory.equipment = [
      { uid: 'e1', base: 'wood_wand', quality: 'blue', enhance: 0, affixes: atk() },
      { uid: 'e2', base: 'wood_sword', quality: 'blue', enhance: 0, affixes: atk() },
      { uid: 'e3', base: 'set_01_fire_hands', quality: 'blue', enhance: 0, affixes: atk() },
      { uid: 'e4', base: 'bunny_charm', quality: 'blue', enhance: 0, affixes: atk() },
    ];
    const m = migrate(JSON.parse(JSON.stringify(s)));
    expect(m.inventory.equipment.map(e => e.affixes[0].attr)).toEqual(['matk', 'patk', 'matk', 'patk']);
    expect(m.inventory.equipment[0].affixes[0]).toMatchObject({ value: 5, locked: true, prefix: '灵动的' });
    expect(m.inventory.equipment[1].affixes[0].prefix).toBe('有力的');
  });
  it("pays back an old save's 复苏铃 at its shop price (migration 9)", () => {
    const s = freshSave() as unknown as Record<string, unknown> & { inventory: { items: Record<string, number> }; currencies: { gold: number } };
    s.version = 9; s.inventory.items.revive_bell = 3; const gold = s.currencies.gold;
    const m = migrate(JSON.parse(JSON.stringify(s)));
    expect(m.inventory.items.revive_bell).toBeUndefined();
    expect(m.currencies.gold).toBe(gold + 3 * REVIVE_BELL_PRICE);
  });
});
