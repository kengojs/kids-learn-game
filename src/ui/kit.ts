/* Small UI kit drawn with Phaser game objects: colours, text styles, art from emoji, buttons, cards,
   panels, chips and progress bars. The game renders at a fixed 1280×800 design size and is scaled to fit. */
import Phaser from 'phaser';
import { hdFrame } from './hdart';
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
/** the wood-and-parchment look of the pixel mode (warm cosy-farm menus): frames are dark-outlined wood, the insides
   paper. Swapped into C below, so every screen picks it up without changes. */
export const WOOD = { outline: 0x3e1f0e, dark: 0x7f4220, mid: 0xb5672c, light: 0xdf9a52, paper: 0xfff1d2, paperDeep: 0xf2d49c, track: 0x5a3018 };
// (read from the URL here, not from pixel.ts: the two modules import each other and this runs while loading)
const PIXEL_NOW = typeof location === 'undefined' || new URLSearchParams(location.search).get('px') !== '0';
if (PIXEL_NOW) Object.assign(C, {
  bg: 0xf6dfb0, surface: WOOD.paper, ink: 0x4b2a14, muted: 0x8a5f3c, line: 0xd4a062,
  leafSoft: 0xe1efb9, coralSoft: 0xfbd5bf, dustSoft: 0xeedcf2, goldSoft: 0xffe9a8, silverSoft: 0xece5d6, stormSoft: 0xe3dccb,
});
export const css = (n: number) => '#' + n.toString(16).padStart(6, '0');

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

/** a big wooden frame with paper inside (menu windows, large panels): dark outline, a wood band lit along the top
   and shaded along the bottom, a thin dark line, then the paper with a shadow row under its top edge */
export function woodFrame(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, fill: number = WOOD.paper) {
  g.fillStyle(WOOD.outline, 1); pxBox(g, x, y, w, h, 30);
  g.fillStyle(WOOD.mid, 1); pxBox(g, x + PU, y + PU, w - PU * 2, h - PU * 2, 22);
  g.fillStyle(WOOD.light, 1).fillRect(x + PU * 3, y + PU, w - PU * 6, PU).fillRect(x + PU, y + PU * 3, PU, h - PU * 7);
  g.fillStyle(WOOD.dark, 1).fillRect(x + PU * 3, y + h - PU * 2, w - PU * 6, PU).fillRect(x + w - PU * 2, y + PU * 3, PU, h - PU * 6);
  g.fillStyle(WOOD.outline, 1); pxBox(g, x + PU * 4, y + PU * 4, w - PU * 8, h - PU * 8, 10);
  g.fillStyle(fill, 1); pxBox(g, x + PU * 5, y + PU * 5, w - PU * 10, h - PU * 10, 0);
  g.fillStyle(darker(fill, 0.1), 1).fillRect(x + PU * 5, y + PU * 5, w - PU * 10, PU);
  return g;
}

