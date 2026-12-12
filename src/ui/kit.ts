/* Small UI kit drawn with Phaser game objects: colours, text styles, art from emoji, buttons, cards,
   panels, chips and progress bars. The game renders at a fixed 1280×800 design size and is scaled to fit. */
import Phaser from 'phaser';
import { sfx } from '../core/audio';
import { PIXEL, emojiTexture } from './pixel';

export const W = 1280, H = 800;
export const C = {
  bg: 0xe4f4ec, surface: 0xffffff, ink: 0x17323a, muted: 0x55737a, line: 0xbfdccf,
  sun: 0xffc533, sunShade: 0xd79a00, sunInk: 0x3d2c00,
  leaf: 0x23945b, leafSoft: 0xd5f2e2, coral: 0xd9513d, coralSoft: 0xfde1dc, blue: 0x2f7fc6,
  dust: 0x8a5cf6, dustSoft: 0xece4ff, silver: 0x9fb2cc, silverSoft: 0xe9eef6, gold: 0xf2b400, goldSoft: 0xfff3c4,
  storm: 0x6f7d96, stormSoft: 0xdde3ee, stormInk: 0x2b3446, rain: 0x3d8fe0, cloud: 0xffffff,
  skyTop: 0xbfe6ff, skyBot: 0xe9f8ee, hill1: 0x9ad9a4, hill2: 0x7cc98c,
  hp: 0xe2483d, mp: 0x3d7fe2, exp: 0x8a5cf6, night: 0x22304a,
};
/** the locked UI palette of the pixel look (design/pixel-art-system.md 4.3): 12 base colours (ink outline, deep panel,
   background, caramel, light, white, brown, red, orange, gold, green, teal, caramel shadow, light-brown text) and the 4
   cream button colours (face, light, lip, brown ink). UI drawing uses nothing else. */
export const UI = {
  /** cream storybook theme (2026-11-27, replaced the navy one): K coffee outline, N cream paper (panel fill), M khaki
     (background, sunken fill, disabled face), S caramel (frame band), L cream light, W cream white, D caramel shadow,
     PM light-brown secondary text */
  K: 0x3b2414, N: 0xfbf3e0, M: 0xead8b4, S: 0xc9a26b, L: 0xfff7e6, W: 0xfffaf0, D: 0x9a7448, PM: 0x8a6a48,
  B: 0x7a4e2e, R: 0xc9443a, O: 0xe8892b, Y: 0xf5c242, G: 0x6aa443, T: 0x2fa3b8,
  /** cream storybook buttons (2026-11-27): face, light row, lip, the brown ink of their labels */
  P: 0xf3e3c3, PL: 0xfff7e6, PD: 0xc9a26b, PK: 0x4a2e1a,
};
/** the old wood names, kept so older call sites draw in the navy palette */
export const WOOD = { outline: UI.K, dark: UI.N, mid: UI.S, light: UI.L, paper: UI.N, paperDeep: UI.N, track: UI.N };
// (read from the URL here, not from pixel.ts: the two modules import each other and this runs while loading)
const PIXEL_NOW = typeof location === 'undefined' || new URLSearchParams(location.search).get('px') !== '0';
// the pixel look: cream panels with brown text; the "soft" fills (chips, right/wrong cards) become the deep panel colour
// and the meaning moves to the outline and text colour
if (PIXEL_NOW) Object.assign(C, {
  bg: UI.M, surface: UI.N, ink: UI.PK, muted: UI.PM, line: UI.S,
  sun: UI.Y, sunShade: UI.O, sunInk: UI.B, leaf: UI.G, coral: UI.R, blue: UI.T, gold: UI.Y, dust: UI.T, silver: UI.S,
  leafSoft: UI.N, coralSoft: UI.N, dustSoft: UI.N, goldSoft: UI.N, silverSoft: UI.N, stormSoft: UI.N,
  // battle bars: a plain red HP bar and a plain blue MP bar (2026-12-03, user asked for red / blue)
  hp: 0xe0352b, mp: 0x3b6fe0, exp: UI.G,
});
export const css = (n: number) => '#' + n.toString(16).padStart(6, '0');
/** the outline colour for a label drawn over scenery: the light halo it asks for, or ink in the pixel look (where text
   is cream white with brown text too) */
export const halo = (light: string) => (PIXEL_NOW ? css(UI.W) : light);

const CJK = '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", "Source Han Sans SC", sans-serif';
export const FONT = { display: `"Baloo 2", ${CJK}`, body: `Nunito, ${CJK}` };
export function txt(size: number, opts: { color?: number; weight?: number; display?: boolean; wrap?: number; align?: string } = {}): Phaser.Types.GameObjects.Text.TextStyle {
  return {
    fontFamily: opts.display ? FONT.display : FONT.body, fontSize: size + 'px', fontStyle: String(opts.weight ?? (opts.display ? 800 : 700)),
    color: css(opts.color ?? C.ink), align: opts.align ?? 'center', resolution: 2,
    wordWrap: opts.wrap ? { width: opts.wrap, useAdvancedWrap: true } : undefined,
  };
}
export function text(scene: Phaser.Scene, x: number, y: number, s: string, size: number, opts: Parameters<typeof txt>[1] = {}) {
  return scene.add.text(x, y, s, txt(size, opts)).setOrigin(0.5);
}

/* ---- art: emoji in content map to drawn art (art/cutout) or Fluent Emoji (img); anything else stays a glyph ---- */
/* emoji → loaded texture key. Empty for now: every picture is an emoji until the AI art arrives; add
   entries like '🐺': 'art:wolf' once Boot loads the textures. */
export const EMO: Record<string, string> = {};

const seg = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('en', { granularity: 'grapheme' }) : null;
const graphemes = (s: string) => (seg ? [...seg.segment(s)].map(x => x.segment) : Array.from(s)).filter(g => g.trim());

