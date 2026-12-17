/* Where the game fetches a character or outfit picture. The art scripts write PNG (the source, kept in git); the game
   downloads the lossless WebP copy next to it (same pixels, about a quarter of the size), made by
   tools/art-gen/to_webp.py. The web build leaves out the PNGs that have a copy (vite.config.ts). */

/** the WebP copy of a picture under assets/chars or assets/looks, from its PNG path */
export const webpCopy = (pngUrl: string): string => pngUrl.replace(/\.png$/, '.webp');
