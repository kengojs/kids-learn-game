/* Equipment 3.0 step 5 (user 2026-12-14, 「按建议做」; design/skills-equipment-v3.md §6, §7, GDD §7.0.3):
   11 套装词条 (rolled on green+ pieces by colour, × 2 from a boss, among the sets of the piece's 方向线; 2 / 4 / 6 pieces,
   +15 % per tier of the lowest piece) and the 10 legendaries, one per 10-level tier, none tied to answers. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { cfg, G } from '../../src/core/data/content';
import { newEquip, rollSet, setChance, setsForLine, legendFor } from '../../src/core/forge/forge';
import { equipStats, heroStats, setAffixProgress, setAffixEffects, physAtk } from '../../src/core/stats/stats';
import { createBattle, beginRound, runRound, heroOf, partyOf, living, type Battle, type Commands, type Unit } from '../../src/core/battle/battle';
import { givePet } from '../../src/core/progress/adventure';
import { dungeonBattle } from '../../src/core/progress/dungeon';
import { wornAura } from '../../src/core/forge/aura';
import { migrate, SAVE_VERSION, type EquipInstance, type SaveData } from '../../src/core/progress/save';
import { makeRng } from '../../src/core/rng';

beforeAll(loadTestContent);

/** a piece of `base` carrying set `id` at `level` (row = the set's attribute) */
const setPiece = (s: SaveData, base: string, id: string, level?: number): EquipInstance => {
  const e = newEquip(s, base, 'blue', makeRng(1), { plain: true, level });
  e.set = { id, row: { attr: G().common.setAffixes[id].attr, value: 0.03 } };
  return e;
};
/** wear pieces in the given slots */
const wear = (s: SaveData, list: [string, EquipInstance][]) => { for (const [slot, e] of list) { s.inventory.equipment.push(e); (s.inventory.equipped as Record<string, string>)[slot] = e.uid; } };
const SLOTS6: [string, string][] = [['weapon', 'wood_wand'], ['head', 'straw_hat'], ['body', 'cloth_robe'], ['hands', 'leaf_gloves'], ['feet', 'grass_boots'], ['acc1', 'fox_ring']];

describe('the 11 set affixes (§6)', () => {
  it('are the four physical-ish, four element and three support sets', () => {
    expect(Object.values(G().common.setAffixes).map(x => x.name)).toEqual(['裂锋', '疾风', '溅射', '烈焰', '潮汐', '长风', '雷霆', '治护', '坚守', '攻破', '迷梦']);
  });
  it('come by colour: green 5 % … red 30 %, a boss source × 2, at most 60 %', () => {
    expect(['white', 'green', 'blue', 'purple', 'orange', 'red'].map(q => setChance(q as 'red'))).toEqual([0, 0.05, 0.08, 0.12, 0.2, 0.3]);
    expect(setChance('orange', true)).toBe(0.4);
    expect(setChance('red', true)).toBe(0.6);
  });
  it('only from the sets of the piece\'s 方向线; on 魔治 only the line\'s own element', () => {
    expect(setsForLine({ dir: { id: 'crit_power', rows: [] } }).map(x => x.id).sort()).toEqual(['combo', 'crit', 'splash']);
    expect(setsForLine({ dir: { id: 'wind_fire_thunder', rows: [] } }).map(x => x.id).sort()).toEqual(['fire', 'thunder', 'wind']);
    expect(setsForLine({ dir: { id: 'magic_heal', rows: [{ attr: 'dmg_water', value: 0.1 }, { attr: 'heal_bonus', value: 0.1 }] } }).map(x => x.id).sort()).toEqual(['heal', 'water']);
    expect(setsForLine({ dir: { id: 'control', rows: [] } }).map(x => x.id)).toEqual(['control']);
    expect(setsForLine({})).toEqual([]);
  });
  it('a rolled set adds its row to the piece', () => {
    const s = freshSave(), rng = makeRng(3);
    let got = 0;
    for (let i = 0; i < 400 && got < 5; i++) {
      const e = newEquip(s, 'straw_hat', 'red', rng);
      if (!e.set) continue;
      got++;
      expect(setsForLine(e).map(x => x.id)).toContain(e.set.id);
      expect(e.set.row.attr).toBe(G().common.setAffixes[e.set.id].attr);
      const without = { ...e, set: undefined };
      expect(equipStats(e)[e.set.row.attr] - (equipStats(without)[e.set.row.attr] ?? 0)).toBeCloseTo(e.set.row.value);
    }
    expect(got).toBe(5);
    expect(rollSet(newEquip(s, 'straw_hat', 'white', rng), rng)).toBeUndefined();
  });
});

