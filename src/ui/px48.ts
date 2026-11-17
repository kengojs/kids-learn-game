/* High-detail pixel sprites (GDD §12): 48 × 48 characters, 48 × 48 equipment icons, buildings of any size.
   Instead of writing every pixel, a sprite is a stack of simple shapes (ellipses, polygons, lines) in materials.
   Each material has a 5-step colour ramp [outline, deep shade, shade, base, light] — a named ramp below, or any
   '#rrggbb', which gets a hue-shifted ramp (shadows lean blue-purple, light leans warm yellow, like hand-painted
   pixel art). The engine then:
   - shades every shape as if lit from the upper left (a sphere for ellipses, a cylinder for polygons), so each part
     gets 4 tones and a highlight instead of 2–3 flat colours;
   - draws a dark line of the lower shape where a new shape overlaps a different material (inner outlines);
   - outlines the silhouette with the darkest tone of the touching material (coloured outline, not pure black);
   - finally stamps hand-placed detail pixels (eyes, mouths, sparkles). */

type Ramp = [string, string, string, string, string];
export const RAMPS: Record<string, Ramp> = {
  skin: ['#6e3426', '#c4735a', '#e59d7c', '#ffcfab', '#fff0dd'],
  hair: ['#2e160d', '#5c2c19', '#7d3f22', '#a85a30', '#d08650'],
  robe: ['#18245a', '#2a3f8f', '#3a5cbf', '#5585e0', '#94bcff'],
  gold: ['#5a3606', '#a66d0d', '#df9f22', '#ffd257', '#fff2ad'],
  white: ['#454a5e', '#9aa3b8', '#cfd6e3', '#f2f5fa', '#ffffff'],
  boot: ['#2a1409', '#4f2a14', '#6e3c1c', '#8f5228', '#b8763f'],
  leather: ['#2a1409', '#5a3018', '#7a4521', '#9c5c2c', '#c08048'],
  wood: ['#2e1a0c', '#5c3618', '#80502a', '#a46c3a', '#c99058'],
  red: ['#420c12', '#851922', '#b82a31', '#e04a45', '#ff8f80'],
  dress: ['#1d2f55', '#2f4d86', '#3f68b0', '#5b88d0', '#9fc0f0'],
  wicker: ['#3b220c', '#7a4a1c', '#a8692a', '#cf8e40', '#efbb6a'],
  pink: ['#6a2638', '#bd5675', '#e2849e', '#ffafc2', '#ffe2ea'],
  snout: ['#6a2638', '#b04566', '#d06b88', '#ef93ab', '#ffc6d4'],
  brick: ['#3a1206', '#762a12', '#a33c1c', '#cc5530', '#ef8a5c'],
  mortar: ['#5a4a3c', '#9c8a76', '#c4b39c', '#e3d6c2', '#f7efe2'],
  steel: ['#1e2433', '#4a5570', '#7a87a3', '#b4c0d6', '#f0f6ff'],
  leaf: ['#123a1c', '#21622e', '#33893c', '#55b24c', '#a6e07a'],
  ink: ['#120c18', '#1e1626', '#2b2034', '#3a2c44', '#5a4866'],
};

/* ---- hue-shifted ramps for any colour ---- */
function hsl(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hex(h: number, s: number, l: number) {
  s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [r, g, b].map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
}
const toward = (h: number, t: number, a: number) => { const d = ((t - h + 540) % 360) - 180; return (h + d * a + 360) % 360; };
const rampCache = new Map<string, Ramp>();
/** the ramp for a material: a named one, or one made from a base colour */
export function rampOf(m: string): Ramp {
  if (RAMPS[m]) return RAMPS[m];
  let r = rampCache.get(m);
  if (r) return r;
  const [h, s0, l] = hsl(m), grey = s0 < 0.08;
  const s = l > 0.75 ? s0 * 0.42 : s0; // pale colours (cream, white fur) keep soft greyish shadows, not orange ones
  r = [
    hex(grey ? 250 : toward(h, 255, 0.3), grey ? 0.18 : Math.min(1, s * 0.9 + 0.12), l * 0.3),
    hex(grey ? 245 : toward(h, 255, 0.18), grey ? 0.12 : Math.min(1, s + 0.06), l * 0.58),
    hex(grey ? 240 : toward(h, 255, 0.08), grey ? 0.08 : s, l * 0.8),
    m,
    hex(grey ? 50 : toward(h, 55, 0.22), grey ? 0.15 : s0 * 0.92, l + (1 - l) * 0.5),
  ];
  rampCache.set(m, r);
  return r;
}

interface Px { m: string; l: number; s: number }
/** flat = one tone for the whole shape; bias = lighter (+) or darker (−) overall; sep = the tone of the line this shape
   leaves on a different material below it (1 = deep shade, 2 = soft shadow, 3 = none) */
interface Opts { flat?: number; bias?: number; sep?: number }
type Test = (x: number, y: number) => boolean;
type Light = (x: number, y: number) => number; // −1 … 1, 1 = facing the light
type Mat = string | ((x: number, y: number) => string);

const LV = { x: -0.5, y: -0.62, z: 0.6 }; // light from the upper left, a bit in front
export const lit = (nx: number, ny: number) => { const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)); return nx * LV.x + ny * LV.y + nz * LV.z; };
const level = (v: number) => (v > 0.86 ? 4 : v > 0.5 ? 3 : v > 0.12 ? 2 : 1);
/* the 'hard' look (64-px sample, like the reference picture): big flat lit faces, one clear shadow tone, a small
   highlight, inner lines in the material's outline tone, and one dark ink line round the whole figure */
const hardLevel = (v: number) => (v > 0.9 ? 4 : v > 0.22 ? 3 : 1);
export interface Style { hard?: boolean; ink?: string }

