/* The high-detail UI art made with an image model (tools/art-gen/gen_hd.py, export_hd.py; list in art-hd.ts):
   96 x 96 icons that replace emoji pictures, nine-slice frames for panels, cards and buttons, and painted
   backgrounds. Icons, frames and the shared backgrounds load once in Boot (pixel look only), each region's backgrounds
   when a screen of that region opens (queueRegionBgs); every helper returns null / '' when its picture is missing, so
   the code-drawn look stays as the fallback. */
import Phaser from 'phaser';
import { ICONS_HD, FRAMES_HD, BGS_HD } from './art-hd';
import { queueDungeonArt } from './dungeonbg';
import { DUNGEON_ART } from './dungeon-art';
import { queueGearArt, gearArtKeys } from './gear-load';
import { valleyPaintings } from '../story/stage';
import { bgRegion } from './bg-region';
import { G } from '../core/data/content';
import { loadFaces } from './faces';
import { SKILL_ICONS } from './skill-icons';

/** how many canvas pixels one game pixel gets (main.ts renders the 1280 x 800 game at this many times its size on
   sharp screens, so pictures with more pixels than their game size show them) */
export const RES = (() => {
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('res') : null;
  if (q === '1' || q === '2') return Number(q);
  if (typeof window === 'undefined') return 1;
  const fit = Math.min(window.innerWidth / 1280, window.innerHeight / 800);
  return (window.devicePixelRatio || 1) * fit > 1.1 ? 2 : 1;
})();

const plain = (e: string) => e.replace(/️/g, '');
const iconImages = new Map<string, HTMLImageElement>();
let ready = false;

/** the texture keys some scene is showing right now (inside containers too) */
function texturesInUse(game: Phaser.Game): Set<string> {
  const keys = new Set<string>();
  const walk = (list: Phaser.GameObjects.GameObject[]) => {
    for (const o of list) {
      const t = (o as { texture?: Phaser.Textures.Texture }).texture;
      if (t?.key) keys.add(t.key);
      const kids = (o as { list?: Phaser.GameObjects.GameObject[] }).list;
      if (Array.isArray(kids)) walk(kids);
    }
  };
  for (const sc of game.scene.scenes) walk(sc.children?.list ?? []);
  return keys;
}

/** Before a screen opens (called from every scene's preload, main.ts): queue the painted backgrounds of the region the
   child is in that are not loaded yet, and free the other regions' ones that no screen shows. Start-up used to load all
   243 (about 100 MB, a long wait and ~1 MB of video memory each on a phone); now it loads only the shared ones and each
   region's about two dozen arrive the first time a screen of that region opens. A picture that is not there yet is
   never an error: hdBg returns '' and the screen draws its own look. */
export function queueRegionBgs(scene: Phaser.Scene, regionId: string) {
  if (!ready || !regionId) return;
  const used = texturesInUse(scene.game);
  const shared = new Set(regionId === 'rainbow_valley' ? Object.values(valleyPaintings) : []);
  for (const n of Object.keys(BGS_HD)) {
    const r = bgRegion(n), key = 'hdb:' + n;
    if (!r) continue;
    if (r !== regionId && !shared.has(n)) {
      if (scene.textures.exists(key) && !used.has(key)) scene.textures.remove(key);
      continue;
    }
    if (scene.textures.exists(key)) continue;
    scene.load.image(key, 'assets/hd/bg/' + n + '.png');
    scene.load.once('filecomplete-image-' + key, () => {
      if (scene.textures.exists(key)) scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    });
  }
}

/** queue every icon, frame and shared background on the loader and wait for them (a missing file is skipped); the
   region backgrounds come later, screen by screen (queueRegionBgs) */
