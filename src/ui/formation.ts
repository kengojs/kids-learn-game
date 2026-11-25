/* Battle formation: the two sides stand in slanted rows (each row one step lower and one step to the right),
   heroes on the left with their pets one column in front of them, monsters on the right in one or two columns.
   Pure numbers so it can be unit-tested; the Battle scene draws at these spots. */

export interface Slot { x: number; y: number }

/** tuning: game coordinates of the 1280-wide field (the command panel starts at y 522) */
export const FORMATION = {
  /** centre y of row 0 and the step down per row (3 rows fit between the turn strip and the panel) */
  rowY: 255, stepY: 105,
  /** each row lower is this much further right: the slant */
  stepX: 105,
  /** hero column x at row 0; the pets stand this far in front (to the right) */
  heroX: 140, petAhead: 185,
  /** monsters: one column up to `oneColumnMax`, else a front and a back column */
  enemyX: 820, enemyFrontX: 720, enemyBackX: 930, oneColumnMax: 3,
};

/** row positions (0 = top) for `n` units in one column of up to 3: centred on the middle row */
export function rows(n: number): number[] {
  const k = Math.max(1, Math.min(3, n));
  return Array.from({ length: k }, (_, i) => i - (k - 1) / 2 + 1);
}

function at(baseX: number, r: number): Slot {
  const F = FORMATION;
  return { x: Math.round(baseX + r * F.stepX), y: Math.round(F.rowY + r * F.stepY) };
}

/** hero and pet spots for `n` parties (solo = 1), top row first */
export function allySlots(n: number): { hero: Slot; pet: Slot }[] {
  const F = FORMATION;
  return rows(n).map(r => ({ hero: at(F.heroX, r), pet: at(F.heroX + F.petAhead, r) }));
}

/** monster spots, in list order: the first ones take the front column */
export function enemySlots(n: number): Slot[] {
  const F = FORMATION;
  if (n <= 0) return [];
  if (n <= F.oneColumnMax) return rows(n).map(r => at(F.enemyX, r));
  const front = Math.ceil(n / 2), back = n - front;
  const out = [...rows(front).map(r => at(F.enemyFrontX, r)), ...rows(back).map(r => at(F.enemyBackX, r))];
  // more than 6 (summoned helpers on a full field): squeeze the rest in behind, so every monster still has a spot
  while (out.length < n) out.push(at(F.enemyBackX + 110, out.length % 3));
  return out;
}