export class Px48 {
  private g: Px[] | (Px | null)[];
  private dots: [number, number, string][] = [];
  private sid = 0;
  /** later shapes are drawn shrunk by `k` towards (ox, oy) — the same drawing makes a smaller creature */
  private k = 1; private ox = 24; private oy = 47;
  constructor(readonly w = 48, readonly h = 48, readonly style: Style = {}) { this.g = Array(w * h).fill(null); }
  private at(x: number, y: number) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? null : this.g[y * this.w + x]; }
  scale(k: number, ox = this.w / 2, oy = this.h - 1) { this.k = k; this.ox = ox; this.oy = oy; return this; }
  private inv(x: number, y: number): [number, number] { return [this.ox + (x - this.ox) / this.k, this.oy + (y - this.oy) / this.k]; }

  /** fill every pixel that passes `test` with material `m` (or m(x, y)), shaded by `light` */
  shape(test: Test, m: Mat, light: Light, opts: Opts = {}) {
    const id = ++this.sid, mine = new Set<number>();
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const [sx, sy] = this.inv(x + 0.5, y + 0.5);
      if (!test(sx, sy)) continue;
      const mat = typeof m === 'string' ? m : m(Math.floor(sx), Math.floor(sy));
      if (!mat) continue;
      this.g[y * this.w + x] = { m: mat, l: opts.flat ?? (this.style.hard ? hardLevel : level)(light(sx, sy) + (opts.bias ?? 0)), s: id };
      mine.add(y * this.w + x);
    }
    if (opts.sep === 3) return this;
    // inner outline: older pixels of another material right next to this shape get their deep shade
    for (const i of mine) {
      const x = i % this.w, y = (i / this.w) | 0, me = this.g[i]!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const j = (y + dy) * this.w + (x + dx), q = this.at(x + dx, y + dy);
        if (q && !mine.has(j) && q.s !== id && q.m !== me.m) q.l = Math.min(q.l, this.style.hard && (opts.sep ?? 1) === 1 ? 0 : opts.sep ?? 1);
      }
    }
    return this;
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, m: Mat, clip: Test = () => true, opts: Opts = {}) {
    return this.shape((x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 && clip(x, y), m, (x, y) => lit((x - cx) / rx, (y - cy) / ry), opts);
  }
  /** a polygon shaded like a cylinder standing up (rounded left to right) */
  poly(pts: [number, number][], m: Mat, clip: Test = () => true, opts: Opts = {}) {
    const inside: Test = (x, y) => {
      let c = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
      }
      return c && clip(x, y);
    };
    const minX = Math.min(...pts.map(p => p[0])), maxX = Math.max(...pts.map(p => p[0]));
    const span = (y: number) => { let a = 1e9, b = -1e9; for (let x = Math.floor(minX); x <= maxX; x += 0.5) if (inside(x + 0.25, y)) { a = Math.min(a, x); b = Math.max(b, x + 0.5); } return [a, b]; };
    const top = Math.min(...pts.map(p => p[1])), bot = Math.max(...pts.map(p => p[1]));
    return this.shape(inside, m, (x, y) => { const [a, b] = span(y); const nx = ((x - a) / Math.max(1, b - a)) * 2 - 1; return lit(nx * 0.95, ((y - top) / Math.max(1, bot - top)) * 0.5 - 0.15); }, opts);
  }
  /** a box, lit as a flat face (bias sets how bright) */
  rect(x0: number, y0: number, x1: number, y1: number, m: Mat, opts: Opts = {}) {
    return this.shape((x, y) => x >= x0 && x < x1 && y >= y0 && y < y1, m, () => 0.6, opts);
  }
  /** a thick line (sticks, handles, blades) */
  line(x0: number, y0: number, x1: number, y1: number, r: number, m: Mat, opts: Opts = {}) {
    const dx = x1 - x0, dy = y1 - y0, len2 = dx * dx + dy * dy || 1;
    return this.shape((x, y) => { const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / len2)); return Math.hypot(x - x0 - t * dx, y - y0 - t * dy) <= r; },
      m, (x, y) => { const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / len2)); const d = ((x - x0 - t * dx) * -dy + (y - y0 - t * dy) * dx) / Math.sqrt(len2) / r; return lit(-d * 0.9, 0); }, opts);
  }
  /** hand-placed pixels, drawn last */
  dot(x: number, y: number, c: string) {
    const fx = this.ox + (x + 0.5 - this.ox) * this.k, fy = this.oy + (y + 0.5 - this.oy) * this.k;
    this.dots.push([Math.floor(fx), Math.floor(fy), c]); return this;
  }
  dotsAt(c: string, ...xy: [number, number][]) { xy.forEach(([x, y]) => this.dot(x, y, c)); return this; }

  /** the finished sprite on its own canvas */
  canvas(): HTMLCanvasElement {
    const c = document.createElement('canvas'); c.width = this.w; c.height = this.h;
    const ctx = c.getContext('2d')!;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const p = this.at(x, y);
      if (p) { ctx.fillStyle = rampOf(p.m)[p.l]; ctx.fillRect(x, y, 1, 1); continue; }
      // silhouette outline in the darkest tone of the touching material (down / sideways first, so feet read well)
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const q = this.at(x + dx, y + dy);
        if (q) { ctx.fillStyle = this.style.ink ?? rampOf(q.m)[0]; ctx.fillRect(x, y, 1, 1); break; }
      }
    }
    for (const [x, y, col] of this.dots) { ctx.fillStyle = col; ctx.fillRect(x, y, 1, 1); }
    return c;
  }
}

/* ---- faces ---- */
interface FaceOpts { mouth?: boolean | 'w' | 'grin' | 'o'; iris?: string; angry?: boolean; small?: boolean; blush?: boolean; closed?: boolean }
/** two eyes with a shine (3 × 5, or 2 × 3 when small), blush and a mouth; eyes at cx ± gap */
export function face(p: Px48, cx: number, ey: number, gap = 5, o: FaceOpts = {}) {
  const iris = o.iris ?? '#4a3a9a', w = o.small ? 2 : 3, hgt = o.small ? 3 : 5;
  const eyes = [cx - gap, cx + gap - w + 1];
  eyes.forEach((ex, side) => {
    if (o.closed) { for (let dx = 0; dx < w + 1; dx++) p.dot(ex + dx - (side ? 0 : 1), ey + 2 + (dx === 0 || dx === w ? 0 : 1), '#22172e'); return; }
    for (let dy = 0; dy < hgt; dy++) for (let dx = 0; dx < w; dx++) p.dot(ex + dx, ey + dy, dy >= hgt - 2 && !o.small ? iris : dy >= hgt - 1 ? iris : '#22172e');
    p.dot(side ? ex + w - 1 : ex, ey, '#ffffff');
    if (!o.small) p.dot(side ? ex + 1 : ex + 1, ey, '#ffffff').dot(side ? ex + w - 1 : ex, ey + 1, '#ffffff');
    if (o.angry) { // brows slanting down to the nose, the inner top of the eye cut away
      const inner = side ? ex : ex + w - 1, n = w + 2;
      p.dot(inner, ey, '#22172e');
      for (let i = 0; i < n; i++) { const low = side ? i < n / 2 : i >= n / 2; p.dot(ex - 1 + i, ey - (low ? 1 : 2), '#22172e'); }
    }
  });
  if (o.blush !== false) p.dotsAt('#ff8f9a', [cx - gap - 2, ey + hgt + 1], [cx - gap - 1, ey + hgt + 1], [cx + gap + 1, ey + hgt + 1], [cx + gap + 2, ey + hgt + 1]);
  const my = ey + hgt + 1;
  if (o.mouth === 'w') p.dotsAt('#7a2a36', [cx - 2, my], [cx - 1, my + 1], [cx, my], [cx + 1, my + 1], [cx + 2, my]);
  else if (o.mouth === 'grin') p.dotsAt('#7a2a36', [cx - 2, my], [cx - 1, my + 1], [cx, my + 1], [cx + 1, my + 1], [cx + 2, my]).dotsAt('#ffffff', [cx - 1, my], [cx + 1, my]);
  else if (o.mouth === 'o') p.dotsAt('#7a2a36', [cx, my], [cx - 1, my + 1], [cx + 1, my + 1], [cx, my + 2]);
  else if (o.mouth !== false) p.dotsAt('#9c3a36', [cx - 1, my], [cx, my + 1], [cx + 1, my]);
}

