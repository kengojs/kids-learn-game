/* Pixel art: the game's character look (turn it off with ?px=0 to compare with the old emoji / Spine bodies). Sprites are written in code as character grids: every
   letter is a colour from one shared palette, '.' is see-through. Symmetric sprites are written as their left half
   and mirrored, which halves the work and keeps faces even. Palette swaps make variants (hair colours, the faded
   wolf vs the little wolf) without drawing again. Textures are made once per game, with nearest-neighbour scaling so
   the pixels stay crisp when blown up. */
import Phaser from 'phaser';
import { hdIconKeys, hdIconImage } from './hdart';
import { EMO } from './kit';
import { MEADOW, FOX_TAIL } from './pixel-meadow';
import { packCanvas, packIconTextures } from './packart';
import { px48Canvas, PX48 } from './px48';
import { CHARS_HD, valleyLooks } from './chars-hd';
import { CHARS_ANIM } from './chars-anim';
import { DMON_HD, DMON_REL } from './dmon-hd';
import { EQUIP_HD } from './equip-hd';
import { HERO_MASKS } from './hero-masks';
import { webpCopy } from './art-url';
import { partStats, recolor } from './recolor';
import { G } from '../core/data/content';

/** the file name (without .png) of a character's pictures: ids like 'hero:avatar_02' keep their ':' out of file names */
export const artFile = (id: string) => id.replace(':', '_');
// the PixelLab characters (chars-anim.ts) have their still in assets/chars like the other HD pictures. Their frames
// are drawn facing the way chars-anim.ts says (right), and the strikes go that way, so that facing wins over the
// still's own entry (an older still may be marked as looking left); its size stays.
for (const [id, a] of Object.entries(CHARS_ANIM)) {
  if (id in DMON_HD) continue; // a 地宫 monster's still is in assets/dmon, loaded per floor (adoptDmonArt); its frames load at boot
  const hd = CHARS_HD[id];
  CHARS_HD[id] = hd ? [hd[0], hd[1], a.left] : [artFile(id) + '.png', a.rel, a.left];
}

/** on by default; ?px=0 shows the old emoji / Spine bodies */
export const PIXEL = typeof location === 'undefined' || new URLSearchParams(location.search).get('px') !== '0';

type Pal = Record<string, string | null>;
const BASE: Pal = {
  k: '#2b1d2a', w: '#ffffff', m: '#fff1d6',
  s: '#f7c7a0', S: '#e09a78', p: '#f28a8a',
  r: '#d9333f', R: '#9e1f33',
  h: '#6b3e26', H: '#47281a',
  y: '#ffd34e', Y: '#e0a020',
  b: '#3f7fd9', B: '#2a4f9e', c: '#a9d6ff',
  g: '#3f9c45', l: '#8fdc5a',
  n: '#c98b4e', N: '#8a5530', t: '#d9a066',
  a: '#9aa3ad', A: '#5c6670', i: '#e3e7ea',
  q: '#f5a8b8', Q: '#d27a92', o: '#f08a3c', v: '#8a6fd6',
};

interface Sprite { rows: string[]; mirror?: boolean; pal?: Pal; dots?: [number, number, string][] }

// ---- characters (32 × 32, written as the left 16 columns) ----
const HERO_ROWS = [
  '................', '................', '..........kkkkkk', '........kkhhhhhh', '.......khhhhhhhh', '......khhhHhhhhh',
  '.....khhhHhhhhhh', '.....khhhhhhhhhh', '....khhhhhhhhhhh', '....khhhhhhhssss', '....khhhhhssssss', '....khhhhsssssss',
  '....khhhssskksss', '....khhhssskwsss', '....khhhssskksss', '....khhssppsssss', '.....khssssssssk', '......ksssssssss',
  '.......kkkkkkkkk', '.......kBbbbbyyy', '......kBbbbbbbby', '.....kBbbbbbbbbb', '....ksBbbbbbbbbb', '....kskYYYYYYYYY',
  '.....kBbbbbbbbbb', '.....kBbbbbbbbbb', '.....kBBbbbbbbbb', '.....kkkkkkkkkkk', '..........ksk...', '..........ksk...',
  '.........kNNNk..', '.........kkkkk..',
];
// a wand in the right hand, with a star on top
const WAND: [number, number, string][] = [
  ...[15, 16, 17, 18, 19, 20, 21, 22].map(y => [27, y, 'N'] as [number, number, string]),
  [27, 11, 'y'], [26, 12, 'y'], [27, 12, 'y'], [28, 12, 'y'], [27, 13, 'y'], [27, 14, 'k'], [25, 12, 'k'], [29, 12, 'k'], [27, 10, 'k'],
];
const RED_ROWS = [
  '................', '..........kkkkkk', '........kkrrrrrr', '.......krrrrrrrr', '......krrrpprrrr', '.....krrrpprrrrr',
  '.....krrrrrrrrrr', '....krrrrrrhhhhh', '....krrrrrhhhhhh', '....krrrrhhhhsss', '....krrrrhhsssss', '....krrrrhssssss',
  '...krrrrrsskksss', '...krrrrrsskwsss', '...krrrrrsskksss', '...krrrrrppsssss', '...krrrrrssssssk', '...krrrrrkssssss',
  '...krrrrrrkkkkkk', '..krrrrrrrrRRrrr', '..krrrrrrkbbbwww', '.krrrrrrrkbbbwww', '.krrrrrrkbbbbwww', '.krrrrrrkbbbbwww',
  '.kRrrrrrkbbbbwww', '.kRRrrrkbbbbbwww', '.kRRRrrkbbbbbbww', '..kkRRkkbbbbbbbb', '....kkkkkkkkkkkk', '..........ksk...',
  '.........kNNNk..', '.........kkkkk..',
];
// her basket, held at the side
const BASKET: [number, number, string][] = [
  [26, 20, 'k'], [27, 19, 'k'], [28, 19, 'k'], [29, 20, 'k'], [26, 21, 'N'], [29, 21, 'N'],
  ...[25, 26, 27, 28, 29, 30].map(x => [x, 22, 'k'] as [number, number, string]),
  ...[25, 26, 27, 28, 29, 30].map(x => [x, 23, x % 2 ? 'n' : 'N'] as [number, number, string]),
  ...[25, 26, 27, 28, 29, 30].map(x => [x, 24, x % 2 ? 'N' : 'n'] as [number, number, string]),
  ...[26, 27, 28, 29].map(x => [x, 25, 'k'] as [number, number, string]), [27, 21, 'w'], [28, 21, 'p'],
];
const BUNNY_ROWS = [
  '................', '................', '................', '................',
  '........kkk.....', '.......kwwwk....', '.......kwppk.kll', '.......kwppk.klg', '.......kwppk..kg', '.......kwppk...g',
  '.......kwwwk...g', '......kkwwwkkkkk', '.....kwwwwwwwwww', '....kwwwwwwwwwww', '....kwwwwwwwwwww', '...kwwwwkkwwwwww',
  '...kwwwwkkwwwwww', '...kwwppwwwwwwwp', '...kwwwwwwwwwwww', '....kwwwwwwwwwww', '.....kkwwwwwwwww', '......kwwwwwwwww',
  '.....kwwwwwmmmmm', '....kwwwwwmmmmmm', '....kwwwwwmmmmmm', '....kwwwwwmmmmmm', '....kiwwwwwmmmmm', '.....kiwwwwwmmmm',
  '......kkiiwwwwww', '......kwwkkkkkkk', '.....kwwwwk.....', '.....kkkkkk.....',
];
const WOLF_ROWS = [
  '................', '...kk...........', '...kak..........', '...kaak.........', '...kapak........', '...kappak.......',
  '...kappaakkkkkkk', '...kaaaaaaaaaaaa', '..kaaaaaaaaaaaaa', '..kaaaaaaaaaaaaa', '..kaaakkkaaaaaaa', '..kaaaaakkaaaaaa',
  '..kaaaayykaaaaaa', '..kaaaayykaaaaaa', '.kaaaaaaaaaiiiii', '.kaaaaaaaaiiiiik', '.kAaaaaaiiiiiiik', '..kAaaaaaiiiiiii',
  '..kAAaaaaiikkkkk', '...kAAaaaiiiwkii', '....kkAAaaaaaaaa', '...kAaaaaaiiiiii', '..kAaaaaaiiiiiii', '..kAaaaaaiiiiiii',
  '..kAaaaaaaiiiiii', '..kAAaaaaaaiiiii', '..kAAaaaaaaaaaaa', '...kAAaakkaaaaaa', '...kaaak..kaaaak', '...kaaak..kaaaak',
  '..kiiiik.kiiiik.', '..kkkkkk.kkkkkk.',
];