export function loadHdArt(scene: Phaser.Scene): Promise<void> {
  if (ready) return Promise.resolve();
  for (const n of new Set(Object.values(ICONS_HD))) scene.load.image('hdi:' + n, 'assets/hd/icon/' + n + '.png');
  // the painted wood frames (FRAMES_HD) are no longer loaded: the navy pixel UI draws every frame in code (kit.ts)
  for (const n of Object.keys(BGS_HD)) if (!bgRegion(n)) scene.load.image('hdb:' + n, 'assets/hd/bg/' + n + '.png');
  queueDungeonArt(scene.load); // the 地宫 pieces (dungeonbg.ts builds each floor from them)
  scene.load.image('chest:closed', 'assets/hd/chest/magic_chest.png'); // the magic chest (loot.ts chestArt)
  scene.load.image('chest:open', 'assets/hd/chest/magic_chest_open.png');
  // the 12 gem pictures (tela, 2026-12-12; kit art('gem:<id>'), loot.ts gemArt); a missing one falls back to the emoji
  for (const id of Object.keys(G().common.gems)) scene.load.image('gem:' + id, 'assets/gems/' + id + '.png');
  // every skill's own icon (tela, 2026-12-12; public/assets/skills/<id>.png, list in skill-icons.ts): 128 px pictures
  for (const id of SKILL_ICONS) scene.load.image('ski:' + id, 'assets/skills/' + id + '.png');
  loadFaces(scene); // 头像 (ui/faces.ts)
  queueGearArt(scene.load); // the equipment frame pieces (gearframe.ts splices every equipment frame from them)
  return new Promise<void>(res => {
    scene.load.once('complete', () => {
      ready = true;
      for (const n of new Set(Object.values(ICONS_HD))) {
        const k = 'hdi:' + n;
        if (scene.textures.exists(k)) iconImages.set(n, scene.textures.get(k).getSourceImage() as HTMLImageElement);
      }
      for (const n of [...Object.keys(FRAMES_HD).map(n => 'hdf:' + n), ...Object.keys(BGS_HD).map(n => 'hdb:' + n), ...Object.keys(DUNGEON_ART).map(n => 'dg:' + n), ...gearArtKeys()])
        if (scene.textures.exists(n)) scene.textures.get(n).setFilter(Phaser.Textures.FilterMode.NEAREST);
      res();
    });
    scene.load.start();
  });
}

/** emoji → the texture key of its high-detail icon, for every loaded icon (both with and without U+FE0F) */
export function hdIconKeys(scene: Phaser.Scene): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [e, n] of Object.entries(ICONS_HD)) if (scene.textures.exists('hdi:' + n)) { out[e] = 'hdi:' + n; out[e + '️'] = 'hdi:' + n; }
  return out;
}

/** the icon picture for an emoji written inside text, or null */
export function hdIconImage(emoji: string): HTMLImageElement | null {
  const n = ICONS_HD[plain(emoji)];
  return (n && iconImages.get(n)) || null;
}

/** a skill's own icon as a texture key ('' when that skill has none yet, so its emoji picture stays): drawn by
    art(scene, x, y, key, size) or set on an image directly */
export function skillIconKey(scene: Phaser.Scene, id: string): string {
  const k = 'ski:' + id;
  return ready && !!id && scene.textures.exists(k) ? k : '';
}

/** the key of a painted background ('' when it is not loaded); show it with setScale(bgScale(name)) */
export function hdBg(scene: Phaser.Scene, name: string): string {
  name = valleyPaintings[name] ?? name;
  return ready && scene.textures.exists('hdb:' + name) ? 'hdb:' + name : '';
}
/** the scale that makes a background cover the 1280 x 800 screen */
export const bgScale = (name: string) => { const s = BGS_HD[valleyPaintings[name] ?? name]; return s ? Math.max(1280 / s[0], 800 / s[1]) : 1; };

/** A frame as a nine-slice w × h game pixels, centred on (0, 0); `border` is about how thick its rim is drawn (game
   px). The scale is a whole number of canvas pixels per texture pixel, so the frame's pixels stay square and sharp.
   null when the frame is not loaded. */
export function hdFrame(scene: Phaser.Scene, name: string, w: number, h: number, border: number): Phaser.GameObjects.NineSlice | null {
  const f = FRAMES_HD[name];
  if (!f || !ready || !scene.textures.exists('hdf:' + name)) return null;
  const [, , l, r, t, b] = f, rim = Math.max(l, r, t, b);
  let s = Math.max(1, Math.round((border * RES) / rim)) / RES;
  while (s > 1 / RES && ((l + r) * s > w * 0.9 || (t + b) * s > h * 0.9)) s -= 1 / RES; // thin boxes get a thinner rim
  return scene.add.nineslice(0, 0, 'hdf:' + name, undefined, w / s, h / s, l, r, t, b).setScale(s);
}

/** a painted background cut to a w × h window (centred, covering it), for small stages such as the hero portrait;
   null when it is not loaded */
export function hdBgBox(scene: Phaser.Scene, name: string, w: number, h: number): Phaser.GameObjects.Image | null {
  const key = hdBg(scene, name);
  if (!key) return null;
  const src = scene.textures.get(key).getSourceImage(), k = Math.max(w / src.width, h / src.height);
  const cw = w / k, ch = h / k;
  return scene.add.image(0, 0, key).setCrop((src.width - cw) / 2, (src.height - ch) / 2, cw, ch).setScale(k);
}
