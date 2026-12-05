/* 过场动画 (GDD §10.7.1): when a film plays, and its timeline. */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadTestContent } from './helpers';
import { G } from '../../src/core/data/content';
import { clearFilm, filmMs, shotStarts, camAt } from '../../src/story/film';
import type { FilmDef } from '../../src/core/data/types';

beforeAll(loadTestContent);

/** a test film: two shots, 1500 + 2000 ms */
const make = (over: Partial<FilmDef> = {}): FilmDef => ({
  id: 'f_test', enabled: true, trigger: { region: 'r1', on: 'clear' }, skippable: true, crossfadeMs: 300, sparkles: false,
  shots: [{ id: 'a', ms: 1500, from: { zoom: 1, x: 0, y: 0 }, to: { zoom: 1.2, x: 40, y: -20 } },
    { id: 'b', ms: 2000, from: { zoom: 1, x: 0, y: 0 }, to: { zoom: 1, x: 0, y: 0 } }],
  ...over,
});

describe('which film plays when a tale is finished', () => {
  it('plays the first time the region is cleared', () => {
    expect(clearFilm([make()], 'r1', false, true)?.id).toBe('f_test');
  });
  it('does not play again once the region was already cleared', () => {
    expect(clearFilm([make()], 'r1', true, true)).toBeNull();
  });
  it('does not play when the chapter did not clear the region', () => {
    expect(clearFilm([make()], 'r1', false, false)).toBeNull();
  });
  it('does not play when switched off, for another region, or with no shots', () => {
    expect(clearFilm([make({ enabled: false })], 'r1', false, true)).toBeNull();
    expect(clearFilm([make()], 'r2', false, true)).toBeNull();
    expect(clearFilm([make({ shots: [] })], 'r1', false, true)).toBeNull();
  });
});

describe('film timeline', () => {
  it('adds up the shots and starts each after the last', () => {
    expect(filmMs(make())).toBe(3500);
    expect(shotStarts(make())).toEqual([0, 1500]);
  });
  it('moves the camera from `from` to `to`, clamped', () => {
    const s = make().shots[0];
    expect(camAt(s.from, s.to, 0)).toEqual(s.from);
    expect(camAt(s.from, s.to, 0.5)).toEqual({ zoom: 1.1, x: 20, y: -10 });
    expect(camAt(s.from, s.to, 2)).toEqual(s.to);
  });
});

describe('the Little Red Riding Hood film (content)', () => {
  it('is on, plays on the first clear of xinxin_meadow, runs 3–5 seconds and can be skipped', () => {
    const f = clearFilm(G().common.films, 'xinxin_meadow', false, true);
    expect(f?.id).toBe('film_xinxin_meadow_clear');
    expect(filmMs(f!)).toBeGreaterThanOrEqual(3000);
    expect(filmMs(f!)).toBeLessThanOrEqual(5000);
    expect(f!.skippable).toBe(true);
  });
  it('every shot has a picture or a fallback background, and no prompts reach the game', () => {
    const f = G().common.films.find(x => x.id === 'film_xinxin_meadow_clear')!;
    for (const s of f.shots) expect(s.src || s.fallback).toBeTruthy();
    expect((f as unknown as Record<string, unknown>).images).toBeUndefined();
  });
});
