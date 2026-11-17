/* Small UI kit drawn with Phaser game objects: colours, text styles, art from emoji, buttons, cards,
   panels, chips and progress bars. The game renders at a fixed 1280×800 design size and is scaled to fit. */
import Phaser from 'phaser';
import { sfx } from '../core/audio';

export const W = 1280, H = 800;
export const C = {
  bg: 0xe4f4ec, surface: 0xffffff, ink: 0x17323a, muted: 0x55737a, line: 0xbfdccf,
  sun: 0xffc533, sunShade: 0xd79a00, sunInk: 0x3d2c00,
  leaf: 0x23945b, leafSoft: 0xd5f2e2, coral: 0xd9513d, coralSoft: 0xfde1dc, blue: 0x2f7fc6,
  dust: 0x8a5cf6, dustSoft: 0xece4ff, silver: 0x9fb2cc, silverSoft: 0xe9eef6, gold: 0xf2b400, goldSoft: 0xfff3c4,
  storm: 0x6f7d96, stormSoft: 0xdde3ee, stormInk: 0x2b3446, rain: 0x3d8fe0, cloud: 0xffffff,
  skyTop: 0xbfe6ff, skyBot: 0xe9f8ee, hill1: 0x9ad9a4, hill2: 0x7cc98c,
};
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
export const EMO: Record<string, string> = {
  '👨‍🌾': 'art:farmer', '🦊': 'art:milo-idle', '🐱': 'art:cat', '🐶': 'art:dog', '🦆': 'art:duck', '🐷': 'art:pig', '🐮': 'art:cow',
  '🌾': 'img:rice', '🚪': 'img:door', '👂': 'img:ear', '😴': 'img:sleep', '🌙': 'img:moon', '💤': 'img:zzz', '🎤': 'img:mic',
  '👋': 'img:wave', '❓': 'img:question', '🏡': 'img:house', '🔒': 'img:lock', '🔊': 'img:speaker', '✨': 'img:sparkles',
  '⭐': 'img:star', '🔥': 'img:fire', '🎉': 'img:party', '🔔': 'img:bell', '🔕': 'img:bellmute',
};
export const ART_FILES = ['cat', 'cow', 'dog', 'duck', 'farmer', 'pig', 'milo-idle', 'milo-happy', 'milo-oops', 'milo-wave', 'milo-point'];
export const IMG_FILES = ['bell', 'bellmute', 'door', 'ear', 'fire', 'house', 'lock', 'mic', 'moon', 'party', 'question', 'rice', 'sleep', 'sparkles', 'speaker', 'star', 'wave', 'zzz'];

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
      img.setScale((size * (key.startsWith('art:') ? 1.25 : 1)) / img.height);
      return img;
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
export function roundRect(scene: Phaser.Scene, w: number, h: number, r: number, fill: number, stroke?: number, strokeW = 3, alpha = 1) {
  const g = scene.add.graphics();
  g.fillStyle(fill, alpha).fillRoundedRect(-w / 2, -h / 2, w, h, r);
  if (stroke !== undefined) g.lineStyle(strokeW, stroke, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, r);
  return g;
}
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, opts: { fill?: number; stroke?: number; r?: number; dashed?: boolean } = {}) {
  const c = scene.add.container(x, y);
  c.add(roundRect(scene, w, h, opts.r ?? 28, opts.fill ?? C.surface, opts.stroke ?? C.line, 3));
  c.setSize(w, h);
  return c;
}

/* ---- buttons ---- */
export type ButtonKind = 'go' | 'alt' | 'ghost' | 'round' | 'mic';
const LOOK: Record<ButtonKind, { fill: number; shade: number; stroke?: number; color: number }> = {
  go: { fill: C.sun, shade: C.sunShade, color: C.sunInk },
  alt: { fill: C.surface, shade: C.line, stroke: C.line, color: C.ink },
  ghost: { fill: C.surface, shade: C.surface, stroke: C.line, color: C.muted },
  round: { fill: C.blue, shade: 0x1d5a92, color: 0xffffff },
  mic: { fill: C.coral, shade: 0x9e3526, color: 0xffffff },
};
export class Button extends Phaser.GameObjects.Container {
  private face: Phaser.GameObjects.Container;
  private shade: Phaser.GameObjects.Graphics;
  private bg!: Phaser.GameObjects.Graphics;
  private label?: Phaser.GameObjects.Text;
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
    this.shade = this.scene.add.graphics().fillStyle(look.shade, 1).fillRoundedRect(-w / 2, -h / 2 + depth, w, h, r);
    this.face = this.scene.add.container(0, 0);
    this.drawFace(w, h, r, look.fill, look.stroke);
    if (opts.emoji) this.face.add(art(scene, opts.label ? -w / 2 + h * 0.55 : 0, 0, opts.emoji, opts.size ?? h * 0.5));
    if (opts.icon) this.face.add(scene.add.image(0, 0, 'icon:' + opts.icon).setDisplaySize(h * 0.55, h * 0.55).setTint(look.color));
    if (opts.label) {
      this.label = text(scene, opts.emoji ? h * 0.25 : 0, 0, opts.label, opts.size ?? (kind === 'ghost' ? 20 : 28), { display: kind !== 'ghost', color: look.color });
      this.face.add(this.label);
    }
    this.add([this.shade, this.face]);
    this.setSize(w, h + depth);
    this.setInteractive({ useHandCursor: true });
    this.on('pointerdown', () => { if (this.enabled) this.face.y = depth / 2; });
    this.on('pointerout', () => { this.face.y = 0; });
    this.on('pointerup', () => {
      this.face.y = 0;
      if (!this.enabled) return;
      if (!opts.silent) sfx.tap();
      opts.onClick();
    });
    if (opts.pulse) this.startPulse();
    scene.add.existing(this);
  }
  private drawFace(w: number, h: number, r: number, fill: number, stroke?: number) {
    this.bg?.destroy();
    this.bg = roundRect(this.scene, w, h, r, fill, stroke, 3);
    this.face.addAt(this.bg, 0);
  }
  private startPulse() {
    this.pulse = this.scene.tweens.add({ targets: this.face, scale: 1.06, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  }
  setLabel(s: string) { this.label?.setText(s); return this; }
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
    this.shadeG.clear().fillStyle(this.state_ === 'idle' ? C.line : stroke, 1).fillRoundedRect(-w / 2, -h / 2 + 5, w, h, r);
    this.bg.clear().fillStyle(fill, 1).fillRoundedRect(-w / 2, -h / 2, w, h, r).lineStyle(3, stroke, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, r);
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
    this.add([roundRect(scene, bw, bh, bh / 2, C.surface, C.line, 3), this.fillG]);
    scene.add.existing(this);
    this.drawFill(0);
  }
  private drawFill(v: number) {
    const inner = this.bw - 8, h = this.bh - 8;
    this.fillG.clear();
    if (v > 0) this.fillG.fillStyle(this.color, 1).fillRoundedRect(-inner / 2, -h / 2, Math.max(h, inner * v), h, h / 2);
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
