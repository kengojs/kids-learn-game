/* Equipment 3.0, step 4 (design/skills-equipment-v3.md §4, §5, §9, §10; 2026-12-14): the 13 方向线 — which pieces carry
   one, how the hero's loadout steers it, its rows and name, the ×3 wash weight; a dropped piece's own level; the new
   colour weights; 控制命中 and 负面抵抗 in battle; save migration 14; the card's 对比 table. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave, openFeatures } from './helpers';
import { cfg, G } from '../../src/core/data/content';
import { newEquip, equipmentName, pickDirLine, rollReroll, dropLevel, pieceLevel, stonesFor, rerollCost, hasDirLine, reroll } from '../../src/core/forge/forge';
import { createBattle, beginRound, runRound, heroOf, living, type Commands } from '../../src/core/battle/battle';
import { dungeonBattle } from '../../src/core/progress/dungeon';
import { equipStats, clampStats, compareRows, equipmentDetailRows } from '../../src/core/stats/stats';
import { migrate, SAVE_VERSION, type EquipInstance } from '../../src/core/progress/save';
import { equipCheck } from '../../src/core/progress/shop';
import { makeRng } from '../../src/core/rng';

beforeAll(loadTestContent);
const withLoadout = (ids: string[]) => { const s = freshSave(); for (const id of ids) { s.skills.owned[id] = 1; s.skills.loadout.push(id); } return s; };
/** share of `n` rolls whose line is one of `ids` */
function share(loadout: string[], ids: string[], n = 3000) {
  const rng = makeRng(7);
  let hit = 0;
  for (let i = 0; i < n; i++) if (ids.includes(pickDirLine(loadout, rng).line.id)) hit++;
  return hit / n;
}

describe('which pieces carry a 方向线 (§4, §5)', () => {
  it('has the 13 lines of the spec, each with its fixed rows', () => {
    const lines = Object.values(G().common.dirLines);
    expect(lines.map(l => l.name)).toEqual(['暴连', '暴伤', '连段', '风火雷', '水风雷', '火水风', '治护', '抗性', '攻破', '控制', '物辅', '魔治', '法暴连']);
    expect(G().common.dirLines.spell_crit_combo.attrs).toEqual(['spell_crit_rate', 'spell_combo_rate']);
    expect(G().common.dirLines.control.attrs).toEqual(['ctrl_hit', 'spd']);
    expect(G().common.dirLines.resist.attrs).toEqual(['res_all', 'debuff_res']);
    // user 2026-12-14: a magic line raises all three of its elements; 横扫 never meets a splash row
    expect(G().common.dirLines.wind_fire_thunder.attrs).toEqual(['dmg_wind', 'dmg_fire', 'dmg_thunder']);
    expect(G().common.dirLines.water_wind_thunder.attrs).toEqual(['dmg_water', 'dmg_wind', 'dmg_thunder']);
    expect(G().common.dirLines.fire_water_wind.attrs).toEqual(['dmg_fire', 'dmg_water', 'dmg_wind']);
    for (const l of Object.values(G().common.dirLines)) if (l.schools.includes('sweep')) expect(l.attrs.some(a => a.startsWith('splash')), l.id).toBe(false);
  });
  it('gives green and better ordinary pieces one line with its rows, white pieces none', () => {
    const s = withLoadout(['w_heavy1']);
    for (const q of ['green', 'blue', 'purple', 'orange', 'red'] as const) {
      const e = newEquip(s, 'iron_helm' in G().common.equipment ? 'iron_helm' : 'straw_hat', q, makeRng(3));
      const line = G().common.dirLines[e.dir!.id];
      expect(line, q).toBeTruthy();
      expect(e.dir!.rows.length, q).toBe(line.attrs.length);
      expect(hasDirLine(q)).toBe(true);
    }
    expect(newEquip(s, 'straw_hat', 'white', makeRng(3)).dir).toBeUndefined();
    expect(newEquip(s, 'wood_wand', 'blue', makeRng(3), { plain: true }).dir).toBeUndefined();
    const legend = Object.values(G().common.equipment).find(x => x.effectId)!;
    expect(newEquip(s, legend.id, 'orange', makeRng(3)).dir).toBeUndefined();
  });
  it('names the piece 线名·base and adds the rows to its stats', () => {
    const e = newEquip(freshSave(), 'grass_wand', 'blue', makeRng(5));
    e.dir = { id: 'crit_combo', rows: [{ attr: 'crit_rate', value: 0.05 }, { attr: 'combo_rate', value: 0.04 }] };
    expect(equipmentName(e)).toBe('暴连·青草法杖');
    const without = { ...e, dir: undefined };
    expect(equipStats(e).crit_rate - (equipStats(without).crit_rate ?? 0)).toBeCloseTo(0.05);
    expect(equipStats(e).combo_rate - (equipStats(without).combo_rate ?? 0)).toBeCloseTo(0.04);
  });
  it('rate rows follow the §5 scale: level × 0.12 % × colour coefficient (× 0.8–1)', () => {
    const s = withLoadout([]);
    for (let seed = 1; seed <= 60; seed++) {
      const e = newEquip(s, 'wood_wand', 'red', makeRng(seed), { level: 50 });
      for (const r of e.dir!.rows) if (cfg().rerollRate.attrs.includes(r.attr)) {
        expect(r.value).toBeGreaterThanOrEqual(Math.round(50 * 0.0012 * 0.8 * 1000) / 1000 - 0.001);
        expect(r.value).toBeLessThanOrEqual(50 * 0.0012 + 0.001);
      }
    }
  });
});