/** a raised card: soft shadow, body, a light band along the top edge. Drawn into one Graphics. */
export function cardShape(scene: Phaser.Scene, w: number, h: number, r: number, fill: number, stroke?: number, opts: { strokeW?: number; shadow?: number; gloss?: number; wood?: boolean } = {}): Phaser.GameObjects.Graphics | Phaser.GameObjects.Container {
  const g = scene.add.graphics(), sh = opts.shadow ?? 8;
  if (PIXEL) {
    const x = -w / 2, y = -h / 2;
    if (sh) { g.fillStyle(0x2a1608, 0.22); pxBox(g, x, y + Math.max(PU, Math.round(sh / PU) * PU), w, h, r); }
    // plain paper boxes: the painted frames (hdart.ts) when loaded: the wooden window for big ones, the paper card else
    const paper = (fill === C.surface || fill === WOOD.paperDeep || fill === C.bg) && (stroke === undefined || stroke === C.line);
    const big = opts.wood || (w >= 300 && h >= 300);
    const hd = paper ? hdFrame(scene, big ? 'panel' : 'card', w, h, big ? 22 : 10) : null;
    if (hd) return scene.add.container(0, 0, [g, hd]);
    // big plain paper panels get the full wooden frame
    if (paper && fill !== C.bg && big) return woodFrame(g, x, y, w, h, fill);
    // everything else: a dark outline, a ring in the stroke colour, the body
    g.fillStyle(WOOD.outline, 1); pxBox(g, x, y, w, h, r);
    pxFrame(g, x + PU, y + PU, w - PU * 2, h - PU * 2, Math.max(0, r - PU), fill, stroke ?? darker(fill, 0.3));
    // a raised edge right inside: light along the top, a shade along the bottom
    const inner = (Math.round(r / 10) + 2) * PU;
    if ((opts.gloss ?? 0.55) && h > 30) {
      g.fillStyle(lighter(fill, 0.5), 1).fillRect(x + inner, y + PU * 2, w - inner * 2, PU);
      g.fillStyle(darker(fill, 0.1), 1).fillRect(x + inner, y + h - PU * 3, w - inner * 2, PU);
    }
    return g;
  }
  if (sh) g.fillStyle(0x17323a, 0.10).fillRoundedRect(-w / 2 + 2, -h / 2 + sh, w - 4, h, r).fillStyle(0x17323a, 0.06).fillRoundedRect(-w / 2 - 2, -h / 2 + sh * 0.5, w + 4, h + 4, r + 2);
  g.fillStyle(fill, 1).fillRoundedRect(-w / 2, -h / 2, w, h, r);
  const gl = opts.gloss ?? 0.55, inset = Math.min(10, r * 0.5);
  if (gl && h > 30) g.fillStyle(0xffffff, gl * 0.6).fillRoundedRect(-w / 2 + inset, -h / 2 + 4, w - inset * 2, Math.min(h * 0.3, 26), { tl: r * 0.7, tr: r * 0.7, bl: 6, br: 6 });
  if (stroke !== undefined) g.lineStyle(opts.strokeW ?? 3, stroke, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, r);
  return g;
}

export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, opts: { fill?: number; stroke?: number; r?: number; dashed?: boolean } = {}) {
  const c = scene.add.container(x, y);
  c.add(cardShape(scene, w, h, opts.r ?? 28, opts.fill ?? C.surface, opts.stroke ?? C.line));
  c.setSize(w, h);
  return c;
}