// the fox: the wolf's head with round eyes and a smile
const FOX_ROWS = WOLF_ROWS.map((r, y) => ({
  10: '..kaaaaaaaaaaaaa', 11: '..kaaaakkaaaaaaa', 12: '..kaaaakwaaaaaaa', 13: '..kaaaakkaaaaaaa',
  17: '..kAaaaaaiiiiiii', 18: '..kAAaaaaiiiikkk', 19: '...kAAaaaiiiiiii',
} as Record<number, string>)[y] ?? r);

// ---- items (16 × 16, left 8 columns) ----
const CAKE = ['........', '......kk', '.....krr', '....kkrr', '...kkppw', '..kppppp', '.kpppwpp', '.kpppppp', 'kppppppp',
  'kkkkkkkk', '.knNnNnN', '.knNnNnN', '..knNnNn', '..knNnNn', '...kkkkk', '........'];
const POTION = ['........', '.....kkk', '.....knn', '.....kkk', '......kc', '......kc', '....kkcc', '...kcccc', '..kcwrrr',
  '.kcwrrrr', '.kcrrrrr', '.kcrrrrr', '.kRrrrrr', '..kRRrrr', '...kkkkk', '........'];
const BASKET_ICON = ['........', '........', '....kkkk', '...kNk..', '..kNk...', '..kNk...', '..kNk.ww', 'kkkkkkkk', 'kttttttt',
  'knNnNnNn', 'kNnNnNnN', '.knNnNnN', '.kNnNnNn', '..kkkkkk', '........', '........'];

const SHARD = ['........', '.......k', '......kc', '.....kcw', '....kbcw', '...kbbcc', '..kbbbcc', '.kBbbbcc', '.kBbbbbc',
  '..kBbbbb', '...kBbbb', '....kBbb', '.....kBb', '......kB', '.......k', '........'];