/* ================= people ================= */
type Hair = 'short' | 'long' | 'bun' | 'none' | 'spiky';
interface Person {
  skin?: string; hair: string; style: Hair; top: string; trim?: string; skirt?: boolean; pants?: string; boots?: string;
  apron?: string; belt?: string; beard?: string; glasses?: boolean; face?: FaceOpts;
  back?: (p: Px48) => void; hold?: (p: Px48) => void; hat?: (p: Px48) => void; extra?: (p: Px48) => void;
}
function person(o: Person) {
  const p = new Px48(), cx = 24, skin = o.skin ?? 'skin', boots = o.boots ?? 'boot';
  o.back?.(p);
  if (o.style === 'long' || o.style === 'bun') p.ellipse(cx, 23, 13, 12.5, o.hair, (_x, y) => y < 34);   // hair down the back
  p.ellipse(19.5, 44.8, 3.4, 2.2, boots).ellipse(28.5, 44.8, 3.4, 2.2, boots);
  if (!o.skirt) p.rect(18, 39, 23, 45, o.pants ?? 'leather').rect(25, 39, 30, 45, o.pants ?? 'leather');
  if (o.skirt) p.poly([[17.5, 28], [30.5, 28], [35.5, 44], [12.5, 44]], (x, y) => (o.trim && y >= 42 ? o.trim : o.top));
  else p.poly([[17, 28], [31, 28], [32.5, 41], [15.5, 41]], (x, y) => (o.trim && y >= 39.5 ? o.trim : o.top));
  if (o.apron) p.poly([[20, 31], [28, 31], [30, 43], [18, 43]], o.apron);
  if (o.belt) p.rect(16, 35, 32, 37, o.belt, { bias: 0.2 });
  p.ellipse(cx, 28.6, 6.2, 2.4, o.trim ?? 'white');                                                    // collar
  p.ellipse(14.4, 33.5, 3.1, 5.2, o.top).ellipse(33.6, 33.5, 3.1, 5.2, o.top);                          // arms
  p.ellipse(13.4, 38.8, 2.5, 2.3, skin).ellipse(34.6, 38.8, 2.5, 2.3, skin);                            // hands
  o.hold?.(p);
  if (o.style === 'short' || o.style === 'spiky') p.ellipse(cx, 16.5, 13, 11, o.hair, (_x, y) => y < 26);
  p.ellipse(cx, 19.5, 10.8, 9.9, skin, () => true, { bias: 0.38 });                                     // face
  if (o.style !== 'none') {
    const fringe = o.style === 'spiky'
      ? (x: number, y: number) => y < 11.5 + ((Math.floor(x) % 4) < 2 ? 3 : 0) + (Math.abs(x - cx) > 8 ? 4.5 : 0)
      : (x: number, y: number) => y < 12.6 + ((Math.floor(x) % 5) < 2 ? 2.4 : 0) + (Math.abs(x - cx) > 8 ? 4 : 0);
    p.ellipse(cx, 14.5, 12.4, 9.2, o.hair, fringe, { sep: 2 });
    const lock = o.style === 'long' ? 9 : 6.2;
    p.ellipse(13.6, 20.5 + (lock - 6.2) * 0.6, 2.3, lock, o.hair, () => true, { sep: 2 }).ellipse(34.4, 20.5 + (lock - 6.2) * 0.6, 2.3, lock, o.hair, () => true, { sep: 2 });
    if (o.style === 'bun') p.ellipse(cx, 5.5, 5, 4.2, o.hair);
  }
  o.hat?.(p);
  face(p, cx, 18, 5, o.face);
  if (o.beard) {
    p.poly([[15, 21], [33, 21], [31, 31], [24, 35], [17, 31]], o.beard, (x, y) => !(y < 26 && Math.abs(x - cx) < 6) && !(y < 25.5 && Math.abs(x - cx) < 4.5), { sep: 2 });
    p.ellipse(cx, 25.2, 4.6, 1.5, o.beard, () => true, { sep: 3 });                                    // moustache
  }
  if (o.glasses) {
    for (const ex of [19, 27]) { for (let i = -1; i < 4; i++) p.dot(ex + i, 17, '#5a4a60').dot(ex + i, 23, '#5a4a60'); for (let j = 17; j <= 23; j++) p.dot(ex - 1, j, '#5a4a60').dot(ex + 3, j, '#5a4a60'); }
    p.dot(23, 19, '#5a4a60').dot(24, 19, '#5a4a60').dot(25, 19, '#5a4a60');
  }
  o.extra?.(p);
  return p;
}

const STAR_WAND = (p: Px48) => {
  p.line(37.5, 41.5, 41.5, 23.5, 0.9, 'wood');
  p.ellipse(34.6, 38.8, 2.6, 2.4, 'skin');
  p.shape((x, y) => Math.abs(x - 41.5) + Math.abs(y - 21.5) <= 3.4 && (Math.abs(x - 41.5) < 1.2 || Math.abs(y - 21.5) < 1.2 || Math.abs(x - 41.5) + Math.abs(y - 21.5) <= 2.1), 'gold', (x, y) => lit((x - 41.5) / 3, (y - 21.5) / 3));
};
/** the hero: short hair (colour per avatar), blue robe with gold hem, a red travelling cape, a star wand */
function hero(hair: string, style: Hair = 'short', extraHair?: (p: Px48) => void) {
  const p = person({
    hair, style, hat: extraHair, top: 'robe', trim: 'gold', belt: 'leather', pants: '#3a3550',
    back: q => q.poly([[15, 27], [33, 27], [38.5, 45.5], [9.5, 45.5]], '#c4363a', (x, y) => !(y > 44 && Math.floor(x) % 4 === 0)),
    hold: STAR_WAND,
    extra: q => { q.dotsAt('#fff6c8', [41, 18], [44, 21], [38, 21]); q.dotsAt(RAMPS.gold[4], [24, 35]); },
  });
  return p;
}
export const heroSprite = () => hero('hair');

/** Little Red Riding Hood: red hood and cape, blue dress, white apron, a basket */
export function redHoodSprite() {
  const p = new Px48(), cx = 24;
  p.poly([[12.5, 22], [35.5, 22], [39.5, 45], [8.5, 45]], 'red');                // cape, behind
  p.ellipse(19.5, 44.8, 3.4, 2.2, 'boot').ellipse(28.5, 44.8, 3.4, 2.2, 'boot');
  p.poly([[17.5, 29.5], [30.5, 29.5], [34, 44], [14, 44]], 'dress');
  p.poly([[20.5, 32], [27.5, 32], [29.5, 43], [18.5, 43]], 'white');
  p.ellipse(15.8, 33.5, 2.8, 4.4, 'white').ellipse(12.8, 38.4, 2.4, 2.3, 'skin');
  // basket in her left hand (our right): wicker bowl, handle, a cloth with a cake
  p.shape((x, y) => { const d = Math.hypot((x - 36) / 4.6, (y - 37.5) / 4.6); return d <= 1 && d >= 0.72 && y < 38; }, 'wood', (x, y) => lit((x - 36) / 5, (y - 36) / 5));
  p.ellipse(36, 39.6, 5.4, 2, 'white', (_x, y) => y < 40);
  p.ellipse(36, 40.5, 5.6, 4, 'wicker', (_x, y) => y >= 39.5);
  p.ellipse(31.6, 37.6, 2.4, 2.3, 'skin');
  p.ellipse(cx, 19.5, 10.6, 9.8, 'skin', () => true, { bias: 0.38 });
  p.ellipse(cx, 15, 11, 7.5, 'hair', (x, y) => y < 13.5 + ((Math.floor(x) % 4) < 2 ? 1.8 : 0), { sep: 2 });
  // the hood: frames the face, open in front
  p.shape((x, y) => ((x - cx) / 14) ** 2 + ((y - 18.5) / 13) ** 2 <= 1 && !(((x - cx) / 10.4) ** 2 + ((y - 21.5) / 10.2) ** 2 <= 1 && y > 11.5) && y < 31,
    'red', (x, y) => lit((x - cx) / 14, (y - 18.5) / 13));
  p.poly([[21, 29], [24, 31], [21, 33]], 'red').poly([[27, 29], [24, 31], [27, 33]], 'red'); // bow at the chin
  face(p, cx, 19);
  p.dotsAt('#fff1c9', [34, 37], [35, 37], [36, 37], [37, 37], [34, 36], [37, 36]); // cake top in the basket
  p.dotsAt('#e04a45', [35, 35], [36, 35]); // cherry
  return p;
}

