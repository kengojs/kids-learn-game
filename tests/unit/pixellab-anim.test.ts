/* design/ASSETS.md "PixelLab 试用" (2026-11-28): characters with real PixelLab animation frames (src/ui/chars-anim.ts,
   made by tools/art-gen/export_pixellab_anim.py). Every registered character has its still and a frame sheet whose
   grid holds every pose's frames, and the first one, 星芽狐, is a pet in the tables. */
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadTestContent, freshSave } from './helpers';
import { CHARS_ANIM } from '../../src/ui/chars-anim';
import { G } from '../../src/core/data/content';
import { runAction, ActError } from '../../src/core/actions';
import { makeRng } from '../../src/core/rng';
import { dayOf } from '../../src/core/progress/save';

beforeAll(loadTestContent);

/** width and height from a PNG's header */
function pngSize(path: string) {
  const b = readFileSync(path);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

describe('PixelLab animated characters', () => {
  it('each has a 128 x 128 still and a sheet holding all its pose frames', () => {
    for (const [id, a] of Object.entries(CHARS_ANIM)) {
      expect(pngSize(`public/assets/chars/${id}.png`)).toEqual({ w: 128, h: 128 });
      const { w, h } = pngSize(`public/assets/chars/anim/${id}.png`);
      expect(w).toBe(a.cols * a.frame);
      const cells = (w / a.frame) * Math.floor(h / a.frame);
      for (const [pose, [start, n, fps]] of Object.entries(a.poses)) {
        expect(n, `${id} ${pose}`).toBeGreaterThan(0);
        expect(start + n, `${id} ${pose}`).toBeLessThanOrEqual(cells);
        expect(fps).toBeGreaterThan(0);
      }
      expect(a.poses.idle, `${id} needs an idle loop`).toBeDefined();
    }
  });

  it('星芽狐 is a starter-tier earth pet with its five poses', () => {
    const p = G().common.pets.leaf_star_fox;
    expect(p.name).toBe('星芽狐');
    expect(p.element).toBe('earth');
    expect(G().common.skills[p.skill]).toBeDefined();
    expect(Object.keys(CHARS_ANIM.leaf_star_fox.poses).sort()).toEqual(['attack', 'cast', 'hit', 'idle', 'walk']);
  });
});

describe('debug.grant pets (developer panel, to try new pet art)', () => {
  const T0 = Date.UTC(2026, 10, 28, 4);
  const ctx = (dev: boolean) => ({ rng: makeRng(3), now: T0, day: dayOf(T0), dev });

  it('gives each asked pet once on a dev server', () => {
    // arrange
    const s = freshSave();
    // act
    const once = runAction(s, 'debug.grant', { pets: ['leaf_star_fox'] }, ctx(true));
    const twice = runAction(once.save, 'debug.grant', { pets: ['leaf_star_fox'] }, ctx(true));
    // assert
    expect(once.save.pets.filter(p => p.base === 'leaf_star_fox')).toHaveLength(1);
    expect(twice.save.pets.filter(p => p.base === 'leaf_star_fox')).toHaveLength(1);
    expect((twice.result as { pets: string[] }).pets).toEqual([]);
  });

  it('refuses an unknown pet and any grant off a dev server', () => {
    const s = freshSave();
    expect(() => runAction(s, 'debug.grant', { pets: ['no_such_pet'] }, ctx(true))).toThrow(ActError);
    expect(() => runAction(s, 'debug.grant', { pets: ['leaf_star_fox'] }, ctx(false))).toThrow(ActError);
  });
});
