/* Tile-built scenes from the Ninja Adventure tilesets (CC0, see docs/ASSETS.md), in the cosy top-down farm-game
   look: grass with tufts and flowers, dirt paths with soft grass edges (auto-tiled), a pond, cottages, a band of
   trees. 16 px tiles drawn at TILE_K = 3, the same scale as the 32 px characters (96 px tall = two tiles), so
   every pixel on screen is the same size. The map is composed once onto a small canvas and shown scaled up. */
import Phaser from 'phaser';
import { W, H } from './kit';

export const TILE_K = 3;
const T = 16;
import { TILESETS } from './packart';
import { cottage } from './px48-icons';
type TSet = typeof TILESETS[number];

/** a piece of a tileset: [set, col, row, width, height] in tiles */
type Piece = [TSet, number, number, number, number];
/** an object stamped on the map at tile (x, y) = its top-left */
/** `art`: a drawn picture (px48-icons.ts) instead of the tiles, standing centred on the bottom of the footprint */
interface Stamp { p: Piece; x: number; y: number; art?: () => HTMLCanvasElement }

// ---- auto-tiled areas (a 3×3 blob with soft edges, and inner corners) ----
interface Blob { set: TSet; x: number; y: number; inner?: { tl: [number, number]; tr: [number, number]; bl: [number, number]; br: [number, number] } }
const DIRT: Blob = { set: 'floor', x: 0, y: 7, inner: { tl: [6, 9], tr: [5, 9], bl: [6, 8], br: [5, 8] } };
const DIRT_DARK: Blob = { set: 'floor', x: 11, y: 7, inner: { tl: [17, 9], tr: [16, 9], bl: [17, 8], br: [16, 8] } };
const POND: Blob = { set: 'water', x: 0, y: 6 };
const grassOf = (x0: number): [number, number][] => [[x0, 12], [x0, 12], [x0, 12], [x0, 12], [x0, 12], [x0, 12], [x0 + 1, 12], [x0 + 2, 12], [x0 + 3, 12], [x0 + 4, 12], [x0 + 2, 11], [x0 + 3, 11]];
// the dark set has no tuft tiles on row 11 (that row holds a stick, a rock and a blank there), so only row 12
const GRASS = grassOf(0), GRASS_DARK = grassOf(11).filter(([, y]) => y === 12);

// ---- pieces ----
const P = {
  treeBig: ['nature', 3, 18, 3, 3] as Piece, treeBigPink: ['nature', 0, 18, 3, 3] as Piece, treeBigOrange: ['nature', 9, 18, 3, 3] as Piece,
  tree: ['nature', 16, 0, 2, 2] as Piece, treeLight: ['nature', 0, 0, 2, 2] as Piece, treePink: ['nature', 14, 0, 2, 2] as Piece,
  pine: ['nature', 2, 0, 2, 2] as Piece, treeSmall: ['nature', 6, 8, 2, 2] as Piece,
  berry: ['nature', 7, 14, 2, 2] as Piece, berry2: ['nature', 9, 14, 2, 2] as Piece,
  houseA: ['house', 0, 0, 4, 3] as Piece, houseB: ['house', 19, 0, 4, 3] as Piece, houseC: ['house', 8, 0, 4, 3] as Piece, houseD: ['house', 12, 0, 4, 3] as Piece,
  crateBerry: ['house', 19, 14, 1, 1] as Piece, crateBread: ['house', 20, 14, 1, 1] as Piece, crate: ['house', 19, 15, 1, 1] as Piece,
  basketBlue: ['house', 16, 13, 1, 1] as Piece, basketGreen: ['house', 17, 13, 1, 1] as Piece, basketRed: ['house', 18, 13, 1, 1] as Piece,
  barrel: ['house', 18, 11, 1, 1] as Piece, sack: ['house', 21, 13, 1, 1] as Piece, sack2: ['house', 21, 14, 1, 1] as Piece,
  picket: ['house', 11, 5, 1, 1] as Piece, rail: ['house', 11, 7, 1, 1] as Piece,
  deadTrees: ['nature', 0, 5, 4, 3] as Piece, bareTree: ['nature', 4, 0, 2, 2] as Piece, twisted: ['nature', 6, 0, 2, 2] as Piece,
  stump: ['nature', 0, 8, 2, 2] as Piece, stump2: ['nature', 2, 8, 2, 2] as Piece, pines: ['nature', 0, 2, 4, 3] as Piece, treeCluster: ['nature', 4, 2, 4, 3] as Piece,
  rockPile: ['nature', 12, 5, 4, 3] as Piece, rockPileGray: ['nature', 16, 5, 4, 3] as Piece, rock: ['nature', 13, 8, 2, 2] as Piece,
  rockGray: ['nature', 16, 8, 2, 2] as Piece, pebble: ['nature', 15, 9, 1, 1] as Piece, pebbleGray: ['nature', 18, 9, 1, 1] as Piece,
  boulder: ['nature', 15, 10, 2, 2] as Piece, boulderGray: ['nature', 15, 14, 2, 2] as Piece,
};
type PieceName = keyof typeof P;
// small things scattered on the grass: bushes, flowers, tufts
const BITS: Piece[] = [
  ['nature', 0, 10, 1, 1], ['nature', 1, 10, 1, 1], ['nature', 2, 10, 1, 1], ['nature', 3, 10, 1, 1], ['nature', 6, 10, 1, 1],
  ['nature', 0, 11, 1, 1], ['nature', 1, 11, 1, 1], ['nature', 2, 11, 1, 1], ['nature', 3, 11, 1, 1], ['nature', 6, 11, 1, 1],
  ['floordetail', 0, 2, 1, 1], ['floordetail', 1, 2, 1, 1], ['floordetail', 2, 2, 1, 1], ['floordetail', 3, 2, 1, 1],
  ['floordetail', 5, 2, 1, 1], ['floordetail', 6, 2, 1, 1], ['floordetail', 7, 2, 1, 1],
];

