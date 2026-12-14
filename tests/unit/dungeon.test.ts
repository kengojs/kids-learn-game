/* 地宫挑战 (GDD §5.8): floors, scaling, the 3-in-a-row climb, endless runs, and that fights pay like normal battles. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { cfg, findMonster, G } from '../../src/core/data/content';
import { makeRng } from '../../src/core/rng';
import {
  type DungeonRun, floorLevel, floorRoster, scaleMonster, dungeonBattle, dungeonWin, dungeonOf, topFloor, floorOpen, dungeonUnlocked, enemiesRange, bossFloor,
  dungeonMonster, floorMonster, ownFloors, floorCycle, endlessPower,
} from '../../src/core/progress/dungeon';
import { createBattle, battleMonster, beginRound, runRound, heroOf, livingAllies, nextEndlessWave } from '../../src/core/battle/battle';
import { battleRewards } from '../../src/core/progress/adventure';

beforeAll(loadTestContent);

describe('无尽 waves (2026-12-04)', () => {
  it('floor 1 monsters start at level 6', () => {
    expect(floorLevel(1)).toBe(6);
  });
  it('each wave cleared makes the monsters tougher and their skills stronger, and the next wave joins the same fight', () => {
    const id = floorRoster(3).monsters[0], m0 = floorMonster(id, 3), m4 = floorMonster(id, 3, undefined, 4), p = endlessPower(4);
    expect(p.stat).toBeGreaterThan(1); expect(p.skill).toBeGreaterThan(1);
    expect(m4.stats.hp).toBe(Math.max(1, Math.round(m0.stats.hp * p.stat)));
    const sk0 = m0.intents.find(i => i.kind !== 'attack'), sk4 = m4.intents.find(i => i.kind !== 'attack');
    if (sk0 && sk4) expect(sk4.power).toBeGreaterThan(sk0.power);
    const s = freshSave(); s.adventure.level = 30;
    const rng = makeRng(3), run: DungeonRun = { mode: 'endless', floor: 3, wins: 0 };
    const def = dungeonBattle(run, rng), b = createBattle(s, def.id, rng, [], { def, floor: 3 });
    const h = heroOf(b); h.hp = 77; h.shield = 9;
    for (const e of b.enemies) { e.alive = false; e.hp = 0; }
    b.result = 'win';
    const next = dungeonBattle({ ...run, wins: 1 }, rng), ev = nextEndlessWave(b, next, rng);
    expect(ev).toEqual([{ k: 'wave', n: 2 }]);
    expect(b.result).toBeNull();
    expect(b.dungeon?.boost).toBe(1);
    expect(b.enemies.length).toBe(next.waves[0].length);
    expect(b.enemies.every(e => e.alive)).toBe(true);
    expect(heroOf(b).hp).toBe(77); expect(heroOf(b).shield).toBe(9);   // the allies carry on as they were
    expect(battleMonster(b, next.waves[0][0]).stats.hp).toBe(floorMonster(next.waves[0][0], 3, next.recLevel, 1).stats.hp);
  });
});

describe('dungeon floors', () => {
  it('has floors 1..999 with rising monster levels', () => {
    expect(cfg().dungeon.floors).toBe(999);
    expect(floorLevel(1)).toBe(cfg().dungeon.levelStart);
    for (let f = 2; f <= cfg().dungeon.floors; f++) expect(floorLevel(f)).toBeGreaterThanOrEqual(floorLevel(f - 1));
    expect(floorLevel(999)).toBeGreaterThan(floorLevel(1));
  });
  it('gives every floor its own 3 monsters (the same each time), and a boss on boss floors only', () => {
    const top = ownFloors(), seen = new Set<string>();
    expect(top).toBeGreaterThanOrEqual(100);
    for (let f = 1; f <= top; f++) {
      const a = floorRoster(f);
      expect(a).toEqual(floorRoster(f));
      expect(a.monsters.length).toBe(3);
      expect(new Set(a.monsters.map(id => G().common.dungeonMonsters[id].element)).size).toBe(3);
      a.monsters.forEach(id => { expect(seen.has(id)).toBe(false); seen.add(id); });
      expect(!!a.boss).toBe(bossFloor(f));
      if (a.boss) expect(findMonster(a.boss).boss).toBe(true);
    }
    // past the table the monsters come round again
    expect(floorRoster(top + 1).monsters).toEqual(floorRoster(1).monsters);
    expect(floorRoster(999).monsters.length).toBe(3);
  });
  it('puts 2-3 monsters in every fight, with a fresh roll each fight; a 闯关 fight is the floor\'s boss and its monsters', () => {
    const [lo, hi] = enemiesRange(), rng = makeRng(5), sizes = new Set<number>();
    expect([lo, hi]).toEqual([2, 3]);
    for (let n = 0; n < 60; n++) {
      const f = 1 + (n * 17) % 999, w = dungeonBattle({ mode: 'climb', floor: f, wins: 0 }, rng).waves[0];
      expect(w.length).toBeGreaterThanOrEqual(lo); expect(w.length).toBeLessThanOrEqual(hi);
      expect(new Set(w).size).toBe(w.length);
      expect(w[0]).toBe(floorRoster(f).boss); // every floor has a boss since 2026-12-15
      w.slice(1).forEach(id => expect(floorRoster(f).monsters).toContain(id));
      sizes.add(w.length);
    }
    expect(sizes).toEqual(new Set([2, 3]));
  });
  it('opens with its storybook (GDD §2.4), and only up to one floor past the highest cleared', () => {
    const s = freshSave();
    s.adventure.level = 30;
    expect(dungeonUnlocked(s)).toBe(false); // the level alone no longer opens it
    s.regions.three_pigs = { ...s.regions.xinxin_meadow, cleared: true } as typeof s.regions.xinxin_meadow;
    expect(dungeonUnlocked(s)).toBe(true);
    expect(topFloor(s)).toBe(1);
    expect(floorOpen(s, 2)).toBe(false);
    dungeonOf(s).cleared = 998;
    expect(topFloor(s)).toBe(999);
    dungeonOf(s).cleared = 999;
    expect(topFloor(s)).toBe(999);
  });
});

describe('monster scaling', () => {
  it('lifts stats along the hero level curve and keeps the monster kind', () => {
    const m = findMonster('mud_pig'), hi = scaleMonster(m, 50), lo = scaleMonster(m, 1);
    expect(hi.id).toBe(m.id);
    expect(hi.level).toBe(50);
    for (const k of ['hp', 'atk', 'def', 'spd']) expect(hi.stats[k]).toBeGreaterThan(m.stats[k]);
    expect(lo.stats.hp).toBeLessThan(m.stats.hp);
    expect(hi.exp).toBeGreaterThan(m.exp);
    expect(hi.gold).toBeGreaterThan(m.gold);
    expect(scaleMonster(m, m.level)).toBe(m);
  });
});

describe('地宫 monsters', () => {
  it('fight at the floor level with stats on the level curve, attack-only moves and a skill of their own', () => {
    for (const f of [1, 50, 100]) for (const id of floorRoster(f).monsters) {
      const m = dungeonMonster(id, f), d = G().common.dungeonMonsters[id];
      expect(m.level).toBe(floorLevel(f));
      expect(m.element).toBe(d.element);
      expect(m.res['res_' + d.element]).toBe(cfg().dungeon.ownRes);
      for (const k of ['hp', 'atk', 'def', 'spd']) expect(m.stats[k]).toBeGreaterThan(0);
      m.intents.forEach(i => expect(['attack', 'skill', 'sweep', 'drain']).toContain(i.kind));
      expect(m.intents.some(i => i.kind === 'skill' && !!i.name)).toBe(true);
      expect(m.exp).toBeGreaterThan(0); expect(m.gold).toBeGreaterThan(0);
      expect(m.tint).toBeUndefined();
      m.drops.filter(x => x.item.startsWith('equip:')).forEach(x => expect(G().common.equipment[x.item.slice(6)].level).toBeLessThanOrEqual(m.level));
    }
    expect(dungeonMonster(floorRoster(60).monsters[0], 60).stats.hp).toBeGreaterThan(dungeonMonster(floorRoster(10).monsters[0], 10).stats.hp);
  });
  it('come round again past the table: new name prefix and colour, stronger skills', () => {
    const top = ownFloors(), id = floorRoster(1).monsters[0], a = dungeonMonster(id, 1), b = dungeonMonster(id, top + 1);
    expect(floorCycle(top + 1)).toBe(1);
    const round = cfg().dungeon.rounds[0];
    expect(b.name).toBe(round.prefix + a.name);
    expect(b.tint).toBe(round.tint);
    const sa = a.intents.find(i => i.kind === 'skill')!, sb = b.intents.find(i => i.kind === 'skill')!;
    expect(sb.power).toBeGreaterThan(sa.power);
    expect(b.level).toBeGreaterThan(a.level);
  });
  it('no monster anywhere defends, waits or heals: only attacks and skill attacks', () => {
    for (const r of G().regions) for (const m of Object.values(r.monsters)) m.intents.forEach(i => expect(['attack', 'skill', 'sweep', 'drain']).toContain(i.kind));
    expect(floorMonster(floorRoster(10).boss!, 10).level).toBe(floorLevel(10));
  });
});

describe('climb and endless runs', () => {
  it('climb: one win clears a floor once, and that fight has the floor\'s boss (2026-12-15); 无尽 meets it every 3 waves', () => {
    const s = freshSave(), per = cfg().dungeon.winsPerFloor, bf = cfg().dungeon.bossEvery;
    let run: DungeonRun = { mode: "climb", floor: 1, wins: 0 };
    for (let i = 1; i < per; i++) { const r = dungeonWin(s, run); expect(r.cleared).toBe(false); run = r.run; }
    const last = dungeonWin(s, run);
    expect(last.cleared && last.firstClear).toBe(true);
    expect(dungeonOf(s).cleared).toBe(1);
    expect(dungeonWin(s, run).firstClear).toBe(false); // clearing it again changes nothing
    const rng = makeRng(1);
    const bossFight = dungeonBattle({ mode: 'climb', floor: bf, wins: per - 1 }, rng);
    expect(bossFight.waves[0][0]).toBe(floorRoster(bf).boss);
    expect(bossFight.waves[0].length).toBeGreaterThanOrEqual(2);
    bossFight.waves[0].slice(1).forEach(id => expect(floorRoster(bf).monsters).toContain(id));
    expect(per).toBe(1); expect(bf).toBe(1);
    const every = cfg().dungeon.endless!.bossEvery!;
    for (let w = 0; w < 6; w++) {
      const e = dungeonBattle({ mode: 'endless', floor: 7, wins: w }, rng).waves[0];
      expect(e.includes(floorRoster(7).boss!), `wave ${w + 1}`).toBe((w + 1) % every === 0);
    }
  });
  it('endless: keeps counting wins and records the best run', () => {
    const s = freshSave();
    let run: DungeonRun = { mode: "endless", floor: 3, wins: 0 };
    for (let i = 0; i < 7; i++) run = dungeonWin(s, run).run;
    expect(run.wins).toBe(7);
    expect(dungeonOf(s)).toMatchObject({ endlessBest: 7, endlessFloor: 3, cleared: 0 });
    expect(dungeonWin(s, { mode: 'endless', floor: 5, wins: 2 }).record).toBe(false);
  });
});

describe('a dungeon fight is a normal battle', () => {
  it('fights scaled monsters and pays exp and gold like a normal battle, without touching region records', () => {
    const s = freshSave(), rng = makeRng(7);
    s.adventure.level = 30;
    const floor = 25, def = dungeonBattle({ mode: 'climb', floor, wins: 0 }, rng);
    const b = createBattle(s, def.id, rng, [], { def, floor });
    expect(b.enemies.length).toBeGreaterThanOrEqual(2);
    // the level and the fight's own random points are on the unit itself (2026-12-12: per-fight random)
    b.enemies.forEach(e => { expect(e.level).toBe(floorLevel(floor)); expect(e.maxHp).toBe(e.stats.hp); });
    // pretend every monster fell
    for (const e of b.enemies) b.kills[e.id] = (b.kills[e.id] ?? 0) + 1;
    b.result = 'win';
    const regions = JSON.stringify(s.regions), gold = s.currencies.gold;
    const g = battleRewards(s, b, rng);
    expect(g.exp).toBeGreaterThan(0);
    expect(s.currencies.gold).toBeGreaterThan(gold);
    expect(JSON.stringify(s.regions)).toBe(regions);
  });
});

describe('skill attacks', () => {
  const setup = () => {
    const s = freshSave(), rng = makeRng(11); s.adventure.level = 10;
    const def = dungeonBattle({ mode: 'climb', floor: 5, wins: 0 }, rng), b = createBattle(s, def.id, rng, [], { def, floor: 5 });
    beginRound(b, rng);
    const e = b.enemies[0], h = heroOf(b);
    b.enemies.slice(1).forEach(x => { x.alive = false; x.hp = 0; });
    h.maxHp = h.hp = 99999; e.stats.spd = 999;
    return { b, rng, e, h };
  };
  it('a one-target skill hits several times, burns and stuns its target', () => {
    const { b, rng, e, h } = setup();
    e.intent = { kind: 'skill', name: '火焰连击', power: 1, weight: 1, hits: 3, burn: 0.04, burnTurns: 2, chance: 1, stun: 1 }; e.aim = h.key;
    const ev = runRound(b, {}, { me: true }, rng);
    expect(ev.filter(x => x.k === 'hit' && x.from === e.key && x.to === h.key).length).toBeGreaterThanOrEqual(3);
    expect(h.burn).toBeGreaterThan(0);
    // the stun is applied; whether the hero then spends it depends on the rolled order (a faster monster acts first)
    expect(ev.some(x => x.k === 'status' && (x as { what: string }).what === 'stun' && (x as { to: string }).to === h.key)).toBe(true);
  });
  it('a skill on everyone hits each ally, and a draining skill heals the monster', () => {
    const { b, rng, e } = setup();
    e.hp = Math.round(e.maxHp / 2);
    const before = e.hp;
    e.intent = { kind: 'skill', name: '暗影横扫', power: 1, weight: 1, all: true, drain: 0.5 };
    const ev = runRound(b, {}, { me: true }, rng);
    const hitTo = new Set(ev.filter(x => x.k === 'hit' && x.from === e.key).map(x => (x as { to: string }).to));
    expect(hitTo.size).toBe(livingAllies(b).length || hitTo.size);
    expect(e.hp).toBeGreaterThan(before);
  });
});

describe('floor hardness (2026-12-15)', () => {
  it('runs straight between the configured floors and keeps the last value past the end', async () => {
    const { floorHardness } = await import('../../src/core/progress/dungeon');
    const dc = cfg().dungeon, keep = dc.hardness;
    dc.hardness = [[5, 2], [15, 4]];
    try {
      expect(floorHardness(1)).toBe(2);
      expect(floorHardness(10)).toBe(3);
      expect(floorHardness(40)).toBe(4);
    } finally { dc.hardness = keep; }
  });
});