describe('the loadout steers the line (§4)', () => {
  it('with no school skill in the loadout every line is equally likely', () => {
    for (const id of Object.keys(G().common.dirLines)) expect(share(['strike'], [id]), id).toBeGreaterThan(1 / 13 - 0.03);
  });
  it('a loadout of only 重击 picks one of its 3 lines 60 % + 40 % × 3/13 ≈ 69 % of the time', () => {
    const own = Object.values(G().common.dirLines).filter(l => l.schools.includes('heavy')).map(l => l.id);
    expect(own.sort()).toEqual(['crit_combo', 'crit_power', 'phys_support']);
    const p = share(['strike', 'w_heavy1'], own);
    expect(p).toBeGreaterThan(0.66); expect(p).toBeLessThan(0.74);
  });
  it('a school counts by its share of the loadout', () => {
    const sleep = share(['w_heavy1', 's_sleep1', 's_sleep2', 's_sleep3'], ['control']);
    expect(sleep).toBeGreaterThan(0.6 * 0.75 + 0.4 / 13 - 0.04); expect(sleep).toBeLessThan(0.6 * 0.75 + 0.4 / 13 + 0.04);
  });
  it('a magic skill steers to the lines with its element, and 魔治 takes that element', () => {
    const rng = makeRng(11);
    let water = 0, heal = 0, own = 0;
    for (let i = 0; i < 400; i++) {
      const p = pickDirLine(['m_water1'], rng);
      if (['water_wind_thunder', 'fire_water_wind', 'magic_heal', 'spell_crit_combo'].includes(p.line.id)) own++;
      if (p.line.id === 'magic_heal') { heal++; if (p.element === 'water') water++; }
    }
    expect(own / 400).toBeGreaterThan(0.6);
    expect(water / heal).toBeGreaterThan(0.85);
  });
  it('a magic line\'s washes favour all three of its elements', () => {
    const rng = makeRng(4), seen = new Set<string>();
    for (let i = 0; i < 3000; i++) { const r = rollReroll('purple', 30, rng, [], ['dmg_wind', 'dmg_fire', 'dmg_thunder']); if (r?.attr.startsWith('dmg_')) seen.add(r.attr); }
    expect([...seen].sort()).toEqual(['dmg_fire', 'dmg_thunder', 'dmg_wind']);
  });
});

