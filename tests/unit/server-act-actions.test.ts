/* Every action in the table runs once the normal way (online-server-spec §2.7), straight through runAction. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave, openFeatures } from './helpers';
import { runAction, tidySave, ActError, ACTIONS, type ActCtx } from '../../src/core/actions';
import { makeRng } from '../../src/core/rng';
import { G, cfg } from '../../src/core/data/content';
import { dayOf, type SaveData } from '../../src/core/progress/save';
import { queue } from '../../src/core/learn/engine';
import { newEquip } from '../../src/core/forge/forge';
import { levelCap } from '../../src/core/progress/adventure';
import { learnCheck } from '../../src/core/progress/classes';
import { chestCount } from '../../src/story/chests';

beforeAll(loadTestContent);

const T0 = Date.UTC(2026, 10, 25, 4);
const ctx = (now = T0, dev = false): ActCtx => ({ rng: makeRng(7), now, day: dayOf(now), dev });
/** run an action; the changed save comes back (the input stays as it was) */
function run<R = any>(s: SaveData, name: string, args: unknown, c: ActCtx = ctx()) {
  const out = runAction(s, name, args, c);
  return { s: out.save, r: out.result as R };
}
const rs = (s: SaveData, id = 'xinxin_meadow') => (s.regions[id] ??= { chapter: 0, quests: {}, questProgress: {}, bond: {}, cleared: false, flags: {}, wins: {} });

describe('runAction', () => {
  it('works on a copy and leaves the input untouched; an unknown action is refused', () => {
    const s = freshSave(), gold = s.currencies.gold;
    const { s: next } = run(s, 'debug.grant', { gold: 5 }, ctx(T0, true));
    expect(next.currencies.gold).toBe(gold + 5);
    expect(s.currencies.gold).toBe(gold);
    expect(() => runAction(s, 'nope', {}, ctx())).toThrow(ActError);
    expect(() => runAction(s, 'toString', {}, ctx())).toThrow(ActError);
  });
  it('tidySave rolls today\'s commissions by the given day and drops a stale ticket', () => {
    const s = freshSave();
    s.online = { ticket: { id: 'x', kind: 'region', roster: [], recLevel: 1, startedAt: T0 - 31 * 60000, answersAtStart: 0 } };
    tidySave(s, { now: T0, day: dayOf(T0) });
    expect(s.daily.day).toBe(dayOf(T0));
    expect(s.online.ticket).toBeUndefined();
  });
  it('has every action of the spec', () => {
    for (const n of ['battle.start', 'battle.finish', 'learn.answer', 'explore.chest', 'explore.finish', 'story.tags', 'story.finish', 'village.rest', 'storyPet.claim',
      'checkin.claim', 'checkin.makeup', 'checkin.chest', 'quest.accept', 'quest.turnIn', 'commission.claim', 'shop.buy', 'shop.sell', 'item.sell', 'item.use', 'equip.wear', 'equip.remove',
      'forge.enhance', 'forge.reroll', 'forge.salvage', 'forge.synthesize', 'gem.socket', 'gem.remove', 'gem.merge', 'egg.hatch', 'pet.evolve',
      'pet.rename', 'pet.release', 'pet.setActive', 'points.alloc', 'points.reset', 'hero.rebirth', 'school.add', 'school.forget', 'skill.learn', 'skill.upgrade',
      'vitals.drink', 'vitals.fillAll', 'profile.create', 'profile.edit', 'debug.grant'])
      expect(ACTIONS[n], n).toBeTypeOf('function');
  });
});