/** a row of pictures for an emoji string, `size` px tall, centred on (x, y) */
export function art(scene: Phaser.Scene, x: number, y: number, emoji: string, size: number) {
  const box = scene.add.container(x, y);
  // a skill's own icon ('ski:<id>', 2026-12-12): a fine-grained pixel picture (96 art cells) shrunk smoothly to the
  // asked size, like the gem pictures — detail is what matters here, not whole-number pixels
  if (emoji.startsWith('ski:') && scene.textures.exists(emoji)) {
    const img = scene.add.image(0, 0, emoji);
    img.setScale(size / img.height);
    box.add(img); box.setSize(size, size);
    return box;
  }
  // a drawn picture by texture key ('gem:gear_gem_ruby_1' the tela gems): when it is loaded
  if (/^gem:/.test(emoji) && scene.textures.exists(emoji)) {
    const img = scene.add.image(0, 0, emoji);
    img.setScale((size * 1.15) / img.height); // the gem pictures carry a margin of their own
    box.add(img); box.setSize(size, size);
    return box;
  }
  if (/^gem:/.test(emoji)) emoji = '💎'; // the picture is not there (yet): a plain gem
  const parts = graphemes(emoji).map(g => {
    const key = EMO[g];
    if (key && scene.textures.exists(key)) {
      const img = scene.add.image(0, 0, key);
      // drawn art carries a 6% margin, so it is drawn a little larger to match emoji
      const k = (size * (key.startsWith('art:') ? 1.25 : 1)) / img.height;
      if (key.startsWith('hdi:')) { img.setScale(size / img.height); return img; } // 96-px icons: any size, shrunk smoothly
      img.setScale(key.startsWith('px:') || key.startsWith('na:') ? Math.max(1, Math.round(k)) : k); // pixel art only at whole sizes
      return img;
    }
    if (PIXEL) { // no drawn art: the emoji itself, made into pixels
      const grid = size >= 90 ? 32 : 16, pk = emojiTexture(scene, g, grid);
      if (pk) return scene.add.image(0, 0, pk).setScale(Math.max(1, Math.round(size / grid)));
    }
    return scene.add.text(0, 0, g, { fontSize: size * 0.9 + 'px', resolution: 2 }).setOrigin(0.5);
  });
  const gap = size * 0.08;
  const total = parts.reduce((s, p) => s + p.displayWidth, 0) + gap * (parts.length - 1);
  let cx = -total / 2;
  parts.forEach(p => { p.x = cx + p.displayWidth / 2; cx += p.displayWidth + gap; box.add(p); });
  box.setSize(total, size);
  return box;
}

/* ---- shapes ---- */
/** one screen "pixel" of the pixel look; UI boxes are built from rows this tall */
export const PU = 4;
/** fill a rounded box the pixel way: corners cut in steps of PU (a rasterised circle), with the Graphics' current
   fill style. r is the smooth radius it replaces (about r / 10 steps). */
export function pxBox(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, r: number) {
  const cr = Math.max(0, Math.min(Math.round(r / 10), Math.floor(Math.min(w, h) / PU / 2)));
  for (let i = 0; i < cr; i++) {
    const dy = cr - i - 0.5, inset = Math.round(cr - Math.sqrt(cr * cr - dy * dy)) * PU;
    g.fillRect(x + inset, y + i * PU, w - inset * 2, PU);
    g.fillRect(x + inset, y + h - (i + 1) * PU, w - inset * 2, PU);
  }
  g.fillRect(x, y + cr * PU, w, h - cr * PU * 2);
  return g;
}
/** a pixel frame: an outline box (when stroke is given) with the body inside it */
export function pxFrame(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, r: number, fill: number, stroke?: number, alpha = 1) {
  if (stroke !== undefined) {
    g.fillStyle(stroke, alpha); pxBox(g, x, y, w, h, r);
    g.fillStyle(fill, alpha); pxBox(g, x + PU, y + PU, w - PU * 2, h - PU * 2, Math.max(0, r - PU * 2));
  } else { g.fillStyle(fill, alpha); pxBox(g, x, y, w, h, r); }
  return g;
}
/** a soft ground shadow under a character: an oval, or stepped rows of PU in the pixel look */
export function groundShadow(scene: Phaser.Scene, x: number, y: number, w: number, h: number, alpha = 0.16) {
  if (!PIXEL) return scene.add.ellipse(x, y, w, h, 0x17323a, alpha);
  const g = scene.add.graphics().fillStyle(0x17323a, alpha), rows = Math.max(2, Math.round(h / PU));
  for (let i = 0; i < rows; i++) {
    const t = (i + 0.5) / rows * 2 - 1, half = Math.round((w / 2) * Math.sqrt(1 - t * t) / PU) * PU;
    g.fillRect(x - half, y - (rows * PU) / 2 + i * PU, half * 2, PU);
  }
  return g;
}
export function roundRect(scene: Phaser.Scene, w: number, h: number, r: number, fill: number, stroke?: number, strokeW = 3, alpha = 1) {
  const g = scene.add.graphics();
  if (PIXEL) return pxFrame(g, -w / 2, -h / 2, w, h, r, fill, stroke, alpha);
  g.fillStyle(fill, alpha).fillRoundedRect(-w / 2, -h / 2, w, h, r);
  if (stroke !== undefined) g.lineStyle(strokeW, stroke, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, r);
  return g;
}
/** mix two colours, t = 0 → a, 1 → b */
export function mix(a: number, b: number, t: number) {
  const ch = (sh: number) => Math.round(((a >> sh) & 255) * (1 - t) + ((b >> sh) & 255) * t) << sh;
  return ch(16) | ch(8) | ch(0);
}
export const darker = (c: number, t = 0.25) => mix(c, 0x000000, t);
export const lighter = (c: number, t = 0.35) => mix(c, 0xffffff, t);

/* ---- the pixel UI kit (design/pixel-art-system.md section 4). Sizes are in screen px, drawn in rows of PU
   (one art pixel); corners are stepped, light comes from the top left. ---- */
/** round to whole art pixels / to an even number of them (so a centred box starts on an art pixel) */
const snap = (v: number) => Math.round(v / PU) * PU;
const snap2 = (v: number) => Math.max(PU * 2, Math.round(v / (PU * 2)) * PU * 2);
/** fill a box with `steps` stepped corners (one art pixel cut per step), with the Graphics' current fill style */
export function stepBox(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, steps = 1) {
  steps = Math.max(0, Math.min(steps, Math.floor(Math.min(w, h) / PU / 2)));
  for (let i = 0; i < steps; i++) {
    const n = (steps - i) * PU;
    g.fillRect(x + n, y + i * PU, w - n * 2, PU);
    g.fillRect(x + n, y + h - (i + 1) * PU, w - n * 2, PU);
  }
  g.fillRect(x, y + steps * PU, w, h - steps * PU * 2);
  return g;
}
/** the light / lip colours that go with a face colour (4.3): gold → white light and orange lip, steel → light blue and
   deep, and so on; others are mixed */
export function shadesOf(face: number): { hi: number; lip: number } {
  const map: Record<number, { hi: number; lip: number }> = {
    [UI.Y]: { hi: UI.W, lip: UI.O }, [UI.S]: { hi: UI.L, lip: UI.D }, [UI.R]: { hi: UI.O, lip: 0x8a2a24 },
    [UI.G]: { hi: UI.Y, lip: 0x3f6a28 }, [UI.T]: { hi: UI.L, lip: 0x1d6b7a }, [UI.N]: { hi: UI.W, lip: UI.M },
    [UI.M]: { hi: UI.L, lip: UI.S }, [UI.W]: { hi: 0xffffff, lip: UI.M }, [UI.P]: { hi: UI.PL, lip: UI.PD },
  };
  return map[face] ?? { hi: lighter(face, 0.45), lip: darker(face, 0.35) };
}
/** a raised piece (button, tab, knob): ink outline, the face, a light row along the top and a column down the left,
   and a lip PU*2 thick along the bottom (the button's thickness) */