describe('washing leans to the line (§3)', () => {
  it('the line\'s attributes come weighted ×3: 3 / (6 + 9) instead of 1 / 11', () => {
    const rng = makeRng(2);
    let onLine = 0, plain = 0;
    for (let i = 0; i < 4000; i++) {
      if (rollReroll('green', 30, rng, [], ['crit_rate', 'combo_rate'])?.attr === 'crit_rate') onLine++;
      if (rollReroll('green', 30, rng, [], [])?.attr === 'crit_rate') plain++;
    }
    expect(onLine / 4000).toBeGreaterThan(0.2); expect(onLine / 4000).toBeLessThan(0.27);
    expect(plain / 4000).toBeGreaterThan(0.07); expect(plain / 4000).toBeLessThan(0.13);
  });
  it('a magic line\'s element is the one a 元素伤害 wash gives', () => {
    const rng = makeRng(4);
    for (let i = 0; i < 200; i++) { const r = rollReroll('blue', 30, rng, [], ['dmg_thunder']); if (r?.attr.startsWith('dmg_')) expect(r.attr).toBe('dmg_thunder'); }
  });
  it('a wash in the forge keeps the line', () => {
    const s = openFeatures(withLoadout(['w_heavy1'])); s.currencies.gold = 1e9; s.inventory.items.reroll_stone = 1e6;
    const e = newEquip(s, 'wood_wand', 'purple', makeRng(1)); s.inventory.equipment.push(e);
    const before = JSON.stringify(e.dir);
    expect(reroll(s, e.uid, makeRng(9)).ok).toBe(true);
    expect(JSON.stringify(e.dir)).toBe(before);
  });
});

describe('a dropped piece\'s level and colours (§4)', () => {
  it('is the monster\'s level ± 2, at least 1 and never above a 地宫 floor', () => {
    const rng = makeRng(1), seen = new Set<number>();
    for (let i = 0; i < 300; i++) { const L = dropLevel(30, rng); seen.add(L); expect(Math.abs(L - 30)).toBeLessThanOrEqual(2); }
    expect([...seen].sort()).toEqual([28, 29, 30, 31, 32]);
    for (let i = 0; i < 100; i++) expect(dropLevel(30, rng, 30)).toBeLessThanOrEqual(30);
    for (let i = 0; i < 100; i++) expect(dropLevel(1, rng)).toBeGreaterThanOrEqual(1);
  });
  it('its own level sets its salvage stones, its wash cost and the level to wear it (user 2026-12-14: one level)', () => {
    const s = freshSave(), lo = newEquip(s, 'wood_wand', 'red', makeRng(1)), hi = newEquip(s, 'wood_wand', 'red', makeRng(1), { level: 32 });
    expect(pieceLevel(lo)).toBe(1); expect(pieceLevel(hi)).toBe(32);
    expect(stonesFor(hi)).toBeGreaterThan(stonesFor(lo));
    expect(rerollCost(hi).gold).toBeGreaterThan(rerollCost(lo).gold);
    s.inventory.equipment.push(lo, hi); s.adventure.level = 31;
    expect(equipCheck(s, lo.uid).ok).toBe(true);
    expect(equipCheck(s, hi.uid).why).toContain('32');
    s.adventure.level = 32;
    expect(equipCheck(s, hi.uid).ok).toBe(true);
  });
  it('uses the spec\'s colour weights', () => {
    expect(cfg().dropQuality).toEqual({ white: 55, green: 28, blue: 12, purple: 4, orange: 1, red: 0 });
    // user 2026-12-15: boss orange 10 → 5, red 1; 困难 / 噩梦 orange 5 and red at least 1
    expect(cfg().bossDropQuality).toEqual({ white: 0, green: 37, blue: 35, purple: 22, orange: 5, red: 1 });
    const tiers = cfg().bossChallenge.tiers;
    for (const t of tiers.filter(t => t.id === 'hard' || t.id === 'nightmare')) {
      expect(t.quality!.orange).toBe(5);
      expect(t.quality!.red).toBeGreaterThanOrEqual(1);
    }
    expect(tiers[tiers.length - 1].quality).toEqual({ white: 0, green: 0, blue: 20, purple: 35, orange: 30, red: 15 });
  });
  it('新手草原 and the 地宫 drop 洗练石 too', () => {
    expect(Object.values(G().regions.find(r => r.id === 'xinxin_meadow')!.monsters).some(m => m.drops.some(d => d.item === 'reroll_stone'))).toBe(true);
    expect(cfg().dungeon.drops.some(d => d.item === 'reroll_stone')).toBe(true);
  });
});