describe('battle actions', () => {
  it('battle.start + battle.finish: a won chapter battle pays out and moves the story on', () => {
    const s0 = freshSave();
    rs(s0).flags['read:ch1'] = true;
    const { s: s1, r: start } = run(s0, 'battle.start', { kind: 'region', regionId: 'xinxin_meadow', battleId: 'b_tut1' });
    expect(start.ticket.roster).toEqual(['angry_bunny']);
    s1.stats.answered += 2; // two questions answered during the fight
    const { s: s2, r } = run(s1, 'battle.finish', { ticketId: start.ticket.id, won: true, vit: { hp: 10, mp: 5 }, potions: {}, pets: [] }, ctx(T0 + 60000));
    expect(r.won).toBe(true);
    expect(r.gains.exp).toBeGreaterThan(0);
    expect(r.advanced).toBe(true);
    expect(s2.regions.xinxin_meadow.wins.b_tut1).toBe(1);
    expect(s2.regions.xinxin_meadow.chapter).toBe(1);
    expect(s2.online?.ticket).toBeUndefined();
  });
  it('a lost battle only writes HP/MP back', () => {
    const s0 = freshSave();
    const { s: s1, r: start } = run(s0, 'battle.start', { kind: 'region', regionId: 'xinxin_meadow', battleId: 'b_tut1' });
    const { s: s2, r } = run(s1, 'battle.finish', { ticketId: start.ticket.id, won: false, vit: { hp: 0, mp: 0 }, potions: {}, pets: [] }, ctx(T0 + 5000));
    expect(r.gains).toBeNull();
    expect(s2.stats.battlesWon).toBe(0);
    expect(s2.regions.xinxin_meadow?.wins?.b_tut1 ?? 0).toBe(0);
  });
  it('the dungeon: the server rolls the line-up and keeps the run', () => {
    const s0 = openFeatures(freshSave());
    s0.adventure.level = cfg().dungeon.unlockLevel;
    const { s: s1, r: start } = run(s0, 'battle.start', { kind: 'dungeon', run: { mode: 'climb', floor: 1, wins: 0 } });
    expect(start.def.waves[0].length).toBeGreaterThan(0);
    expect(start.ticket.roster).toEqual(start.def.waves.flat());
    s1.stats.answered += start.ticket.roster.length;
    const { s: s2, r } = run(s1, 'battle.finish', { ticketId: start.ticket.id, won: true, vit: { hp: 50, mp: 5 }, potions: {}, pets: [] }, ctx(T0 + 120000));
    expect(r.run).toEqual({ mode: 'climb', floor: 1, wins: 1 });
    expect(s2.online?.run).toEqual({ mode: 'climb', floor: 1, wins: 1 });
    // the next fight goes on from the server's run
    const { r: next } = run(s2, 'battle.start', { kind: 'dungeon', run: { mode: 'climb', floor: 1, wins: 1 } }, ctx(T0 + 130000));
    expect(next.run.wins).toBe(1);
  });
  it('无尽: battle.next settles a wave and hands out the next, stronger wave in one request, HP left to the fight', () => {
    const s0 = freshSave();
    openFeatures(s0); s0.adventure.level = 20; s0.adventure.pool = 5000; s0.adventure.vit = { hp: 10, mp: 0 };
    const { s: s1, r: start } = run(s0, 'battle.start', { kind: 'dungeon', run: { mode: 'endless', floor: 1, wins: 0 } });
    expect(start.def.boost).toBe(0);
    s1.stats.answered += start.ticket.roster.length;
    const { s: s2, r } = run(s1, 'battle.next', { ticketId: start.ticket.id, won: true, vit: { hp: 50, mp: 5 }, potions: {}, pets: [] }, ctx(T0 + 120000));
    expect(r.run).toEqual({ mode: 'endless', floor: 1, wins: 1 });
    expect(r.gains).toBeTruthy();
    expect(r.next.def.boost).toBe(1);                 // one wave cleared: the next one is stronger
    expect(r.next.ticket.id).not.toBe(start.ticket.id);
    expect(s2.online?.ticket?.id).toBe(r.next.ticket.id);
    expect(s2.adventure.pool).toBe(5000);              // the 回春葫芦 waits for the real end of the fight
    expect(s2.dungeon?.endlessBest).toBe(1);
    expect(s2.dungeon?.endlessFloors).toEqual({ 1: 1 });   // the floor's own best, for the 无尽 board
    // climb fights cannot be chained
    const { s: c1, r: cs } = run(s0, 'battle.start', { kind: 'dungeon', run: { mode: 'climb', floor: 1, wins: 0 } });
    c1.stats.answered += cs.ticket.roster.length;
    expect(() => runAction(c1, 'battle.next', { ticketId: cs.ticket.id, won: true, vit: { hp: 50, mp: 5 }, potions: {}, pets: [] }, ctx(T0 + 120000))).toThrow(ActError);
  });
});

