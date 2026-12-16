/* design/ASSETS.md "PixelLab 试用" (2026-11-28): characters with real PixelLab animation frames (src/ui/chars-anim.ts,
   made by tools/art-gen/export_pixellab_anim.py). Every registered character has its still and a frame sheet whose
   grid holds every pose's frames, and the first one, 星芽狐, is a pet in the tables. */
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadTestContent, freshSave } from './helpers';
import { valleyLooks } from '../../src/ui/chars-hd';
import { CHARS_ANIM } from '../../src/ui/chars-anim';
import { PIXELLAB_FX } from '../../src/ui/fx-pixellab';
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
      const file = id.replace(':', '_'); // 'hero:avatar_02' -> hero_avatar_02.png (ui/pixel.ts artFile)
      // a 地宫 monster's still is in assets/dmon (dmon-hd.ts), the others' in assets/chars
      expect(pngSize(`public/assets/${id.startsWith('dm_') ? 'dmon' : 'chars'}/${file}.png`)).toEqual({ w: 128, h: 128 });
      const { w, h } = pngSize(`public/assets/chars/anim/${file}.png`);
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

  it('every monster of the first five chapters has its battle poses, each boss also a cast (design/ASSETS.md)', () => {
    // arrange: chapters 1-5 by region order (小红帽, 三只小猪, 杰克与魔豆, 三只山羊过桥, 不来梅的城市乐队)
    const chapters = G().regions.slice(0, 5);
    expect(chapters.map(r => r.id)).toEqual(['xinxin_meadow', 'three_pigs', 'jack_beanstalk', 'billy_goats', 'bremen_band']);
    for (const r of chapters)
      for (const m of Object.values(r.monsters)) {
        // act
        const poses = Object.keys(CHARS_ANIM[m.id]?.poses ?? {});
        // assert: a boss's sweep (fx crack) plays the cast pose (scenes/Battle.ts)
        const want = ['idle', 'attack', 'hit', 'die', ...(m.boss ? ['cast'] : [])];
        expect(poses, `${r.id} ${m.id}`).toEqual(expect.arrayContaining(want));
        expect(CHARS_ANIM[m.id].poses.attack?.[3], `${m.id} attack impact frame`).toBeDefined();
      }
  });

  it('every monster of the later chapters has idle, attack, hit and die frames (H3 keyframes, design/ASSETS.md)', () => {
    // arrange: the chapters after the first five, whose frames came from comfyui_gen.py export (no cast frames)
    const later = G().regions.slice(5);
    expect(later.length).toBeGreaterThan(0);
    for (const r of later)
      for (const m of Object.values(r.monsters)) {
        // act
        const a = CHARS_ANIM[valleyLooks[m.id] ?? m.id];
        // assert
        expect(Object.keys(a?.poses ?? {}), `${r.id} ${m.id}`).toEqual(expect.arrayContaining(['idle', 'attack', 'hit', 'die']));
        expect(a.poses.attack?.[3], `${m.id} attack impact frame`).toBeDefined();
      }
  });

  it('an impact frame (the battle waits for it, ui/actor.ts act) lies inside its pose', () => {
    for (const [id, a] of Object.entries(CHARS_ANIM))
      for (const [pose, [, n, , impact]] of Object.entries(a.poses))
        if (impact !== undefined) { expect(impact, `${id} ${pose}`).toBeGreaterThanOrEqual(0); expect(impact, `${id} ${pose}`).toBeLessThan(n); }
  });
});

describe('PixelLab skill effects (src/ui/fx-pixellab.ts, tools/art-gen/export_pixellab_vfx.py)', () => {
  it('each sheet holds its frames row by row and has an anchor inside the frame', () => {
    expect(Object.keys(PIXELLAB_FX)).toEqual(expect.arrayContaining(['fireball', 'hit']));
    for (const [name, f] of Object.entries(PIXELLAB_FX)) {
      const { w, h } = pngSize(`public/assets/fx/${name}.png`);
      expect(w % f.fw, name).toBe(0);
      expect((w / f.fw) * Math.floor(h / f.fh), name).toBeGreaterThanOrEqual(f.frames);
      expect(f.fps).toBeGreaterThan(0);
      for (const v of [f.px, f.py]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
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

  it('raises the hero exactly the asked number of levels, and gold / points by the asked amount', () => {
    // arrange
    const s = freshSave();
    const from = s.adventure.level;
    // act
    const r = runAction(s, 'debug.grant', { levels: 3, gold: 100000, points: 100000 }, ctx(true));
    // assert
    expect(r.save.adventure.level).toBe(from + 3);
    expect(r.save.currencies.gold).toBeGreaterThanOrEqual(s.currencies.gold + 100000);
    expect(r.save.currencies.points).toBe(s.currencies.points + 100000);
  });

  it('refuses an unknown pet and any grant off a dev server', () => {
    const s = freshSave();
    expect(() => runAction(s, 'debug.grant', { pets: ['no_such_pet'] }, ctx(true))).toThrow(ActError);
    expect(() => runAction(s, 'debug.grant', { pets: ['leaf_star_fox'] }, ctx(false))).toThrow(ActError);
  });
});