const hair = (h: string, H: string): Pal => ({ h, H });
const SPRITES: Record<string, Sprite> = {
  hero: { rows: HERO_ROWS, mirror: true, dots: WAND },
  'hero:avatar_02': { rows: HERO_ROWS, mirror: true, dots: WAND, pal: hair('#2e2a33', '#17141b') },
  'hero:avatar_05': { rows: HERO_ROWS, mirror: true, dots: WAND, pal: hair('#c4462c', '#8a2c1c') },
  'hero:avatar_06': { rows: HERO_ROWS, mirror: true, dots: WAND, pal: hair('#d7d9e0', '#9ea2b0') },
  'hero:avatar_03': { rows: HERO_ROWS, mirror: true, dots: WAND, pal: hair('#3a2a20', '#1f1510') },
  red_hood: { rows: RED_ROWS, mirror: true, dots: BASKET },
  sprout_bunny: { rows: BUNNY_ROWS, mirror: true },
  // palette swaps: a brown bunny with no sprout, a grey little wolf, a dusky purple boss wolf with red eyes
  angry_bunny: { rows: BUNNY_ROWS, mirror: true, pal: { w: '#c98b5a', m: '#f3d9b5', i: '#a86a3c', l: null, g: null, p: '#e0606a' } },
  little_wolf: { rows: WOLF_ROWS, mirror: true },
  faded_wolf: { rows: WOLF_ROWS, mirror: true, pal: { a: '#6f6a86', A: '#46415c', i: '#c2bdd6', y: '#ff5a3c', p: '#b07ab0' } },
  huff_wolf: { rows: WOLF_ROWS, mirror: true, pal: { a: '#8a7a6a', A: '#5a4b3e', i: '#d8cbb8', y: '#ffd23c', p: '#e07a6a' } },
  huff_pup: { rows: WOLF_ROWS, mirror: true, pal: { a: '#b0a08c', A: '#7a6a58', i: '#efe4d2', y: '#ffe680', p: '#f2a0a0' } },
  firetail_fox: { rows: FOX_ROWS, mirror: true, pal: { a: '#f08a3c', A: '#c0562a', i: '#fff1d6', p: '#ffb3a0' }, dots: FOX_TAIL },
  ember_kit: { rows: FOX_ROWS, mirror: true, pal: { a: '#ffae4a', A: '#d9702a', i: '#fff6e0', p: '#ffc2a8' },
    dots: [[15, 4, 'r'], [16, 4, 'r'], [15, 5, 'o'], [16, 5, 'o'], [14, 5, 'r'], [17, 5, 'r'], [15, 3, 'y'], [16, 3, 'y'], [15, 6, 'k'], [16, 6, 'k']] },
  bloom_bunny: { rows: BUNNY_ROWS, mirror: true, pal: { l: '#ff8fc8', g: '#ffd34e' } },
  ...MEADOW,
  'item:cake': { rows: CAKE, mirror: true },
  'item:potion': { rows: POTION, mirror: true },
  'item:basket': { rows: BASKET_ICON, mirror: true },
  'item:ether': { rows: POTION, mirror: true, pal: { r: '#4a8fe8', R: '#2a5fb0' } },
  'item:shard': { rows: SHARD, mirror: true, pal: { b: '#5aa9e6', B: '#2f6fb0', c: '#bfe6ff' } },
};
// emoji drawn as pixel art everywhere (village, pet page, item lists, popups)
// (only emoji that mean one thing: 👧 is also an avatar and 🐰 the bunny charm, so characters go by id through charArt)
const EMOJI: Record<string, string> = { '🐇': 'sprout_bunny', '🧁': 'item:cake', '🧪': 'item:potion', '🧺': 'item:basket', '🔷': 'item:ether', '🔹': 'item:shard' };

function grid(sp: Sprite) {
  const rows = sp.mirror ? sp.rows.map(r => r + [...r].reverse().join('')) : sp.rows;
  const tall = rows.length > 16 ? 32 : 16, blank = '.'.repeat(rows[0]?.length ?? 0);
  return [...Array<string>(Math.max(0, tall - rows.length)).fill(blank), ...rows];
}

const spriteCanvases = new Map<string, HTMLCanvasElement>();
/** a sprite's canvas (1 canvas pixel per sprite pixel): the 48 × 48 drawing (px48.ts) when there is one, else the 32 × 32 grid */
export function spriteCanvas(id: string): HTMLCanvasElement | null {
  return hdCanvases.get(id) ?? px48Canvas(id) ?? spriteCanvas32(id);
}

/* ---- high-detail character pictures (public/assets/chars, made in art-gen/): loaded once in Boot, they win over the
   drawn sprites. 128 x 128, feet on the bottom edge, about 124 px tall at the hero's size. ---- */
const hdCanvases = new Map<string, HTMLCanvasElement>();
/** the PixelLab frame sheets (chars-anim.ts), by character id */
const animCanvases = new Map<string, HTMLCanvasElement>();
const HD_TALL = 124;
/** the hero looks' colour masks (hero-masks.ts): id -> the still's mask pixels, id + ':anim' -> the frame sheet's */
const maskPixels = new Map<string, Uint8ClampedArray>();

/** a recoloured copy of a hero look: '<look>#<hair>.<clothes>.<cape>' (swatch slots of common.heroColors), made on
    first use from the look's still and frame sheet and their masks, and registered like any other character so the
    battle, the poses and the faces use it. Returns the look itself when it has no mask or the colours are all 0. */
function tinted(look: string, code: string): string {
  const id = look + '#' + code;
  if (hdCanvases.has(id)) return id;
  const still = hdCanvases.get(look), mask = maskPixels.get(look), slots = code.split('.').map(Number);
  const pal = G().common.heroColors;
  const targets = (['hair', 'clothes', 'cape'] as const).map((p, i) => pal?.[p]?.[slots[i]]?.color ?? '');
  if (!still || !mask || !targets.some(Boolean)) return look;
  const copy = (src: HTMLCanvasElement, m: Uint8ClampedArray | undefined, st: ReturnType<typeof partStats>) => {
    const c = canvas(src.width, src.height), g = c.getContext('2d')!;
    g.drawImage(src, 0, 0);
    if (m && m.length === src.width * src.height * 4) {
      const d = g.getImageData(0, 0, c.width, c.height);
      recolor(d.data, m, st, targets);
      g.putImageData(d, 0, 0);
    }
    return c;
  };
  const sd = still.getContext('2d')!.getImageData(0, 0, still.width, still.height).data, st = partStats(sd, mask);
  hdCanvases.set(id, copy(still, mask, st));
  CHARS_HD[id] = CHARS_HD[look];
  const sheet = animCanvases.get(look);
  if (sheet && CHARS_ANIM[look]) {
    animCanvases.set(id, copy(sheet, maskPixels.get(look + ':anim'), st));
    CHARS_ANIM[id] = CHARS_ANIM[look];
  }
  return id;
}
/** the 96 px equipment pictures: small, so they stay Phaser textures (actor.ts draws them as images). Queue them on the
   boot scene's loader before it starts. */
export function queueEquipArt(scene: Phaser.Scene) {
  if (!PIXEL) return;
  for (const id of EQUIP_HD) {
    const key = 'eqhd:' + id;
    scene.load.image(key, 'assets/equip/' + id + '.png');
    scene.load.once('filecomplete-image-' + key, () => scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR)); // 96 x 96, shown smaller
  }
}

/** fetch and decode one picture straight into a canvas (no Phaser texture, so nothing goes to the GPU and the decoded
   image is freed once drawn); null when it is missing */
