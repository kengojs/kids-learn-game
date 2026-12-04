/* PK 挑战榜 (GDD §12.3.3, src/core/battle/pk.ts): the opponent is another player's hero casting its strongest skill every
   turn, with its 首发 pet; battle.start / battle.finish settle it on the server; the board reads the points. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave, openFeatures } from './helpers';
import { runAction, type ActCtx } from '../../src/core/actions';
import { makeRng } from '../../src/core/rng';
import { G } from '../../src/core/data/content';
import { dayOf, type SaveData } from '../../src/core/progress/save';
import { usableClass } from '../../src/core/progress/classes';
import { pkBattle, pkCfg, pkFighter, pkGain, pkLeft, strongestHeroSkill, defaultPet } from '../../src/core/battle/pk';
import { beginRound, runRound, living } from '../../src/core/battle/battle';

beforeAll(loadTestContent);

const T0 = Date.UTC(2026, 11, 4, 4);
/** a hero past 《三只小猪》, so PK is open (GDD §2.4); `open` false = PK still closed */
function hero(level = 8, open = true): SaveData {
  const s = freshSave();
  s.adventure.level = level;
  if (open) openFeatures(s);
  return s;
}
/** two attacking skills anyone can cast with any weapon, weakest first */
function twoSkills(s: SaveData) {
  const list = Object.values(G().common.skills).filter(k => !k.weapon && k.power > 0 && (k.target === 'single' || k.target === 'all') && usableClass(s, k))
    .sort((a, b) => a.power - b.power);
  return [list[0], list[list.length - 1]];
}
const pets = () => Object.keys(G().common.pets);
const ctxFor = (other: SaveData | null, now = T0): ActCtx => ({ rng: makeRng(3), now, day: dayOf(now), dev: false, pkOpponent: id => (id === 'u_other' ? other : null) });

describe('PK opponent', () => {
  it('uses the strongest attacking skill of the loadout, and the 首发 pet', () => {
    const s = hero(), [weak, strong] = twoSkills(s);
    expect(strong.power).toBeGreaterThan(weak.power);
    s.skills.owned[weak.id] = 1; s.skills.owned[strong.id] = 1; s.skills.loadout = [weak.id, strong.id];
    const [a, b] = pets();
    s.pets = [{ uid: 'p1', base: a, level: 9, exp: 0 }, { uid: 'p2', base: b, level: 3, exp: 0 }];
    s.activePet = 'p2'; // the 首发, even though p1 is stronger
    expect(strongestHeroSkill(s)?.id).toBe(strong.id);
    expect(defaultPet(s)?.uid).toBe('p2');
    const f = pkFighter(s, 'u_other');
    expect(f.hero.move.kind).toBe('skill');
    expect(f.hero.move.name).toBe(strong.name);
    expect(f.pet?.id).toBe(b);
    expect(f.pet?.level).toBe(3);
  });
  it('a hero with no attacking skill just attacks; a player with no pets brings none', () => {
    const s = hero();
    s.skills.loadout = []; s.pets = []; s.activePet = null;
    const f = pkFighter(s, 'x');
    expect(f.hero.move.kind).toBe('attack');
    expect(f.pet).toBeNull();
  });
  it('the fight: me at full HP with no potions against the copy, which casts its move every turn', () => {
    const other = hero(), [, strong] = twoSkills(other);
    other.skills.owned[strong.id] = 1; other.skills.loadout = [strong.id];
    other.pets = [{ uid: 'q', base: pets()[0], level: 5, exp: 0 }]; other.activePet = 'q';
    const me = hero();
    me.adventure.vit = { hp: 1, mp: 0 }; me.inventory.items = { potion_s: 3 };
    const b = pkBattle(me, pkFighter(other, 'u_other'), makeRng(1));
    const myHero = b.allies.find(u => u.role === 'hero')!;
    expect(myHero.hp).toBe(myHero.maxHp);
    expect(b.parties[0].items).toEqual({});
    expect(living(b).map(e => e.name)).toEqual([other.profile!.heroName, expect.any(String)]);
    beginRound(b, makeRng(2));
    const ev = runRound(b, {}, {}, makeRng(2));
    expect(ev.some(e => e.k === 'hit' && e.skill === strong.name)).toBe(true);
  });
  it('a win is worth more against a stronger player, within the limits', () => {
    const c = pkCfg();
    expect(pkGain(0, 0)).toBe(c.winBase);
    expect(pkGain(0, 10000)).toBe(c.winMax);
    expect(pkGain(10000, 0)).toBe(c.winMin);
  });
});

describe('PK actions', () => {
  it('battle.start builds the opponent from their save; a win adds points, a loss takes none', () => {
    const other = hero(), me = hero();
    let out = runAction(me, 'battle.start', { kind: 'pk', opponent: 'u_other' }, ctxFor(other));
    const t = (out.result as { ticket: { id: string }; pk: { name: string } });
    expect(t.pk.name).toBe(other.profile!.heroName);
    const s1 = out.save; s1.stats.answered += 2;
    out = runAction(s1, 'battle.finish', { ticketId: t.ticket.id, won: true, vit: { hp: 1, mp: 0 }, potions: {}, pets: [] }, ctxFor(other, T0 + 60000));
    expect((out.result as { pk: { gain: number } }).pk.gain).toBe(pkCfg().winBase);
    expect(out.save.online?.pk).toMatchObject({ score: pkCfg().winBase, wins: 1, losses: 0, today: 1 });
    expect(out.save.adventure.vit).toEqual(me.adventure.vit); // nothing of the save is used up
    const s2 = out.save;
    out = runAction(s2, 'battle.start', { kind: 'pk', opponent: 'u_other' }, ctxFor(other, T0 + 120000));
    const id2 = (out.result as { ticket: { id: string } }).ticket.id;
    out = runAction(out.save, 'battle.finish', { ticketId: id2, won: false, vit: { hp: 0, mp: 0 }, potions: {}, pets: [] }, ctxFor(other, T0 + 180000));
    expect(out.save.online?.pk).toMatchObject({ score: pkCfg().winBase, wins: 1, losses: 1, today: 2 });
  });
  it('refuses oneself or an unknown player, below the opening level, and past today\'s limit', () => {
    expect(() => runAction(hero(), 'battle.start', { kind: 'pk', opponent: 'u_nobody' }, ctxFor(hero()))).toThrow();
    expect(() => runAction(hero(30, false), 'battle.start', { kind: 'pk', opponent: 'u_other' }, ctxFor(hero()))).toThrow();
    const me = hero();
    me.online = { pk: { score: 0, wins: 0, losses: 0, day: dayOf(T0), today: pkCfg().dailyMax } };
    expect(pkLeft(me, dayOf(T0))).toBe(0);
    expect(() => runAction(me, 'battle.start', { kind: 'pk', opponent: 'u_other' }, ctxFor(hero()))).toThrow();
    expect(pkLeft(me, dayOf(T0) + 1)).toBe(pkCfg().dailyMax); // a new day
  });
});
