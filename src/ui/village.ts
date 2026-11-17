/* The village drawn in code for the Hub map: a sand path from the front up to the hills, cottages along it,
   a well, fences and bushes. Drawn once per look into a texture (transparent around the shapes) and laid over
   the scenery. Also the spots where villagers stand and where the field signposts go. */
import Phaser from 'phaser';
import { W, H, lighter } from './kit';
import type { Look } from './scenery';
import { pixelizeTexture } from './pixel';
import { cottage, wellArt } from './px48-icons';

/** where villagers stand (their feet), in order; a region with more villagers than spots wraps round */
export const NPC_SPOTS = [
  { x: 190, y: 565 }, { x: 410, y: 500 }, { x: 580, y: 640 }, { x: 850, y: 560 }, { x: 1065, y: 500 }, { x: 1160, y: 650 },
  { x: 330, y: 650 }, { x: 960, y: 650 },
];
/** field signposts stand along the hills behind the village */
export const SIGN_Y = 254;
export const signX = (i: number, n: number) => 580 + (n <= 1 ? 0 : (i * (1205 - 580)) / (n - 1));

const PATH: [number, number][] = [[690, 800], [640, 700], [700, 600], [760, 500], [720, 400], [760, 320], [800, 285]];

function bush(g: Phaser.GameObjects.Graphics, x: number, y: number, s: number, c: number) {
  g.fillStyle(0x17323a, 0.1).fillEllipse(x, y + 2, s * 2.2, s * 0.5);
  g.fillStyle(c, 1).fillCircle(x - s * 0.6, y - s * 0.35, s * 0.6).fillCircle(x + s * 0.6, y - s * 0.35, s * 0.6).fillCircle(x, y - s * 0.7, s * 0.75);
  g.fillStyle(lighter(c, 0.25), 1).fillCircle(x - s * 0.2, y - s * 0.95, s * 0.25);
}

function fence(g: Phaser.GameObjects.Graphics, x0: number, x1: number, y: number) {
  g.fillStyle(0xd9a86c, 1).fillRect(x0, y - 26, x1 - x0, 6).fillRect(x0, y - 14, x1 - x0, 6);
  for (let x = x0; x <= x1; x += 22) {
    g.fillStyle(0xc28a52, 1).fillRect(x - 4, y - 34, 8, 34);
    g.fillStyle(0xe6bb83, 1).fillTriangle(x - 4, y - 34, x + 4, y - 34, x, y - 40);
  }
}

/** the village texture key for a look; drawn on first use */
export function villageTexture(scene: Phaser.Scene, look: Look) {
  const key = 'village:' + look;
  if (scene.textures.exists(key)) return key;
  const g = scene.add.graphics(), leaf = look === 'forest' ? 0x3f8a55 : 0x5fb36f;
  // the path: round stamps along the polyline, an edge colour first
  const stamps = (r: number, c: number) => {
    g.fillStyle(c, 1);
    for (let i = 0; i < PATH.length - 1; i++) {
      const [ax, ay] = PATH[i], [bx, by] = PATH[i + 1], n = Math.ceil(Math.hypot(bx - ax, by - ay) / 6);
      for (let k = 0; k <= n; k++) { const t = k / n, y = ay + (by - ay) * t; g.fillCircle(ax + (bx - ax) * t, y, r * (0.45 + 0.55 * (y / H))); }
    }
  };
  stamps(62, 0xe0c58f); stamps(54, 0xf3e2b5);
  g.fillStyle(0xe5cf9c, 1); for (let i = 0; i < 26; i++) { const p = PATH[1 + (i % (PATH.length - 2))]; g.fillEllipse(p[0] + ((i * 37) % 60) - 30, p[1] + ((i * 23) % 50) - 25, 12, 6); } // pebbles
  g.generateTexture(key + ':under', W, H);
  g.clear();
  // in front of the cottages: fences and bushes
  fence(g, 20, 250, 650); fence(g, 1000, 1110, 450);
  for (const [x, y, s] of [[260, 470, 26], [470, 430, 22], [880, 440, 24], [1120, 470, 22], [40, 560, 28], [1250, 560, 26], [480, 720, 24], [870, 720, 26]] as const) bush(g, x, y, s, leaf);
  g.generateTexture(key + ':over', W, H);
  g.destroy();
  pixelizeTexture(scene, key + ':under'); pixelizeTexture(scene, key + ':over');
  // the cottages and the well are pixel drawings (px48-icons.ts), 4 screen pixels per art pixel, standing on their base line
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const ctx = out.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(scene.textures.get(key + ':under').getSourceImage() as HTMLCanvasElement, 0, 0);
  const K = 4, put = (c: HTMLCanvasElement, x: number, base: number) => ctx.drawImage(c, Math.round(x - (c.width * K) / 2), Math.round(base - c.height * K + K), c.width * K, c.height * K);
  const shadow = (x: number, base: number, w: number) => { ctx.fillStyle = 'rgba(23,50,58,0.14)'; ctx.beginPath(); ctx.ellipse(x, base + 4, w * 0.6, 12, 0, 0, Math.PI * 2); ctx.fill(); };
  for (const [x, base, w, roof, wall] of HOUSES) { shadow(x, base, w * K); put(cottage(w, roof, wall).canvas(), x, base); }
  shadow(330, 420, 110); put(wellArt().canvas(), 330, 424);
  ctx.drawImage(scene.textures.get(key + ':over').getSourceImage() as HTMLCanvasElement, 0, 0);
  scene.textures.remove(key + ':under'); scene.textures.remove(key + ':over');
  scene.textures.addCanvas(key, out)!.setFilter(Phaser.Textures.FilterMode.NEAREST);
  return key;
}

/** the cottages, back row first so the front overlaps: x, base line, width in art pixels, roof and wall colours */
const HOUSES: [number, number, number, string, string][] = [
  [560, 420, 33, '#2f7fc6', '#fff4dc'], [1000, 415, 38, '#d9513d', '#fff4dc'], [130, 470, 43, '#e08a2e', '#fff4dc'], [1230, 470, 30, '#8a5cf6', '#ffe9d6'],
];