describe('wearing a set', () => {
  it('2 pieces give the 2-piece stats, 4 the 4-piece ones too; more than 6 count as 6', () => {
    const s = freshSave(), base = heroStats(s);
    wear(s, SLOTS6.slice(0, 2).map(([sl, b]) => [sl, setPiece(s, b, 'crit')]));
    const two = heroStats(s);
    expect(two.crit_rate - (base.crit_rate ?? 0)).toBeCloseTo(0.04 + 0.06); // 2 pieces: +4 %, and each piece's own 3 % row
    wear(s, SLOTS6.slice(2, 4).map(([sl, b]) => [sl, setPiece(s, b, 'crit')]));
    expect(heroStats(s).crit_dmg - (base.crit_dmg ?? 0)).toBeCloseTo(0.25);
    wear(s, [...SLOTS6.slice(4), ['acc2', 'bunny_charm']].map(([sl, b]) => [sl, setPiece(s, b, 'crit')]));
    expect(setAffixProgress(s.inventory.equipment)[0].count).toBe(6);
  });
  it('grows 15 % per tier of the lowest-level piece worn', () => {
    const s = freshSave();
    const pieces = [setPiece(s, 'straw_hat', 'crit', 25), setPiece(s, 'cloth_robe', 'crit', 14)];
    const w = setAffixProgress(pieces)[0];
    expect(w.tier).toBe(2); expect(w.mul).toBeCloseTo(1.15);
  });
  it('攻破 2 pieces add 6 % of the whole physical attack', () => {
    const s = freshSave();
    const pieces = SLOTS6.slice(0, 2).map(([sl, b]) => { const e = setPiece(s, b, 'break'); e.set!.row = { attr: 'patk', value: 0 }; return [sl, e] as [string, EquipInstance]; });
    wear(s, pieces);
    const withSet = physAtk(heroStats(s));
    for (const [, e] of pieces) delete e.set;
    expect(withSet).toBeCloseTo(physAtk(heroStats(s)) * 1.06, -1);
  });
  it('6 pieces switch on the 6-piece effect (element ones by element) and light the set\'s aura', () => {
    const s = freshSave();
    wear(s, SLOTS6.map(([sl, b]) => [sl, setPiece(s, b, 'fire')]));
    const fx = setAffixEffects(setAffixProgress(s.inventory.equipment));
    expect(fx.aftershock_fire).toEqual({ ratio: 0.25 });
    expect(wornAura(s)).toMatchObject({ kind: 'set', set: 'fire', school: 'fire' });
  });
});

/** a fight on 地宫 floor 3 (several enemies), the hero's mana full */
function fight(level = 30): { s: SaveData; b: Battle; h: Unit; rng: ReturnType<typeof makeRng> } {
  const s = freshSave(), rng = makeRng(5);
  s.adventure.level = level;
  for (const id of ['w_heavy1', 'w_combo1', 'm_fire1', 's_break1', 's_sleep1', 's_wood1']) { s.skills.owned[id] = 1; s.skills.loadout.push(id); }
  const def = dungeonBattle({ mode: 'endless', floor: 3, wins: 0 }, rng) // plain monsters: a 闯关 fight has the floor's boss since 2026-12-15;
  const b = createBattle(s, def.id, rng, [], { def, floor: 3 });
  const h = heroOf(b); h.mp = h.maxMp = 9999;
  for (const e of b.enemies) { e.hp = e.maxHp = 1e6; e.intent = { kind: 'attack', power: 0.01, weight: 1 }; }
  return { s, b, h, rng };
}
/** one round: the round-start events and the round's, the hero doing `cmd` */
const act = (b: Battle, cmd: Commands[string], seed = 9) => { const rng = makeRng(seed); const start = beginRound(b, rng); for (const e of b.enemies) e.intent = { kind: 'attack', power: 0.01, weight: 1 }; return [...start, ...runRound(b, { [heroOf(b).key]: cmd } as Commands, { me: true }, rng)]; };
type Hit = { k: 'hit'; from: string; to: string; amount: number; crit: boolean; skill: string; counter: number };
const hits = (ev: { k: string }[], skill?: string) => (ev.filter(x => x.k === 'hit') as Hit[]).filter(x => !skill || x.skill === skill);