describe('控制命中 and 负面抵抗 in battle', () => {
  function sleepCast(seed: number, ctrl: number, resist: number) {
    const s = freshSave(), rng = makeRng(seed);
    s.adventure.level = 40; s.skills.owned.s_sleep1 = 1; s.skills.loadout.push('s_sleep1');
    const def = dungeonBattle({ mode: 'climb', floor: 5, wins: 0 }, rng);
    const b = createBattle(s, def.id, rng, [], { def, floor: 5 });
    const hero = heroOf(b); hero.mp = 999; hero.stats.ctrl_hit = ctrl;
    beginRound(b, rng);
    const t = living(b)[0]; t.stats.debuff_res = resist;
    const ev = runRound(b, { [hero.key]: { kind: 'skill', skill: 's_sleep1', target: t.key } } as Commands, { me: true }, rng);
    return { slept: ev.some(x => x.k === 'status' && (x as { what: string; to: string }).what === 'sleep' && (x as { to: string }).to === t.key), resisted: ev.some(x => x.k === 'resist' && (x as { who: string }).who === t.key) };
  }
  it('控制命中 adds to the sleep chance (70 % + 30 % = always)', () => {
    let plain = 0, sure = 0;
    for (let seed = 1; seed <= 40; seed++) { if (sleepCast(seed, 0, 0).slept) plain++; if (sleepCast(seed, 0.3, 0).slept) sure++; }
    expect(sure).toBe(40);
    expect(plain).toBeLessThan(40);
  });
  it('负面抵抗 shakes the state off and says so', () => {
    const r = sleepCast(1, 0.3, 1);
    expect(r.slept).toBe(false); expect(r.resisted).toBe(true);
  });
  it('the hero\'s 负面抵抗 stops at 80 %', () => {
    expect(clampStats({ debuff_res: 0.9 }).debuff_res).toBe(0.8);
  });
});

describe('save migration 14 (§9)', () => {
  it('gives every green or better ordinary piece a line by the loadout, the same on every read', () => {
    const s = withLoadout(['w_heavy1', 'w_heavy2']);
    const pieces: EquipInstance[] = ['white', 'green', 'red'].map((q, i) => ({ uid: `e_old${i}`, base: 'wood_wand', quality: q as 'white', enhance: 2, affixes: [], rerolls: [] }));
    const env = () => ({ ...JSON.parse(JSON.stringify(s)), version: 14, inventory: { items: {}, equipment: JSON.parse(JSON.stringify(pieces)), equipped: {} } });
    const a = migrate(env()), b = migrate(env());
    expect(a.version).toBe(SAVE_VERSION);
    expect(a.inventory.equipment[0].dir).toBeUndefined();
    expect(a.inventory.equipment[1].dir).toBeTruthy();
    expect(a.inventory.equipment[2].dir).toBeTruthy();
    expect(JSON.stringify(a.inventory.equipment)).toBe(JSON.stringify(b.inventory.equipment));
    expect(a.inventory.equipment[2].enhance).toBe(2);
  });
});

describe('trigger rates are at least 3 % (user 2026-12-14)', () => {
  it('a Lv 1 green piece\'s rate lines are 3 %, 全抗 and 负面抵抗 too', () => {
    const s = freshSave(), rng = makeRng(3);
    let seen = 0;
    for (let i = 0; i < 200; i++) {
      const e = newEquip(s, 'wood_wand', 'green', rng);
      for (const a of [...e.dir!.rows, ...e.rerolls!]) if (cfg().rerollRate.attrs.includes(a.attr) || cfg().rerollRate.half.includes(a.attr)) { seen++; expect(a.value).toBe(0.03); }
    }
    expect(seen).toBeGreaterThan(50);
  });
  it('save migration 15 raises older lines below 3 % and leaves the rest', () => {
    const s = freshSave();
    const e: EquipInstance = { uid: 'e_low', base: 'wood_wand', quality: 'blue', enhance: 0,
      dir: { id: 'resist', rows: [{ attr: 'res_all', value: 0.003 }, { attr: 'debuff_res', value: 0.003 }] },
      affixes: [{ attr: 'hp', value: 12 }], rerolls: [{ attr: 'crit_rate', value: 0.005 }, { attr: 'crit_rate', value: 0.05 }] };
    const m = migrate({ ...JSON.parse(JSON.stringify(s)), version: 15, inventory: { items: {}, equipment: [e], equipped: {} } });
    const out = m.inventory.equipment[0];
    expect(out.dir!.rows.map(r => r.value)).toEqual([0.03, 0.03]);
    expect(out.rerolls!.map(r => r.value)).toEqual([0.03, 0.05]);
    expect(out.affixes[0].value).toBe(12);
  });
});