/* village people */
const mom = () => person({ hair: '#8a4a2a', style: 'long', top: '#e8739a', skirt: true, trim: '#b44d73', apron: 'white', face: { mouth: 'w' } });
const grocer = () => person({
  hair: '#4a2c18', style: 'short', top: '#f0a040', apron: '#5cb85c', pants: '#6a5040',
  hat: p => { p.ellipse(24, 10.5, 11.5, 5.6, '#5cb85c', (_x, y) => y < 12.5); p.rect(13, 10, 35, 12.5, (x) => (Math.floor(x) % 4 < 2 ? 'white' : '#5cb85c'), { sep: 2 }); p.ellipse(31, 12.6, 7, 1.6, '#3f8f45'); },
  face: { mouth: 'grin' },
});
const grandma = () => person({
  hair: '#d5d9e0', style: 'bun', top: '#8a6fd6', skirt: true, trim: '#5f47a8', glasses: true,
  back: p => p.poly([[14, 27], [34, 27], [36, 35], [12, 35]], '#e3b3c8'), // shawl
  hold: p => { p.line(36, 46, 36.5, 30, 0.9, 'wood'); p.ellipse(35.5, 29.5, 2, 1.6, 'wood'); },
  face: { mouth: 'w' },
});
const chief = () => person({
  hair: '#d8dce4', style: 'short', top: '#4f9a62', skirt: true, trim: 'gold', beard: '#eef0f4', belt: 'gold',
  hold: p => { p.rect(30, 34, 39, 41, '#c4462c', { bias: 0.1 }); p.rect(31, 35, 38, 40, '#f5ecd6', { sep: 3 }); p.ellipse(34.6, 38.8, 2.4, 2.2, 'skin'); },
  face: { mouth: false },
});
const smith = () => person({
  hair: '#7a4a2a', style: 'spiky', top: '#d98a5a', apron: '#4c8a3c', pants: '#4a3a30', belt: 'leather',
  hold: p => { p.line(36, 41, 39, 28, 1, 'wood'); p.rect(35, 25, 44, 30, 'steel', { bias: 0.1 }); p.ellipse(35.2, 38.8, 2.6, 2.4, 'skin'); },
  extra: p => p.dotsAt(RAMPS.leather[1], [20, 26], [21, 27], [27, 27], [28, 26]),
  face: { mouth: 'grin' },
});

/* ================= animals ================= */
interface Canine { fur: string; belly: string; inner?: string; eye?: string; angry?: boolean; k?: number; fox?: boolean; tailTip?: string; extra?: (p: Px48) => void }
/** wolves and foxes: sitting, facing us, a tail curling out to the right */
function canine(o: Canine) {
  const p = new Px48(), cx = 24;
  if (o.k) p.scale(o.k);
  // tail
  if (o.fox) {
    p.poly([[30, 44], [37, 38], [42, 28], [45, 20], [47, 30], [44, 41], [36, 46]], o.fur);
    p.poly([[43, 25], [45, 20], [47, 28], [46, 31]], o.tailTip ?? o.belly, () => true, { sep: 2 });
  } else p.poly([[30, 44], [38, 40], [42, 33], [44, 36], [41, 43], [33, 46]], o.fur);
  p.ellipse(cx, 37, 11, 8.6, o.fur);                                              // body
  p.ellipse(cx, 37.5, 5.4, 7, o.belly, () => true, { sep: 2 });                    // chest fluff
  p.poly([[16.5, 36], [21.5, 36], [21.5, 45], [16.5, 45]], o.fur).poly([[26.5, 36], [31.5, 36], [31.5, 45], [26.5, 45]], o.fur);
  p.ellipse(19, 45.2, 3.2, 1.8, o.belly).ellipse(29, 45.2, 3.2, 1.8, o.belly);   // paws
  for (const s of [-1, 1]) {
    const ex = cx + s * 9.5;
    p.poly([[cx + s * 13.5, 17], [cx + s * 12, o.fox ? 1.5 : 3], [cx + s * 4.5, 10]], o.fur);
    p.poly([[cx + s * 12, 14], [cx + s * 11.5, o.fox ? 5 : 6.5], [cx + s * 7, 10.5]], o.inner ?? '#e7a0a8', () => true, { sep: 2 });
    void ex;
  }
  p.ellipse(cx, 18.5, 13, 10.2, o.fur, () => true, { bias: 0.08 });              // head
  p.poly([[11, 20], [14, 27], [18, 24]], o.fur).poly([[37, 20], [34, 27], [30, 24]], o.fur); // cheek tufts
  p.ellipse(cx, 24, 7.6, 5.4, o.belly, () => true, { sep: 2 });                   // muzzle
  p.ellipse(cx, 21, 2.8, 1.8, '#3a2a3a', () => true, { sep: 3 });                 // nose
  face(p, cx, 13, 6, { iris: o.eye ?? '#4a3a9a', angry: o.angry, blush: false, mouth: false });
  p.dotsAt('#3a2a3a', [cx, 23], [cx, 24], [cx - 1, 25], [cx - 2, 25], [cx - 3, 24], [cx + 1, 25], [cx + 2, 25], [cx + 3, 24]);
  if (o.angry) p.dotsAt('#ffffff', [cx - 2, 26], [cx + 2, 26]);                    // fangs
  o.extra?.(p);
  return p;
}
const flame = (p: Px48, x: number, y: number, s = 1) => {
  p.poly([[x - 3 * s, y + 3 * s], [x - 2 * s, y - 2 * s], [x, y - 6 * s], [x + 2 * s, y - 2 * s], [x + 3 * s, y + 3 * s]], '#f07a2a', () => true, { sep: 3 });
  p.poly([[x - 1.5 * s, y + 2.5 * s], [x, y - 3 * s], [x + 1.5 * s, y + 2.5 * s]], '#ffd23c', () => true, { sep: 3 });
};

interface Bunny { fur: string; belly?: string; angry?: boolean; extra?: (p: Px48) => void; k?: number }
function bunny(o: Bunny) {
  const p = new Px48(), cx = 24;
  if (o.k) p.scale(o.k);
  p.ellipse(cx, 38, 10.5, 8.4, o.fur);
  p.ellipse(cx, 40, 6, 5.4, o.belly ?? '#fff1d6', () => true, { sep: 2 });
  p.ellipse(17.5, 45.3, 4.2, 2, o.fur).ellipse(30.5, 45.3, 4.2, 2, o.fur);
  p.ellipse(15.8, 37, 2.4, 3.2, o.fur).ellipse(32.2, 37, 2.4, 3.2, o.fur);
  p.ellipse(18.5, 10, 3.5, 9.5, o.fur).ellipse(29.5, 10, 3.5, 9.5, o.fur);
  p.ellipse(18.5, 11, 1.6, 6.5, '#ffafc2', () => true, { sep: 2 }).ellipse(29.5, 11, 1.6, 6.5, '#ffafc2', () => true, { sep: 2 });
  p.ellipse(cx, 24, 11.5, 9.3, o.fur, () => true, { bias: 0.22 });
  face(p, cx, 21, 5, { angry: o.angry, mouth: 'w' });
  p.dotsAt('#e2849e', [cx, 26], [cx - 1, 26 - 0]);
  o.extra?.(p);
  return p;
}

