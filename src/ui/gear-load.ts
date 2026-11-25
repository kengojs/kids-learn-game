/* Loading the equipment frame pieces (GDD §7.6). Kept apart from gearframe.ts so hdart.ts can queue them without
   importing the scene helpers gearframe.ts draws with (that import loop broke the start-up). */
import type Phaser from 'phaser';
import { GEAR_ART } from './gear-art';

/** the pieces every frame kit has */
export const GEAR_PIECES = ['corner', 'edge', 'crest', 'stud'] as const;

/** queue every tier's pieces on a loader (hdart.ts does it with the other HD art) */
export function queueGearArt(load: Phaser.Loader.LoaderPlugin) {
  for (const t of Object.keys(GEAR_ART)) for (const p of GEAR_PIECES) load.image(`gear:${t}_${p}`, `assets/gear/${t}_${p}.png`);
}
/** the texture keys of the pieces (to set them to sharp pixels once loaded) */
export const gearArtKeys = () => Object.keys(GEAR_ART).flatMap(t => GEAR_PIECES.map(p => `gear:${t}_${p}`));
