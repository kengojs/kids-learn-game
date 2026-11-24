/* Daily sign-in: once a day, the 7-box week in order, no reset on a missed day, wraps after box 7. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { checkIn, canCheckIn, boxesTaken, nextBox, checkinWeek } from '../../src/core/progress/checkin';
import { migrate } from '../../src/core/progress/save';
import { makeRng } from '../../src/core/rng';
import { G } from '../../src/core/data/content';

beforeAll(loadTestContent);

describe('daily sign-in', () => {
  it('every reward names real items', () => {
    for (const r of checkinWeek()) for (const id of Object.keys(r.items ?? {})) expect(G().common.items[id], id).toBeTruthy();
  });
  it('gives box 1 once a day, and nothing on the same day again', () => {
    const s = freshSave(), rng = makeRng(1), gold = s.currencies.gold;
    expect(canCheckIn(s, 100)).toBe(true);
    const r = checkIn(s, rng, 100)!;
    expect(r.box).toBe(0);
    expect(s.currencies.gold).toBe(gold + (checkinWeek()[0].gold ?? 0));
    expect(checkIn(s, rng, 100)).toBeNull();
    expect(canCheckIn(s, 99)).toBe(false); // moving the clock back gives nothing
    expect(boxesTaken(s, 100)).toBe(1);
  });
  it('a missed day does not reset the week; after box 7 it starts again', () => {
    const s = freshSave(), rng = makeRng(2);
    const days = [10, 11, 15, 16, 17, 30, 31]; // gaps on purpose
    days.forEach((d, i) => expect(checkIn(s, rng, d)!.box).toBe(i));
    expect(s.inventory.items.forge_stone).toBe(4);  // box 4 and box 7 (the guard gem in box 7 became forge stones)
    expect(boxesTaken(s, 31)).toBe(7);          // the full week stays ticked on the day of box 7
    expect(boxesTaken(s, 32)).toBe(0);          // and clears the next day
    expect(nextBox(s)).toBe(0);
    expect(checkIn(s, rng, 32)!.box).toBe(0);
    expect(s.checkin.count).toBe(8);
  });
  it('old saves get the sign-in field', () => {
    const old = JSON.parse(JSON.stringify(freshSave()));
    delete old.checkin;
    expect(migrate(old).checkin).toEqual({ lastDay: -1, count: 0 });
  });
});