export const COLS = Math.ceil(W / (T * TILE_K)), ROWS = Math.ceil(H / (T * TILE_K));

/** a seeded random (the same village every time) */
function rng(seed: number) { return () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff); }

/* ---- the village ---- */
function villageMap() {
  const dirt = new Set<string>(), water = new Set<string>(), k = (x: number, y: number) => x + ',' + y;
  const rect = (s: Set<string>, x0: number, y0: number, x1: number, y1: number) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) s.add(k(x, y)); };
  rect(dirt, 12, 5, 13, ROWS);          // the main path from the front up to the fields
  rect(dirt, 12, 5, COLS, 6);           // the road along the top, out to the fields (right)
  rect(dirt, 2, 10, 25, 11);            // the village street past the doors
  rect(water, -1, 13, 3, ROWS);         // a pond in the front-left corner
  const stamps: Stamp[] = [];
  // a band of trees along the top (behind the bars), big ones and small ones
  [[-1, -1, 'treeBig'], [2, 0, 'treeBigPink'], [5, -1, 'treeBig'], [8, 0, 'treeBig'], [11, -1, 'treeBigOrange'], [14, 0, 'treeBig'],
   [17, -1, 'treeBigPink'], [20, 0, 'treeBig'], [23, -1, 'treeBig'], [25, 1, 'treeBigOrange'],
   [0, 2, 'tree'], [4, 2, 'pine'], [7, 2, 'treeLight'], [10, 3, 'tree'], [15, 2, 'pine'], [18, 2, 'treeLight'], [21, 2, 'tree'], [23, 2, 'pine'],
   [1, 4, 'treeSmall'], [5, 4, 'berry'], [9, 4, 'treeSmall'], [16, 4, 'berry2'], [19, 3, 'treeSmall'], [22, 3, 'berry'],
  ].forEach(([x, y, n]) => stamps.push({ p: P[n as keyof typeof P], x: x as number, y: y as number }));
  // cottages along the street, and greenery between them
  // (drawn cottages in the shaded high-detail look; the tile pieces stay as their footprints)
  const home = (roof: string, wall = '#fff4dc') => () => cottage(46, roof, wall).canvas();
  stamps.push({ p: P.houseA, x: 1, y: 7, art: home('#e08a2e') }, { p: P.houseB, x: 6, y: 7, art: home('#4a7a5a', '#f2e4c8') },
    { p: P.houseD, x: 16, y: 7, art: home('#d9513d') }, { p: P.houseC, x: 21, y: 7, art: home('#2f7fc6') });
  stamps.push({ p: P.treePink, x: 10, y: 7 }, { p: P.berry, x: 14, y: 8 }, { p: P.tree, x: 25, y: 7 }, { p: P.treeSmall, x: 5, y: 13 },
    { p: P.tree, x: 15, y: 13 }, { p: P.berry2, x: 22, y: 14 }, { p: P.treeLight, x: 9, y: 14 }, { p: P.treeSmall, x: 25, y: 13 });
  // the grocer's goods by her door, the hunter's barrel and sacks, a few baskets
  [[25, 9, 'crateBerry'], [25, 8, 'crateBread'], [20, 9, 'basketRed'], [15, 9, 'barrel'], [15, 8, 'sack'], [5, 9, 'basketGreen'], [10, 9, 'crate'], [11, 9, 'basketBlue']]
    .forEach(([x, y, n]) => stamps.push({ p: P[n as keyof typeof P], x: x as number, y: y as number }));
  // a picket fence round the pond, a rail fence by the field road
  for (let x = 0; x <= 4; x++) stamps.push({ p: P.picket, x, y: 12 });
  for (let x = 23; x <= 26; x++) stamps.push({ p: P.rail, x, y: 4 });
  return { dirt, water, stamps, seed: 7 };
}

