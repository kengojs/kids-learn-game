/* Equipment icons (48 × 48) and buildings, drawn with the Px48 shape engine (px48.ts) in the same look as the
   characters: 4–5 tone ramps lit from the upper left, coloured outlines, a highlight on metal and gems. */
import { Px48, RAMPS, face, rampOf } from './px48';

const spark = (p: Px48, x: number, y: number, c = '#ffffff') => p.dotsAt(c, [x, y], [x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]);
const ring = (cx: number, cy: number, rx: number, ry: number, t: number) => (x: number, y: number) => {
  const a = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2, b = ((x - cx) / (rx - t)) ** 2 + ((y - cy) / (ry - t)) ** 2;
  return a <= 1 && b > 1;
};
const woven = (a: string, b: string) => (x: number, y: number) => ((Math.floor(x / 2) + Math.floor(y / 2)) % 2 ? a : b);

function brickMat(x: number, y: number) { const row = Math.floor(y / 3), off = row % 2 ? 3 : 0; return y % 3 === 2 || (x + off) % 6 === 0 ? 'mortar' : 'brick'; }

export const ICON48: Record<string, () => Px48> = {
  wood_wand: () => {
    const p = new Px48();
    p.line(9, 41, 32, 16, 1.7, 'wood');
    p.line(29.5, 19, 32.5, 16, 2.4, 'gold');
    p.ellipse(36.5, 11.5, 5.4, 5.4, '#ffaa2a');
    spark(p, 35, 10, '#fff6c8'); p.dotsAt('#fff6c8', [42, 5], [43, 18], [30, 6]);
    return p;
  },
  grass_wand: () => {
    const p = new Px48();
    p.line(10, 41, 31, 17, 1.6, '#7a8a3a');
    for (const [x, y, rx, ry] of [[33, 12, 5, 3], [38, 18, 4.4, 2.8], [28, 9, 3.2, 4.4], [36, 7, 3, 2.4]] as const) p.ellipse(x, y, rx, ry, 'leaf');
    p.ellipse(33, 14, 2.4, 2.4, '#ffe14a');
    p.dotsAt(RAMPS.leaf[4], [32, 11], [37, 17], [27, 8]);
    for (const y of [24, 28, 32]) p.dot(41 - y, y, RAMPS.leaf[2]);
    return p;
  },
  twig_wand: () => {
    const p = new Px48();
    p.line(10, 42, 21, 28, 1.6, 'wood').line(21, 28, 33, 13, 1.3, 'wood').line(26, 22, 36, 23, 0.9, 'wood');
    p.ellipse(36, 9.5, 4.6, 2.8, 'leaf').ellipse(39, 21.5, 3.6, 2.2, 'leaf');
    p.dotsAt(RAMPS.leaf[4], [35, 8], [38, 20]);
    return p;
  },
  owl_staff: () => {
    const p = new Px48();
    p.line(11, 45, 29, 14, 1.7, 'wood');
    p.poly([[22, 12], [14, 4], [13, 13], [20, 17]], 'white').poly([[34, 15], [43, 10], [41, 19], [33, 20]], 'white');
    p.ellipse(29, 12, 5.4, 5.4, '#ffe14a');
    p.dotsAt('#7a4a10', [29, 9], [28, 11], [30, 11], [29, 12], [28, 14]); // a lightning mark in the gem
    p.dotsAt('#fff6c8', [37, 4], [40, 6], [19, 24]);
    return p;
  },
  brick_trowel: () => {
    const p = new Px48();
    p.rect(26, 33, 44, 42, brickMat);
    p.line(7, 41, 16, 32, 2.2, 'wood');
    p.line(16, 32, 20, 28, 1.3, 'steel');
    p.poly([[19, 27], [39, 6], [42, 25]], 'steel');
    p.line(22, 25, 38, 9, 0.5, '#ffffff', { sep: 3 });
    p.dotsAt('#ffb04a', [44, 6], [43, 5], [45, 5], [44, 4], [8, 28]);
    return p;
  },
  straw_hat: () => {
    const p = new Px48();
    p.ellipse(24, 31, 21, 7.5, woven('wicker', '#c07c35'));
    p.ellipse(24, 23, 11, 10, woven('wicker', '#c07c35'), (_x, y) => y < 30);
    p.rect(13, 24, 35, 28.5, 'red', { sep: 2 });
    p.poly([[33, 26], [40, 33], [36, 35]], 'red');
    p.ellipse(24, 31.5, 11, 2, '#8a5a24', () => true, { flat: 1, sep: 3 });
    return p;
  },
  moss_hood: () => {
    const p = new Px48();
    p.poly([[9, 42], [13, 18], [24, 5], [35, 18], [39, 42]], '#5a9a4a');
    p.ellipse(24, 30, 9, 10, 'ink', () => true, { flat: 2 });
    for (const [x, y] of [[14, 22], [16, 30], [33, 24], [31, 34], [20, 11], [28, 13], [12, 38], [36, 39]] as const) p.ellipse(x, y, 2, 1.5, '#3f7a34', () => true, { sep: 3 });
    p.ellipse(24, 6, 3, 2, 'leaf');
    return p;
  },
  brick_helm: () => {
    const p = new Px48();
    p.ellipse(24, 30, 18, 17, brickMat, (_x, y) => y < 31);
    p.ellipse(24, 31, 19.5, 3, 'brick');
    p.poly([[8, 31], [14, 31], [13, 40], [9, 38]], 'brick').poly([[40, 31], [34, 31], [35, 40], [39, 38]], 'brick'); // cheek guards
    p.dotsAt(RAMPS.brick[4], [14, 20], [15, 19], [16, 18]);
    return p;
  },
  cloth_robe: () => {
    const p = new Px48();
    p.poly([[17, 7], [31, 7], [39, 13], [44, 24], [37, 27], [34, 21], [36, 43], [12, 43], [14, 21], [11, 27], [4, 24], [9, 13]],
      (_x, y) => (y >= 39 ? 'gold' : 'robe'));
    p.poly([[18, 7], [24, 18], [30, 7]], 'white');
    p.rect(14, 26, 34.5, 29, 'leather', { sep: 2 });
    p.dotsAt(RAMPS.gold[3], [24, 27]);
    return p;
  },
  hay_vest: () => {
    const p = new Px48();
    p.poly([[11, 13], [16, 7], [21, 7], [24, 16], [27, 7], [32, 7], [37, 13], [37, 42], [11, 42]], (x, y) => (Math.floor(y / 3) % 2 ? 'wicker' : '#d99a48'),
      (x, y) => !(y > 16 && Math.abs(x - 24) < 2));
    p.dotsAt(RAMPS.wood[1], [21, 22], [21, 29], [21, 36], [27, 22], [27, 29], [27, 36]);
    p.dotsAt('#efbb6a', [10, 42], [14, 44], [34, 44], [38, 42]);
    return p;
  },
  bat_cloak: () => {
    const p = new Px48();
    p.poly([[18, 6], [30, 6], [37, 15], [44, 40], [38, 37], [33, 43], [28, 38], [24, 44], [20, 38], [15, 43], [10, 37], [4, 40], [11, 15]], '#5a3a7a');
    p.poly([[19, 10], [29, 10], [31, 34], [24, 39], [17, 34]], '#a8243a', () => true, { sep: 2 });
    p.ellipse(24, 9, 3, 3, 'gold');
    return p;
  },
  leaf_gloves: () => {
    const p = new Px48();
    p.rect(15, 34, 31, 42, '#3f7a34');
    p.ellipse(23, 26, 9.5, 10, 'leaf');
    for (const x of [16.5, 21, 25.5, 30]) p.line(x, 22, x + (x - 23) * 0.15, 9 + Math.abs(x - 23.3) * 0.6, 2, 'leaf');
    p.ellipse(12, 28, 3, 5.5, 'leaf');
    p.dotsAt(RAMPS.leaf[1], [23, 22], [23, 25], [23, 28], [22, 31], [21, 24], [25, 26]);
    return p;
  },
  grass_boots: () => {
    const p = new Px48();
    p.poly([[13, 7], [28, 7], [28, 29], [40, 32], [42, 41], [13, 41]], woven('#7cae4a', '#5f9440'));
    p.rect(12, 41, 43, 44.5, 'leather');
    p.rect(12, 7, 29, 11, '#4f8a38', { sep: 2 });
    return p;
  },
  shell_boots: () => {
    const p = new Px48();
    p.poly([[13, 7], [28, 7], [28, 29], [40, 32], [42, 41], [13, 41]], (x, y) => ((Math.floor(x / 5) + Math.floor(y / 5)) % 2 ? '#6b8f3a' : '#a88a4a'));
    p.rect(12, 41, 43, 44.5, 'boot');
    p.ellipse(21, 18, 5, 5, '#c9a85a');
    return p;
  },
  bunny_charm: () => {
    const p = new Px48();
    p.line(24, 2, 24, 12, 0.6, '#c4462c');
    p.shape(ring(24, 13, 3, 3, 1.3), 'gold', () => 0.7);
    p.ellipse(18.5, 19, 3.4, 8, 'white').ellipse(29.5, 19, 3.4, 8, 'white');
    p.ellipse(18.5, 20, 1.5, 5.5, '#ffafc2', () => true, { sep: 2 }).ellipse(29.5, 20, 1.5, 5.5, '#ffafc2', () => true, { sep: 2 });
    p.ellipse(24, 33, 12, 10, 'white', () => true, { bias: 0.2 });
    face(p, 24, 30, 5, { mouth: 'w' });
    return p;
  },
  fox_ring: () => {
    const p = new Px48();
    p.shape(ring(24, 32, 14, 10, 3), 'gold', (x, y) => (y < 30 ? 0.9 : 0.3));
    p.ellipse(24, 20, 6.5, 6, '#ff6a2a');
    p.poly([[20, 19], [22, 11], [24, 6], [26, 11], [28, 19]], '#ffb030', () => true, { sep: 3 });
    p.dotsAt('#fff6c8', [22, 18], [21, 19], [24, 9]);
    return p;
  },
  mist_lantern: () => {
    const p = new Px48();
    p.shape(ring(24, 10, 6, 6, 1.5), 'wood', () => 0.5, { sep: 3 });
    p.rect(17, 11, 31, 14, 'ink');
    p.ellipse(24, 26, 12, 12.5, (x) => (Math.abs(x - 24) % 6 < 1 ? '#c4363a' : '#ffd9a0'), () => true, { bias: 0.35 });
    p.rect(17, 37, 31, 40, 'ink');
    p.line(24, 40, 24, 46, 0.8, '#c4363a');
    p.dotsAt('#e2f0ff', [6, 20], [7, 20], [5, 28], [42, 24], [41, 25], [43, 32], [8, 36]);
    p.dotsAt('#fffbe6', [20, 20], [19, 21]);
    return p;
  },
  red_basket: () => {
    const p = new Px48();
    p.shape(ring(24, 24, 12, 13, 2.2), 'wood', (x, y) => (x < 24 ? 0.8 : 0.3), { sep: 3 });
    p.ellipse(24, 30, 17, 4, (x, y) => ((Math.floor(x / 3) + Math.floor(y / 2)) % 2 ? 'red' : 'white'), (_x, y) => y < 31);
    p.ellipse(24, 32, 17, 11, woven('wicker', '#b8782f'), (_x, y) => y >= 30);
    p.dotsAt('#ffb04a', [41, 12], [42, 11], [40, 11], [41, 10], [41, 13]);
    return p;
  },
};

