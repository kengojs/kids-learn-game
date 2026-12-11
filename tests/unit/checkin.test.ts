/* Daily sign-in as a calendar month (GDD §9, 2026-12-11): each date its own box, 补签 for gold (a few a month), the
   month's chests by days signed, and a fresh month on the 1st. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent, freshSave } from './helpers';
import { checkIn, canCheckIn, checkinDays, checkinChests, calendarOf, monthOf, makeUp, makeupCost, makeupProblem, chestState, openChest, signedCount } from '../../src/core/progress/checkin';
import { migrate } from '../../src/core/progress/save';
import { makeRng } from '../../src/core/rng';
import { G, cfg } from '../../src/core/data/content';

beforeAll(loadTestContent);

/** the day number of a calendar date (the game counts days from 1970-01-01, local time) */
const dayAt = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / 86400000;

describe('sign-in tables', () => {
  it('one box per date of the longest month, and every reward names real items', () => {
    expect(checkinDays()).toHaveLength(31);
    for (const r of [...checkinDays(), ...checkinChests()]) for (const id of Object.keys(r.items ?? {})) expect(G().common.items[id], id).toBeTruthy();
  });
  it('chests rise by days signed, the full-month one last', () => {
    expect(checkinChests().map(c => c.need)).toEqual([7, 14, 21, 0]);
  });
});

describe('the calendar', () => {
  it('knows the date and the length of the month', () => {
    expect(calendarOf(dayAt(2026, 12, 15))).toMatchObject({ year: 2026, month: 12, date: 15, length: 31 });
    expect(calendarOf(dayAt(2027, 2, 1))).toMatchObject({ month: 2, date: 1, length: 28 });
    expect(calendarOf(dayAt(2028, 2, 29))).toMatchObject({ month: 2, date: 29, length: 29 });
  });
});

describe('signing in', () => {
  it('today gives the box of today\'s date, once', () => {
    const s = freshSave(), rng = makeRng(1), gold = s.currencies.gold, day = dayAt(2026, 12, 1);
    expect(canCheckIn(s, day)).toBe(true);
    expect(checkIn(s, rng, day)!.date).toBe(1);
    expect(s.currencies.gold).toBe(gold + (checkinDays()[0].gold ?? 0));
    expect(checkIn(s, rng, day)).toBeNull();
    expect(canCheckIn(s, day - 1)).toBe(false); // moving the clock back gives nothing
    expect(s.checkin.count).toBe(1);
  });
  it('a missed day stays missed: the next sign-in takes that day\'s own date', () => {
    const s = freshSave(), rng = makeRng(2);
    checkIn(s, rng, dayAt(2026, 12, 1));
    expect(checkIn(s, rng, dayAt(2026, 12, 4))!.date).toBe(4);
    expect(monthOf(s, dayAt(2026, 12, 4)).days).toEqual([1, 4]);
  });
});

describe('补签', () => {
  it('takes a missed earlier date for gold, at the rising prices, up to the month\'s limit', () => {
    const s = freshSave(), rng = makeRng(3), day = dayAt(2026, 12, 10);
    s.currencies.gold = 10000;
    const prices = cfg().checkinMakeupGold;
    prices.forEach((p, i) => {
      expect(makeupCost(s, day)).toBe(p);
      const r = makeUp(s, i + 1, rng, day)!;
      expect(r.gold).toBe(p);
    });
    expect(makeupCost(s, day)).toBeNull();
    expect(makeupProblem(s, 5, day)).toMatch(/用完/);
    expect(makeUp(s, 5, rng, day)).toBeNull();
    expect(signedCount(s, day)).toBe(prices.length);
    expect(s.checkin.count).toBe(prices.length);
  });
  it('never today, a later date, a signed date, or without the gold', () => {
    const s = freshSave(), rng = makeRng(4), day = dayAt(2026, 12, 10);
    s.currencies.gold = 10000;
    checkIn(s, rng, dayAt(2026, 12, 2));
    expect(makeupProblem(s, 10, day)).not.toBe('');
    expect(makeupProblem(s, 11, day)).not.toBe('');
    expect(makeupProblem(s, 2, day)).toMatch(/签过/);
    s.currencies.gold = cfg().checkinMakeupGold[0] - 1;
    expect(makeupProblem(s, 3, day)).toMatch(/金币不够/);
  });
  it('does not use up today\'s sign-in', () => {
    const s = freshSave(), rng = makeRng(5), day = dayAt(2026, 12, 10);
    s.currencies.gold = 1000;
    makeUp(s, 3, rng, day);
    expect(canCheckIn(s, day)).toBe(true);
  });
});

describe('the month\'s chests', () => {
  it('open once the days are reached (补签 count), once each', () => {
    const s = freshSave(), rng = makeRng(6);
    for (let d = 1; d <= 6; d++) checkIn(s, rng, dayAt(2026, 12, d));
    expect(chestState(s, 7, dayAt(2026, 12, 8))).toBe('locked');
    s.currencies.gold = 1000;
    makeUp(s, 7, rng, dayAt(2026, 12, 8)); // the 7th day missed, made up the next day
    expect(chestState(s, 7, dayAt(2026, 12, 8))).toBe('ready');
    const stones = s.inventory.items.forge_stone ?? 0;
    expect(openChest(s, 7, rng, dayAt(2026, 12, 8))).not.toBeNull();
    expect(s.inventory.items.forge_stone).toBe(stones + (checkinChests()[0].items?.forge_stone ?? 0));
    expect(chestState(s, 7, dayAt(2026, 12, 8))).toBe('open');
    expect(openChest(s, 7, rng, dayAt(2026, 12, 8))).toBeNull();
  });
  it('the full-month chest needs every day of that month', () => {
    const s = freshSave(), rng = makeRng(7);
    for (let d = 1; d <= 27; d++) checkIn(s, rng, dayAt(2027, 2, d));
    expect(chestState(s, 0, dayAt(2027, 2, 27))).toBe('locked');
    checkIn(s, rng, dayAt(2027, 2, 28));
    expect(chestState(s, 0, dayAt(2027, 2, 28))).toBe('ready');
  });
});

describe('a new month', () => {
  it('starts the calendar, chests and 补签 again; the total stays', () => {
    const s = freshSave(), rng = makeRng(8);
    s.currencies.gold = 1000;
    for (let d = 1; d <= 7; d++) checkIn(s, rng, dayAt(2026, 12, d));
    makeUp(s, 8, rng, dayAt(2026, 12, 9));
    openChest(s, 7, rng, dayAt(2026, 12, 9));
    const jan = dayAt(2027, 1, 1);
    expect(monthOf(s, jan)).toEqual({ days: [], chests: [], makeups: 0 });
    expect(chestState(s, 7, jan)).toBe('locked');
    expect(checkIn(s, rng, jan)!.date).toBe(1);
    expect(s.checkin.days).toEqual([1]);
    expect(s.checkin.makeups).toBe(0);
    expect(s.checkin.count).toBe(9);
  });
  it('old saves keep their total and get the calendar fields', () => {
    const old = JSON.parse(JSON.stringify(freshSave()));
    old.checkin = { lastDay: 20000, count: 12 };
    expect(migrate(old).checkin).toEqual({ lastDay: 20000, count: 12, month: -1, days: [], chests: [], makeups: 0 });
    delete old.checkin;
    expect(migrate(old).checkin).toEqual({ lastDay: -1, count: 0, month: -1, days: [], chests: [], makeups: 0 });
  });
});
