/* 2026-12-17: book 11 彩虹谷 is retired (user: 只删除书，保留宠物和装备，后期用作其他故事). The story, its battles,
   villagers, quests and commissions are gone; its pets, eggs and gear stay for a later story, and saves that went there
   still load. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent } from './helpers';
import { migrate, newSave, SAVE_VERSION } from '../../src/core/progress/save';
import { G } from '../../src/core/data/content';

beforeAll(loadTestContent);

const PETS = ['rv_fox', 'rv_fox_2', 'rv_fox_3', 'rv_dust', 'rv_dust_2', 'rv_dust_3', 'rv_hollow_3'];
const GEAR = [...Array.from({ length: 11 }, (_, i) => 'rv_gear' + i), 'rv_bell'];

/** a current-version save that was playing 彩虹谷 when the book was retired */
function valleySave() {
  const s = newSave(0) as unknown as Record<string, any>;
  s.version = SAVE_VERSION;
  s.currentRegion = 'rainbow_valley';
  s.regions.rainbow_valley = { chapter: 5, quests: { rv_q0: 1 }, questProgress: {}, bond: {}, cleared: true, flags: {}, wins: { rv_b8: 1 } };
  s.daily = { day: 5, commissions: [{ id: 'rv_c0', target: 'rv_dust', n: 3, done: 1, claimed: false }, { id: G().regions[0].commissions[0].id, target: 'x', n: 3, done: 0, claimed: false }] };
  s.bossChallenge = { rv_b8: 1 };
  s.online = { ticket: { id: 't1', kind: 'region', regionId: 'rainbow_valley', battleId: 'rv_b4', startedAt: 0, answersAtStart: 0, roster: [], recLevel: 30 } };
  s.tales = { books: {}, titles: ['rv_guardian'], title: 'rv_guardian', buff: 0 };
  s.pets = [{ uid: 'p_1', base: 'rv_fox_3', level: 33, exp: 0 }];
  s.inventory.equipment = [{ uid: 'e_1', base: 'rv_gear0', quality: 'white', enhance: 0, affixes: [] }];
  return s;
}

describe('retired rainbow valley', () => {
  it('is gone from the built content', () => {
    expect(G().regions.map(r => r.id)).not.toContain('rainbow_valley');
  });
  it('keeps its pets, eggs, gear and the 虹光 set for a later story', () => {
    for (const id of PETS) expect(G().common.pets[id], id).toBeDefined();
    for (const id of GEAR) expect(G().common.equipment[id], id).toBeDefined();
    expect(G().common.items.egg_rv_dust).toBeDefined();
    expect(G().common.sets.rv_set.pieces.every(p => G().common.equipment[p])).toBe(true);
  });
  it('an old save that was in the valley loads in the first region without the valley progress', () => {
    const s = migrate(valleySave());
    expect(s.regions.rainbow_valley).toBeUndefined();
    expect(s.currentRegion).toBe(G().regions[0].id);
    expect(s.daily.commissions.map(c => c.id)).toEqual([G().regions[0].commissions[0].id]);
    expect(s.bossChallenge?.rv_b8).toBeUndefined();
    expect(s.online?.ticket).toBeUndefined();
    expect(s.tales?.title).toBeNull();
  });
  it("today's 故事屋 commission keeps its progress through the clean-up", () => {
    const d = valleySave();
    d.daily.commissions.push({ id: 'c_tale', target: 'tale', n: 1, done: 1, claimed: true });
    const s = migrate(d);
    expect(s.daily.commissions.find(c => c.id === 'c_tale')).toMatchObject({ done: 1, claimed: true });
  });
  it('an old save keeps the valley pets and gear it owns', () => {
    const s = migrate(valleySave());
    expect(s.pets.map(p => p.base)).toEqual(['rv_fox_3']);
    expect(s.inventory.equipment.map(e => e.base)).toEqual(['rv_gear0']);
  });
});
