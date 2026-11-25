/* Equipment frame layout (GDD §7.6), without Phaser so it can be unit-tested: which frame kit a quality uses, how big
   the kit's art pixels are drawn in a box, and where the gem studs sit. src/ui/gearframe.ts draws with it. */

/** a frame kit: plain (white / green / blue / purple, tinted to the quality colour), set, orange or red */
export type GearTier = 'plain' | 'set' | 'orange' | 'red';

/** the frame kit a quality uses
 *  @example gearTier('red') // 'red'; gearTier('blue') // 'plain' */
export const gearTier = (quality: string): GearTier =>
  quality === 'set' ? 'set' : quality === 'orange' ? 'orange' : quality === 'red' ? 'red' : 'plain';

/** game px per art px for a w × h frame whose corner is `corner` art px: `want` rounded to whole canvas pixels (`res`
    per game px) so the pixels stay square, then made smaller until two corners take at most 80% of the short side */
export function frameScale(corner: number, w: number, h: number, want: number, res: number): number {
  let s = Math.max(1, Math.round(want * res)) / res;
  while (s > 1 / res && 2 * corner * s > Math.min(w, h) * 0.8) s -= 1 / res;
  return s;
}

/** the gem studs' places (relative to the frame's centre) on a w × h frame whose border is `band` game px thick: the
    middle of the left, right and bottom edges; wide frames (≥ 300 px) get two more along the bottom and the top */
export function studSpots(w: number, h: number, band: number): { x: number; y: number }[] {
  const ex = w / 2 - band / 2, ey = h / 2 - band / 2;
  const spots = [{ x: -ex, y: 0 }, { x: ex, y: 0 }, { x: 0, y: ey }];
  if (w >= 300) spots.push({ x: -w / 4, y: ey }, { x: w / 4, y: ey }, { x: -w / 4, y: -ey }, { x: w / 4, y: -ey });
  return spots;
}
