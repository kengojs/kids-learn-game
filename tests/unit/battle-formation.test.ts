import { describe, it, expect } from 'vitest';
import { allySlots, enemySlots, rows, FORMATION } from '../../src/ui/formation';

const FIELD = { left: 60, right: 1240, top: 230, bottom: 480 }; // centres stay where labels and feet fit above the panel

describe('battle formation', () => {
  it('rows are centred on the middle row', () => {
    expect(rows(1)).toEqual([1]);
    expect(rows(2)).toEqual([0.5, 1.5]);
    expect(rows(3)).toEqual([0, 1, 2]);
  });

  it('heroes stand on the left, each pet one column in front on the same row, every row lower and further right', () => {
    for (const n of [1, 2, 3]) {
      const s = allySlots(n);
      expect(s).toHaveLength(n);
      s.forEach((p, i) => {
        expect(p.pet.y).toBe(p.hero.y);
        expect(p.pet.x - p.hero.x).toBe(FORMATION.petAhead);
        if (i) { expect(p.hero.y).toBeGreaterThan(s[i - 1].hero.y); expect(p.hero.x).toBeGreaterThan(s[i - 1].hero.x); }
      });
    }
  });

  it('monsters stand right of every pet, in one column up to 3 and two columns after that, each with its own spot', () => {
    const pets = Math.max(...allySlots(3).map(p => p.pet.x));
    for (let n = 1; n <= 8; n++) {
      const s = enemySlots(n);
      expect(s).toHaveLength(n);
      expect(new Set(s.map(p => `${p.x},${p.y}`)).size).toBe(n);
      for (const p of s) {
        expect(p.x).toBeGreaterThan(pets + 100);
        expect(p.x).toBeLessThanOrEqual(FIELD.right + 20);
        expect(p.y).toBeGreaterThanOrEqual(FIELD.top);
        expect(p.y).toBeLessThanOrEqual(FIELD.bottom);
      }
    }
    expect(new Set(enemySlots(3).map(p => p.x - (p.y - FORMATION.rowY)))).toEqual(new Set([FORMATION.enemyX]));
  });

  it('every ally spot fits on the field', () => {
    for (const n of [1, 2, 3]) for (const p of allySlots(n)) for (const q of [p.hero, p.pet]) {
      expect(q.x).toBeGreaterThanOrEqual(FIELD.left);
      expect(q.y).toBeGreaterThanOrEqual(FIELD.top);
      expect(q.y).toBeLessThanOrEqual(FIELD.bottom);
    }
  });
});
