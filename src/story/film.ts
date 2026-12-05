/* 过场动画 rules (GDD §10.7.1), without Phaser: which film plays at a moment of the story, and where its shots sit
   on the timeline. The Film scene (scenes/Film.ts) plays what these say. */
import type { FilmDef, FilmCam } from '../core/data/types';

/** the film to play when a region's tale is finished, or null. It plays only the first time (the region was not
    cleared when the chapter began and is cleared now) and only when the film is switched on. */
export function clearFilm(films: readonly FilmDef[], regionId: string, wasCleared: boolean, nowCleared: boolean): FilmDef | null {
  if (wasCleared || !nowCleared) return null;
  return films.find(f => f.enabled && f.trigger.on === 'clear' && f.trigger.region === regionId && f.shots.length > 0) ?? null;
}

/** the whole film's length in ms */
export const filmMs = (f: FilmDef) => f.shots.reduce((s, x) => s + x.ms, 0);

/** when each shot starts, in ms from the film's start */
export function shotStarts(f: FilmDef): number[] {
  let t = 0;
  return f.shots.map(s => { const at = t; t += s.ms; return at; });
}

/** the camera between `from` (k = 0) and `to` (k = 1) */
export function camAt(from: FilmCam, to: FilmCam, k: number): FilmCam {
  const t = Math.min(1, Math.max(0, k));
  return { zoom: from.zoom + (to.zoom - from.zoom) * t, x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
}