async function pictureCanvas(url: string): Promise<HTMLCanvasElement | null> {
  const img = new Image();
  img.src = url;
  try { await img.decode(); } catch { return null; }
  const c = canvas(img.naturalWidth, img.naturalHeight);
  c.getContext('2d')!.drawImage(img, 0, 0);
  img.src = '';
  return c;
}

let charArt: Promise<void> | null = null;
let charDone = 0, charTotal = 0;
/** how far the character pictures have loaded, 0..1 (1 when they are ready or not used) */
export const charArtProgress = () => (charTotal ? charDone / charTotal : 1);

/** load every character's still, frame sheet and colour masks into canvases, several at a time, independent of any
   scene (it starts at boot and runs on behind the login page). Calling it again returns the same promise. */
export function loadCharArt(): Promise<void> {
  if (!PIXEL) return Promise.resolve();
  if (charArt) return charArt;
  const jobs: [url: string, put: (c: HTMLCanvasElement) => void][] = [];
  const pixels = (c: HTMLCanvasElement) => c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
  for (const [id, m] of Object.entries(HERO_MASKS)) {
    jobs.push([webpCopy('assets/chars/mask/' + artFile(id) + '.png'), c => maskPixels.set(id, pixels(c))]);
    if (m.anim) jobs.push([webpCopy('assets/chars/mask/anim/' + artFile(id) + '.png'), c => maskPixels.set(id + ':anim', pixels(c))]);
  }
  for (const [id, [file]] of Object.entries(CHARS_HD)) jobs.push([webpCopy('assets/chars/' + file), c => hdCanvases.set(id, c)]);
  for (const id of Object.keys(CHARS_ANIM)) jobs.push([webpCopy('assets/chars/anim/' + artFile(id) + '.png'), c => animCanvases.set(id, c)]);
  charTotal = jobs.length; charDone = 0;
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const [url, put] = jobs[next++];
      const c = await pictureCanvas(url);
      if (c) put(c);
      charDone++;
    }
  };
  charArt = Promise.all(Array.from({ length: CHAR_ART_PARALLEL }, worker)).then(() => {
    // Share loaded canvases instead of fetching and decoding a second copy of each sheet.
    for (const [id, base] of Object.entries(valleyLooks)) {
      const still = hdCanvases.get(base), sheet = animCanvases.get(base);
      if (still) { hdCanvases.set(id, still); CHARS_HD[id] = CHARS_HD[base]; }
      if (sheet) { animCanvases.set(id, sheet); CHARS_ANIM[id] = CHARS_ANIM[base]; }
    }
  });
  return charArt;
}
/** how many character pictures are fetched and decoded at once */
const CHAR_ART_PARALLEL = 8;
/** the 地宫 monsters' pictures (art-gen/export_dmon.py) are loaded only when a floor shows them. In a scene's preload():
    queueDmonArt(this, ids) queues those not loaded yet; at the start of create(): adoptDmonArt(this) turns them into
    high-detail pictures like CHARS_HD's (so actorBody draws them) */
export function queueDmonArt(scene: Phaser.Scene, ids: string[]) {
  if (!PIXEL) return;
  for (const id of new Set(ids)) if (id in DMON_HD && !hdCanvases.has(id) && !scene.textures.exists('hdsrc:' + id)) scene.load.image('hdsrc:' + id, 'assets/dmon/' + id + '.png');
}
/** the ids among `ids` that have a 地宫 picture which is not ready to draw yet */
export const dmonMissing = (ids: string[]) => ids.filter(id => id in DMON_HD && !hdCanvases.has(id));
export function adoptDmonArt(scene: Phaser.Scene) {
  for (const id of Object.keys(DMON_HD)) {
    const k = 'hdsrc:' + id;
    if (hdCanvases.has(id) || !scene.textures.exists(k)) continue;
    const img = scene.textures.get(k).getSourceImage() as HTMLImageElement, c = canvas(img.width, img.height);
    c.getContext('2d')!.drawImage(img, 0, 0);
    // like the other animated characters (top of this file), the frames' own facing wins over the still's
    CHARS_HD[id] = [id + '.png', DMON_REL, CHARS_ANIM[id]?.left ?? DMON_HD[id]];
    hdCanvases.set(id, c);
  }
}
/** how much to scale sprite `id` (an `h` px tall canvas) to show it about `size` big: whole numbers for the drawn
   sprites; for the high-detail pictures the size relative to the hero counts too (softened, so pets stay readable) */
export function spriteScale(id: string, size: number, h: number, exact = false) {
  const hd = hdCanvases.has(id) ? CHARS_HD[id] : null;
  if (!hd) return Math.max(1, Math.round(size / (h >= 48 ? h * 1.1 : h)));
  // exact: `size` is the hero's size and the picture keeps its true height beside the hero (battle pets)
  const k = (size * 1.07 * (exact ? hd[1] : 0.5 + 0.5 * Math.min(hd[1], 1))) / HD_TALL;
  return k >= 1.5 ? Math.round(k) : k;
}
/** below 1x a sprite is drawn from a smoothed copy of its texture, so shrinking does not drop rows of pixels */
export const smoothAt = (k: number) => k < 1;
/** the picture for `id` looks toward the left of the screen (the drawn sprites all face right) */
/** a character's height relative to the hero when it has a high-detail picture, else null (drawn sprites, emoji)
 *  @example heightRel('rv_fox_3') // 1.1 */
export function heightRel(id: string): number | null {
  const px = pixelIdFor(id);
  return px && hdCanvases.has(px) ? CHARS_HD[px][1] : null;
}
export const facesLeft = (id: string) => hdCanvases.has(id) && !!CHARS_HD[id]?.[2];
/** the old 32 × 32 grid sprite, made once */
export function spriteCanvas32(id: string): HTMLCanvasElement | null {
  const sp = SPRITES[id];
  if (!sp) return null;
  let c = spriteCanvases.get(id);
  if (c) return c;
  const rows = grid(sp), w = Math.max(...rows.map(r => r.length)), h = rows.length;
  const pal = { ...BASE, ...sp.pal };
  c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  const put = (x: number, y: number, ch: string) => { const col = pal[ch]; if (col) { ctx.fillStyle = col; ctx.fillRect(x, y, 1, 1); } };
  rows.forEach((r, y) => [...r].forEach((ch, x) => ch !== '.' && put(x, y, ch)));
  for (const [x, y, ch] of sp.dots ?? []) put(x, y, ch);
  spriteCanvases.set(id, c);
  return c;
}

