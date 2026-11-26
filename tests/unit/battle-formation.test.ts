import { describe, it, expect } from 'vitest';
import { allySlots, enemySlots, enemyLayout, tightBoxes, rows, FORMATION, isCompact, columnSpacing } from '../../src/ui/formation';

/** centres stay between the turn strip (~116) and the command panel (522) */
const FIELD = { left: 40, right: 1240, top: 150, bottom: 500 };

function noOverlap(slots: { x: number; y: number }[], minDist: number) {
  for (let i = 0; i < slots.length; i++) for (let j = i + 1; j < slots.length; j++) {
    const dx = slots[i].x - slots[j].x, dy = slots[i].y - slots[j].y;
    expect(Math.hypot(dx, dy)).toBeGreaterThanOrEqual(minDist);
  }
}

describe('battle formation', () => {
  it('rows are centred on the middle row (up to 5)', () => {
    expect(rows(1)).toEqual([1]);
    expect(rows(2)).toEqual([0.5, 1.5]);
    expect(rows(3)).toEqual([0, 1, 2]);
    expect(rows(5)).toEqual([-1, 0, 1, 2, 3]);
  });

  it('heroes stand on the left, each pet one column in front on the same row, every row lower and further right', () => {
    for (const n of [1, 2, 3, 4, 5]) {
      const s = allySlots(n);
      expect(s).toHaveLength(n);
      s.forEach((p, i) => {
        expect(p.pet.y).toBe(p.hero.y);
        expect(p.pet.x - p.hero.x).toBe(FORMATION.petAhead);
        if (i) { expect(p.hero.y).toBeGreaterThan(s[i - 1].hero.y); expect(p.hero.x).toBeGreaterThan(s[i - 1].hero.x); }
      });
    }
  });

  it('monsters: ≤5 one column; 6–10 front column of 5 then the rest; each has its own spot on the field', () => {
    const pets = Math.max(...allySlots(5).map(p => p.pet.x));
    for (let n = 1; n <= 10; n++) {
      const s = enemySlots(n);
      expect(s).toHaveLength(n);
      expect(new Set(s.map(p => `${p.x},${p.y}`)).size).toBe(n);
      for (const p of s) {
        expect(p.x).toBeGreaterThan(pets + 80);
        expect(p.x).toBeLessThanOrEqual(FIELD.right + 20);
        expect(p.y).toBeGreaterThanOrEqual(FIELD.top);
        expect(p.y).toBeLessThanOrEqual(FIELD.bottom);
      }
    }
    // 5 → one column at enemyX; 10 → front 5 at enemyFrontX then back 5 at enemyBackX
    const sp5 = columnSpacing(5);
    expect(enemySlots(5).map(p => p.x)).toEqual(rows(5).map(r => Math.round(FORMATION.enemyX + r * sp5.stepX)));
    const sp10 = columnSpacing(5);
    const ten = enemySlots(10);
    expect(ten.slice(0, 5).map(p => p.x)).toEqual(rows(5).map(r => Math.round(FORMATION.enemyFrontX + r * sp10.stepX)));
    expect(ten.slice(5).map(p => p.x)).toEqual(rows(5).map(r => Math.round(FORMATION.enemyBackX + r * sp10.stepX)));
  });

  it('5 ally rows and 10 enemies each get a unique in-field spot and do not overlap (half a unit width apart)', () => {
    const allies = allySlots(5);
    expect(allies).toHaveLength(5);
    const allyPts = allies.flatMap(p => [p.hero, p.pet]);
    for (const q of allyPts) {
      expect(q.x).toBeGreaterThanOrEqual(FIELD.left);
      expect(q.y).toBeGreaterThanOrEqual(FIELD.top);
      expect(q.y).toBeLessThanOrEqual(FIELD.bottom);
    }
    noOverlap(allyPts, FORMATION.compactHero / 2);

    const enemies = enemySlots(10);
    expect(enemies).toHaveLength(10);
    for (const p of enemies) {
      expect(p.y).toBeGreaterThanOrEqual(FIELD.top);
      expect(p.y).toBeLessThanOrEqual(FIELD.bottom);
    }
    noOverlap(enemies, FORMATION.compactEnemy / 2);
  });

  it('rows > 3 use compact spacing inside rowYMin..rowYMax', () => {
    expect(isCompact(3)).toBe(false);
    expect(isCompact(4)).toBe(true);
    const sp = columnSpacing(5);
    const ys = rows(5).map(r => sp.rowY + r * sp.stepY);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(FORMATION.rowYMin - 1);
    expect(Math.max(...ys)).toBeLessThanOrEqual(FORMATION.rowYMax + 1);
  });

  it('4–10 monsters (tight): no body, bar, bubble or name touches another monster\'s, and all stay below the turn strip, above the panel and on screen', () => {
    const overlap = (a: { x0: number; x1: number; y0: number; y1: number }, b: typeof a) =>
      a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
    for (let n = 4; n <= 10; n++) for (const boss of [-1, 0, n - 1]) {
      const spots = enemyLayout(n, n > FORMATION.oneColumnMax ? boss : -1);
      expect(spots).toHaveLength(n);
      const boxes = spots.map(tightBoxes);
      for (const bs of boxes) for (const r of bs) {
        expect(r.y0).toBeGreaterThanOrEqual(FORMATION.stripBottom);
        expect(r.y1).toBeLessThanOrEqual(522);
        expect(r.x1).toBeLessThanOrEqual(1280);
      }
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++)
        for (const a of boxes[i]) for (const b of boxes[j]) expect(overlap(a, b), `n=${n} boss=${boss} ${i}/${j}`).toBe(false);
    }
  });

  it('a boss among 6–10 monsters stands in the middle of the front column and is drawn bigger', () => {
    const plain = enemyLayout(9), withBoss = enemyLayout(9, 0);
    expect(withBoss[0].x).toBe(plain[2].x);
    expect(withBoss[0].y).toBe(plain[2].y);
    expect(withBoss[0].size).toBe(FORMATION.tight.boss);
    expect(withBoss[2]).toEqual(plain[0]);
    expect(enemyLayout(3).every(s => s.size === 0)).toBe(true); // ≤3 keeps the roomy layout
  });

  it('every ally spot fits on the field for 1–3 (legacy non-compact)', () => {
    for (const n of [1, 2, 3]) for (const p of allySlots(n)) for (const q of [p.hero, p.pet]) {
      expect(q.x).toBeGreaterThanOrEqual(FIELD.left);
      expect(q.y).toBeGreaterThanOrEqual(200);
      expect(q.y).toBeLessThanOrEqual(480);
    }
  });
});
