/* The 2026-11-18 second pass: paid point resets (GDD §6.1), monster drops with +N and extra affixes, the equipment
   stat budget and sets (§7.1), same-quality shard synthesis (§7.4), config-driven pet evolution with branches (§8.1)
   and the two special items (§8.2). */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { givePet, newEquip } from '../../src/core/progress/adventure';
import { allocHero, allocPet, heroPointsFree, resetCost, resetPoints } from '../../src/core/progress/points';
import { dropEquip, dropAffixCap, synthesize, synthBases, synthBasesFor, QUALITIES } from '../../src/core/forge/forge';
import { heroStats, levelStats, setBonus, setProgress, equipStats } from '../../src/core/stats/stats';
import { evolutionsFrom, evolveMissing, evolve, petRoot, petLine, hasPetLine } from '../../src/core/progress/evolve';
import { useItem } from '../../src/core/progress/shop';
import { cfg, G } from '../../src/core/data/content';
import { makeRng } from '../../src/core/rng';
import type { Quality } from '../../src/core/data/types';

beforeAll(loadTestContent);
const rich = (s: ReturnType<typeof freshSave>) => { s.currencies.gold = 1e7; s.currencies.points = 1e7; s.inventory.items.forget_glass = 99; s.inventory.items.evo_stone = 99; };

describe('point reset costs gold, study points and a 忘却沙漏 (§6.1)', () => {
  it('the cost scales with the level and each part is required', () => {
    const s = freshSave(); s.adventure.level = 12; allocHero(s, 'atk', 4);
    const c = resetCost(12);
    expect(c).toEqual({ gold: cfg().pointResetGold * 12, points: cfg().pointResetPoints * 12, items: cfg().pointResetItems });
    // nothing at all → refused, nothing paid
    expect(resetPoints(s, null).ok).toBe(false);
    s.currencies.gold = c.gold; s.currencies.points = c.points;
    expect(resetPoints(s, null)).toMatchObject({ ok: false, why: expect.stringContaining('忘却沙漏') });
    s.inventory.items.forget_glass = 1; s.currencies.gold = c.gold - 1;
    expect(resetPoints(s, null)).toMatchObject({ ok: false, why: expect.stringContaining('金币') });
    s.currencies.gold = c.gold; s.currencies.points = c.points - 1;
    expect(resetPoints(s, null)).toMatchObject({ ok: false, why: expect.stringContaining('学识积分') });
    s.currencies.points = c.points;
    expect(resetPoints(s, null).ok).toBe(true);
    expect([s.currencies.gold, s.currencies.points, s.inventory.items.forget_glass ?? 0]).toEqual([0, 0, 0]);
    expect(heroPointsFree(s)).toBe(11);
  });
  it('a pet pays by its own level', () => {
    const s = freshSave(); s.adventure.level = 20; rich(s);
    const p = givePet(s, 'ember_kit', 8)!; allocPet(p, 'hp', 3);
    const gold = s.currencies.gold;
    expect(resetPoints(s, p.uid).ok).toBe(true);
    expect(gold - s.currencies.gold).toBe(cfg().pointResetGold * 8);
  });
});