/** the texture key for a sprite id, made on first use; '' when there is no such sprite */
export function pixelTexture(scene: Phaser.Scene, id: string, smooth = false): string {
  const key = (smooth ? 'pxs:' : 'px:') + id;
  if (scene.textures.exists(key)) return key;
  const c = spriteCanvas(id);
  if (!c) return '';
  scene.textures.addCanvas(key, c)!.setFilter(smooth ? Phaser.Textures.FilterMode.LINEAR : Phaser.Textures.FilterMode.NEAREST);
  return key;
}

/* ---- poses: animation frames made from a still sprite ----
   Each character sprite gets a strip of frames by moving its own pixels: the body above the feet sinks a pixel to
   breathe, the body rises and one foot lifts to walk, the top leans back then forward to strike, the body crouches
   then stretches with a star in front to cast, and leans back when hit. Every frame is the sprite's own pixels, so
   it stays on the grid and works for any character, drawn now or later. Sprites face right (+x is "forward"). */
export type Pose = 'idle' | 'walk' | 'attack' | 'cast' | 'hit' | 'die';
const PAD_X = 4, PAD_Y = 3;
/** loop: plays on until another pose; hold: a one-off pose that stays on its last frame (fainting) instead of
   going back to idle */
const POSE_FRAMES: Record<Pose, { frames: number[]; fps: number; loop: boolean; hold?: boolean }> = {
  idle: { frames: [0, 1], fps: 2.5, loop: true },
  walk: { frames: [2, 0, 3, 0], fps: 8, loop: true },
  attack: { frames: [4, 4, 5, 5, 5, 0], fps: 14, loop: false },
  cast: { frames: [6, 6, 7, 8, 8, 8, 0], fps: 12, loop: false },
  hit: { frames: [9, 9, 9, 0], fps: 14, loop: false },
  die: { frames: [9], fps: 4, loop: false, hold: true },
};

/** the strip of pose frames for a sprite. `walk` = two hand-drawn stride pictures (art-gen/gen_walk.py, the same size
   as `src`); when given they are frames 2 and 3 instead of the shifted-pixel steps */
function poseSheet(src: HTMLCanvasElement, walk?: [HTMLCanvasElement, HTMLCanvasElement]): HTMLCanvasElement {
  const w = src.width, h = src.height, sd = src.getContext('2d')!.getImageData(0, 0, w, h).data;
  const wd = walk && walk.every(c => c.width === w && c.height === h) ? walk.map(c => c.getContext('2d')!.getImageData(0, 0, w, h).data) : null;
  let top = h, bottom = -1, left = w, right = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (sd[(y * w + x) * 4 + 3]) { top = Math.min(top, y); bottom = Math.max(bottom, y); left = Math.min(left, x); right = Math.max(right, x); }
  const tall = bottom - top + 1, hip = top + Math.round(tall * 0.62), mid = top + Math.round(tall * 0.35);
  const feet = bottom - Math.max(2, Math.round(tall * 0.15)) + 1, cx = Math.round((left + right + 1) / 2);
  type Map = (x: number, y: number) => [number, number];
  const maps: Map[] = [
    (x, y) => [x, y], // 0 still
    (x, y) => (y < feet ? [x, y - 1] : [x, y]), // 1 breathe: everything above the feet a pixel lower
    (x, y) => (y < feet - 1 ? [x, y + 1] : y < feet ? [x, y] : x < cx ? [x, y + 1] : [x, y]), // 2 step: body up, back foot lifted
    (x, y) => (y < feet - 1 ? [x, y + 1] : y < feet ? [x, y] : x >= cx ? [x, y + 1] : [x, y]), // 3 step: the other foot
    (x, y) => (y < mid ? [x + 2, y] : y < hip ? [x + 1, y] : [x, y]), // 4 wind-up: lean back
    (x, y) => (y < mid ? [x - 3, y] : y < hip ? [x - 2, y] : y < feet ? [x - 1, y] : [x, y]), // 5 strike: lean in
    (x, y) => (y < feet ? [x, y - 2] : [x, y]), // 6 gather: crouch
    (x, y) => (y < feet - 2 ? [x, y + 2] : y < feet ? [x, feet - 1] : [x, y]), // 7 rise: legs stretch
    (x, y) => (y < feet - 2 ? [x, y + 2] : y < feet ? [x, feet - 1] : [x, y]), // 8 release (same body, bigger star)
    (x, y) => (y < hip ? [x + 2, y] : [x + 1, y]), // 9 hit: knocked back
  ];
  const FW = w + PAD_X * 2, FH = h + PAD_Y * 2, out = document.createElement('canvas');
  out.width = FW * maps.length; out.height = FH;
  const ctx = out.getContext('2d')!, img = ctx.createImageData(out.width, FH), d = img.data;
  maps.forEach((m0, i) => {
    const drawn = wd && (i === 2 || i === 3) ? wd[i - 2] : null; // a hand-drawn stride: copied as it is
    const m: Map = drawn ? maps[0] : m0, px = drawn ?? sd;
    for (let fy = 0; fy < FH; fy++) for (let fx = 0; fx < FW; fx++) {
      const [sx, sy] = m(fx - PAD_X, fy - PAD_Y);
      if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
      const s = (sy * w + sx) * 4, o = (fy * out.width + i * FW + fx) * 4;
      d[o] = px[s]; d[o + 1] = px[s + 1]; d[o + 2] = px[s + 2]; d[o + 3] = px[s + 3];
    }
  });
  // the casting star, in front of the raised body
  const star = (i: number, x: number, y: number, big: boolean) => {
    const pts: [number, number, number][] = [[0, 0, 0xffffff], [1, 0, 0xffd42e], [-1, 0, 0xffd42e], [0, 1, 0xffd42e], [0, -1, 0xffd42e]];
    if (big) pts.push([2, 0, 0xffe08a], [-2, 0, 0xffe08a], [0, 2, 0xffe08a], [0, -2, 0xffe08a], [2, 2, 0xfff3c4], [-2, -2, 0xfff3c4], [2, -2, 0xfff3c4], [-2, 2, 0xfff3c4]);
    for (const [dx, dy, c] of pts) {
      const fx = x + dx + PAD_X, fy = y + dy + PAD_Y;
      if (fx < 0 || fy < 0 || fx >= FW || fy >= FH) continue;
      const o = (fy * out.width + i * FW + fx) * 4;
      d[o] = c >> 16; d[o + 1] = (c >> 8) & 255; d[o + 2] = c & 255; d[o + 3] = 255;
    }
  };
  const sx = Math.min(right + 2, w + PAD_X - 3), sy = Math.max(top + 1, 2 - PAD_Y);
  star(7, sx, sy, false);
  star(8, sx, sy, true);
  ctx.putImageData(img, 0, 0);
  return out;
}