interface Pig { skin?: string; snout?: string; angry?: boolean; hat?: (p: Px48) => void; extra?: (p: Px48) => void; front?: (p: Px48) => void }
/** the three little pigs, their mama and the mud pig */
function pig(o: Pig) {
  const p = new Px48(), cx = 24, skin = o.skin ?? 'pink', sn = o.snout ?? 'snout';
  p.ellipse(18.5, 44.6, 3.4, 2.3, sn).ellipse(29.5, 44.6, 3.4, 2.3, sn);
  p.ellipse(cx, 37.5, 10.5, 7.8, skin, () => true, { bias: 0.15 });
  p.ellipse(cx, 39, 5.5, 4.5, sn, () => true, { flat: 3, sep: 2 });
  o.front?.(p);
  p.ellipse(14.2, 37, 2.6, 3.4, skin).ellipse(33.8, 37, 2.6, 3.4, skin);
  p.poly([[10, 13], [11.5, 3.5], [18.5, 9]], skin).poly([[38, 13], [36.5, 3.5], [29.5, 9]], skin);
  p.ellipse(cx, 20.5, 14.5, 11.5, skin, () => true, { bias: 0.15 });
  p.ellipse(cx, 25, 6.2, 4.2, sn, () => true, { bias: 0.2 });
  o.hat?.(p);
  face(p, cx, 17, 7, { mouth: false, angry: o.angry });
  p.dotsAt(rampOf(sn)[0], [21, 24], [22, 24], [21, 25], [22, 25], [26, 24], [27, 24], [26, 25], [27, 25]);
  p.dotsAt(rampOf(skin)[1], [22, 30], [23, 31], [24, 31], [25, 31], [26, 30]);
  o.extra?.(p);
  return p;
}
const brickHelm = (p: Px48) => {
  p.ellipse(24, 15.5, 15, 9.6, (x, y) => { const row = Math.floor((y - 6) / 3), off = row % 2 ? 3 : 0; return (y - 6) % 3 === 2 || (x + off) % 6 === 0 ? 'mortar' : 'brick'; }, (_x, y) => y < 13.5);
  p.ellipse(24, 13.6, 15.2, 1.5, 'brick');
};
export const brickPigSprite = () => pig({ hat: brickHelm });

/* ================= monsters ================= */
function sheep() {
  const p = new Px48(), cx = 24, wool = '#f4f1ea', fc = '#5a5266';
  p.line(19, 40, 19, 46, 1.5, fc).line(29, 40, 29, 46, 1.5, fc);
  for (const [x, y, rx, ry] of [[24, 35, 13, 8.5], [13, 31, 5, 5], [35, 31, 5, 5], [15.5, 39.5, 5, 4], [32.5, 39.5, 5, 4], [24, 41, 7, 4]] as const) p.ellipse(x, y, rx, ry, wool, () => true, { sep: 2 });
  p.ellipse(13, 21, 4, 2, fc).ellipse(35, 21, 4, 2, fc);
  p.ellipse(cx, 23, 8, 8.8, fc, () => true, { bias: 0.15 });
  for (const [x, y, r] of [[24, 14, 6.5], [18.5, 15.5, 3.5], [29.5, 15.5, 3.5]] as const) p.ellipse(x, y, r, r * 0.75, wool, () => true, { sep: 2 });
  for (const ex of [20, 28]) p.dotsAt('#ffffff', [ex - 1, 20], [ex, 20], [ex + 1, 21], [ex + 1, 22], [ex, 23], [ex - 1, 22], [ex, 21]); // dizzy swirls
  p.dotsAt('#ffd257', [10, 9], [11, 8], [38, 9], [37, 8], [24, 6]);                // little stars round the head
  p.dotsAt('#2b1d2a', [23, 28], [24, 28], [25, 28]);
  return p;
}
function frog(skin: string, belly: string, extra?: (p: Px48) => void) {
  const p = new Px48(), cx = 24;
  p.ellipse(12, 45, 5.5, 2, skin).ellipse(36, 45, 5.5, 2, skin);
  p.ellipse(cx, 37, 15, 9, skin);
  p.ellipse(cx, 39.5, 9, 5.5, belly, () => true, { sep: 2 });
  for (const ex of [15, 33]) p.ellipse(ex, 24.5, 5.6, 5.4, skin);
  p.ellipse(cx, 31, 14.5, 8, skin, () => true, { bias: 0.1 });
  for (const ex of [15, 33]) {
    p.ellipse(ex, 24.2, 3.6, 3.5, 'white', () => true, { sep: 2 });
    p.dotsAt('#22172e', [ex - 1, 24], [ex, 24], [ex - 1, 25], [ex, 25], [ex, 26], [ex - 1, 26]).dot(ex - 1, 24, '#ffffff');
  }
  for (let x = 17; x <= 31; x++) p.dot(x, 34 + (Math.abs(x - 24) < 5 ? 1 : 0), rampOf(skin)[0]);
  p.dotsAt('#ff8f9a', [12, 32], [13, 32], [35, 32], [36, 32]);
  extra?.(p);
  return p;
}
function bull() {
  const p = new Px48(), cx = 24, fur = '#8a5530';
  p.poly([[14, 38], [20, 38], [20, 46], [14, 46]], fur).poly([[28, 38], [34, 38], [34, 46], [28, 46]], fur);
  p.rect(14, 44.5, 20, 46.5, '#3a2a2a').rect(28, 44.5, 34, 46.5, '#3a2a2a');
  p.ellipse(cx, 36, 14, 9, fur);
  p.ellipse(cx, 37, 7, 6, '#c98b4e', () => true, { sep: 2 });
  for (const s of [-1, 1]) p.poly([[cx + s * 9, 15], [cx + s * 17, 11], [cx + s * 20, 3], [cx + s * 21.5, 8], [cx + s * 17.5, 15], [cx + s * 10, 18]], '#f2e6c8');
  p.ellipse(11, 20, 3.6, 2, fur).ellipse(37, 20, 3.6, 2, fur);
  p.ellipse(cx, 20, 11, 9.5, fur, () => true, { bias: 0.1 });
  p.ellipse(cx, 26, 7.5, 4.6, '#e9b48a', () => true, { sep: 2 });
  p.shape((x, y) => (x - cx) ** 2 / 9 + (y - 29.5) ** 2 / 2.4 <= 1 && y > 28.5, 'gold', (x, y) => lit((x - cx) / 3, 0.5)); // nose ring
  face(p, cx, 16, 5, { angry: true, blush: false, mouth: false, iris: '#c83030' });
  p.dotsAt('#5a2a1a', [21, 26], [22, 26], [26, 26], [27, 26]);
  p.dotsAt('#ffd23c', [24, 11], [23, 12], [24, 12], [25, 13], [24, 14], [23, 14]);  // lightning mark
  return p;
}
function moth() {
  const p = new Px48(), cx = 24, wing = '#d7e6ff', dot = '#8a6fd6';
  for (const s of [-1, 1]) {
    p.ellipse(cx + s * 11, 22, 11, 10, wing);
    p.ellipse(cx + s * 9, 35, 8, 7, wing);
    p.ellipse(cx + s * 12, 21, 3.6, 3.6, dot, () => true, { sep: 3 });
    p.ellipse(cx + s * 9, 36, 2.4, 2.4, dot, () => true, { sep: 3 });
  }
  p.ellipse(cx, 31, 4.6, 11, '#c9b8e8');
  p.ellipse(cx, 17, 6, 5.4, '#c9b8e8', () => true, { bias: 0.15 });
  p.line(21, 13, 16, 4, 0.6, '#5a4a80').line(27, 13, 32, 4, 0.6, '#5a4a80');
  p.dotsAt('#ffd257', [16, 4], [32, 4]);
  face(p, cx, 15, 3, { small: true, mouth: false, blush: false });
  return p;
}
function chick() {
  const p = new Px48(), cx = 24, y = '#ffd34e';
  p.line(20, 41, 20, 46, 0.8, '#f08a3c').line(28, 41, 28, 46, 0.8, '#f08a3c');
  p.rect(17, 45.5, 23, 47, '#f08a3c').rect(25, 45.5, 31, 47, '#f08a3c');
  p.ellipse(cx, 32, 13, 12, y, () => true, { bias: 0.15 });
  p.ellipse(12.5, 34, 3.4, 5.5, y).ellipse(35.5, 34, 3.4, 5.5, y);
  p.line(24, 20, 22, 14, 0.8, y).line(24, 20, 27, 15, 0.8, y);
  p.poly([[21, 30], [27, 30], [24, 34]], '#f08a3c', () => true, { sep: 2 });
  face(p, cx, 24, 5, { mouth: false });
  return p;
}

