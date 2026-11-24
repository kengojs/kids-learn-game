/* Daily sign-in: a 7-box week. Each day the player signs in once and gets the next box; a missed day does not
   reset anything (it just waits), and after box 7 the week starts again. The 7th box is the big one. */
import type { Reward } from '../data/types';
import { G } from '../data/content';
import type { SaveData } from './save';
import { today } from './save';
import { grant, type Gains } from './adventure';
import type { Rng } from '../rng';

/** the week's boxes, from common.xlsx › checkin */
export const checkinWeek = (): Reward[] => G().common.checkinWeek;

/** a day counts as new only if it is after the last sign-in (moving the clock back gives nothing) */
export const canCheckIn = (save: SaveData, day = today()) => day > save.checkin.lastDay;

/** which box (0–6) the next sign-in gives */
export const nextBox = (save: SaveData) => save.checkin.count % checkinWeek().length;

/** how many boxes of the week to show as taken: after box 7 is taken, the full week stays ticked until tomorrow */
export function boxesTaken(save: SaveData, day = today()) {
  const n = nextBox(save);
  return n === 0 && save.checkin.count > 0 && !canCheckIn(save, day) ? checkinWeek().length : n;
}

export function checkIn(save: SaveData, rng: Rng, day = today()): { box: number; gains: Gains } | null {
  if (!canCheckIn(save, day)) return null;
  const box = nextBox(save);
  const gains = grant(save, checkinWeek()[box], rng);
  save.checkin.lastDay = day;
  save.checkin.count++;
  return { box, gains };
}