export function bevel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, face: number, opts: { hi?: number | null; lip?: number; steps?: number; alpha?: number } = {}) {
  const sh = shadesOf(face), hi = opts.hi === undefined ? sh.hi : opts.hi, lip = opts.lip ?? sh.lip, st = opts.steps ?? 1, a = opts.alpha ?? 1;
  const si = Math.max(0, st - 1);
  g.fillStyle(UI.K, a); stepBox(g, x, y, w, h, st);
  g.fillStyle(lip, a); stepBox(g, x + PU, y + PU, w - PU * 2, h - PU * 2, si);
  g.fillStyle(face, a); stepBox(g, x + PU, y + PU, w - PU * 2, h - PU * 4, si);
  if (hi !== null && h >= PU * 6) {
    g.fillStyle(hi, a).fillRect(x + (si + 2) * PU, y + PU, w - (si + 2) * PU * 2, PU);
    g.fillRect(x + PU, y + (si + 2) * PU, PU, h - (si + 2) * PU * 2 - PU * 2);
  }
  return g;
}
/** a sunken piece (slot, bar track, slider groove, input): outline, the khaki fill, caramel shadow along the top and
   left, cream white along the bottom and right */
export function inset(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, fill: number = UI.M, steps = 1) {
  g.fillStyle(UI.K, 1); stepBox(g, x, y, w, h, steps);
  g.fillStyle(fill, 1).fillRect(x + PU, y + PU, w - PU * 2, h - PU * 2);
  g.fillStyle(UI.D, 1).fillRect(x + PU, y + PU, w - PU * 2, PU).fillRect(x + PU, y + PU, PU, h - PU * 2);
  if (h >= PU * 5) g.fillStyle(UI.W, 1).fillRect(x + PU * 2, y + h - PU * 2, w - PU * 3, PU).fillRect(x + w - PU * 2, y + PU * 2, PU, h - PU * 3);
  return g;
}
/** a window / panel frame, 4 art pixels: outline, a caramel band lit top-left and shaded bottom-right, an outline,
   then the cream paper fill; a gold rivet in each corner of the band */
export function pxPanel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, fill: number = UI.N) {
  g.fillStyle(UI.K, 1); stepBox(g, x, y, w, h, 2);
  g.fillStyle(UI.S, 1); stepBox(g, x + PU, y + PU, w - PU * 2, h - PU * 2, 1);
  g.fillStyle(UI.L, 1).fillRect(x + PU * 3, y + PU, w - PU * 6, PU).fillRect(x + PU, y + PU * 3, PU, h - PU * 6);
  g.fillStyle(UI.D, 1).fillRect(x + PU * 3, y + h - PU * 2, w - PU * 6, PU).fillRect(x + w - PU * 2, y + PU * 3, PU, h - PU * 6);
  g.fillStyle(UI.K, 1); stepBox(g, x + PU * 3, y + PU * 3, w - PU * 6, h - PU * 6, 1);
  g.fillStyle(fill, 1).fillRect(x + PU * 4, y + PU * 4, w - PU * 8, h - PU * 8);
  g.fillStyle(UI.Y, 1);
  for (const [rx, ry] of [[x + PU * 2, y + PU * 2], [x + w - PU * 3, y + PU * 2], [x + PU * 2, y + h - PU * 3], [x + w - PU * 3, y + h - PU * 3]]) g.fillRect(rx, ry, PU, PU);
  return g;
}
/** a small card (pills, info boxes): ink outline, a band one art pixel wide (lit along the top and left when it is the
   steel band), the fill */
export function pxCard(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, fill: number, band: number = UI.S, alpha = 1) {
  g.fillStyle(UI.K, alpha); stepBox(g, x, y, w, h, 1);
  g.fillStyle(band, alpha).fillRect(x + PU, y + PU, w - PU * 2, h - PU * 2);
  if (h >= PU * 8) g.fillStyle(shadesOf(band).hi, alpha).fillRect(x + PU * 2, y + PU, w - PU * 4, PU).fillRect(x + PU, y + PU * 2, PU, h - PU * 4);
  g.fillStyle(fill, alpha).fillRect(x + PU * 2, y + PU * 2, w - PU * 4, h - PU * 4);
  return g;
}
/** a little picture from rows of characters (one per art pixel; '.' is empty), colours looked up in `pal` */
export function pxSprite(g: Phaser.GameObjects.Graphics, x: number, y: number, rows: string[], pal: Record<string, number>, unit = PU) {
  rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.' && pal[ch] !== undefined) g.fillStyle(pal[ch], 1).fillRect(x + i * unit, y + j * unit, unit, unit); }));
  return g;
}
/** the 7 x 8 padlock of the locked state */
export const LOCK_ROWS = ['..KKK..', '.K...K.', '.K...K.', 'KKKKKKK', 'KLLLLLK', 'KLLKLLK', 'KLLKLLK', 'KKKKKKK'];
const TICK_ROWS = ['......KK', '.....KYK', 'KK..KYK.', 'KYKKYK..', '.KYYK...', '..KK....'];
const CROSS_ROWS = ['KK....KK', 'KRK..KRK', '.KRKKRK.', '..KRRK..', '.KRKKRK.', 'KRK..KRK', 'KK....KK'];
/** 3 x 5 pixel letters for badges and counts */
const GLYPH: Record<string, string[]> = {
  '0': ['111', '101', '101', '101', '111'], '1': ['010', '110', '010', '010', '111'], '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'], '4': ['101', '101', '111', '001', '001'], '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'], '7': ['111', '001', '010', '010', '010'], '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'], N: ['101', '111', '111', '111', '101'], E: ['111', '100', '110', '100', '111'],
  W: ['101', '101', '111', '111', '101'], x: ['000', '101', '010', '101', '000'], '/': ['001', '001', '010', '100', '100'],
};
/** write `s` in the 3 x 5 pixel letters at (x, y) (top left), one art pixel = `unit`; returns the width */
export function pxText(g: Phaser.GameObjects.Graphics, x: number, y: number, s: string, color: number, unit = PU) {
  g.fillStyle(color, 1);
  [...s].forEach((ch, k) => GLYPH[ch]?.forEach((r, j) => [...r].forEach((b, i) => { if (b === '1') g.fillRect(x + (k * 4 + i) * unit, y + j * unit, unit, unit); })));
  return (s.length * 4 - 1) * unit;
}
/** the NEW badge: 15 x 7 art pixels, ink outline, gold, ink letters; (x, y) is its centre */
export function newBadge(scene: Phaser.Scene, x: number, y: number) {
  const g = scene.add.graphics({ x, y }), w = PU * 15, h = PU * 7;
  g.fillStyle(UI.K, 1); stepBox(g, -w / 2, -h / 2, w, h, 1);
  g.fillStyle(UI.Y, 1).fillRect(-w / 2 + PU, -h / 2 + PU, w - PU * 2, h - PU * 2);
  pxText(g, -w / 2 + PU * 2, -h / 2 + PU, 'NEW', UI.K);
  return g;
}
/** the four gold corner brackets of the keyboard-focus / "do this next" mark, around a w x h box centred on (0, 0) */
export function focusMarks(g: Phaser.GameObjects.Graphics, w: number, h: number, gap = PU * 2) {
  const x0 = -w / 2 - gap, y0 = -h / 2 - gap, x1 = w / 2 + gap, y1 = h / 2 + gap, L = PU * 4;
  // each corner an L of gold one art pixel thick, on an ink backing one pixel wider
  const arms: [number, number, number, number][] = [
    [x0, y0, L, PU], [x0, y0, PU, L], [x1 - L, y0, L, PU], [x1 - PU, y0, PU, L],
    [x0, y1 - PU, L, PU], [x0, y1 - L, PU, L], [x1 - L, y1 - PU, L, PU], [x1 - PU, y1 - L, PU, L],
  ];
  g.fillStyle(UI.K, 1); arms.forEach(([x, y, aw, ah]) => g.fillRect(x - PU, y - PU, aw + PU * 2, ah + PU * 2));
  g.fillStyle(UI.Y, 1); arms.forEach(([x, y, aw, ah]) => g.fillRect(x, y, aw, ah));
  return g;
}

