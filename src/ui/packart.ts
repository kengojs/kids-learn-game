/* Art from the Ninja Adventure asset pack (CC0, by Pixel-boy and AAA — see public/assets/na/README.md and
   docs/ASSETS.md). Copied files live in public/assets/na: icon/ for item and skill icons, fx/ for skill effect
   sprite sheets. Icons replace emoji (in art() pictures and inside text); the effects are used by skillfx.ts.
   Only loaded in the pixel look. */
import Phaser from 'phaser';
import { PIXELLAB_FX } from './fx-pixellab';
/** tilesets for tile-built scenes (tilemap.ts) */
export const TILESETS = ['floor', 'nature', 'house', 'floordetail', 'water', 'element'] as const;

const BASE = 'assets/na/';

/** emoji → icon file (without .png). Keys are written without the U+FE0F variation selector. */
const ICONS: Record<string, string | { file: string; w: number }> = {
  // skills and elements
  '🔥': 'spell_fireball', '🛡': 'spell_defense', '⚡': 'spell_thunder', '💥': 'spell_explosion', '🌊': 'spell_watercanon',
  '🌪': 'spell_wind', '🌿': 'spell_camouflage', '🎵': 'act_sing', '✨': 'spell_orb_light', '🍃': 'spell_cut',
  '🫧': 'spell_orb_water', '🌫': 'spell_mist', '🌑': 'spell_orb_dark', '🌰': 'nut', '💧': 'spell_orb_water', '🪨': 'rock',
  // items
  '🪄': 'wand', '🧪': 'life_pot', '🍶': 'medipack', '🔷': 'water_pot', '🥛': 'milk_pot', '💠': 'dice8',
  '📗': 'scroll_plant', '📘': 'scroll_ice', '📜': 'scroll',
  '🪙': { file: 'gold_coin', w: 10 }, '📖': 'book', '🪶': 'feather', '🔑': 'gold_key', '🎁': { file: 'chest', w: 16 }, '🎒': 'bag', '🔨': 'hammer',
};

/** effect sheets: file → frame size and speed (from the pack's preview gifs) */
export const SHEETS: Record<string, { fw: number; fh: number; fps: number }> = {
  explosion: { fw: 40, fh: 40, fps: 12 }, flam: { fw: 25, fh: 30, fps: 12 }, thunder: { fw: 20, fh: 28, fps: 16 },
  water: { fw: 40, fh: 33, fps: 12 }, plant: { fw: 30, fh: 28, fps: 16 }, plant_b: { fw: 30, fh: 26, fps: 14 },
  rock: { fw: 30, fh: 30, fps: 18 }, aura: { fw: 25, fh: 24, fps: 10 }, spark: { fw: 27, fh: 35, fps: 12 },
  spirit: { fw: 32, fh: 32, fps: 10 }, shield_blue: { fw: 24, fh: 26, fps: 14 }, shield_yellow: { fw: 24, fh: 26, fps: 14 },
  circle_orange: { fw: 32, fh: 32, fps: 14 }, circle_white: { fw: 32, fh: 32, fps: 14 },
  slash_curved: { fw: 32, fh: 32, fps: 14 }, slash_double: { fw: 32, fh: 32, fps: 14 }, claw: { fw: 32, fh: 32, fps: 14 },
  claw_double: { fw: 32, fh: 32, fps: 14 }, cut_x: { fw: 32, fh: 32, fps: 14 }, circular_slash: { fw: 32, fh: 32, fps: 14 },
  smoke: { fw: 32, fh: 32, fps: 12 }, proj_fireball: { fw: 16, fh: 16, fps: 12 }, proj_plant: { fw: 24, fh: 20, fps: 12 },
  proj_rock: { fw: 16, fh: 16, fps: 12 },
};

const plain = (e: string) => e.replace(/️/g, '');
const canvases = new Map<string, HTMLCanvasElement>();
let loaded = false;

/** queue every icon and effect sheet on the scene's loader and wait for them; a file that fails is skipped */
export function loadPackArt(scene: Phaser.Scene): Promise<void> {
  if (loaded) return Promise.resolve();
  const files = new Set(Object.values(ICONS).map(v => (typeof v === 'string' ? v : v.file)));
  for (const f of files) scene.load.image('na:icon:' + f, BASE + 'icon/' + f + '.png');
  for (const t of TILESETS) scene.load.image('na:tiles:' + t, BASE + 'tiles/' + t + '.png');
  for (const [f, s] of Object.entries(SHEETS)) scene.load.spritesheet('na:fx:' + f, BASE + 'fx/' + f + '.png', { frameWidth: s.fw, frameHeight: s.fh });
  // the PixelLab effects (fx-pixellab.ts) join the pack's as 'pl_<name>'
  for (const [f, s] of Object.entries(PIXELLAB_FX)) scene.load.spritesheet('na:fx:pl_' + f, 'assets/fx/' + f + '.png', { frameWidth: s.fw, frameHeight: s.fh });
  return new Promise<void>(r => {
    scene.load.once('complete', () => {
      loaded = true;
      const all = [...Object.entries(SHEETS), ...Object.entries(PIXELLAB_FX).map(([f, s]) => ['pl_' + f, s] as const)];
      for (const [f, s] of all) {
        const key = 'na:fx:' + f;
        if (!scene.textures.exists(key)) continue;
        scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
        if (!scene.anims.exists(key)) scene.anims.create({ key, frames: scene.anims.generateFrameNumbers(key), frameRate: s.fps, repeat: 0 });
      }
      r();
    });
    scene.load.start();
  });
}

/** the icon for an emoji, centred on a square canvas just big enough (an even side), or null */
export function packCanvas(emoji: string): HTMLCanvasElement | null {
  const e = plain(emoji), def = ICONS[e];
  if (!def || !loaded) return null;
  let c = canvases.get(e);
  if (c) return c;
  const file = typeof def === 'string' ? def : def.file;
  const img = iconImages.get(file);
  if (!img) return null;
  const w = typeof def === 'string' ? img.width : def.w, h = img.height;
  const side = Math.ceil(Math.max(w, h, 8) / 2) * 2;
  c = document.createElement('canvas'); c.width = side; c.height = side;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, w, h, Math.floor((side - w) / 2), Math.floor((side - h) / 2), w, h);
  canvases.set(e, c);
  return c;
}

const iconImages = new Map<string, HTMLImageElement>();
/** after loading: keep the source images and add one texture per emoji ('na:<emoji>'); returns emoji → key */
export function packIconTextures(scene: Phaser.Scene): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [e, def] of Object.entries(ICONS)) {
    const file = typeof def === 'string' ? def : def.file, k = 'na:icon:' + file;
    if (!scene.textures.exists(k)) continue;
    iconImages.set(file, scene.textures.get(k).getSourceImage() as HTMLImageElement);
    const c = packCanvas(e);
    if (!c) continue;
    const key = 'na:' + e;
    if (!scene.textures.exists(key)) scene.textures.addCanvas(key, c)!.setFilter(Phaser.Textures.FilterMode.NEAREST);
    out[e] = key; out[e + '️'] = key;
  }
  return out;
}

/** true when the effect sheet is loaded */
export const hasSheet = (scene: Phaser.Scene, f: string) => scene.textures.exists('na:fx:' + f);