/* ---- region 2 and 3 creatures and people ---- */
function tumbleWeed() {
  const p = new Px48(), cx = 24;
  p.ellipse(cx, 32, 14.5, 13.5, (x, y) => ((x * 3 + y * 5) % 11 < 2 || (x * 5 - y * 3 + 99) % 13 < 2 ? '#8a6a30' : '#d6b066'));
  for (const [x0, y0, x1, y1] of [[9, 26, 3, 22], [38, 24, 45, 19], [12, 40, 5, 44], [36, 41, 44, 45], [24, 18, 22, 12]] as const) p.line(x0, y0, x1, y1, 0.5, '#c79a50', { sep: 3 });
  face(p, cx, 28, 5, { angry: true, blush: false, mouth: 'grin' });
  return p;
}
function stickBug() {
  const p = new Px48(), cx = 24, bark = '#8a9a4a';
  for (const s of [-1, 1]) for (const [y, len] of [[30, 12], [36, 13], [42, 11]] as const) p.line(cx, y, cx + s * len, y - 3, 0.6, '#6a7a3a').line(cx + s * len, y - 3, cx + s * (len + 1), Math.min(46, y + 6), 0.6, '#6a7a3a');
  p.poly([[20, 24], [28, 24], [27, 46], [21, 46]], bark);
  p.dotsAt('#5a6a2a', [22, 30], [26, 34], [23, 39], [25, 43]);
  p.ellipse(cx, 18, 8, 7, bark, () => true, { bias: 0.15 });
  p.line(21, 12, 15, 2, 0.5, '#6a7a3a').line(27, 12, 33, 2, 0.5, '#6a7a3a');
  face(p, cx, 15, 4, { small: true, blush: false, mouth: false, angry: true });
  return p;
}
function crow() {
  const p = new Px48(), cx = 24, ink = '#3a3550';
  p.line(20, 41, 20, 46, 0.7, '#e0a020').line(28, 41, 28, 46, 0.7, '#e0a020');
  p.poly([[12, 30], [3, 40], [12, 42]], ink).poly([[36, 30], [45, 40], [36, 42]], ink);
  p.ellipse(cx, 33, 11.5, 10.5, ink);
  p.ellipse(cx, 35, 6, 6.5, '#6a6680', () => true, { sep: 2 });
  p.ellipse(cx, 18, 10, 9, ink, () => true, { bias: 0.15 });
  p.poly([[19, 9], [21, 3], [24, 9]], ink).poly([[24, 9], [27, 4], [28, 10]], ink);
  p.poly([[20.5, 21], [27.5, 21], [24, 27]], '#ffc23a');
  face(p, cx, 15, 5, { angry: true, blush: false, mouth: false, iris: '#c83030', small: true });
  p.ellipse(36, 39, 4, 3.8, '#e04a45'); p.line(36, 35, 37, 33, 0.4, 'wood'); p.ellipse(38.5, 33.5, 1.6, 1, 'leaf'); // the stolen apple
  return p;
}
function bee() {
  const p = new Px48(), cx = 24;
  p.ellipse(13, 18, 8, 6, '#d8f0ff', () => true, { bias: 0.3 }).ellipse(35, 18, 8, 6, '#d8f0ff', () => true, { bias: 0.3 });
  p.ellipse(cx, 33, 13, 12, (_x, y) => (Math.floor((y - 21) / 4) % 2 ? '#3a2a34' : '#ffcf3a'));
  p.poly([[21, 44], [27, 44], [24, 48]], '#3a2a34');
  p.line(19, 22, 15, 13, 0.5, '#3a2a34').line(29, 22, 33, 13, 0.5, '#3a2a34');
  p.ellipse(cx, 27, 9, 6, '#ffcf3a', () => true, { bias: 0.25, sep: 2 });
  face(p, cx, 25, 4, { angry: true, small: true, mouth: false, blush: false });
  p.dotsAt('#3a2a34', [15, 12], [16, 12], [32, 12], [33, 12]);
  return p;
}
function shroom() {
  const p = new Px48(), cx = 24;
  p.poly([[17, 30], [31, 30], [33, 46], [15, 46]], '#f2e8dc');
  p.ellipse(cx, 24, 19, 14, '#7a6ad6', (_x, y) => y < 31);
  for (const [x, y, r] of [[15, 20, 3], [27, 16, 2.6], [34, 24, 2.4], [22, 26, 2]] as const) p.ellipse(x, y, r, r, '#e8e2ff', () => true, { sep: 3 });
  face(p, cx, 34, 4, { small: true, mouth: 'o' });
  p.dotsAt('#d8e8ff', [5, 34], [6, 34], [42, 30], [43, 30], [4, 40], [44, 38]);
  return p;
}
function bat() {
  const p = new Px48(), cx = 24, wing = '#c4362a';
  for (const s of [-1, 1]) p.poly([[cx + s * 6, 22], [cx + s * 22, 14], [cx + s * 22, 30], [cx + s * 18, 27], [cx + s * 15, 32], [cx + s * 11, 28], [cx + s * 7, 33]], wing);
  p.ellipse(cx, 28, 8, 9, '#4a2a3a');
  p.poly([[17, 21], [18, 12], [22, 19]], '#4a2a3a').poly([[31, 21], [30, 12], [26, 19]], '#4a2a3a');
  face(p, cx, 24, 4, { small: true, angry: true, blush: false, mouth: false, iris: '#ffb020' });
  p.dotsAt('#ffffff', [22, 31], [26, 31]);
  p.poly([[20, 39], [24, 33], [28, 39], [26, 44], [22, 44]], '#f07a2a', () => true, { sep: 3 }); // a flame for a tail
  p.poly([[22.5, 41], [24, 37], [25.5, 41]], '#ffd23c', () => true, { sep: 3 });
  return p;
}
function otter() {
  const p = new Px48(), cx = 24, fur = '#8a5a3a';
  p.poly([[30, 42], [40, 38], [44, 30], [45, 36], [38, 46]], fur);
  p.ellipse(19.5, 45, 3.4, 2, fur).ellipse(28.5, 45, 3.4, 2, fur);
  p.ellipse(cx, 35, 10, 10.5, fur);
  p.ellipse(cx, 36, 6, 8, '#f0d8b8', () => true, { sep: 2 });
  p.ellipse(cx, 35, 4, 3, '#9fd8ff', () => true, { bias: 0.2 }); // a shell it holds
  p.ellipse(18, 35, 2.4, 2, fur).ellipse(30, 35, 2.4, 2, fur);
  p.ellipse(14.5, 13, 2.6, 2.4, fur).ellipse(33.5, 13, 2.6, 2.4, fur);
  p.ellipse(cx, 19, 11, 9.5, fur, () => true, { bias: 0.1 });
  p.ellipse(cx, 23, 6.5, 4.4, '#f0d8b8', () => true, { sep: 2 });
  p.ellipse(cx, 20.5, 2, 1.3, '#3a2a3a', () => true, { sep: 3 });
  face(p, cx, 15, 5, { small: true, mouth: 'w' });
  p.dotsAt('#cfe6ff', [7, 30], [6, 33], [41, 22]);
  return p;
}
function turtle() {
  const p = new Px48(), cx = 24, skin = '#7cae4a';
  p.ellipse(11, 43, 4.4, 3, skin).ellipse(37, 43, 4.4, 3, skin);
  p.ellipse(cx, 27, 19, 13, (x, y) => ((Math.floor((x + 2) / 6) + Math.floor(y / 5)) % 2 ? '#8a8a96' : '#a8a8b4'), (_x, y) => y < 37);
  p.ellipse(cx, 37, 19.5, 3, '#6a6a78');
  for (const [x, y] of [[14, 22], [30, 18], [22, 26], [35, 28], [18, 31]] as const) p.ellipse(x, y, 2.2, 1.4, 'leaf', () => true, { sep: 3 });
  p.ellipse(cx, 39, 8, 7, skin, () => true, { bias: 0.15 });   // the head, peeking out in front
  face(p, cx, 36, 4, { small: true, mouth: 'w' });
  return p;
}
function owl() {
  const p = new Px48(), cx = 24, f = '#6a7aa8';
  p.line(20, 43, 20, 46, 0.7, '#e0a020').line(28, 43, 28, 46, 0.7, '#e0a020');
  p.ellipse(11.5, 32, 4, 9, f).ellipse(36.5, 32, 4, 9, f);
  p.ellipse(cx, 32, 12, 13, f);
  p.ellipse(cx, 35, 7, 8.5, '#d8e0f0', () => true, { sep: 2 });
  for (const [x, y] of [[21, 31], [27, 31], [24, 35], [21, 39], [27, 39]] as const) p.dotsAt('#8a96b8', [x, y], [x + 1, y + 1], [x - 1, y + 1]);
  p.poly([[12, 14], [14, 4], [20, 12]], f).poly([[36, 14], [34, 4], [28, 12]], f);
  p.ellipse(cx, 17, 12.5, 9, f, () => true, { bias: 0.15 });
  for (const ex of [19, 29]) {
    p.ellipse(ex, 17, 4.2, 4.2, '#fff6d0', () => true, { flat: 3, sep: 2 });
    p.ellipse(ex, 17, 2.2, 2.2, '#ffcf3a', () => true, { flat: 3, sep: 3 });
    p.dotsAt('#22172e', [ex, 17], [ex - 1, 17], [ex, 16], [ex - 1, 16]).dot(ex - 1, 16, '#ffffff');
  }
  p.poly([[22.5, 20], [25.5, 20], [24, 24]], '#ffb020');
  p.dotsAt('#22172e', [15, 12], [16, 12], [17, 13], [31, 13], [32, 12], [33, 12]);
  p.dotsAt('#ffe14a', [42, 6], [41, 7], [42, 8], [41, 9], [43, 10]); // a spark of lightning
  return p;
}
function cub() {
  const p = new Px48(), cx = 24, f = '#4a3a6a';
  p.ellipse(18, 45, 4, 2.2, f).ellipse(30, 45, 4, 2.2, f);
  p.ellipse(cx, 36, 12, 10, f);
  p.ellipse(cx, 37, 6.5, 7, '#6a5a8a', () => true, { sep: 2 });
  p.ellipse(13, 36, 3.2, 5, f).ellipse(35, 36, 3.2, 5, f);
  p.ellipse(14, 10, 4, 4, f).ellipse(34, 10, 4, 4, f);
  p.ellipse(14, 10, 2, 2, '#8a6aa8', () => true, { sep: 2 }).ellipse(34, 10, 2, 2, '#8a6aa8', () => true, { sep: 2 });
  p.ellipse(cx, 19, 12, 10.5, f, () => true, { bias: 0.1 });
  p.ellipse(cx, 24, 5.5, 4, '#8a7aa8', () => true, { sep: 2 });
  p.ellipse(cx, 22, 2, 1.3, '#1e1626', () => true, { sep: 3 });
  face(p, cx, 16, 5, { small: true, angry: true, blush: false, mouth: false, iris: '#c8a0ff' });
  p.dotsAt('#2a2040', [7, 22], [8, 24], [40, 20], [41, 26], [6, 38]); // wisps of shadow
  return p;
}
function treant() {
  const p = new Px48(), cx = 24;
  for (const s of [-1, 1]) p.line(cx + s * 6, 42, cx + s * 13, 46.5, 1.4, 'wood');
  p.line(16, 30, 6, 22, 1.6, 'wood').line(32, 30, 42, 24, 1.6, 'wood');
  p.poly([[16, 20], [32, 20], [33, 45], [15, 45]], (x) => (x % 5 === 0 ? '#5c3618' : 'wood'));
  for (const [x, y, rx, ry] of [[24, 12, 14, 9], [11, 17, 7, 6], [37, 17, 7, 6], [5, 21, 4.5, 4], [43, 23, 4.5, 4]] as const) p.ellipse(x, y, rx, ry, 'leaf');
  p.ellipse(cx, 31, 6, 1.6, '#2e1a0c', () => true, { flat: 1, sep: 3 });
  for (const ex of [20, 28]) { p.ellipse(ex, 26, 2.4, 2.2, '#2e1a0c', () => true, { flat: 0, sep: 3 }); p.dot(ex, 26, '#c6ff6a'); }
  p.dotsAt(RAMPS.leaf[4], [16, 8], [17, 7], [31, 9], [9, 14], [35, 13]);
  p.dotsAt('#ff8fc8', [20, 6], [30, 11], [40, 16]);
  return p;
}
const woven2 = (x: number, y: number) => ((Math.floor(x / 2) + Math.floor(y / 2)) % 2 ? 'wicker' : '#c07c35');
const farmer = () => person({
  hair: '#5a4a3a', style: 'short', top: '#6a9ad6', pants: '#3f68b0', apron: '#3f68b0',
  hat: p => { p.ellipse(24, 11, 16, 3, woven2); p.ellipse(24, 7.5, 8, 5, woven2, (_x, y) => y < 10.5); },
  extra: p => p.ellipse(24, 25.2, 4.6, 1.4, '#6a5a4a', () => true, { sep: 3 }),
  face: { mouth: false },
});
const mason = () => person({
  hair: '#3a2a20', style: 'short', top: '#e07a2a', pants: '#5a5a6a', belt: 'leather',
  hat: p => { p.ellipse(24, 11, 11.8, 7.5, '#ffcf3a', (_x, y) => y < 12.5); p.ellipse(24, 12.2, 13.5, 1.6, '#ffcf3a'); },
  hold: p => { p.line(35, 40, 39, 34, 1, 'wood'); p.poly([[38, 35], [45, 27], [44, 36]], 'steel'); p.ellipse(34.6, 38.8, 2.4, 2.2, 'skin'); },
  face: { mouth: 'grin' },
});
const ranger = () => person({
  hair: '#6a3a1a', style: 'long', top: '#4a7a3a', pants: '#5a4a30', belt: 'leather', trim: '#3a5a2a',
  hat: p => { p.poly([[12, 13], [36, 13], [30, 4], [18, 4]], '#6a8a3a'); p.ellipse(24, 13, 14, 1.6, '#5a7a2a'); p.line(30, 6, 36, 1, 0.5, '#e04a45', { sep: 3 }); },
  face: { mouth: 'w' },
});
const tinker = () => person({
  hair: '#d0d4dc', style: 'short', top: '#a0673a', apron: '#6a4a2a', pants: '#4a3a30', beard: '#e8eaf0', glasses: true,
  hold: p => { p.line(35, 41, 38, 30, 0.9, 'wood'); p.rect(34, 27, 42, 31, 'steel'); p.ellipse(34.6, 38.8, 2.4, 2.2, 'skin'); },
  face: { mouth: false },
});
function momo() {
  const p = new Px48(), cx = 24;
  p.ellipse(19.5, 45, 3.4, 2, 'boot').ellipse(28.5, 45, 3.4, 2, 'boot');
  p.poly([[16, 26], [32, 26], [33, 44], [15, 44]], '#f6eedf');
  p.ellipse(14.5, 34, 2.6, 4, '#f6eedf').ellipse(33.5, 34, 2.6, 4, '#f6eedf');
  p.ellipse(cx, 19, 20, 14, '#e04a45', (_x, y) => y < 26);
  for (const [x, y, r] of [[14, 16, 3], [26, 11, 2.6], [34, 19, 2.6], [21, 21, 1.8]] as const) p.ellipse(x, y, r, r, 'white', () => true, { sep: 3 });
  p.ellipse(cx, 26, 15, 1.6, '#e8d8c0', () => true, { sep: 2 });
  face(p, cx, 30, 4, { mouth: 'w' });
  return p;
}

