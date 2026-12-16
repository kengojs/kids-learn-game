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
  /** compact ally rows (> 3 parties): the top row's name stays below the turn strip, feet above the panel */
  rowYMin: 200, rowYMax: 470,
  /** unit sizes when compact (Battle scene); non-compact keeps the older larger sizes */
  compactHero: 76, compactPet: 60, compactEnemy: 72, compactBoss: 110,
  /** a pet with a high-detail picture is drawn at its true height next to its hero (hero size × its rel, 2026-12-15,
   *  user: evolved pets should visibly grow); kept between a floor (a tiny bee stays easy to see and tap) and a cap
   *  (a giant does not cover the row): alone / in a party */
  petMinRel: 0.5, petMaxRel: 1.4, petMaxRelParty: 1.1,
  /** name / bar widths shrink with the body in compact mode */
  compactNameSize: 13, compactBarW: 96, compactPetBarW: 80,
  /** tight monsters (more than 3 on the field): every bubble, bar and name stays clear of the neighbours and below the
      turn strip and its status line (y ≈ 150). 4–5: one slanted column (top..bottom, `stepX` further right per row,
      centred on `soloX`). 6–10: 「5 个一行，最多两行」 — a front line of 5 at `frontY` from `frontX`, `lineStepX` apart,
      and the rest on a back line at `backY`, shifted half a spot; each spot along a line is `lineSlope` lower. */
  tight: {
    top: 236, bottom: 464, stepX: 100, soloX: 820,
    frontX: 650, frontY: 408, backY: 244, lineStepX: 120, lineSlope: 6,
    enemy: 72, boss: 88,
    /** relative to the body's top edge T = -size/2: HP bar centre / height, intent bubble centre / height / width budget */
    barDy: -10, barH: 17, barW: 96, bubbleDy: -36, bubbleH: 26, bubbleW: 90,
    /** the name line sits under the feet: centre below the body, font size, width budget (longer names are shrunk) */
    nameDy: 12, nameSize: 12, nameH: 16, nameW: 110,
  },
  /** the turn strip and its status line end here: nothing of a unit may reach above it */
  stripBottom: 150,
};

/** a monster's spot and body size */
export interface EnemySpot extends Slot { size: number }

/** true when the monsters use the tight layout */
export const isTight = (n: number) => n > 3;

/** monster spots in list order. ≤3: the roomy one-column layout. 4–5: one tight slanted column. 6–10: a front line of
    5 and the rest on a back line behind it, centred and shifted half a spot. `bossIndex` (6–10 only) moves that monster
    to the middle of the front line, where it has the most room. */
export function enemyLayout(n: number, bossIndex = -1): EnemySpot[] {
  if (n <= 0) return [];
  const T = FORMATION.tight;
  if (!isTight(n)) return enemySlots(n).map(s => ({ ...s, size: 0 }));
  const front = Math.min(n, FORMATION.oneColumnMax), back = Math.min(n - front, FORMATION.oneColumnMax);
  let slots: Slot[];
  if (n <= FORMATION.oneColumnMax) {
    const stepY = (T.bottom - T.top) / Math.max(1, front - 1), x0 = T.soloX - ((front - 1) / 2) * T.stepX;
    slots = Array.from({ length: front }, (_, i) => ({ x: Math.round(x0 + i * T.stepX), y: Math.round(T.top + i * stepY) }));
  } else {
    const line = (x0: number, y0: number, i: number): Slot => ({ x: Math.round(x0 + i * T.lineStepX), y: Math.round(y0 + i * T.lineSlope) });
    const off = (front - back) / 2 + 0.5; // the back line sits centred on the front one, between its spots
    slots = [
      ...Array.from({ length: front }, (_, i) => line(T.frontX, T.frontY, i)),
      ...Array.from({ length: back }, (_, i) => line(T.frontX, T.backY, Math.min(i + off, FORMATION.oneColumnMax - 0.5))),
    ];
    // more than 10 (summoned helpers): squeeze extras between the two lines
    while (slots.length < n) slots.push(line(T.frontX + T.lineStepX / 2, (T.frontY + T.backY) / 2, slots.length % 4));
  }
  const out: EnemySpot[] = slots.map(s => ({ ...s, size: T.enemy }));
  if (bossIndex >= 0 && bossIndex < n) {
    const mid = Math.floor(front / 2);
    [out[bossIndex], out[mid]] = [out[mid], out[bossIndex]];
    out[bossIndex] = { ...out[bossIndex], size: T.boss };
  }
  return out;
}

/** the rectangles a tight monster covers (body, HP bar, intent bubble, name under the feet), for layout checks */
export function tightBoxes(s: EnemySpot): { x0: number; x1: number; y0: number; y1: number }[] {
  const T = FORMATION.tight, top = s.y - s.size / 2;
  const box = (cx: number, cy: number, w: number, h: number) => ({ x0: cx - w / 2, x1: cx + w / 2, y0: cy - h / 2, y1: cy + h / 2 });
  return [
    box(s.x, s.y, s.size, s.size),
    box(s.x, top + T.barDy, T.barW, T.barH),
    box(s.x, top + T.bubbleDy, T.bubbleW, T.bubbleH),
    box(s.x, s.y + s.size / 2 + T.nameDy, T.nameW, T.nameH),
  ];
}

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