/* ---- buttons ---- */
export type ButtonKind = 'go' | 'alt' | 'ghost' | 'round' | 'mic';
const LOOK: Record<ButtonKind, { fill: number; shade: number; stroke?: number; color: number }> = {
  go: PIXEL_NOW ? { fill: 0xffc533, shade: 0xc77b12, stroke: 0xe0960f, color: 0x4b2a14 } : { fill: C.sun, shade: C.sunShade, stroke: 0xc28a00, color: C.sunInk },
  alt: PIXEL_NOW ? { fill: C.surface, shade: WOOD.mid, stroke: WOOD.light, color: C.ink } : { fill: C.surface, shade: C.line, stroke: C.line, color: C.ink },
  ghost: { fill: C.surface, shade: C.surface, stroke: C.line, color: C.muted },
  round: { fill: C.blue, shade: 0x1d5a92, stroke: 0x1d5a92, color: 0xffffff },
  mic: { fill: C.coral, shade: 0x9e3526, stroke: 0x9e3526, color: 0xffffff },
};
export class Button extends Phaser.GameObjects.Container {
  private face: Phaser.GameObjects.Container;
  private shade: Phaser.GameObjects.Graphics;
  private bg!: Phaser.GameObjects.Graphics | Phaser.GameObjects.Container;
  private label?: Phaser.GameObjects.Text;
  private pic?: Phaser.GameObjects.Container;
  private enabled = true;
  private pulse?: Phaser.Tweens.Tween;
  constructor(scene: Phaser.Scene, x: number, y: number, private opts: {
    label?: string; emoji?: string; icon?: string; w?: number; h?: number; kind?: ButtonKind; size?: number;
    onClick: () => void; pulse?: boolean; silent?: boolean;
  }) {
    super(scene, x, y);
    const kind = opts.kind ?? 'go', look = LOOK[kind];
    const round = kind === 'round' || kind === 'mic';
    const w = opts.w ?? (round ? 84 : 200), h = opts.h ?? (round ? w : kind === 'ghost' ? 48 : 64);
    const r = round ? w / 2 : kind === 'ghost' ? h / 2 : 20;
    const depth = kind === 'ghost' ? 0 : 6;
    this.shade = this.scene.add.graphics();
    if (PIXEL) {
      if (depth) { this.shade.fillStyle(0x2a1608, 0.22); pxBox(this.shade, -w / 2, -h / 2 + depth + PU, w, h, r); }
      this.shade.fillStyle(WOOD.outline, 1); pxBox(this.shade, -w / 2, -h / 2 + depth, w, h, r);
      this.shade.fillStyle(look.shade, 1); pxBox(this.shade, -w / 2 + PU, -h / 2 + depth + PU, w - PU * 2, h - PU * 2, Math.max(0, r - PU));
    } else {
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
      this.fit(w, h);
    }
    this.add([this.shade, this.face]);
    this.setSize(w, h + depth);
    this.setInteractive({ useHandCursor: true });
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
    if (opts.pulse) this.startPulse();
    scene.add.existing(this);
  }
  /** size the label to the button: the asked size (capped by the button's height), shrunk until the picture and the
     label fit inside the padding; a label still too long wraps onto two lines when the button is tall enough */
  private fit(w: number, h: number) {
    const lab = this.label;
    if (!lab) return;
    const round = this.opts.kind === 'round' || this.opts.kind === 'mic';
    const padX = round ? 6 : Math.max(10, Math.round(h * 0.26)), gap = 6;
    const picW = this.pic ? this.pic.width : 0;
    const maxW = w - padX * 2 - (picW ? picW + gap : 0), maxH = h - PU * 3;
    let s = Math.min(this.opts.size ?? (this.opts.kind === 'ghost' ? 20 : 28), Math.round(h * 0.46));
    lab.setWordWrapWidth(null).setFontSize(s);
    while ((lab.width > maxW || lab.height > maxH) && s > 12) lab.setFontSize(--s);
    if (lab.width > maxW && maxH >= 2.4 * s) { // two lines, then shrink again if needed
      lab.setWordWrapWidth(maxW, true).setLineSpacing(-2);
      while (lab.height > maxH && s > 11) lab.setFontSize(--s);
    }
    // the picture and the label as one group, centred (a hair up: the lip below reads as part of the button)
    const total = picW + (picW ? gap : 0) + Math.min(lab.width, maxW);
    if (this.pic) this.pic.x = -total / 2 + picW / 2;
    lab.setPosition(picW ? -total / 2 + picW + gap + Math.min(lab.width, maxW) / 2 : 0, -1);
  }
  private drawFace(w: number, h: number, r: number, fill: number, stroke?: number) {
    this.bg?.destroy();
    if (!PIXEL) {
      this.bg = cardShape(this.scene, w, h, r, fill, stroke, { shadow: 0, gloss: fill === C.surface ? 0.5 : 0.75 });
      this.face.addAt(this.bg, 0);
      return;
    }
    // a plain pixel button: dark outline, the face colour, a light row along the top and a soft shade along the
    // bottom. No painted rim, so the label always has the whole inside.
    const g = this.scene.add.graphics(), x = -w / 2, y = -h / 2;
    const ghost = this.opts.kind === 'ghost';
    g.fillStyle(WOOD.outline, ghost ? 0.75 : 1); pxBox(g, x, y, w, h, r);
    g.fillStyle(fill, ghost ? 0.94 : 1); pxBox(g, x + PU, y + PU, w - PU * 2, h - PU * 2, Math.max(0, r - PU));
    const inner = (Math.round(r / 10) + 1) * PU;
    if (h > 30) {
      g.fillStyle(lighter(fill, 0.6), 1).fillRect(x + inner, y + PU * 2, w - inner * 2, PU);
      g.fillStyle(darker(fill, 0.08), 1).fillRect(x + inner, y + h - PU * 3, w - inner * 2, PU);
    }
    this.bg = g;
    this.face.addAt(this.bg, 0);
  }
  private startPulse() {
    this.pulse = this.scene.tweens.add({ targets: this.face, scale: 1.06, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  }
  setLabel(s: string) {
    if (!this.label) return this;
    this.label.setText(s);
    const round = this.opts.kind === 'round' || this.opts.kind === 'mic', w = this.opts.w ?? (round ? 84 : 200);
    this.fit(w, this.opts.h ?? (round ? w : this.opts.kind === 'ghost' ? 48 : 64));
    return this;
  }
  setEnabled(on: boolean) {
    this.enabled = on;
    this.setAlpha(on ? 1 : 0.45);
    if (!on) { this.pulse?.stop(); this.face.setScale(1); this.pulse = undefined; } else if (this.opts.pulse && !this.pulse) this.startPulse();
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
  constructor(scene: Phaser.Scene, x: number, y: number, public cw: number, public ch: number,
    content: { emoji?: string; label?: string; size?: number; display?: boolean }, onTap: (c: Card) => void) {
    super(scene, x, y);
    this.shadeG = scene.add.graphics();
    this.bg = scene.add.graphics();
    this.add([this.shadeG, this.bg]);
    if (content.emoji) this.add(art(scene, 0, 0, content.emoji, content.size ?? ch * 0.62));
    if (content.label) this.add(text(scene, 0, 0, content.label, content.size ?? 34, { display: content.display ?? true }));
    this.draw();
    this.setSize(cw, ch + 5);
    this.setInteractive({ useHandCursor: true });
    this.on('pointerup', () => onTap(this));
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
      this.shadeG.clear().fillStyle(this.state_ === 'idle' ? C.line : stroke, 1); pxBox(this.shadeG, -w / 2, -h / 2 + PU, w, h, r);
      this.bg.clear(); pxFrame(this.bg, -w / 2, -h / 2, w, h, r, fill, stroke);
      this.bg.fillStyle(0xffffff, 0.5).fillRect(-w / 2 + PU * 3, -h / 2 + PU * 2, w - PU * 6, PU);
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
  const t = text(scene, 0, 0, label, 17, { color, weight: 800 });
  const w = t.width + 24, h = 30;
  const c = scene.add.container(x, y, [roundRect(scene, w, h, h / 2, fill), t]);
  c.setSize(w, h);
  return c;
}
export class Bar extends Phaser.GameObjects.Container {
  private fillG: Phaser.GameObjects.Graphics;
  private value = 0;
  constructor(scene: Phaser.Scene, x: number, y: number, private bw: number, private bh: number, private color: number) {
    super(scene, x, y);
    this.fillG = scene.add.graphics();
    this.add([PIXEL ? roundRect(scene, bw, bh, bh / 2, WOOD.track, WOOD.outline) : roundRect(scene, bw, bh, bh / 2, 0xf1f6f3, darker(C.line, 0.12), 3), this.fillG]);
    scene.add.existing(this);
    this.drawFill(0);
  }
  private drawFill(v: number) {
    const inner = this.bw - 8, h = this.bh - 8;
    this.fillG.clear();
    if (v <= 0) return;
    const fw = Math.max(h, inner * v);
    if (PIXEL) {
      const fx = Math.max(PU, Math.round(fw / PU) * PU);
      this.fillG.fillStyle(this.color, 1); pxBox(this.fillG, -inner / 2, -h / 2, fx, h, h * 2);
      if (h >= 8) this.fillG.fillStyle(0xffffff, 0.35).fillRect(-inner / 2 + PU, -h / 2 + PU / 2, Math.max(0, fx - PU * 2), PU / 2 * Math.min(2, Math.floor(h / 8)));
      return;
    }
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