describe('6-piece and 4-piece effects in battle', () => {
  it('裂锋: a crit adds 30 % once more', () => {
    const plain = fight(), burst = fight();
    for (const f of [plain, burst]) { f.h.stats.crit_rate = 1; }
    partyOf(burst.b).setFx = { crit_burst: { ratio: 0.3 } };
    const t = (f: typeof plain) => hits(act(f.b, { kind: 'skill', skill: 'w_heavy1', target: f.b.enemies[0].key }), 'w_heavy1')[0].amount;
    expect(t(burst) / t(plain)).toBeCloseTo(1.3, 1);
  });
  it('迷梦 4 件: a sleep lasts a round longer (not on a boss); 6 件: a sleeping enemy takes 15 % more', () => {
    const f = fight(); f.h.stats.ctrl_hit = 1;
    const t = f.b.enemies[0];
    partyOf(f.b).setFx = { ctrl_turn: { add: 1 } };
    const ev = act(f.b, { kind: 'skill', skill: 's_sleep1', target: t.key });
    const st = ev.find(x => x.k === 'status' && (x as { what: string }).what === 'sleep') as { turns: number };
    expect(st.turns).toBe((G().common.skills.s_sleep1.effects.find(x => x.kind === 'sleep')!.turns ?? 1) + 1);
    const a = fight(), c = fight();
    for (const x of [a, c]) { x.b.enemies[0].sleep = 3; x.h.stats.crit_rate = 0; }
    partyOf(c.b).setFx = { control_dmg: { bonus: 0.15 } };
    const amt = (x: typeof a) => hits(act(x.b, { kind: 'skill', skill: 'w_heavy1', target: x.b.enemies[0].key }), 'w_heavy1')[0].amount;
    expect(amt(c) / amt(a)).toBeCloseTo(1.15, 1);
  });
  it('攻破 6 件: your 减防 is 50 % stronger; 坚守 6 件: your 减攻 lasts a round longer', () => {
    const a = fight(), c = fight();
    for (const x of [a, c]) x.h.stats.ctrl_hit = 1;
    partyOf(c.b).setFx = { break_boost: { mul: 0.5 }, weaken_turn: { add: 1 } };
    for (const x of [a, c]) act(x.b, { kind: 'skill', skill: 's_break1', target: x.b.enemies[0].key });
    expect(c.b.enemies[0].defDown).toBeCloseTo(a.b.enemies[0].defDown * 1.5);
    expect(c.b.enemies[0].atkDownTurns).toBe(a.b.enemies[0].atkDownTurns + 1);
  });
  it('元素 6 件: a fire spell on an enemy weak to fire shakes the others for 25 %', () => {
    const f = fight(); f.h.stats.spell_crit_rate = 0;
    partyOf(f.b).setFx = { aftershock_fire: { ratio: 0.25 } };
    const t = f.b.enemies[0]; t.element = 'wood';
    const ev = act(f.b, { kind: 'skill', skill: 'm_fire1', target: t.key });
    const main = hits(ev, 'm_fire1').filter(x => x.to === t.key).reduce((n, x) => n + x.amount, 0), shock = hits(ev, 'aftershock');
    expect(shock.length).toBe(living(f.b).length - 1);
    expect(shock[0].amount).toBe(Math.max(1, Math.round(main * 0.25)));
  });
  it('治护 6 件: a heal also gives a shield of 20 % of it', () => {
    const f = fight(); f.h.hp = 1;
    partyOf(f.b).setFx = { heal_shield: { ratio: 0.2 } };
    const ev = act(f.b, { kind: 'skill', skill: 's_wood1', target: f.h.key });
    expect(ev.some(x => x.k === 'heal')).toBe(true);
    expect(f.h.shield).toBeGreaterThan(0);
  });
});