/* ---- battle fields and explore places ---- */
export type FieldKind = 'grass' | 'hill' | 'mud' | 'ridge' | 'den' | 'meadow' | 'forest';
const BAND: Record<FieldKind, PieceName[]> = {
  grass: ['treeBig', 'tree', 'treeBigOrange', 'treeLight', 'treeBig'], hill: ['treeBigPink', 'treePink', 'treeBig', 'treeLight'],
  mud: ['treeBig', 'tree', 'berry', 'treeLight'], ridge: ['rockPile', 'treeBig', 'rockPileGray', 'pine'],
  den: ['pines', 'deadTrees', 'pine', 'twisted', 'pines'], meadow: ['treeBig', 'treeBigPink', 'tree', 'treeLight'], forest: ['pines', 'treeCluster', 'pine', 'treeBig'],
};

/** a place for a battle (the fighters stand on a dirt clearing across the upper half; the command panel covers the
   rest) or an explore scene (trees along the top, a path along the front) */
export function tileFieldTexture(scene: Phaser.Scene, kind: FieldKind, use: 'battle' | 'explore'): string {
  return compose(scene, 'tiles:' + use + ':' + kind, () => {
    const dirt = new Set<string>(), water = new Set<string>(), stamps: Stamp[] = [], k = (x: number, y: number) => x + ',' + y;
    const rect = (s: Set<string>, x0: number, y0: number, x1: number, y1: number) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) s.add(k(x, y)); };
    const seed = [...(kind + use)].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) & 0xffff, 7), r = rng(seed);
    const pick = (a: PieceName[]) => a[Math.floor(r() * a.length)];
    const add = (n: PieceName, x: number, y: number) => stamps.push({ p: P[n], x, y });
    // the band of trees (or rocks) along the top
    for (let x = -2, i = 0; x < COLS + 1; i++) { const n = pick(BAND[kind]); add(n, x, i % 2 ? -1 : 0); x += P[n][3] - (r() < 0.5 ? 1 : 0); }
    if (use === 'battle') {
      rect(dirt, 1, 5, 25, 8); // the clearing the fighters stand on
      add(pick(BAND[kind]), -2, 3);
      if (kind === 'mud') { rect(water, 8, 2, 17, 3); rect(water, 19, 9, 24, 12); }
      if (kind === 'ridge') { add('rockGray', 6, 2); add('boulder', 15, 2); add('rock', 20, 2); }
      if (kind === 'den') { add('stump', 7, 2); add('stump2', 16, 2); add('twisted', 21, 2); }
      if (kind === 'hill') { add('treePink', 8, 2); add('berry2', 17, 2); }
      if (kind === 'grass' || kind === 'forest') { add('berry', 9, 2); add('treeSmall', 18, 2); }
    } else {
      rect(dirt, -1, 12, COLS, 13); // a path across the front
      add(pick(BAND[kind]), -2, 4); add(pick(BAND[kind]), COLS - 2, 5);
      if (kind === 'forest') { add('stump', 3, 9); add('pine', 23, 9); add('twisted', 12, 15); }
      else { rect(water, 21, 15, 26, ROWS); add('berry', 2, 9); add('treeSmall', 9, 15); }
    }
    const rocky: Piece[] = [P.pebble, P.pebbleGray];
    return { dirt, water, stamps, seed, dark: kind === 'den' || kind === 'forest', bits: kind === 'hill' || kind === 'meadow' ? 0.3 : 0.2, extraBits: kind === 'ridge' ? [...rocky, ...rocky, ...rocky] : [] };
  });
}

/** the field kind for a battle: from its id (f_grass → grass …), bosses in the dark wood, else the region's look */
export function battleKind(id: string, look: 'meadow' | 'forest'): FieldKind {
  const m = /^f_(grass|hill|mud|ridge|den)$/.exec(id);
  if (m) return m[1] as FieldKind;
  if (/boss/.test(id)) return 'den';
  return look === 'forest' ? 'forest' : 'grass';
}

/** a cosy room seen from above: a brick wall along the top, a skirting row, a plank floor */
const ROOM_WALL: [TSet, number, number] = ['floor', 1, 1];
const ROOM_SKIRT: [TSet, number, number] = ['floor', 1, 3];
const ROOM_FLOOR: [TSet, number, number] = ['water', 5, 13];
export function tileRoomTexture(scene: Phaser.Scene): string {
  return compose(scene, 'tiles:room', () => ({
    dirt: new Set<string>(), water: new Set<string>(), stamps: [], seed: 3, bits: 0,
    ground: (put, x, y) => { if (y < 9) put(...ROOM_WALL, x, y); else if (y === 9) put(...ROOM_SKIRT, x, y); else put(...ROOM_FLOOR, x, y); },
  }));
}

