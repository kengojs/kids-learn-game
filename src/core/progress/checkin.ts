/* Daily sign-in as a calendar month (GDD §9, user 2026-12-11 "方案 2"). Each date of the month has its own box
   (common.xlsx › checkin, rows 1–31; a short month stops at its last date). Today's box is taken by signing in today;
   an earlier date of this month that was missed can be taken with a 补签, for gold (config checkinMakeupGold, one price
   per 补签, its length the month's limit). Days signed this month — 补签 included — open the month's chests
   (checkin_chests: 7 / 14 / 21 days and every day of the month). On the 1st everything starts again; the total of
   sign-ins (count) is kept for ever. No Phaser dependency; the day is injected so tests and the server pick it. */
import type { Reward } from '../data/types';
import { G, cfg } from '../data/content';
import type { SaveData } from './save';
import { today } from './save';
import { grant, type Gains } from './adventure';
import type { Rng } from '../rng';

/** each date's box, from common.xlsx › checkin (index 0 = the 1st) */
export const checkinDays = (): Reward[] => G().common.checkinDays;
/** the month's chests, from common.xlsx › checkin_chests (need 0 = every day of the month) */
export const checkinChests = () => G().common.checkinChests;

/* ---- the calendar of a day (days count from 1970-01-01 in local time: save.ts dayOf) ---- */
/** the month a day falls in: year, month (1–12), date (1–31), how many days the month has, and its key */
export function calendarOf(day = today()) {
  const d = new Date(day * 86400000), year = d.getUTCFullYear(), m = d.getUTCMonth();
  return { year, month: m + 1, date: d.getUTCDate(), length: new Date(Date.UTC(year, m + 1, 0)).getUTCDate(), key: year * 12 + m };
}
/** this month's part of the save: the stored one, or an empty month once the 1st has come */
export function monthOf(save: SaveData, day = today()) {
  const c = save.checkin, key = calendarOf(day).key;
  return c.month === key ? { days: c.days, chests: c.chests, makeups: c.makeups } : { days: [] as number[], chests: [] as number[], makeups: 0 };
}
/** start this month in the save if it is a new one (only actions change the save) */
function roll(save: SaveData, day: number) {
  const c = save.checkin, key = calendarOf(day).key;
  if (c.month !== key) Object.assign(c, { month: key, days: [], chests: [], makeups: 0 });
}
/** the days of this month already signed (补签 included) */
export const signedCount = (save: SaveData, day = today()) => monthOf(save, day).days.length;

/* ---- signing in today ---- */
/** today's box is still there: a day after the last sign-in (moving the clock back gives nothing) */
export const canCheckIn = (save: SaveData, day = today()) => day > save.checkin.lastDay && !monthOf(save, day).days.includes(calendarOf(day).date);

/** sign in today: today's date's box. Returns the date taken and what it gave, or null when today is already signed
 *  @example checkIn(save, rng, day)?.gains */
export function checkIn(save: SaveData, rng: Rng, day = today()): { date: number; gains: Gains } | null {
  if (!canCheckIn(save, day)) return null;
  roll(save, day);
  const date = calendarOf(day).date;
  const gains = grant(save, checkinDays()[date - 1] ?? {}, rng);
  save.checkin.days.push(date);
  save.checkin.lastDay = day;
  save.checkin.count++;
  return { date, gains };
}

/* ---- 补签 ---- */
/** the gold the next 补签 this month costs, or null when this month's 补签 are used up */
export function makeupCost(save: SaveData, day = today()): number | null {
  return cfg().checkinMakeupGold[monthOf(save, day).makeups] ?? null;
}
/** why a 补签 of `date` is not possible right now ('' = it is) */
export function makeupProblem(save: SaveData, date: number, day = today()): string {
  const cal = calendarOf(day), m = monthOf(save, day);
  if (!Number.isInteger(date) || date < 1 || date >= cal.date) return '只能补签这个月今天以前的日子';
  if (m.days.includes(date)) return '这一天已经签过了';
  const cost = makeupCost(save, day);
  if (cost === null) return `这个月的 ${cfg().checkinMakeupGold.length} 次补签都用完了`;
  if (save.currencies.gold < cost) return `金币不够（补签要 🪙${cost}）`;
  return '';
}
/** take a missed earlier date of this month for gold; null when makeupProblem says no
 *  @example makeUp(save, 3, rng, day)?.gold */
export function makeUp(save: SaveData, date: number, rng: Rng, day = today()): { date: number; gold: number; gains: Gains } | null {
  if (makeupProblem(save, date, day)) return null;
  roll(save, day);
  const gold = makeupCost(save, day)!;
  save.currencies.gold -= gold;
  const gains = grant(save, checkinDays()[date - 1] ?? {}, rng);
  save.checkin.days.push(date);
  save.checkin.makeups++;
  save.checkin.count++;
  return { date, gold, gains };
}

/* ---- the month's chests ---- */
/** the days a chest needs this month (the full-month chest: every day of this month) */
export const chestNeed = (need: number, day = today()) => need || calendarOf(day).length;
/** a chest's state this month: 'open' (taken), 'ready' (enough days, not taken) or 'locked' */
export function chestState(save: SaveData, need: number, day = today()): 'open' | 'ready' | 'locked' {
  const m = monthOf(save, day);
  return m.chests.includes(need) ? 'open' : m.days.length >= chestNeed(need, day) ? 'ready' : 'locked';
}
/** open a ready chest (by its `need`); null when it is not ready */
export function openChest(save: SaveData, need: number, rng: Rng, day = today()): { need: number; gains: Gains } | null {
  const c = checkinChests().find(x => x.need === need);
  if (!c || chestState(save, need, day) !== 'ready') return null;
  roll(save, day);
  const { need: _n, ...reward } = c;
  const gains = grant(save, reward, rng);
  save.checkin.chests.push(need);
  return { need, gains };
}