describe('the card\'s 对比 table (§10)', () => {
  it('lists each viewed attribute once, totals per piece, with the better side', () => {
    const s = freshSave();
    const worn = newEquip(s, 'wood_sword', 'white', makeRng(1)), loot = newEquip(s, 'wood_sword', 'blue', makeRng(2));
    worn.affixes = [{ attr: 'counter_rate', value: .2 }];
    loot.affixes = [{ attr: 'hp', value: 7 }, { attr: 'hp', value: 5 }];
    const rows = compareRows(loot, worn), ids = rows.map(r => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain('counter_rate');
    expect(rows.find(r => r.id === 'hp')?.after).toBe(12);
    expect(compareRows(worn, loot).some(r => r.id === 'hp')).toBe(false);
    const atk = rows.find(r => r.id === 'pt_atk')!; // 主属性 are attribute points now (user 2026-12-14)
    expect(atk.after).toBeCloseTo(equipStats(loot).pt_atk);
    expect(atk.now).toBeCloseTo(equipStats(worn).pt_atk);
    expect(atk.better).toBe(1);
    expect(compareRows(worn, loot).find(r => r.id === 'pt_atk')!.better).toBe(-1);
    expect(compareRows(loot, loot).every(r => r.better === 0)).toBe(true);
  });
});

it('combines repeated lines on both pieces before rounding and showing a single change', () => {
  const s = freshSave();
  const old = newEquip(s, 'wood_sword', 'white', makeRng(1));
  const next = newEquip(s, 'wood_sword', 'white', makeRng(2));
  old.affixes = [{ attr: 'hp', value: 6 }, { attr: 'hp', value: 4 }];
  next.affixes = [{ attr: 'hp', value: 7 }, { attr: 'hp', value: 5 }];
  next.dir = { id: 'crit_combo', rows: [{ attr: 'crit_rate', value: .037 }] };
  next.rerolls = [{ attr: 'crit_rate', value: .045, locked: true }];
  old.rerolls = [{ attr: 'crit_rate', value: .09 }];
  const rows = compareRows(next, old);
  expect(rows.filter(r => r.id === 'hp')).toMatchObject([{ now: 10, after: 12, change: '↑2' }]);
  const crit = rows.filter(r => r.id === 'crit_rate');
  expect(crit).toHaveLength(1);
  expect(crit[0].after).toBeCloseTo(.082);
  expect(crit[0].change).toBe('↓0.8%');
  const details = equipmentDetailRows(next, old);
  expect(details.filter(r => r.line.attr === 'crit_rate')).toMatchObject([
    { source: 'dir', line: { value: .037 }, change: '' },
    { source: 'reroll', line: { value: .045, locked: true }, change: '合计 ↓0.8%' },
  ]);
  expect(details.filter(r => r.line.attr === 'hp')).toMatchObject([
    { source: 'affix', line: { value: 7 }, change: '' },
    { source: 'affix', line: { value: 5 }, change: '合计 ↑2' },
  ]);
  expect(equipmentDetailRows(next).every(r => !r.change)).toBe(true);
  expect(compareRows(next).every(r => !r.change)).toBe(true);
  old.affixes = [{ attr: 'hp', value: 12 }];
  expect(compareRows(next, old).find(r => r.id === 'hp')?.change).toBe('');
});