/** a big panel frame (menu windows, large panels): the 4-px pixel window frame */
export function woodFrame(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, fill: number = UI.N) {
  return pxPanel(g, x, y, w, h, fill);
}

/** a raised card: soft shadow, body, a light band along the top edge. Drawn into one Graphics. */
export function cardShape(scene: Phaser.Scene, w: number, h: number, r: number, fill: number, stroke?: number, opts: { strokeW?: number; shadow?: number; gloss?: number; wood?: boolean } = {}): Phaser.GameObjects.Graphics | Phaser.GameObjects.Container {
  const g = scene.add.graphics(), sh = opts.shadow ?? 8;
  if (PIXEL) {
    w = snap2(w); h = snap2(h);
    const x = -w / 2, y = -h / 2;
    if (sh) { g.fillStyle(UI.K, 0.3); stepBox(g, x, y + Math.max(PU, snap(sh)), w, h, 1); }
    // every big box (windows, dialogs, detail panels) gets the window frame, whatever accent colour it asked for;
    // everything else a small card with a band in the stroke colour
    if (opts.wood || (w >= 300 && h >= 300)) return pxPanel(g, x, y, w, h, fill === C.bg || fill === C.surface ? UI.N : fill);
    return pxCard(g, x, y, w, h, fill, stroke ?? (fill === UI.N ? UI.S : shadesOf(fill).lip));
  }
  if (sh) g.fillStyle(0x17323a, 0.10).fillRoundedRect(-w / 2 + 2, -h / 2 + sh, w - 4, h, r).fillStyle(0x17323a, 0.06).fillRoundedRect(-w / 2 - 2, -h / 2 + sh * 0.5, w + 4, h + 4, r + 2);
  g.fillStyle(fill, 1).fillRoundedRect(-w / 2, -h / 2, w, h, r);
  const gl = opts.gloss ?? 0.55, ins = Math.min(10, r * 0.5);
  if (gl && h > 30) g.fillStyle(0xffffff, gl * 0.6).fillRoundedRect(-w / 2 + ins, -h / 2 + 4, w - ins * 2, Math.min(h * 0.3, 26), { tl: r * 0.7, tr: r * 0.7, bl: 6, br: 6 });
  if (stroke !== undefined) g.lineStyle(opts.strokeW ?? 3, stroke, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, r);
  return g;
}

export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, opts: { fill?: number; stroke?: number; r?: number; dashed?: boolean } = {}) {
  const c = scene.add.container(x, y);
  c.add(cardShape(scene, w, h, opts.r ?? 28, opts.fill ?? C.surface, opts.stroke ?? C.line));
  c.setSize(w, h);
  return c;
}

/* ---- item slots, tabs, toggles ---- */
/** the states an item slot can show (4.6) */
export type SlotState = 'default' | 'hover' | 'selected' | 'pressed' | 'disabled' | 'locked';
/** draw an item slot, `s` px square centred on (cx, cy): sunken deep fill; hover adds a light ring outside, selected
   a 2-px gold edge, pressed an ink floor; locked shows the padlock (the caller then draws no item) */
export function slotFrame(g: Phaser.GameObjects.Graphics, cx: number, cy: number, s: number, state: SlotState = 'default') {
  s = snap2(s);
  const x = cx - s / 2, y = cy - s / 2;
  if (state === 'hover') { g.fillStyle(UI.O, 1); stepBox(g, x - PU, y - PU, s + PU * 2, s + PU * 2, 2); }
  if (state === 'pressed') { g.fillStyle(UI.K, 1); stepBox(g, x, y, s, s, 1); g.fillStyle(UI.S, 1).fillRect(x + PU, y + PU, s - PU * 2, s - PU * 2); }
  else inset(g, x, y, s, s);
  if (state === 'selected') {
    g.fillStyle(UI.Y, 1); stepBox(g, x, y, s, s, 1);
    g.fillStyle(UI.M, 1).fillRect(x + PU * 2, y + PU * 2, s - PU * 4, s - PU * 4);
    g.fillStyle(UI.D, 1).fillRect(x + PU * 2, y + PU * 2, s - PU * 4, PU);
  }
  if (state === 'locked') {
    const k = Math.max(PU, snap(s / 18)), lw = 7 * k, lh = 8 * k;
    pxSprite(g, cx - lw / 2, cy - lh / 2, LOCK_ROWS, { K: UI.D, L: UI.M }, k);
  }
  return g;
}
/** an item slot as an object: the frame, an optional NEW badge on its top-right corner */
export function slot(scene: Phaser.Scene, x: number, y: number, s: number, state: SlotState = 'default', opts: { isNew?: boolean } = {}) {
  const c = scene.add.container(x, y, [slotFrame(scene.add.graphics(), 0, 0, s, state)]);
  if (opts.isNew) c.add(newBadge(scene, s / 2 - PU * 4, -s / 2 - PU));
  c.setSize(s, s);
  return c;
}
/** a tab sitting on a panel's top edge, w x h px with its top at y: the open one is white with a stepped top and runs
   down `join` px into the panel; the others are background blue, shorter, lit along the top */