describe('learning, story and village actions', () => {
  it('learn.answer credits the answer with the server\'s own source', () => {
    const s = freshSave(), p = queue(s, dayOf(T0), T0)[0];
    const { s: next, r } = run(s, 'learn.answer', { itemId: p.item.id, source: 'new', questionType: 'word.meet', correct: true, ms: 3000 });
    expect(next.knowledge[p.item.id].seen).toBe(1);
    expect(next.stats.answered).toBe(1);
    expect(next.stats.learnMs).toBe(3000);
    expect(r.points).toBeGreaterThan(0);
    expect(next.online?.answers?.length).toBe(1);
  });
  it('explore.chest and explore.finish', () => {
    const s = freshSave();
    rs(s).chapter = 2;
    expect(chestCount('crossroads')).toBeGreaterThan(0);
    const { s: s1, r: chest } = run(s, 'explore.chest', { regionId: 'xinxin_meadow', exploreId: 'crossroads', index: 0 });
    expect(chest.equip.uid).toBeTruthy();
    expect(s1.inventory.equipment.length).toBe(1);
    const { s: s2, r: g } = run(s1, 'explore.finish', { regionId: 'xinxin_meadow', exploreId: 'crossroads' });
    expect(s2.regions.xinxin_meadow.flags['explored:crossroads']).toBe(true);
    expect(g).toBeTruthy();
  });
  it('story.tags gives a reward tag of the knot; story.finish reads the current chapter', () => {
    const s = freshSave();
    rs(s).chapter = 1;
    const { s: s1, r } = run(s, 'story.tags', { regionId: 'xinxin_meadow', knot: 'ch2', tags: [{ tag: 'pet', arg: 'sprout_bunny' }] });
    expect(r.pet).toBe('sprout_bunny');
    expect(s1.pets.some(p => p.base === 'sprout_bunny')).toBe(true);
    const { s: s2 } = run(s1, 'story.finish', { regionId: 'xinxin_meadow', knot: 'ch2', vars: {} });
    expect(s2.regions.xinxin_meadow.flags['read:ch2']).toBe(true);
  });
  it('story.finish marks a due bond scene seen', () => {
    const s = freshSave();
    rs(s).bond.pipi = 100;
    const { s: next } = run(s, 'story.finish', { regionId: 'xinxin_meadow', knot: 'bond_pipi_1' });
    expect(next.regions.xinxin_meadow.flags['seen:bond_pipi_1']).toBe(true);
  });
  it('storyPet.claim gives a cleared tale\'s pet', () => {
    const s = freshSave();
    rs(s).cleared = true;
    const { s: next } = run(s, 'storyPet.claim', { regionId: 'xinxin_meadow' });
    expect(next.pets.some(p => p.base === 'red_hood')).toBe(true);
  });
  it('checkin.makeup and checkin.chest: missed dates for gold, then the 7-day chest', () => {
    const date = new Date(dayOf(T0) * 86400000).getUTCDate(); // T0 is the 25th
    let s = freshSave();
    s.currencies.gold = 10000;
    for (const d of [1, 2, 3]) s = run(s, 'checkin.makeup', { date: d }).s;
    const boxGold = G().common.checkinDays.slice(0, 3).reduce((a, r) => a + (r.gold ?? 0), 0); // the dates' own boxes
    expect(s.currencies.gold).toBe(10000 - cfg().checkinMakeupGold.reduce((a, b) => a + b, 0) + boxGold);
    expect(() => run(s, 'checkin.makeup', { date: 4 })).toThrow(ActError); // the month's 3 补签 are used
    expect(() => run(s, 'checkin.makeup', { date })).toThrow(ActError);    // today is signed with checkin.claim
    s = run(s, 'checkin.claim', {}).s;
    expect(() => run(s, 'checkin.chest', { need: 7 })).toThrow(ActError);  // 4 days so far
    s.checkin.days.push(5, 6, 7);                                          // three more days this month
    const { s: s2, r } = run(s, 'checkin.chest', { need: 7 });
    expect(r.need).toBe(7);
    expect(s2.checkin.chests).toEqual([7]);
    expect(() => run(s2, 'checkin.chest', { need: 7 })).toThrow(ActError); // once
    expect(() => run(s2, 'checkin.chest', { need: 5 })).toThrow(ActError); // no such chest
  });
  it('checkin.claim signs in on the server\'s day', () => {
    const { s: next, r } = run(freshSave(), 'checkin.claim', {});
    expect(next.checkin.lastDay).toBe(dayOf(T0));
    expect(r.gains).toBeTruthy();
  });
  it('quest.accept and quest.turnIn', () => {
    const s = freshSave();
    rs(s).chapter = 2;
    const { s: s1 } = run(s, 'quest.accept', { regionId: 'xinxin_meadow', questId: 'q_pipi_feather' });
    expect(s1.regions.xinxin_meadow.quests.q_pipi_feather).toBe('active');
    s1.inventory.items.soft_feather = 3;
    const { s: s2, r } = run(s1, 'quest.turnIn', { regionId: 'xinxin_meadow', questId: 'q_pipi_feather' });
    expect(s2.regions.xinxin_meadow.quests.q_pipi_feather).toBe('done');
    expect(s2.inventory.items.soft_feather ?? 0).toBe(0);
    expect(r).toBeTruthy();
  });
  it('commission.claim', () => {
    const s = freshSave();
    tidySave(s, { now: T0, day: dayOf(T0) });
    const c = s.daily.commissions[0];
    c.done = c.n;
    const { s: next } = run(s, 'commission.claim', { id: c.id });
    expect(next.daily.commissions[0].claimed).toBe(true);
  });
});