/** the pose strip texture for a sprite id (frames FW × FH, the sprite centred), with its animations; '' if none */
export function poseTexture(scene: Phaser.Scene, id: string, smooth = false): string {
  const key = (smooth ? 'poses:' : 'pose:') + id;
  if (scene.textures.exists(key)) return key;
  const strip = animCanvases.get(id);
  if (strip) return animTexture(scene, id, key, strip, smooth);
  const c = spriteCanvas(id);
  if (!c) return '';
  const w1 = hdCanvases.get(id + '@walk1'), w2 = hdCanvases.get(id + '@walk2');
  const sheet = poseSheet(c, w1 && w2 ? [w1, w2] : undefined), FW = c.width + PAD_X * 2, FH = c.height + PAD_Y * 2;
  const tex = scene.textures.addCanvas(key, sheet)!;
  for (let i = 0; i * FW < sheet.width; i++) tex.add(i, 0, i * FW, 0, FW, FH);
  tex.setFilter(smooth ? Phaser.Textures.FilterMode.LINEAR : Phaser.Textures.FilterMode.NEAREST);
  for (const [p, a] of Object.entries(POSE_FRAMES)) {
    const ak = key + ':' + p;
    if (!scene.anims.exists(ak)) scene.anims.create({ key: ak, frames: a.frames.map(frame => ({ key, frame })), frameRate: a.fps, repeat: a.loop ? -1 : 0 });
  }
  return key;
}

/** a PixelLab character's pose texture: its drawn frames (a grid sheet, chars-anim.ts) instead of the shifted-pixel
   poses. The frames are larger than the still with the still centred in them, so the sprite stays where it was. */
function animTexture(scene: Phaser.Scene, id: string, key: string, sheet: HTMLCanvasElement, smooth: boolean): string {
  const a = CHARS_ANIM[id], tex = scene.textures.addCanvas(key, sheet)!;
  const count = Math.floor(sheet.width / a.frame) * Math.floor(sheet.height / a.frame);
  for (let i = 0; i < count; i++) tex.add(i, 0, (i % a.cols) * a.frame, Math.floor(i / a.cols) * a.frame, a.frame, a.frame);
  tex.setFilter(smooth ? Phaser.Textures.FilterMode.LINEAR : Phaser.Textures.FilterMode.NEAREST);
  for (const [p, [start, n, fps]] of Object.entries(a.poses)) {
    const ak = key + ':' + p;
    if (!scene.anims.exists(ak)) scene.anims.create({ key: ak, frames: Array.from({ length: n }, (_, i) => ({ key, frame: start + i })),
      frameRate: fps, repeat: POSE_FRAMES[p as Pose].loop ? -1 : 0 });
  }
  // no drawn walk (a monster or hero animated from its own still): walking plays the idle frames a bit faster
  const idle = a.poses.idle;
  if (!a.poses.walk && idle && !scene.anims.exists(key + ':walk'))
    scene.anims.create({ key: key + ':walk', frames: Array.from({ length: idle[1] }, (_, i) => ({ key, frame: idle[0] + i })), frameRate: idle[2] * 1.5, repeat: -1 });
  return key;
}

/** play a pose on a pose sprite; one-off poses go back to idle when done (a held one, fainting, stays down) */
export function playPose(sp: Phaser.GameObjects.Sprite, pose: Pose) {
  const key = sp.texture.key + ':' + pose;
  if (!sp.scene || !sp.scene.anims.exists(key)) return;
  sp.off('animationcomplete');
  sp.play(key);
  const f = POSE_FRAMES[pose];
  if (!f.loop && !f.hold) sp.once('animationcomplete', () => sp.active && sp.play(sp.texture.key + ':idle'));
}

/** a pose sprite's drawn frames for `pose` (PixelLab, chars-anim.ts): how long it plays and when its blow lands or
   its spell leaves (the pose's impact frame; else a bit past half way), in ms. null: the sprite has no drawn frames
   for that pose (its pose is the shifted-pixel one, or there is none), so the code motion stands in for it. */
export function drawnPose(sp: Phaser.GameObjects.Sprite | undefined, pose: Pose): { ms: number; impactMs: number } | null {
  const p = sp?.getData('px') as string | undefined, a = p ? CHARS_ANIM[p] : undefined, f = a?.poses[pose];
  if (!f || !animCanvases.has(p!)) return null; // the frame sheet did not load: the shifted-pixel poses are playing
  const [, n, fps, impact] = f;
  return { ms: (n / fps) * 1000, impactMs: ((impact ?? Math.round(n * 0.55)) / fps) * 1000 };
}

const ALIAS: Record<string, string> = { lulu: 'red_hood', wolf: 'faded_wolf',
  hay: 'pig_hay', twig: 'pig_twig', brick: 'pig_brick', brick_pig: 'pig_brick', mama: 'mama_pig', huff: 'huff_wolf' };

/** forms that borrow another character's picture (from the pets table's `art` column, set at boot) */
const BORROWED: Record<string, string> = {};
/** register pet forms that borrow another character's picture until they get their own: { petId: spriteOrCharId } */
export function borrowArt(map: Record<string, string>) { Object.assign(BORROWED, map); }

