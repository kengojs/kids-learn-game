/* Battle formation: the two sides stand in slanted rows (each row one step lower and one step to the right),
   heroes on the left with their pets one column in front of them, monsters on the right in one or two columns.
   Pure numbers so it can be unit-tested; the Battle scene draws at these spots.
   Party dungeon (party-dungeon-spec §4): up to 5 ally rows and 10 enemies; rows > 3 use compact spacing. */

export interface Slot { x: number; y: number }

/** tuning: game coordinates of the 1280-wide field (turn strip ~y 116, command panel at y 522) */
export const FORMATION = {
  /** centre y of the middle row and the step down per row when ≤3 rows (non-compact) */
  rowY: 255, stepY: 105,
  /** each row lower is this much further right: the slant */
  stepX: 105,
  /** hero column x at the top row; the pets stand this far in front (to the right) */
  heroX: 140, petAhead: 185,
  /** monsters: one column up to `oneColumnMax`, else front column full then back */
  enemyX: 820, enemyFrontX: 720, enemyBackX: 930, oneColumnMax: 5,
  /** compact (rows > 3): keep bubble tops below the turn strip and feet above the panel */
  rowYMin: 175, rowYMax: 470,
  /** unit sizes when compact (Battle scene); non-compact keeps the older larger sizes */
  compactHero: 76, compactPet: 60, compactEnemy: 72, compactBoss: 110,
  /** name / bar widths shrink with the body in compact mode */
  compactNameSize: 13, compactBarW: 96, compactPetBarW: 80,
};

/** true when a column of `n` needs the tight vertical layout */
export const isCompact = (n: number) => n > 3;

/** relative row indices for `n` units in one column, centred on the middle row (n up to 5) */
export function rows(n: number): number[] {
  const k = Math.max(1, Math.min(5, n));
  return Array.from({ length: k }, (_, i) => i - (k - 1) / 2 + 1);
}

/** stepY / stepX / y-origin for a column of `n` (compact when n > 3) */
export function columnSpacing(n: number): { rowY: number; stepY: number; stepX: number } {
  const F = FORMATION;
  if (!isCompact(n)) return { rowY: F.rowY, stepY: F.stepY, stepX: F.stepX };
  const rel = rows(n);
  const span = rel[rel.length - 1] - rel[0];
  const stepY = span > 0 ? (F.rowYMax - F.rowYMin) / span : F.stepY;
  const stepX = F.stepX * (stepY / F.stepY);
  // place relative row `rel[0]` at rowYMin: rowY + rel[0]*stepY = rowYMin
  const rowY = F.rowYMin - rel[0] * stepY;
  return { rowY, stepY, stepX };
}

function at(baseX: number, r: number, sp: { rowY: number; stepY: number; stepX: number }): Slot {
  return { x: Math.round(baseX + r * sp.stepX), y: Math.round(sp.rowY + r * sp.stepY) };
}

/** hero and pet spots for `n` parties (1–5), top row first */
export function allySlots(n: number): { hero: Slot; pet: Slot }[] {
  const F = FORMATION;
  const sp = columnSpacing(n);
  return rows(n).map(r => ({ hero: at(F.heroX, r, sp), pet: at(F.heroX + F.petAhead, r, sp) }));
}

/** monster spots, in list order: ≤5 one column; 6–10 front column of 5 then the rest behind */
export function enemySlots(n: number): Slot[] {
  const F = FORMATION;
  if (n <= 0) return [];
  if (n <= F.oneColumnMax) {
    const sp = columnSpacing(n);
    return rows(n).map(r => at(F.enemyX, r, sp));
  }
  const front = F.oneColumnMax, back = n - front;
  // both columns share the taller column's spacing so front (5) stays compact
  const sp = columnSpacing(Math.max(front, back));
  const out = [
    ...rows(front).map(r => at(F.enemyFrontX, r, sp)),
    ...rows(back).map(r => at(F.enemyBackX, r, sp)),
  ];
  // more than 10 (summoned helpers): squeeze extras further back
  while (out.length < n) out.push(at(F.enemyBackX + 110, out.length % 5, sp));
  return out;
}