export function tabShape(g: Phaser.GameObjects.Graphics, cx: number, y: number, w: number, h: number, on: boolean, join = PU * 4) {
  w = snap2(w); h = snap(h);
  const x = cx - w / 2;
  if (on) {
    g.fillStyle(UI.K, 1); stepBox(g, x, y, w, h + join, 1);
    g.fillStyle(UI.P, 1).fillRect(x + PU, y + PU, w - PU * 2, h + join);
    g.fillStyle(UI.PL, 1).fillRect(x + PU * 2, y + PU, w - PU * 4, PU);
    g.fillStyle(UI.PD, 1).fillRect(x + PU, y + h + join - PU * 2, w - PU * 2, PU);
  } else {
    g.fillStyle(UI.K, 1); stepBox(g, x, y + PU * 2, w, h, 1);
    g.fillStyle(UI.M, 1).fillRect(x + PU, y + PU * 3, w - PU * 2, h - PU);
    g.fillStyle(UI.L, 1).fillRect(x + PU * 2, y + PU * 3, w - PU * 4, PU);
  }
  return g;
}
/** an on/off switch, 22 x 10 art pixels centred on (x, y): gold track with the knob on the right when on */
export function toggle(scene: Phaser.Scene, x: number, y: number, on: boolean) {
  const g = scene.add.graphics({ x, y }), w = PU * 22, h = PU * 10, x0 = -w / 2, y0 = -h / 2;
  g.fillStyle(UI.K, 1); stepBox(g, x0, y0, w, h, 3);
  g.fillStyle(on ? UI.Y : UI.M, 1); stepBox(g, x0 + PU, y0 + PU, w - PU * 2, h - PU * 2, 2);
  if (on) g.fillStyle(UI.O, 1).fillRect(x0 + PU * 3, y0 + PU * 7, PU * 16, PU);
  const k = on ? x0 + PU * 13 : x0 + PU;
  g.fillStyle(UI.K, 1); stepBox(g, k, y0 + PU, PU * 8, PU * 8, 2);
  g.fillStyle(UI.P, 1); stepBox(g, k + PU, y0 + PU * 2, PU * 6, PU * 6, 1); // the knob is a cream button piece
  g.fillStyle(UI.PD, 1).fillRect(k + PU * 2, y0 + PU * 6, PU * 4, PU);
  g.fillStyle(UI.PL, 1).fillRect(k + PU * 2, y0 + PU * 3, PU * 2, PU);
  return g;
}
/** a 10 x 10 check box centred on (x, y): gold with an ink tick when checked */
export function checkbox(scene: Phaser.Scene, x: number, y: number, on: boolean) {
  const g = scene.add.graphics({ x, y }), s = PU * 10, x0 = -s / 2, y0 = -s / 2;
  if (!on) return inset(g, x0, y0, s, s);
  g.fillStyle(UI.K, 1); stepBox(g, x0, y0, s, s, 1);
  g.fillStyle(UI.Y, 1).fillRect(x0 + PU, y0 + PU, s - PU * 2, s - PU * 2);
  g.fillStyle(UI.O, 1).fillRect(x0 + PU, y0 + s - PU * 2, s - PU * 2, PU);
  return pxSprite(g, x0 + PU, y0 + PU * 2, ['......KK', '.....KK.', 'K...KK..', 'KK.KK...', '.KKK....', '..K.....'], { K: UI.K });
}