/** the sprite id for a character id (monster / pet / avatar / NPC), or '' */
export function pixelIdFor(id: string): string {
  if (!PIXEL) return '';
  // "avatar_02#3.0.1@sword": that look with recoloured hair / robe / cape (core/progress/save.ts lookId)
  const tint = /#(\d+\.\d+\.\d+)/.exec(id);
  if (tint) { const base = pixelIdFor(id.replace(tint[0], '')); return base ? tinted(base, tint[1]) : ''; }
  // "avatar_02@sword": the hero holding that weapon type, when that picture exists (else the plain hero)
  const at = id.indexOf('@');
  if (at > 0) { const base = pixelIdFor(id.slice(0, at)), alt = base + id.slice(at); return hdCanvases.has(alt) ? alt : base; }
  if (ALIAS[id]) return ALIAS[id];
  if (id.startsWith('avatar_')) return SPRITES['hero:' + id] || PX48['hero:' + id] ? 'hero:' + id : 'hero';
  if (SPRITES[id] || PX48[id] || hdCanvases.has(id)) return id; // a character with only the picture (e.g. evolved pets) counts too
  return BORROWED[id] ? pixelIdFor(BORROWED[id]) : '';
}

/** point the emoji map at the pixel textures (call once the game has a scene) */
export function usePixelEmoji(scene: Phaser.Scene) {
  if (!PIXEL) return;
  for (const [e, id] of Object.entries(EMOJI)) { // the small 32-grid drawings: these are icons, not characters
    const key = 'px:32:' + id, c = spriteCanvas32(id);
    if (c && !scene.textures.exists(key)) scene.textures.addCanvas(key, c)!.setFilter(Phaser.Textures.FilterMode.NEAREST);
    if (c) EMO[e] = key;
  }
  Object.assign(EMO, packIconTextures(scene)); // asset-pack icons win over hand-drawn and auto ones
  Object.assign(EMO, hdIconKeys(scene)); // the high-detail icons (hdart.ts) win over everything
}

/* ---- turning smooth art into pixels ---- */
const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** Redraws an existing texture (land, clouds, the village…) as blocks of k × k screen pixels, keeping its size, so
   code-drawn backgrounds match the sprites without changing anything that shows them. Nearest sampling keeps the
   palette's own colours. */
export function pixelizeTexture(scene: Phaser.Scene, key: string, k = 4) {
  if (!PIXEL || !scene.textures.exists(key)) return;
  const src = scene.textures.get(key).getSourceImage() as HTMLCanvasElement | HTMLImageElement;
  const w = src.width, h = src.height, sw = Math.ceil(w / k), sh = Math.ceil(h / k);
  const small = canvas(sw, sh), sc = small.getContext('2d')!;
  sc.imageSmoothingEnabled = false;
  sc.drawImage(src, 0, 0, w, h, 0, 0, sw, sh);
  const big = canvas(w, h), bc = big.getContext('2d')!;
  bc.imageSmoothingEnabled = false;
  bc.drawImage(small, 0, 0, sw, sh, 0, 0, sw * k, sh * k);
  scene.textures.remove(key);
  scene.textures.addCanvas(key, big)!.setFilter(Phaser.Textures.FilterMode.NEAREST);
}

const EMOJI_FONT = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
/** Any emoji as a small pixel icon (grid × grid): the glyph is drawn large, shrunk onto the grid, its colours cut
   down, its edge made hard, and a dark outline put round it like the hand-drawn sprites. This covers every picture
   that has no hand-drawn sprite (items, equipment, skills, props, later regions). '' if the glyph draws nothing. */
export function emojiTexture(scene: Phaser.Scene, glyph: string, grid = 16): string {
  const key = `pxe:${grid}:${glyph}`;
  if (scene.textures.exists(key)) return key;
  const c = emojiCanvas(glyph, grid);
  if (!c) return '';
  scene.textures.addCanvas(key, c)!.setFilter(Phaser.Textures.FilterMode.NEAREST);
  return key;
}

const emojiCanvases = new Map<string, HTMLCanvasElement | null>();
let rawText = false; // true while an emoji is drawn for real (the text hook below lets it through)
function emojiCanvas(glyph: string, grid: number): HTMLCanvasElement | null {
  const ck = grid + ':' + glyph;
  if (emojiCanvases.has(ck)) return emojiCanvases.get(ck)!;
  const S = 128, big = canvas(S, S), bc = big.getContext('2d', { willReadFrequently: true })!;
  bc.font = `${S * 0.78}px ${EMOJI_FONT}`;
  bc.textAlign = 'center'; bc.textBaseline = 'middle';
  rawText = true;
  try { bc.fillText(glyph, S / 2, S / 2 + S * 0.04); } finally { rawText = false; }
  const src = bc.getImageData(0, 0, S, S).data;
  let x0 = S, y0 = S, x1 = -1, y1 = -1;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (src[(y * S + x) * 4 + 3] > 24) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) { emojiCanvases.set(ck, null); return null; }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, k = (grid - 2) / Math.max(bw, bh);
  const tw = Math.max(1, Math.round(bw * k)), th = Math.max(1, Math.round(bh * k));
  const small = canvas(grid, grid), sc = small.getContext('2d', { willReadFrequently: true })!;
  sc.imageSmoothingEnabled = true; sc.imageSmoothingQuality = 'high';
  sc.drawImage(big, x0, y0, bw, bh, Math.floor((grid - tw) / 2), Math.floor((grid - th) / 2), tw, th);
  const img = sc.getImageData(0, 0, grid, grid), d = img.data;
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < grid && y < grid && d[(y * grid + x) * 4 + 3] === 255;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 110) { d[i + 3] = 0; continue; }
    d[i + 3] = 255;
    for (let c = 0; c < 3; c++) d[i + c] = Math.round(d[i + c] / 51) * 51; // 6 shades a channel
  }
  const edge: number[] = [];
  for (let y = 0; y < grid; y++) for (let x = 0; x < grid; x++) {
    if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) edge.push((y * grid + x) * 4);
  }
  for (const i of edge) { d[i] = 0x2b; d[i + 1] = 0x1d; d[i + 2] = 0x2a; d[i + 3] = 255; }
  sc.putImageData(img, 0, 0);
  emojiCanvases.set(ck, small);
  return small;
}