describe('the 10 legendaries (§7)', () => {
  it('one per 10-level tier: 晨风分光弓 stays first', () => {
    expect(cfg().legendTiers[0]).toBe('legend_meadow_sun');
    expect([1, 10, 11, 30, 31, 95, 100].map(legendFor)).toEqual([cfg().legendTiers[0], cfg().legendTiers[0], cfg().legendTiers[1], cfg().legendTiers[2], cfg().legendTiers[3], cfg().legendTiers[9], cfg().legendTiers[9]]);
    for (const id of cfg().legendTiers) expect(G().common.equipment[id].lore).not.toMatch(/答对/);
  });
  const withLegend = (id: string, params: Record<string, number> = {}) => { const f = fight(); partyOf(f.b).legendary = [{ id, params }]; return f; };
  it('草环: the hero gets 3 % of max HP back every round', () => {
    const f = withLegend('regen', { ratio: 0.03 }); f.h.hp = 10;
    act(f.b, { kind: 'defend' }); const before = f.h.hp;
    const ev = act(f.b, { kind: 'defend' });
    expect(ev.some(x => x.k === 'heal' && (x as { to: string; amount: number }).to === f.h.key && (x as { amount: number }).amount === Math.round(f.h.maxHp * 0.03))).toBe(true);
    expect(f.h.hp).toBeGreaterThan(before - 1);
  });
  it('雷鸣靴 protects the active pet and 草环 heals it even at full hero HP', () => {
    const s = freshSave(), rng = makeRng(5);
    s.adventure.level = 60;
    givePet(s, 'sprout_bunny', 30);
    const ring = newEquip(s, 'legend_t2_grass', 'orange', rng);
    const boots = newEquip(s, 'legend_t6_thunder', 'orange', rng);
    s.inventory.equipment.push(ring, boots);
    s.inventory.equipped = { feet: boots.uid, acc1: ring.uid };
    const def = dungeonBattle({ mode: 'endless', floor: 3, wins: 0 }, rng);
    const b = createBattle(s, def.id, rng, [], { def, floor: 3 });
    const pet = b.allies.find(u => u.role === 'pet')!;
    expect(pet.shield).toBeGreaterThan(0);
    expect(pet.shield).toBe(Math.round(heroOf(b).shield / 2));
    act(b, { kind: 'defend' });
    heroOf(b).hp = heroOf(b).maxHp;
    pet.hp = 1;
    expect(beginRound(b, rng)).toContainEqual({ k: 'heal', to: pet.key, amount: Math.max(1, Math.round(pet.maxHp * .02)) });
  });
  it('月影戒 restores health on a kill even at full mana', () => {
    const f = withLegend('kill_mp', G().common.equipment.legend_t5_moon.effectParams);
    f.h.hp = 10;
    f.b.enemies[0].hp = 1;
    expect(act(f.b, { kind: 'attack', target: f.b.enemies[0].key })).toContainEqual({
      k: 'heal', to: f.h.key, amount: Math.round(f.h.maxHp * .04),
    });
  });
  it('月影戒: bringing an enemy down gives 10 % mana back', () => {
    const f = withLegend('kill_mp', { ratio: 0.1 }); f.h.maxMp = 1000; f.h.mp = 0;
    f.b.enemies[0].hp = 1;
    const ev = act(f.b, { kind: 'attack', target: f.b.enemies[0].key });
    expect(ev.some(x => x.k === 'mp' && (x as { amount: number }).amount === 100)).toBe(true);
  });
  it('永恒之心: once a fight, a fatal blow leaves the hero 1 HP', () => {
    const f = withLegend('last_stand');
    f.h.hp = 1; f.h.shield = 0;
    for (const e of f.b.enemies) e.intent = { kind: 'attack', power: 5, weight: 1 };
    beginRound(f.b, f.rng); for (const e of f.b.enemies) e.intent = { kind: 'attack', power: 5, weight: 1 };
    const ev = runRound(f.b, { [f.h.key]: { kind: 'defend' } } as Commands, { me: true }, makeRng(2));
    expect(ev.some(x => x.k === 'endure')).toBe(true);
    expect(partyOf(f.b).lastStand).toBe(true);
  });
  it('铁壁肩甲: a broken shield throws half of what it soaked back', () => {
    const f = withLegend('shield_reflect', { ratio: 0.5 });
    f.h.shield = 5; f.h.shieldTurns = 5;
    beginRound(f.b, f.rng); for (const e of f.b.enemies) e.intent = { kind: 'attack', power: 3, weight: 1 };
    const ev = runRound(f.b, { [f.h.key]: { kind: 'defend' } } as Commands, { me: true }, makeRng(2));
    const back = hits(ev, 'legend_reflect');
    expect(back.length).toBe(1);
    expect(back[0].amount).toBe(Math.round(5 * 0.5));
  });
  it('雷鸣靴: the fight starts with a shield of 2 × speed', () => {
    const s = freshSave(), boots = newEquip(s, cfg().legendTiers[5], 'orange', makeRng(1));
    s.adventure.level = 60; s.inventory.equipment.push(boots); s.inventory.equipped.feet = boots.uid;
    const def = dungeonBattle({ mode: 'climb', floor: 3, wins: 0 }, makeRng(1));
    const h = heroOf(createBattle(s, def.id, makeRng(1), [], { def, floor: 3 }));
    expect(h.shield).toBe(Math.round(h.stats.spd * 2));
  });
  it('群星冠: what a heal cannot fill becomes a shield', () => {
    const f = withLegend('overheal_shield'); f.h.hp = f.h.maxHp - 1;
    act(f.b, { kind: 'skill', skill: 's_wood1', target: f.h.key });
    expect(f.h.shield).toBeGreaterThan(0);
  });
  it('千刃护手: one more combo attack, and the last one always crits', () => {
    const f = withLegend('combo_cap', { add: 1 }); f.h.stats.combo_rate = 1; f.h.stats.combo_count = 1; f.h.stats.crit_rate = 0;
    const ev = hits(act(f.b, { kind: 'attack', target: f.b.enemies[0].key }), 'attack').filter(x => x.from === f.h.key);
    expect(ev.length).toBe(3);
    expect(ev[2].crit).toBe(true);
  });
  it('回声法杖 and 七彩法珠 work on spells', () => {
    const e = withLegend('echo_cast', { chance: 1, ratio: 0.5 });
    expect(hits(act(e.b, { kind: 'skill', skill: 'm_fire1', target: e.b.enemies[0].key }), 'legend_echo').length).toBe(1);
    const w = withLegend('weak_chain', { bonus: 0.3 }); w.b.enemies[0].element = 'wood';
    act(w.b, { kind: 'skill', skill: 'm_fire1', target: w.b.enemies[0].key });
    expect(partyOf(w.b).weakNext).toBe('fire');
  });
});

describe('save migration 17: the book legendaries become their tier\'s new one', () => {
  it('same uid and +N; one that now goes on another slot comes off', () => {
    const s = freshSave();
    const old = (base: string, uid: string) => ({ uid, base, quality: 'orange', enhance: 2, affixes: [], rerolls: [] });
    const env = { ...JSON.parse(JSON.stringify(s)), version: 17, inventory: { items: {}, equipment: [old('legend_pig_moon', 'e_a'), old('legend_oz_rainbow', 'e_b')], equipped: { acc1: 'e_a', body: 'e_b' } } };
    const m = migrate(env);
    expect(m.version).toBe(SAVE_VERSION);
    const [a, b] = m.inventory.equipment;
    expect(a.base).toBe(cfg().legendTiers[0]); expect(b.base).toBe(cfg().legendTiers[2]);
    expect(a.enhance).toBe(2);
    expect(m.inventory.equipped.acc1).toBeNull(); // 晨风分光弓 is a weapon
    expect(m.inventory.equipped.body).toBeNull(); // 回声法杖 is a weapon
  });
});