interface MapDef {
  dirt: Set<string>; water: Set<string>; stamps: Stamp[]; seed: number;
  dark?: boolean; bits?: number; extraBits?: Piece[];
  /** draws the ground itself instead of grass (rooms) */
  ground?: (put: Put, x: number, y: number, r: () => number) => void;
}
type Put = (set: TSet, sx: number, sy: number, x: number, y: number, w?: number, h?: number) => void;
const loaded = (scene: Phaser.Scene) => TILESETS.every(s => scene.textures.exists('na:tiles:' + s));

/** the village as a canvas texture (COLS × ROWS tiles at 1×; show it with setScale(TILE_K)); '' when the tilesets
   are not loaded */
export function tileVillageTexture(scene: Phaser.Scene): string {
  return compose(scene, 'tiles:village', villageMap);
}

function compose(scene: Phaser.Scene, key: string, make: () => MapDef): string {
  if (scene.textures.exists(key)) return key;
  if (!loaded(scene)) return '';
  const src = Object.fromEntries(TILESETS.map(s => [s, scene.textures.get('na:tiles:' + s).getSourceImage() as HTMLImageElement])) as Record<TSet, HTMLImageElement>;
  const c = document.createElement('canvas'); c.width = COLS * T; c.height = ROWS * T;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const put: Put = (set, sx, sy, x, y, w = 1, h = 1) => ctx.drawImage(src[set], sx * T, sy * T, w * T, h * T, x * T, y * T, w * T, h * T);
  const m = make(), r = rng(m.seed), grass = m.dark ? GRASS_DARK : GRASS, dirtBlob = m.dark ? DIRT_DARK : DIRT, bits = [...BITS, ...(m.extraBits ?? [])];
  const has = (s: Set<string>, x: number, y: number) => s.has(x + ',' + y);
  const blob = (b: Blob, s: Set<string>, x: number, y: number) => {
    const n = has(s, x, y - 1), so = has(s, x, y + 1), w = has(s, x - 1, y), e = has(s, x + 1, y);
    const col = !w ? 0 : !e ? 2 : 1, row = !n ? 0 : !so ? 2 : 1;
    if (col === 1 && row === 1 && b.inner) {
      if (!has(s, x - 1, y - 1)) return put(b.set, ...b.inner.tl, x, y);
      if (!has(s, x + 1, y - 1)) return put(b.set, ...b.inner.tr, x, y);
      if (!has(s, x - 1, y + 1)) return put(b.set, ...b.inner.bl, x, y);
      if (!has(s, x + 1, y + 1)) return put(b.set, ...b.inner.br, x, y);
    }
    put(b.set, b.x + col, b.y + row, x, y);
  };
  const free: [number, number][] = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (m.ground) { m.ground(put, x, y, r); continue; }
    const g = grass[Math.floor(r() * grass.length)];
    put('floor', g[0], g[1], x, y);
    if (m.water.has(x + ',' + y)) blob(POND, m.water, x, y);
    else if (m.dirt.has(x + ',' + y)) blob(dirtBlob, m.dirt, x, y);
    else free.push([x, y]);
  }
  // occupied by stamps (footprints): no flowers under houses and trees
  const busy = new Set<string>();
  for (const s of m.stamps) for (let y = 0; y < s.p[4]; y++) for (let x = 0; x < s.p[3]; x++) busy.add(s.x + x + ',' + (s.y + y));
  for (const [x, y] of free) if (!busy.has(x + ',' + y) && r() < (m.bits ?? 0.22)) { const b = bits[Math.floor(r() * bits.length)]; put(b[0], b[1], b[2], x, y); }
  // objects back to front, so lower ones overlap higher ones
  for (const s of [...m.stamps].sort((a, b) => a.y + a.p[4] - (b.y + b.p[4]))) {
    if (!s.art) { put(s.p[0], s.p[1], s.p[2], s.x, s.y, s.p[3], s.p[4]); continue; }
    const c = s.art(), bx = (s.x + s.p[3] / 2) * T, by = (s.y + s.p[4]) * T;
    ctx.fillStyle = 'rgba(23,50,58,0.18)'; ctx.beginPath(); ctx.ellipse(bx, by - 1, c.width * 0.48, 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.drawImage(c, Math.round(bx - c.width / 2), by - c.height);
  }
  scene.textures.addCanvas(key, c)!.setFilter(Phaser.Textures.FilterMode.NEAREST);
  return key;
}
