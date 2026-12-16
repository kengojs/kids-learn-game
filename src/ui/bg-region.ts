/* Which region a painted background belongs to (Phaser-free, so the rule is unit-tested): hdart.ts loads a region's
   backgrounds when a screen of that region opens and frees the others; the shared ones stay loaded from start-up. */
import { BGS_HD } from './art-hd';

/** the regions that have painted backgrounds (each has a `<region>_village` picture; a stage, explore, story or clear
   picture whose own name ends in _village, such as stage_rainbow_valley_village, is not a region) */
export const BG_REGIONS = Object.keys(BGS_HD)
  .filter(n => n.endsWith('_village') && !/^(stage|ex|story|clear)_/.test(n))
  .map(n => n.slice(0, -'_village'.length));

/** The region a painted background belongs to, read from its name (`<region>_battle`, `story_<region>_<knot>`,
   `ex_<region>_<id>`, `stage_<region>_<name>`, `clear_<region>` …); '' for the shared ones (world map, hero portrait).
   The longest matching region id wins. */
export function bgRegion(name: string, regions: readonly string[] = BG_REGIONS): string {
  const s = '_' + name + '_';
  let best = '';
  for (const r of regions) if (r.length > best.length && s.includes('_' + r + '_')) best = r;
  return best;
}