describe('monster-dropped equipment (§7.1)', () => {
  it('the +N follows cfg.dropEnhance and stays within its levels', () => {
    const s = freshSave(), rng = makeRng(5), n = 20000, seen: Record<number, number> = {};
    for (let i = 0; i < n; i++) { const e = dropEquip(s, 'straw_hat', 'white', rng); seen[e.enhance] = (seen[e.enhance] ?? 0) + 1; }
    const w = cfg().dropEnhance, total = Object.values(w).reduce((a, b) => a + b, 0);
    for (const [lv, weight] of Object.entries(w)) expect(Math.abs((seen[Number(lv)] ?? 0) / n - weight / total)).toBeLessThan(0.012);
    expect(Math.max(...Object.keys(seen).map(Number))).toBe(Math.max(...Object.keys(w).map(Number)));
  });
  it('extra affixes: about dropAffixChance for one, capped by quality, never the same attribute twice', () => {
    expect(QUALITIES.filter(q => q !== 'set').map(dropAffixCap)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(dropAffixCap('set')).toBe(0);
    const s = freshSave(), rng = makeRng(8), n = 6000;
    let one = 0;
    for (let i = 0; i < n; i++) {
      const e = dropEquip(s, 'fox_ring', 'white', rng);
      expect(e.affixes.length).toBeLessThanOrEqual(1);   // a white piece has no affixes of its own and at most 1 extra
      if (e.affixes.length) one++;
    }
    expect(Math.abs(one / n - cfg().dropAffixChance)).toBeLessThan(0.02);
    for (const q of ['blue', 'red'] as Quality[]) {
      const own = G().common.qualities.find(x => x.id === q)!.affixes;
      for (let i = 0; i < 500; i++) {
        const e = dropEquip(s, 'fox_ring', q, rng);
        expect(e.affixes.length).toBeGreaterThanOrEqual(own);
        expect(e.affixes.length).toBeLessThanOrEqual(own + dropAffixCap(q));
        expect(new Set(e.affixes.map(a => a.attr)).size).toBe(e.affixes.length);
      }
    }
  });
});

describe('equipment stat budget (§7.1): no white piece is too strong for its level', () => {
  it('every flat base stat is within tolerance of share × hero base stat', () => {
    const b = cfg().equipBudget, tol = cfg().equipBudgetTolerance;
    let checked = 0;
    for (const e of Object.values(G().common.equipment)) {
      if (e.quality !== 'white' || Object.keys(e.special).length) continue;
      const share = b[e.slot === 'weapon' ? `weapon:${e.wtype}` : e.slot] ?? {}, hero = levelStats(e.level);
      for (const [k, v] of Object.entries(e.stats)) {
        if (!share[k]) continue;
        const want = share[k] * hero[k];
        expect(Math.abs(v - want), `${e.id} ${k}`).toBeLessThanOrEqual(Math.max(1, want * tol));
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(30);
  });
});

describe('equipment sets (§7.1)', () => {
  it('tiers switch on with the number of different pieces worn', () => {
    const set = G().common.sets.set_01_sword;
    expect(setBonus(set.pieces.slice(0, 1))).toEqual({});
    expect(setBonus(set.pieces.slice(0, 2))).toEqual(set.bonus['2']);
    const four = setBonus(set.pieces.slice(0, 4));
    for (const [k, v] of Object.entries(set.bonus['4'])) expect(four[k]).toBeCloseTo((set.bonus['2'][k] ?? 0) + v);
    expect(setBonus([set.pieces[0], set.pieces[0]])).toEqual({}); // the same piece twice is still one piece
    expect(setProgress(set.pieces.slice(0, 3))[0]).toMatchObject({ have: 3 });
  });
  it('the hero gets the bonus from what is worn', () => {
    const s = freshSave(), rng = makeRng(2);
    const wearAll = (ids: string[]) => ids.forEach(id => { const e = newEquip(s, id, 'white', rng); s.inventory.equipment.push(e); s.inventory.equipped[G().common.equipment[id].slot === 'acc' ? 'acc1' : G().common.equipment[id].slot as 'head'] = e.uid; });
    const set = G().common.sets.set_01_sword;
    wearAll(set.pieces.slice(0, 2));
    const pieces = s.inventory.equipment.reduce((n, e) => n + (equipStats(e).hp ?? 0), 0);
    expect(heroStats(s).hp).toBe(Math.round(levelStats(1).hp + pieces + set.bonus['2'].hp));
  });
  it('every piece of every set exists and is in only one set', () => {
    const all = Object.values(G().common.sets).flatMap(x => x.pieces);
    expect(new Set(all).size).toBe(all.length);
    for (const p of all) expect(G().common.equipment[p]).toBeTruthy();
  });
});

describe('synthesis is fair: the result is no better than the three put in (§7.4)', () => {
  const synthWith = (base: string, seed: number, level = 30) => {
    const s = freshSave(); s.adventure.level = level; s.inventory.items.shard_white = 1;
    const rng = makeRng(seed), es = [0, 1, 2].map(() => newEquip(s, base, 'white', rng)); s.inventory.equipment.push(...es);
    return { s, r: synthesize(s, es.map(x => x.uid), makeRng(100 + seed)) };
  };
  it('three cheap level-1 wands only ever make a level-1 weapon, even at level 30', () => {
    let made = 0;
    for (let i = 0; i < 20; i++) {
      const { r } = synthWith('wood_wand', i);
      expect(r.ok).toBe(true);
      if (r.ok && r.success && r.item) { made++; expect(G().common.equipment[r.item.base].level).toBe(1); }
    }
    expect(made).toBeGreaterThan(10);
    expect(synthBasesFor('weapon', [1, 1, 18]).every(b => b.level >= 1 && b.level <= 6)).toBe(true);
    const top = Math.max(...Object.values(G().common.equipment).filter(e => e.slot === 'weapon' && e.quality === 'white').map(e => e.level));
    expect(synthBasesFor('weapon', [top, top, top]).every(b => b.level === top)).toBe(true); // the highest white weapons only
    expect(synthBases('weapon', 0).length).toBeGreaterThan(0); // below every level: the lowest ones
  });
  it("costs one shard of the three pieces' colour, success or fail, and is refused without it", () => {
    const { s, r } = synthWith('wood_wand', 1);
    expect(r.ok).toBe(true);
    expect(s.inventory.items.shard_white ?? 0).toBe(0); // every try takes the shard
    const t = freshSave(); const es = [0, 1, 2].map(() => newEquip(t, 'wood_wand', 'white', makeRng(2))); t.inventory.equipment.push(...es);
    const no = synthesize(t, es.map(x => x.uid), makeRng(3));
    expect(no.ok).toBe(false);
    expect(t.inventory.equipment.length).toBe(3);
  });
});

describe('pet evolution (§8.1)', () => {
  it('the 4 normal pets have a first step and two lines; fairy-tale friends evolve along one line (monster-eggs.test.ts)', () => {
    for (const base of ['sprout_bunny', 'ember_kit', 'puddle_pal', 'mist_moth']) {
      const [first] = evolutionsFrom(base);
      expect(evolutionsFrom(base)).toHaveLength(1);
      const lines = evolutionsFrom(first.to);
      expect(lines).toHaveLength(2);
      expect(new Set(lines.map(l => l.line)).size).toBe(2);
      expect(new Set(lines.map(l => G().common.pets[l.to].element)).size).toBe(2); // the two lines differ in element
      expect(petLine(base)).toHaveLength(4);
    }
    expect(evolutionsFrom('red_hood')).toHaveLength(1);
    expect(evolutionsFrom('brick_pig')).toHaveLength(1);
  });
  it('needs level, evolution stones, gold and study points; pays them; keeps level, aptitude and points', () => {
    const s = freshSave(); s.adventure.level = 20;
    const p = givePet(s, 'ember_kit', 9, makeRng(3))!; allocPet(p, 'atk', 2);
    const step = evolutionsFrom('ember_kit')[0];
    expect(evolveMissing(s, p.uid, step.id).length).toBeGreaterThanOrEqual(4); // level, stones, gold, points
    expect(evolve(s, p.uid, step.id).ok).toBe(false);
    p.level = step.level; s.currencies.gold = step.gold; s.currencies.points = step.points; s.inventory.items.evo_stone = step.items.evo_stone;
    const apt = JSON.stringify(p.apt);
    expect(evolveMissing(s, p.uid, step.id)).toEqual([]);
    expect(evolve(s, p.uid, step.id)).toMatchObject({ ok: true, to: step.to });
    expect(p.base).toBe(step.to);
    expect([s.currencies.gold, s.currencies.points, s.inventory.items.evo_stone ?? 0]).toEqual([0, 0, 0]);
    expect([p.level, JSON.stringify(p.apt), p.alloc]).toEqual([step.level, apt, { atk: 2 }]);
  });
  it('needs no words or sentences: a fresh pet with level, stones, gold and points evolves', () => {
    const s = freshSave(); s.adventure.level = 20; rich(s);
    const p = givePet(s, 'sprout_bunny', 30)!;
    const step = evolutionsFrom('sprout_bunny')[0];
    expect(Object.keys(step)).not.toContain('require');
    expect(evolveMissing(s, p.uid, step.id)).toEqual([]);
    expect(evolve(s, p.uid, step.id).ok).toBe(true);
  });
  it('a branch is chosen; the other line is gone after it', () => {
    const s = freshSave(); s.adventure.level = 40; rich(s);
    const p = givePet(s, 'puddle_pal', 35)!;
    evolve(s, p.uid, evolutionsFrom('puddle_pal')[0].id);
    const [a, b] = evolutionsFrom(p.base);
    expect(evolve(s, p.uid, b.id)).toMatchObject({ ok: true, to: b.to });
    expect(evolve(s, p.uid, a.id).ok).toBe(false);
    expect(evolutionsFrom(p.base)).toHaveLength(0);
    expect(petRoot(p.base)).toBe('puddle_pal');
  });
  it('a step can require a rebirth (rows are data; any number of steps)', () => {
    const s = freshSave(); s.adventure.level = 60; rich(s);
    const p = givePet(s, 'mist_moth', 55)!;
    const extra = { id: 'test>reborn', from: 'mist_moth', to: 'moon_moth', level: 50, rebirth: 1, items: {}, gold: 0, points: 0, line: '测试之路', desc: '' };
    const evos = G().common.petEvolutions;
    evos.push(extra);
    try {
      expect(evolutionsFrom('mist_moth')).toHaveLength(2);
      expect(evolveMissing(s, p.uid, extra.id)).toEqual(['主角 1 转']);
      s.adventure.rebirth = 1;
      expect(evolve(s, p.uid, extra.id).ok).toBe(true);
    } finally { evos.splice(evos.indexOf(extra), 1); }
  });
  it('an egg does not hatch a second pet of a line the child already has', () => {
    const s = freshSave(); s.adventure.level = 20; rich(s);
    const p = givePet(s, 'ember_kit', 12)!;
    evolve(s, p.uid, evolutionsFrom('ember_kit')[0].id);
    expect(hasPetLine(s, 'ember_kit')).toBe(true);
    expect(givePet(s, 'ember_kit')).toBeNull();
    s.inventory.items.egg_ember = 1;
    expect(useItem(s, 'egg_ember').ok).toBe(false);
  });
});

describe('special items (§8.2)', () => {
  it('a boss gives both on the first win, then about 20%; field monsters rarely; milestones give them; no shop sells them', () => {
    const special = ['evo_stone', 'forget_glass'];
    let bossBattles = 0;
    for (const r of G().regions) {
      for (const m of Object.values(r.monsters)) for (const id of special) {
        const d = m.drops.find(x => x.item === id);
        expect(d, `${m.id} ${id}`).toBeTruthy();
        if (m.boss) expect(d!.rate).toBe(0.2); else expect(d!.rate).toBeLessThan(0.05);
      }
      for (const b of Object.values(r.battles)) if (b.waves.flat().some(id => r.monsters[id]?.boss)) {
        bossBattles++;
        for (const id of special) expect(b.firstReward.items?.[id], `${b.id} first win ${id}`).toBeGreaterThanOrEqual(1);
      }
    }
    expect(bossBattles).toBeGreaterThan(0);
    const given = (id: string) => G().common.levelRewards.filter(r => r.items[id]).map(r => r.level);
    expect(given('evo_stone')).toEqual([10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
    expect(given('forget_glass')).toEqual([15, 35, 55, 75, 95]);
    for (const r of G().regions) for (const n of Object.values(r.npcs)) for (const id of special) expect(n.shop).not.toContain(id);
    for (const id of special) expect(G().common.items[id].price + G().common.items[id].points).toBe(0);
  });
});