const made = new Map<string, HTMLCanvasElement>();
/** the canvas of an equipment icon (by equipment id), made once; null when there is none */
export function icon48Canvas(id: string): HTMLCanvasElement | null {
  const f = ICON48[id];
  if (!f) return null;
  let c = made.get(id);
  if (!c) { c = f().canvas(); made.set(id, c); }
  return c;
}

/* ---- buildings: a cottage `w` art pixels wide (front view), a well ---- */
export function cottage(w: number, roof: string, wall: string) {
  const ov = Math.round(w * 0.14), W = w + ov * 2 + 2, hWall = Math.round(w * 0.62), hRoof = Math.round(w * 0.5), H = hWall + hRoof + 3;
  const p = new Px48(W, H), x0 = ov + 1, x1 = x0 + w, base = H - 1, top = base - hWall, cx = W / 2;
  const roofSeam = rampOf(roof)[1];
  RAMPS['__seam' + roof] = RAMPS['__seam' + roof] ?? rampOf(roofSeam);
  // chimney behind the roof
  p.rect(Math.round(cx + w * 0.18), top - hRoof + 3, Math.round(cx + w * 0.3), top, brickMat);
  // walls: plaster with a timber frame
  const beam = (x: number, y: number) => x < x0 + 2 || x >= x1 - 2 || y < top + 2 ? 'wood' : wall;
  p.rect(x0, top, x1, base - 2, beam);
  p.rect(x0, base - 3, x1, base + 1, (x) => (Math.floor(x / 3) % 2 ? '#9c9aa8' : '#b6b4c2'));
  // roof: rows of tiles with a darker seam every 3 pixels
  p.poly([[0, top + 2], [W, top + 2], [cx + 2, top - hRoof], [cx - 2, top - hRoof]], (x, y) => ((y - (top - hRoof)) % 4 === 3 ? '__seam' + roof : roof));
  // door with a knob, windows with a cross and flower box
  const dw = Math.max(5, Math.round(w * 0.22)), dh = Math.round(hWall * 0.56), dx = Math.round(cx - dw / 2);
  p.poly([[dx, base - 2], [dx, base - dh + dw / 2], [cx, base - dh], [dx + dw, base - dh + dw / 2], [dx + dw, base - 2]], (x) => (Math.floor(x) % 3 ? 'wood' : '#7a4a24'));
  p.dot(dx + dw - 2, base - Math.round(dh * 0.45), '#ffd34d');
  const s = Math.max(4, Math.round(w * 0.17));
  for (const sx of [-1, 1]) {
    const wx = Math.round(cx + sx * w * 0.3 - s / 2), wy = Math.round(base - hWall * 0.62 - s / 2);
    p.rect(wx - 1, wy - 1, wx + s + 1, wy + s + 1, 'wood');
    p.rect(wx, wy, wx + s, wy + s, (x, y) => (x === wx + (s >> 1) || y === wy + (s >> 1) ? 'wood' : '#9fd8ff'), { bias: 0.1 });
    p.dot(wx + 1, wy + 1, '#ffffff').dot(wx + 2, wy + 1, '#ffffff').dot(wx + 1, wy + 2, '#ffffff');
    p.rect(wx - 1, wy + s + 1, wx + s + 1, wy + s + 3, 'wood');
    for (let i = 0; i < s + 1; i += 2) p.dot(wx + i, wy + s, i % 4 ? '#ff9eb5' : '#ffe06a');
  }
  return p;
}
export function wellArt() {
  const p = new Px48(30, 34), cx = 15;
  p.rect(3, 4, 5, 26, 'wood').rect(25, 4, 27, 26, 'wood');
  p.poly([[0, 8], [30, 8], [16, 0], [14, 0]], (x, y) => (y % 3 === 2 ? '__seamwell' : '#d9513d'));
  RAMPS.__seamwell = rampOf('#8a2a20');
  p.line(5, 9, 25, 9, 0.8, 'wood');
  p.line(cx, 9, cx, 18, 0.4, '#5a4a3c');
  p.rect(13, 17, 17, 20, 'wood');
  p.rect(2, 22, 28, 33, (x, y) => ((Math.floor(x / 4) + Math.floor((y - 22) / 3)) % 2 ? '#9fb2cc' : '#b8c7da'));
  p.ellipse(cx, 22, 13, 2.5, '#3d8fe0', () => true, { flat: 3 });
  return p;
}
export const BUILD: Record<string, () => Px48> = {
  cottage_blue: () => cottage(33, '#2f7fc6', '#fff4dc'),
  cottage_red: () => cottage(38, '#d9513d', '#fff4dc'),
  cottage_orange: () => cottage(43, '#e08a2e', '#fff4dc'),
  cottage_purple: () => cottage(30, '#8a5cf6', '#ffe9d6'),
  well: wellArt,
};