describe('bag, gear and pet actions', () => {
  it('shop.buy, item.sell, item.use, vitals.drink', () => {
    const s = freshSave(), gold = s.currencies.gold;
    const { s: s1 } = run(s, 'shop.buy', { entry: 'potion_s', currency: 'gold', n: 2 });
    expect(s1.inventory.items.potion_s).toBe(2);
    expect(s1.currencies.gold).toBe(gold - 2 * G().common.items.potion_s.price);
    const { s: s2, r } = run(s1, 'item.sell', { id: 'potion_s', n: 1 });
    expect(r.gold).toBeGreaterThan(0);
    s2.adventure.vit = { hp: 1, mp: 0 };
    const { s: s3 } = run(s2, 'item.use', { id: 'potion_s' });
    expect(s3.inventory.items.potion_s ?? 0).toBe(0);
    expect(s3.adventure.vit!.hp).toBeGreaterThan(1);
    s3.inventory.items.potion_s = 1; s3.adventure.vit = { hp: 1, mp: 0 };
    const { s: s4 } = run(s3, 'vitals.drink', { id: 'potion_s' });
    expect(s4.adventure.vit!.hp).toBeGreaterThan(1);
  });
  it('vitals.fillAll under the beginner blessing', () => {
    const s = freshSave();
    s.adventure.vit = { hp: 1, mp: 0 };
    expect(run(s, 'vitals.fillAll', {}).s.adventure.vit).toBeNull();
  });
  it('shop.sell, equip.wear, equip.remove', () => {
    const s = freshSave();
    s.currencies.gold = 10000;
    const { s: s1, r } = run(s, 'shop.buy', { entry: 'equip:wood_sword', currency: 'gold', n: 1 });
    const uid = r.equip.uid;
    const { s: s2 } = run(s1, 'equip.wear', { uid });
    expect(s2.inventory.equipped.weapon).toBe(uid);
    const { s: s3 } = run(s2, 'equip.remove', { slot: 'weapon' });
    expect(s3.inventory.equipped.weapon).toBeUndefined();
    const { s: s4, r: sold } = run(s3, 'shop.sell', { uid });
    expect(sold.gold).toBeGreaterThan(0);
    expect(s4.inventory.equipment.length).toBe(0);
  });
  it('forge.enhance, forge.reroll, forge.lock, forge.salvage', () => {
    const s = openFeatures(freshSave());
    s.adventure.level = s.adventure.bestLevel = cfg().forgeUnlockLevel; s.currencies.gold = 1e6;
    s.inventory.items.forge_stone = 50; s.inventory.items.reroll_stone = 50;
    const e = newEquip(s, 'grass_wand', 'blue', makeRng(8)); s.inventory.equipment.push(e);
    const { s: s1, r } = run(s, 'forge.enhance', { uid: e.uid });
    expect(r.ok).toBe(true);
    expect(s1.currencies.gold).toBeLessThan(1e6);
    const { s: s2 } = run(s1, 'forge.lock', { uid: e.uid, index: 0 });
    expect(s2.inventory.equipment[0].affixes[0].locked).toBe(true);
    const { s: s3 } = run(s2, 'forge.reroll', { uid: e.uid });
    expect(s3.inventory.items.reroll_stone).toBeLessThan(50);
    const { s: s4, r: sv } = run(s3, 'forge.salvage', { uid: e.uid });
    expect(sv.shards).toBeGreaterThan(0);
    expect(s4.inventory.equipment.length).toBe(0);
  });
  it('forge.synthesize', () => {
    const s = freshSave();
    const three = [0, 1, 2].map(i => { const e = newEquip(s, 'brick_helm', 'white', makeRng(i + 1)); s.inventory.equipment.push(e); return e.uid; });
    s.inventory.items.shard_white = 99;
    const { s: next, r } = run(s, 'forge.synthesize', { uids: three });
    expect(r.ok).toBe(true);
    expect(next.inventory.items.shard_white).toBeLessThan(99);
  });
  it('gem.socket, gem.remove, gem.merge', () => {
    const s = openFeatures(freshSave()), gem = Object.keys(G().common.gems)[0];
    const e = newEquip(s, 'grass_wand', 'blue', makeRng(2)); e.sockets = [null]; s.inventory.equipment.push(e);
    s.inventory.items[gem] = 4;
    const { s: s1 } = run(s, 'gem.socket', { uid: e.uid, socket: 0, gemId: gem });
    expect(s1.inventory.equipment[0].sockets![0]).toBe(gem);
    const { s: s2 } = run(s1, 'gem.remove', { uid: e.uid, socket: 0 });
    expect(s2.inventory.equipment[0].sockets![0]).toBeNull();
    const { r } = run(s2, 'gem.merge', { gemId: gem });
    expect(r.gem).toBeTruthy();
  });
  it('egg.hatch after the server saw enough right answers', () => {
    const s = freshSave();
    s.inventory.items.egg_ember = 1;
    s.online = { answers: Array.from({ length: cfg().hatchQuestions }, (_, i) => ({ at: T0 - 10000 + i, correct: true })) };
    const { s: next, r } = run(s, 'egg.hatch', { id: 'egg_ember', allRight: true });
    expect(r.ok).toBe(true);
    expect(next.pets.some(p => p.base === 'ember_kit')).toBe(true);
  });
  it('pet.evolve, pet.rename, pet.setActive, pet.release', () => {
    const s = freshSave();
    s.pets.push({ uid: 'p_a', base: 'sprout_bunny', level: 10, exp: 0 }, { uid: 'p_b', base: 'ember_kit', level: 3, exp: 0 });
    s.activePet = 'p_a';
    s.inventory.items.evo_stone = 1; s.currencies.gold = 1000; s.currencies.points = 100;
    const { s: s1 } = run(s, 'pet.evolve', { uid: 'p_a', evoId: 'sprout_bunny>bloom_bunny' });
    expect(s1.pets[0].base).toBe('bloom_bunny');
    const { s: s2 } = run(s1, 'pet.rename', { uid: 'p_b', name: '小火' });
    expect(s2.pets[1].name).toBe('小火');
    const { s: s3 } = run(s2, 'pet.setActive', { uid: 'p_b' });
    expect(s3.activePet).toBe('p_b');
    const { s: s4 } = run(s3, 'pet.release', { uid: 'p_a' }); // a story pet line? sprout_bunny is an egg / reward pet
    expect(s4.pets.map(p => p.uid)).toEqual(['p_b']);
  });
  it('points.alloc and points.reset', () => {
    const s = freshSave();
    s.adventure.level = 3; s.currencies.gold = 1e5; s.currencies.points = 1e5;
    for (const [id, n] of Object.entries(cfg().pointResetItems)) s.inventory.items[id] = n;
    const { s: s1 } = run(s, 'points.alloc', { target: 'hero', stat: 'atk' });
    expect(s1.adventure.alloc.atk).toBe(1);
    const { s: s2 } = run(s1, 'points.reset', { target: 'hero' });
    expect(s2.adventure.alloc).toEqual({});
  });
  it('hero.rebirth, school.add, school.forget, skill.learn, skill.upgrade', () => {
    const s = freshSave();
    s.adventure.level = levelCap(s.adventure);
    const { s: s1 } = run(s, 'hero.rebirth', { element: 'fire' });
    expect(s1.adventure.rebirth).toBe(1);
    const t = freshSave();
    t.adventure.level = 40; t.currencies.points = 1e5;
    const { s: t0 } = run(t, 'school.add', { school: 'fire' });
    t0.currencies.gold = 1e5;
    const { s: tf } = run(t0, 'school.forget', { school: 'fire' });
    expect(tf.skills.schools).toEqual([]);
    const { s: t1 } = run(tf, 'school.add', { school: 'sword' });
    expect(t1.skills.schools).toEqual(['sword']);
    const id = Object.values(G().common.skills).find(k => k.school === 'sword' && k.tier === 1 && learnCheck(t1, k.id).ok)?.id;
    if (id) expect(run(t1, 'skill.learn', { id }).s.skills.owned[id]).toBe(1);
    const { s: t2 } = run(t1, 'skill.upgrade', { id: 'strike' });
    expect(t2.skills.owned.strike).toBe(2);
  });
  it('profile.create and profile.edit (name owned by the player, gold for a rename)', () => {
    const s = freshSave();
    s.profile = null;
    const owners: Record<string, string> = { '小勇': 'p_me', '大勇': 'p_me' };
    const c = { ...ctx(), nameOwner: (k: string) => owners[k] };
    const { s: s1 } = run(s, 'profile.create', { heroName: '小勇', avatar: G().common.avatars[0].id, playerId: 'p_me' }, c);
    expect(s1.profile?.heroName).toBe('小勇');
    s1.currencies.gold = 10000;
    const { s: s2, r } = run(s1, 'profile.edit', { heroName: '大勇', avatar: G().common.avatars[0].id }, c);
    expect(s2.profile?.heroName).toBe('大勇');
    expect(r.gold).toBe(cfg().renameGold);
    expect(s2.currencies.gold).toBe(10000 - cfg().renameGold);
  });
  it('profile.create wears a plain white starter weapon of the chosen style (GDD §5.0)', () => {
    for (const wt of ['staff', 'sword', 'blade', 'hammer', 'bow'] as const) {
      const s = freshSave();
      s.profile = null; s.inventory.equipment = []; s.inventory.equipped = {};
      const { s: s1 } = run(s, 'profile.create', { heroName: '小勇', avatar: G().common.avatars[0].id, playerId: 'p_me', weapon: wt });
      const e = s1.inventory.equipment.find(x => x.uid === s1.inventory.equipped.weapon)!;
      expect(e, wt).toBeTruthy();
      expect(e.quality).toBe('white');
      expect(e.affixes).toEqual([]);
      expect(e.enhance).toBe(0);
      expect(G().common.equipment[e.base].wtype || 'staff').toBe(wt);
    }
    expect(() => run(freshSave(), 'profile.create', { heroName: '小勇', avatar: G().common.avatars[0].id, playerId: 'p_me', weapon: 'laser' })).toThrow();
  });
  it('debug.grant on a DEV_CHEATS server', () => {
    const { s } = run(freshSave(), 'debug.grant', { gold: 1000, points: 10 }, ctx(T0, true));
    expect(s.currencies.points).toBe(10);
  });
});