/* ---- buttons ---- */
export type ButtonKind = 'go' | 'alt' | 'ghost' | 'round' | 'mic';
const LOOK: Record<ButtonKind, { fill: number; shade: number; stroke?: number; color: number }> = {
  go: PIXEL_NOW ? { fill: UI.Y, shade: UI.O, color: UI.K } : { fill: C.sun, shade: C.sunShade, stroke: 0xc28a00, color: C.sunInk },
  alt: PIXEL_NOW ? { fill: UI.P, shade: UI.PD, color: UI.PK } : { fill: C.surface, shade: C.line, stroke: C.line, color: C.ink },
  ghost: PIXEL_NOW ? { fill: UI.N, shade: UI.M, color: UI.PK } : { fill: C.surface, shade: C.surface, stroke: C.line, color: C.muted },
  round: PIXEL_NOW ? { fill: UI.P, shade: UI.PD, color: UI.PK } : { fill: C.blue, shade: 0x1d5a92, stroke: 0x1d5a92, color: 0xffffff },
  mic: PIXEL_NOW ? { fill: UI.R, shade: shadesOf(UI.R).lip, color: UI.W } : { fill: C.coral, shade: 0x9e3526, stroke: 0x9e3526, color: 0xffffff },
};
/** what a pixel button is showing (4.6) */
type BtnLook = 'default' | 'hover' | 'pressed';
export class Button extends Phaser.GameObjects.Container {
  private face: Phaser.GameObjects.Container;
  private shade: Phaser.GameObjects.Graphics;
  private bg!: Phaser.GameObjects.Graphics | Phaser.GameObjects.Container;
  private label?: Phaser.GameObjects.Text;
  private pic?: Phaser.GameObjects.Container;
  private lockG?: Phaser.GameObjects.Graphics;
  private badge?: Phaser.GameObjects.Graphics;
  private marks?: Phaser.GameObjects.Graphics;
  private enabled = true;
  private locked = false;
  private look: BtnLook = 'default';
  private pulse?: Phaser.Tweens.Tween | Phaser.Time.TimerEvent;
  private bw: number;
  private bh: number;
  constructor(scene: Phaser.Scene, x: number, y: number, private opts: {
    label?: string; emoji?: string; icon?: string; w?: number; h?: number; kind?: ButtonKind; size?: number;
    onClick: () => void; pulse?: boolean; silent?: boolean;
    /** pixel look: the padlock state (still clickable, so the screen can say why it is locked) */
    locked?: boolean;
    /** pixel look: the NEW badge on the top-right corner */
    isNew?: boolean;
  }) {
    super(scene, x, y);
    const kind = opts.kind ?? 'go', look = LOOK[kind];
    const round = kind === 'round' || kind === 'mic';
    let w = opts.w ?? (round ? 84 : 200), h = opts.h ?? (round ? w : kind === 'ghost' ? 48 : 64);
    if (PIXEL) { w = snap2(w); h = snap2(h); }
    this.bw = w; this.bh = h;
    const r = round ? w / 2 : kind === 'ghost' ? h / 2 : 20;
    const depth = PIXEL || kind === 'ghost' ? 0 : 6; // the pixel button carries its thickness inside its height
    this.locked = !!opts.locked;
    this.shade = this.scene.add.graphics();
    if (!PIXEL) {
      if (depth) this.shade.fillStyle(0x17323a, 0.12).fillRoundedRect(-w / 2 + 3, -h / 2 + depth + 5, w - 6, h, r);
      this.shade.fillStyle(look.shade, 1).fillRoundedRect(-w / 2, -h / 2 + depth, w, h, r);
    }
    this.face = this.scene.add.container(0, 0);
    this.drawFace(w, h, r, look.fill, look.stroke);
    if (opts.emoji) { this.pic = art(scene, 0, 0, opts.emoji, opts.label ? h * 0.48 : (opts.size ?? h * 0.5)); this.face.add(this.pic); }
    if (opts.icon) this.face.add(scene.add.image(0, 0, 'icon:' + opts.icon).setDisplaySize(h * 0.55, h * 0.55).setTint(look.color));
    if (opts.label) {
      this.label = text(scene, 0, 0, opts.label, 20, { display: kind !== 'ghost', color: look.color });
      this.face.add(this.label);
    }
    if (PIXEL) {
      this.lockG = this.scene.add.graphics();
      this.face.add(this.lockG);
    }
    this.fit(w, h);
    this.add([this.shade, this.face]);
    if (PIXEL && opts.isNew) this.setNew(true);
    this.setSize(w, h + depth);
    this.setInteractive({ useHandCursor: true });
    if (PIXEL) {
      // pixel look: no scaling (it would break the pixel grid); hover rings the button, pressing sinks it
      this.on('pointerdown', () => { if (this.enabled) this.show('pressed'); });
      this.on('pointerover', () => { if (this.enabled) this.show('hover'); });
      this.on('pointerout', () => this.show('default'));
      this.on('pointerup', () => {
        if (!this.enabled) return;
        this.show('hover');
        if (!opts.silent) sfx.tap();
        opts.onClick();
      });
    } else {
      const to = (scale: number, ms: number, ease = 'Quad.out') => { this.scene.tweens.killTweensOf(this); this.scene.tweens.add({ targets: this, scale, duration: ms, ease }); };
      this.on('pointerdown', () => { if (!this.enabled) return; this.face.y = depth / 2; to(0.94, 70); });
      this.on('pointerover', () => { if (this.enabled) to(1.04, 120); });
      this.on('pointerout', () => { this.face.y = 0; to(1, 120); });
      this.on('pointerup', () => {
        this.face.y = 0;
        if (!this.enabled) return;
        to(1, 260, 'Back.out');
        if (!opts.silent) sfx.tap();
        opts.onClick();
      });
    }
    if (opts.pulse) this.startPulse();
    scene.add.existing(this);
  }
  /** size the label to the button: the asked size (capped by the button's height), shrunk until the picture and the
     label fit inside the padding; a label still too long wraps onto two lines when the button is tall enough */
  private fit(w: number, h: number) {
    const lab = this.label;
    const lockW = PIXEL && this.locked ? 7 * PU + 6 : 0;
    if (!lab) { if (this.lockG) this.drawLock(0); return; }
    const round = this.opts.kind === 'round' || this.opts.kind === 'mic';
    const padX = round ? 6 : Math.max(10, Math.round(h * 0.26)), gap = 6;
    const picW = this.pic ? this.pic.width : lockW ? lockW - gap : 0;
    const maxW = w - padX * 2 - (picW ? picW + gap : 0), maxH = h - PU * 3;
    let s = Math.min(this.opts.size ?? (this.opts.kind === 'ghost' ? 20 : 28), Math.round(h * 0.46));
    lab.setWordWrapWidth(null).setFontSize(s);
    while ((lab.width > maxW || lab.height > maxH) && s > 12) lab.setFontSize(--s);
    if (lab.width > maxW && maxH >= 2.4 * s) { // two lines, then shrink again if needed
      lab.setWordWrapWidth(maxW, true).setLineSpacing(-2);
      while (lab.height > maxH && s > 11) lab.setFontSize(--s);
    }
    // the picture (or padlock) and the label as one group, centred; in the pixel look one art pixel up, because the
    // bottom lip is part of the button's height
    const total = picW + (picW ? gap : 0) + Math.min(lab.width, maxW);
    if (this.pic) this.pic.x = -total / 2 + picW / 2;
    const ly = PIXEL && this.opts.kind !== 'ghost' ? -PU : -1;
    lab.setPosition(picW ? -total / 2 + picW + gap + Math.min(lab.width, maxW) / 2 : 0, ly);
    if (this.pic && PIXEL) this.pic.y = ly;
    if (this.lockG) this.drawLock(picW && !this.pic ? -total / 2 : 0);
  }
  private drawLock(x: number) {
    const g = this.lockG!;
    g.clear();
    if (!this.locked) return;
    const lx = this.label ? snap(x) : -PU * 3.5;
    pxSprite(g, lx, -PU * 5, LOCK_ROWS, { K: UI.K, L: UI.L });
  }
  private drawFace(w: number, h: number, r: number, fill: number, stroke?: number) {
    this.bg?.destroy();
    if (!PIXEL) {
      this.bg = cardShape(this.scene, w, h, r, fill, stroke, { shadow: 0, gloss: fill === C.surface ? 0.5 : 0.75 });
      this.face.addAt(this.bg, 0);
      return;
    }
    this.bg = this.scene.add.graphics();
    this.face.addAt(this.bg, 0);
    this.paint();
  }
  /** the pixel button in its current state: default (bevel), hover (orange ring outside), pressed (sunk PU*2, no lip,
     the lip colour along the top), disabled / locked (khaki face, no light, caramel-shadow text) */
  private paint() {
    const g = this.bg as Phaser.GameObjects.Graphics, w = this.bw, h = this.bh, x = -w / 2, y = -h / 2;
    const kind = this.opts.kind ?? 'go', round = kind === 'round' || kind === 'mic', ghost = kind === 'ghost';
    const st = round ? 3 : ghost ? 2 : 1, look = LOOK[kind], off = !this.enabled || this.locked;
    const face = off ? UI.M : look.fill, sh = shadesOf(face);
    g.clear();
    if (this.look === 'hover' && this.enabled) { g.fillStyle(UI.O, 1); stepBox(g, x - PU, y - PU, w + PU * 2, h + PU * 2, st + 1); }
    if (ghost) { // a flat paper plate: outline, the cream fill, a light row
      g.fillStyle(UI.K, 0.85); stepBox(g, x, y, w, h, st);
      g.fillStyle(face, 0.92); stepBox(g, x + PU, y + PU, w - PU * 2, h - PU * 2, st - 1);
      g.fillStyle(this.look === 'pressed' ? UI.M : UI.W, 1).fillRect(x + PU * (st + 1), y + PU, w - PU * (st + 1) * 2, PU);
    } else if (this.look === 'pressed' && this.enabled) {
      g.fillStyle(UI.K, 1); stepBox(g, x, y + PU * 2, w, h - PU * 2, st);
      g.fillStyle(face, 1); stepBox(g, x + PU, y + PU * 3, w - PU * 2, h - PU * 4, Math.max(0, st - 1));
      g.fillStyle(sh.lip, 1).fillRect(x + PU * st, y + PU * 3, w - PU * st * 2, PU);
    } else bevel(g, x, y, w, h, face, { hi: off ? null : sh.hi, lip: off ? UI.S : look.shade, steps: st });
    const down = this.look === 'pressed' && this.enabled && !ghost ? PU * 2 : 0;
    this.face.list.forEach(o => { if (o !== this.bg) (o as unknown as { y: number }).y = (o === this.label || o === this.pic ? (ghost ? -1 : -PU) : 0) + down; });
    this.label?.setColor(css(off ? UI.D : look.color));
  }
  private show(look: BtnLook) {
    if (!PIXEL || this.look === look) return;
    this.look = look;
    this.paint();
  }
  private startPulse() {
    if (PIXEL) { // "do this next": the gold corner brackets blink (no scaling in the pixel look)
      this.marks ??= focusMarks(this.scene.add.graphics(), this.bw, this.bh);
      this.add(this.marks);
      this.pulse = this.scene.time.addEvent({ delay: 450, loop: true, callback: () => this.marks?.setVisible(!this.marks.visible) });
      return;
    }
    this.pulse = this.scene.tweens.add({ targets: this.face, scale: 1.06, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  }
  private stopPulse() {
    if (this.pulse instanceof Phaser.Time.TimerEvent) this.pulse.remove(); else this.pulse?.stop();
    this.pulse = undefined;
    this.marks?.setVisible(false);
    this.face.setScale(1);
  }
  setLabel(s: string) {
    if (!this.label) return this;
    this.label.setText(s);
    this.fit(this.bw, this.bh);
    return this;
  }
  setEnabled(on: boolean) {
    this.enabled = on;
    if (PIXEL) { this.look = 'default'; this.paint(); } else this.setAlpha(on ? 1 : 0.45);
    if (!on) this.stopPulse(); else if (this.opts.pulse && !this.pulse) this.startPulse();
    return this;
  }
  /** pixel look: show or clear the padlock state */
  setLocked(on: boolean) {
    this.locked = on;
    if (PIXEL) { this.fit(this.bw, this.bh); this.paint(); }
    return this;
  }
  /** pixel look: show or clear the NEW badge */
  setNew(on: boolean) {
    if (!PIXEL) return this;
    if (on && !this.badge) { this.badge = newBadge(this.scene, this.bw / 2 - PU * 5, -this.bh / 2 - PU); this.add(this.badge); }
    if (!on && this.badge) { this.badge.destroy(); this.badge = undefined; }
    return this;
  }
  get isEnabled() { return this.enabled; }
}

/* ---- tappable card (pictures, words, letter tiles) with selected / right / wrong states ---- */
export type CardState = 'idle' | 'sel' | 'ok' | 'bad';
export class Card extends Phaser.GameObjects.Container {
  private bg: Phaser.GameObjects.Graphics;
  private shadeG: Phaser.GameObjects.Graphics;
  state_: CardState = 'idle';
  private hover = false;
  constructor(scene: Phaser.Scene, x: number, y: number, public cw: number, public ch: number,
    content: { emoji?: string; label?: string; size?: number; display?: boolean;
      /** a Chinese caption under the picture (a picture alone can be unclear) */
      caption?: string }, onTap: (c: Card) => void) {
    super(scene, x, y);
    if (PIXEL) { this.cw = snap2(cw); this.ch = snap2(ch); }
    this.shadeG = scene.add.graphics();
    this.bg = scene.add.graphics();
    this.add([this.shadeG, this.bg]);
    const capSize = Math.max(15, Math.min(22, Math.round(this.ch * 0.15)));
    if (content.emoji && content.caption) {
      // the picture moves up, the caption sits along the bottom of the card
      const pic = Math.min(content.size ?? this.ch * 0.62, this.ch - capSize - 34);
      this.add(art(scene, 0, -capSize / 2 - 4, content.emoji, pic));
      const cap = text(scene, 0, this.ch / 2 - capSize / 2 - 12, content.caption, capSize, { weight: 800, color: C.ink });
      if (cap.width > this.cw - 16) cap.setScale((this.cw - 16) / cap.width);
      this.add(cap);
    } else if (content.emoji) this.add(art(scene, 0, 0, content.emoji, content.size ?? ch * 0.62));
    if (content.label) this.add(text(scene, 0, 0, content.label, content.size ?? 34, { display: content.display ?? true }));
    this.draw();
    this.setSize(this.cw, this.ch + 5);
    this.setInteractive({ useHandCursor: true });
    // a tapped card drops its hover outline at once (a letter tile flies off to its slot: the outline would ride
    // along and blink off on the next mouse move)
    this.on('pointerup', () => { if (this.hover) { this.hover = false; this.draw(); } onTap(this); });
    if (PIXEL) {
      this.on('pointerover', () => { this.hover = true; this.draw(); });
      this.on('pointerout', () => { this.hover = false; this.draw(); });
    }
    scene.add.existing(this);
    // pop in
    this.setScale(0.3).setAlpha(0);
    scene.tweens.add({ targets: this, scale: 1, alpha: 1, duration: 320, ease: 'Back.out', delay: Math.random() * 120 });
  }
  setState(s: CardState) { this.state_ = s; this.draw(); return this; }
  private draw() {
    const { cw: w, ch: h } = this, r = 22;
    const [fill, stroke] = {
      idle: [C.bg, C.line], sel: [C.bg, C.blue], ok: [C.leafSoft, C.leaf], bad: [C.coralSoft, C.coral],
    }[this.state_];
    if (PIXEL) {
      // a raised answer card: ink outline, a band (steel; gold when chosen, green right, red wrong; two art pixels
      // for those), the deep fill, a lip under it. Right and wrong also get a tick / cross, not only a colour.
      const x = -w / 2, y = -h / 2, band = { idle: UI.S, sel: UI.Y, ok: UI.G, bad: UI.R }[this.state_];
      const thick = this.state_ === 'idle' ? PU : PU * 2;
      this.shadeG.clear().fillStyle(UI.K, 1); stepBox(this.shadeG, x, y + PU * 2, w, h, 1);
      const g = this.bg.clear();
      if (this.hover && this.state_ === 'idle') { g.fillStyle(UI.O, 1); stepBox(g, x - PU, y - PU, w + PU * 2, h + PU * 2, 2); }
      g.fillStyle(UI.K, 1); stepBox(g, x, y, w, h, 1);
      g.fillStyle(band, 1).fillRect(x + PU, y + PU, w - PU * 2, h - PU * 2);
      g.fillStyle(shadesOf(band).hi, 1).fillRect(x + PU * 2, y + PU, w - PU * 4, PU);
      g.fillStyle(UI.W, 1).fillRect(x + PU + thick, y + PU + thick, w - (PU + thick) * 2, h - (PU + thick) * 2);
      g.fillStyle(UI.L, 1).fillRect(x + PU + thick, y + PU + thick, w - (PU + thick) * 2, PU);
      // the mark sits in the top-right corner; small tiles (letters) get it at half size so it never covers the letter
      const u = w < 120 ? PU / 2 : PU, mx = x + w - PU - thick - u * 9, my = y + PU + thick + u;
      if (this.state_ === 'ok') pxSprite(g, mx, my, TICK_ROWS, { K: UI.K, Y: UI.G }, u);
      if (this.state_ === 'bad') pxSprite(g, mx, my, CROSS_ROWS, { K: UI.K, R: UI.R }, u);
      return;
    }
    this.shadeG.clear().fillStyle(this.state_ === 'idle' ? C.line : stroke, 1).fillRoundedRect(-w / 2, -h / 2 + 5, w, h, r);
    this.bg.clear().fillStyle(fill, 1).fillRoundedRect(-w / 2, -h / 2, w, h, r)
      .fillStyle(0xffffff, 0.45).fillRoundedRect(-w / 2 + 10, -h / 2 + 4, w - 20, Math.min(h * 0.28, 24), { tl: 14, tr: 14, bl: 6, br: 6 })
      .lineStyle(3, stroke, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, r);
  }
  shake() {
    const x = this.x;
    this.scene.tweens.add({ targets: this, x: x + 9, duration: 60, yoyo: true, repeat: 2, onComplete: () => { this.x = x; } });
  }
}

/* ---- chips and bars ---- */
export type ChipKind = 'hungry' | 'full' | 'ready' | 'wait' | 'gold';
export function chip(scene: Phaser.Scene, x: number, y: number, label: string, kind: ChipKind) {
  const [fill, color] = { hungry: [C.coralSoft, C.coral], full: [C.leafSoft, C.leaf], ready: [C.dustSoft, C.dust], wait: [C.bg, C.muted], gold: [C.goldSoft, C.sunShade] }[kind];
  const t = text(scene, 0, 0, label, 17, { color: PIXEL && kind === 'gold' ? UI.B : color, weight: 800 });
  const w = t.width + 24, h = PIXEL ? 32 : 30;
  const bgShape = PIXEL ? pxCard(scene.add.graphics(), -snap2(w) / 2, -h / 2, snap2(w), h, UI.N, kind === 'wait' ? UI.S : color) : roundRect(scene, w, h, h / 2, fill);
  const c = scene.add.container(x, y, [bgShape, t]);
  c.setSize(w, h);
  return c;
}
export class Bar extends Phaser.GameObjects.Container {
  private fillG: Phaser.GameObjects.Graphics;
  private value = 0;
  constructor(scene: Phaser.Scene, x: number, y: number, private bw: number, private bh: number, private color: number) {
    super(scene, x, y);
    if (PIXEL) { this.bw = snap2(bw); this.bh = Math.max(PU * 4, snap(bh)); }
    this.fillG = scene.add.graphics();
    const track = PIXEL ? inset(scene.add.graphics(), -this.bw / 2, -this.bh / 2, this.bw, this.bh) : roundRect(scene, bw, bh, bh / 2, 0xf1f6f3, darker(C.line, 0.12), 3);
    this.add([track, this.fillG]);
    scene.add.existing(this);
    this.drawFill(0);
  }
  private drawFill(v: number) {
    this.fillG.clear();
    if (v <= 0) return;
    if (PIXEL) {
      // segments 3 art pixels wide with a 1-pixel gap, each lit along its top (4.5); thin bars fill solid
      // a thin bar (the battle HP / MP bars) fills everything inside the outline, over the track's lit and shaded
      // edge, or its colour is a 1-pixel sliver lost in the dark frame (2026-12-03)
      const thin = this.bh <= PU * 5, e = thin ? PU : PU * 2;
      const x0 = -this.bw / 2 + e, y0 = -this.bh / 2 + e, inner = this.bw - (thin ? PU * 2 : PU * 3), h = this.bh - (thin ? PU * 2 : PU * 3);
      const end = Math.max(PU, snap(inner * v)), hi = shadesOf(this.color).hi;
      if (h < PU * 2 || inner < PU * 24) {
        this.fillG.fillStyle(this.color, 1).fillRect(x0, y0, end, h);
        this.fillG.fillStyle(hi, 1).fillRect(x0, y0, end, PU);
        return;
      }
      for (let sx = 0; sx < end; sx += PU * 4) {
        const sw = Math.min(PU * 3, end - sx);
        this.fillG.fillStyle(this.color, 1).fillRect(x0 + sx, y0, sw, h);
        this.fillG.fillStyle(hi, 1).fillRect(x0 + sx, y0, sw, PU);
      }
      return;
    }
    const inner = this.bw - 8, h = this.bh - 8;
    const fw = Math.max(h, inner * v);
    this.fillG.fillStyle(this.color, 1).fillRoundedRect(-inner / 2, -h / 2, fw, h, h / 2);
    if (h >= 8) this.fillG.fillStyle(0xffffff, 0.35).fillRoundedRect(-inner / 2 + h / 4, -h / 2 + 2, Math.max(0, fw - h / 2), h * 0.32, h * 0.16);
  }
  set(v: number, animate = true) {
    v = Phaser.Math.Clamp(v, 0, 1);
    if (!animate) { this.value = v; this.drawFill(v); return this; }
    const from = { v: this.value };
    this.value = v;
    this.scene.tweens.add({ targets: from, v, duration: 450, ease: 'Sine.out', onUpdate: () => this.drawFill(from.v) });
    return this;
  }
}

/** lay objects out left-to-right centred on cx; returns the total width */
export type Sized = Phaser.GameObjects.GameObject & { x: number; displayWidth: number };
export function row(objs: Sized[], gap: number, cx = 0) {
  const total = objs.reduce((s, o) => s + o.displayWidth, 0) + gap * Math.max(0, objs.length - 1);
  let x = cx - total / 2;
  objs.forEach(o => { o.x = x + o.displayWidth / 2; x += o.displayWidth + gap; });
  return total;
}

/** dots for memory level */
export function dots(scene: Phaser.Scene, x: number, y: number, on: number, total: number) {
  const g = scene.add.graphics();
  const gap = 16;
  for (let i = 0; i < total; i++) g.fillStyle(i < on ? C.leaf : C.line, 1).fillCircle(x + (i - (total - 1) / 2) * gap, y, 6);
  return g;
}