/* ================= registry ================= */
const curls = (c: string) => (p: Px48) => { for (const [x, y] of [[12.5, 13], [16, 8], [21, 5.5], [27, 5.5], [32, 8], [35.5, 13], [12, 19], [36, 19]] as const) p.ellipse(x, y, 3.4, 3.2, c, () => true, { sep: 2 }); };
/** the hero per avatar: 短发 / 马尾 / 小刺头 / 卷发 / 红发 / 银发 */
const HEROES: Record<string, () => Px48> = {
  avatar_02: () => hero('#2e2a33', 'short', p => { p.ellipse(37, 19, 3.2, 7.5, '#2e2a33', () => true, { sep: 2 }); p.ellipse(35, 11.5, 2, 2, '#e04a45'); }), // ponytail
  avatar_03: () => hero('#3a2a20', 'spiky'),
  avatar_04: () => hero('#6a3a20', 'short', curls('#6a3a20')),
  avatar_05: () => hero('#c4462c', 'long'),
  avatar_06: () => hero('#d7d9e0', 'short'),
};
const wolfLike = (fur: string, belly: string, eye: string, extra: Partial<Canine> = {}) => () => canine({ fur, belly, eye, ...extra });
export const PX48: Record<string, () => Px48> = {
  hero: heroSprite,
  ...Object.fromEntries(Object.entries(HEROES).map(([a, f]) => ['hero:' + a, f])),
  red_hood: redHoodSprite,
  mom, grocer, grandma, chief, smith,
  pig_brick: brickPigSprite,
  pig_hay: () => pig({
    hat: p => { p.ellipse(24, 12, 17, 3, 'wicker'); p.ellipse(24, 8.5, 8, 5.5, 'wicker', (_x, y) => y < 11); p.rect(16, 9.5, 32, 11.5, '#e04a45', { sep: 2 }); },
    extra: p => p.dotsAt('#efbb6a', [33, 14], [34, 15], [14, 15]),
  }),
  pig_twig: () => pig({
    front: p => { p.line(35, 44, 41, 22, 0.9, 'wood'); p.ellipse(41.5, 20.5, 3, 2, 'leaf'); p.ellipse(38, 27, 2.4, 1.5, 'leaf'); },
    extra: p => { p.dotsAt(RAMPS.leaf[3], [17, 31], [18, 31], [19, 32], [29, 32], [30, 31], [31, 31]); p.dotsAt(RAMPS.leaf[2], [20, 32], [21, 33], [22, 33], [23, 33], [24, 33], [25, 33], [26, 33], [27, 33], [28, 32]); }, // a leaf scarf
    hat: p => { p.line(29, 9, 33, 2, 0.6, 'wood'); p.ellipse(34, 3, 2.4, 1.4, 'leaf'); },
  }),
  mama_pig: () => pig({
    skin: '#f09aae', snout: '#e07890',
    front: p => p.poly([[18, 33], [30, 33], [32, 44], [16, 44]], 'white'),
    hat: p => { p.poly([[24, 7], [17, 3], [17, 11]], '#5b88d0'); p.poly([[24, 7], [31, 3], [31, 11]], '#5b88d0'); p.ellipse(24, 7, 2, 2, '#3f68b0'); },
  }),
  mud_pig: () => pig({
    skin: '#c08a6a', snout: '#d9a088', angry: true,
    extra: p => { for (const [x, y] of [[14, 22], [15, 23], [33, 16], [34, 17], [20, 39], [31, 36], [30, 37], [16, 33]] as const) p.dot(x, y, '#6a4430'); },
  }),
  little_wolf: wolfLike('#9aa3ad', '#e3e7ea', '#d9a020'),
  faded_wolf: wolfLike('#6f6a86', '#c2bdd6', '#ff5a3c', { angry: true, inner: '#b07ab0' }),
  huff_wolf: wolfLike('#8a7a6a', '#d8cbb8', '#ffb020', { angry: true, inner: '#e07a6a',
    extra: p => p.dotsAt('#cfe6ff', [39, 22], [40, 22], [42, 21], [43, 21], [41, 24], [42, 24], [44, 23]) }), // a puff of breath
  huff_pup: wolfLike('#b0a08c', '#efe4d2', '#a07a20', { k: 0.82 }),
  firetail_fox: () => canine({ fur: '#f08a3c', belly: '#fff1d6', eye: '#8a3a10', fox: true, tailTip: '#ffd23c', inner: '#ffb3a0',
    extra: p => { flame(p, 45, 18, 0.9); } }),
  ember_kit: () => canine({ fur: '#ffae4a', belly: '#fff6e0', eye: '#8a3a10', fox: true, tailTip: '#ff6a3a', inner: '#ffc2a8', k: 0.8,
    extra: p => flame(p, 24, 7, 0.9) }),
  sprout_bunny: () => bunny({ fur: '#f6f3ee', extra: p => { p.line(24, 15, 24, 10, 0.7, 'leaf'); p.ellipse(21, 8.5, 3, 1.8, 'leaf'); p.ellipse(27, 8, 3, 1.8, 'leaf'); } }),
  angry_bunny: () => bunny({ fur: '#c98b5a', belly: '#f3d9b5', angry: true }),
  bloom_bunny: () => bunny({ fur: '#fbf4f8', extra: p => { for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) p.ellipse(31 + dx, 15 + dy, 1.9, 1.9, '#ff8fc8', () => true, { sep: 2 }); p.ellipse(31, 15, 1.3, 1.3, '#ffd34e', () => true, { sep: 3 }); } }),
  dizzy_sheep: sheep,
  puddle_frog: () => frog('#4fb8c9', '#e8fbff'),
  puddle_pal: () => frog('#7ccf5a', '#f4ffd6', p => { p.ellipse(24, 14, 2.6, 3.2, '#8fd0ff', (_x, y) => y > 12); p.poly([[22, 13], [24, 9], [26, 13]], '#8fd0ff'); }),
  thunder_bull: bull,
  mist_moth: moth,
  pipi: chick,
  tumble_weed: tumbleWeed, stick_bug: stickBug, thief_crow: crow, angry_bee: bee,
  mist_shroom: shroom, ember_bat: bat, river_otter: otter, stone_turtle: turtle, storm_owl: owl, shadow_cub: cub, echo_treant: treant,
  farmer, mason, ranger, tinker, momo,
};
export const PX48_SAMPLES = { hero: heroSprite, red_hood: redHoodSprite, pig_brick: brickPigSprite };

const made = new Map<string, HTMLCanvasElement>();
/** the canvas of a 48 × 48 character sprite, made once; null when there is none */
export function px48Canvas(id: string): HTMLCanvasElement | null {
  const f = PX48[id];
  if (!f) return null;
  let c = made.get(id);
  if (!c) { c = f().canvas(); made.set(id, c); }
  return c;
}