/** the head and shoulders of a character sprite (for small round portraits like the top bar), or ''
 *  Returns '' instead of throwing when there is nothing to cut a head from — a picture that never loaded, a blank
 *  source canvas, or a renderer that refused the texture (after a lost WebGL context Phaser falls back to Canvas).
 *  Callers draw the avatar emoji instead, so a portrait never takes a whole screen down with it. */
export function pixelHead(scene: Phaser.Scene, id: string): string {
  const px = pixelIdFor(id);
  if (!px) return '';
  const key = 'px:' + px + ':head';
  if (scene.textures.exists(key)) return key;
  const src = spriteCanvas(px), hd = hdCanvases.has(px);
  if (!src || !src.width || !src.height) return '';
  let sx: number, sy: number, cw: number, ch: number;
  if (hd) { // a picture: from the top of the figure, a 26:22 box round the head
    let d: Uint8ClampedArray;
    try { d = src.getContext('2d')!.getImageData(0, 0, src.width, src.height).data; } catch { return ''; }
    let top = src.height, l = src.width, rr = -1;
    for (let y = 0; y < src.height; y++) for (let x = 0; x < src.width; x++) if (d[(y * src.width + x) * 4 + 3]) { top = Math.min(top, y); l = Math.min(l, x); rr = Math.max(rr, x); }
    if (rr < l) return ''; // every pixel transparent: nothing to show
    ch = Math.round((src.height - top) * 0.4); cw = Math.round((ch * 26) / 22);
    sx = Math.round((l + rr) / 2 - cw / 2); sy = top;
  } else {
    const k = src.height / 32; // 48-px sprites: the same part, more pixels
    cw = Math.round(26 * k); ch = Math.round(22 * k); sx = Math.round(3 * k); sy = 0;
  }
  if (!(cw > 0) || !(ch > 0)) return '';
  sx = Math.max(0, Math.min(sx, src.width - 1)); sy = Math.max(0, Math.min(sy, src.height - 1));
  const c = canvas(cw, ch), ctx = c.getContext('2d');
  if (!ctx) return '';
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, sx, sy, Math.min(cw, src.width - sx), Math.min(ch, src.height - sy), 0, 0, cw, ch);
  try {
    const tex = scene.textures.addCanvas(key, c);
    if (!tex) return '';
    tex.setFilter(hd ? Phaser.Textures.FilterMode.LINEAR : Phaser.Textures.FilterMode.NEAREST);
  } catch { return ''; }
  return key;
}

/* ---- emoji written inside text ---- */
const PICT = /\p{Extended_Pictographic}/u;
const SEG = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
let hooked = false;
/** Every canvas text (Phaser draws each Text into its own canvas) shows its emoji as pixel icons: hand-drawn
   sprites where there is one, else the auto-pixelled emoji. Each emoji keeps the width the font gave it, so
   Phaser's own layout (wrapping, centring) does not move. Strokes skip the emoji. */
export function installEmojiText() {
  if (!PIXEL || hooked || !SEG) return;
  hooked = true;
  const P = CanvasRenderingContext2D.prototype, fill = P.fillText, stroke = P.strokeText;
  const draw = (ctx: CanvasRenderingContext2D, str: string, x: number, y: number, max: number | undefined, isStroke: boolean) => {
    const plain = isStroke ? stroke : fill;
    if (rawText || !PICT.test(str)) { if (max === undefined) plain.call(ctx, str, x, y); else plain.call(ctx, str, x, y, max); return; }
    const total = ctx.measureText(str).width, align = ctx.textAlign;
    let cx = align === 'center' ? x - total / 2 : align === 'right' || align === 'end' ? x - total : x;
    const px = parseFloat(/([\d.]+)px/.exec(ctx.font)?.[1] ?? '16'), base = ctx.textBaseline;
    const top = base === 'top' || base === 'hanging' ? y : base === 'middle' ? y - px / 2 : base === 'bottom' || base === 'ideographic' ? y - px : y - px * 0.84;
    ctx.textAlign = 'left';
    let buf = '';
    const flush = () => { if (!buf) return; plain.call(ctx, buf, cx, y); cx += ctx.measureText(buf).width; buf = ''; };
    for (const { segment } of SEG.segment(str)) {
      if (!PICT.test(segment)) { buf += segment; continue; }
      flush();
      const w = ctx.measureText(segment).width;
      if (!isStroke) {
        const hd = hdIconImage(segment);
        const c = hd || packCanvas(segment) || (EMOJI[segment] && spriteCanvas32(EMOJI[segment])) || emojiCanvas(segment, 16);
        if (c) {
          const sz = px * (hd ? 1.15 : 1.05), smooth = ctx.imageSmoothingEnabled;
          ctx.imageSmoothingEnabled = !!hd; // the 96-px icons are shrunk smoothly; small pixel icons stay blocky
          if (hd) ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(c, cx + (w - sz) / 2, top + (px - sz) / 2, sz, sz);
          ctx.imageSmoothingEnabled = smooth;
        } else fill.call(ctx, segment, cx, y);
      }
      cx += w;
    }
    flush();
    ctx.textAlign = align;
  };
  P.fillText = function (this: CanvasRenderingContext2D, t: string, x: number, y: number, max?: number) { draw(this, String(t), x, y, max, false); };
  P.strokeText = function (this: CanvasRenderingContext2D, t: string, x: number, y: number, max?: number) { draw(this, String(t), x, y, max, true); };
}

/** effect textures (sparkles, dots, rings, puffs…) redrawn as pixels */
export function pixelizeEffects(scene: Phaser.Scene) {
  if (!PIXEL) return;
  const k: Record<string, number> = { 'fx:star': 4, 'fx:dot': 4, 'fx:drop': 2, 'fx:glow': 4, 'fx:ring': 4, 'fx:leaf': 2, 'fx:bubble': 3, 'fx:shard': 2, 'fx:puff': 4 };
  for (const [key, n] of Object.entries(k)) pixelizeTexture(scene, key, n);
}
