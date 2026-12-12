/* Effects: sparkle bursts, confetti, floating numbers, screen flash, rain, the coin fountain. Built from textures made in Boot (or on first use). */
import Phaser from 'phaser';
import { C, text, W, H, halo } from './kit';
import { sfx } from '../core/audio';

/** textures generated once at boot so effects need no image files */
export function makeFxTextures(scene: Phaser.Scene) {
  const g = scene.add.graphics();
  const star = (cx: number, cy: number, r: number) => {
    const pts: Phaser.Math.Vector2[] = [];
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; pts.push(new Phaser.Math.Vector2(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr)); }
    g.fillPoints(pts, true);
  };
  g.clear().fillStyle(0xffffff, 1); star(16, 16, 15); g.generateTexture('fx:star', 32, 32);
  g.clear().fillStyle(0xffffff, 1).fillRect(0, 0, 12, 18); g.generateTexture('fx:conf', 12, 18);
  g.clear().fillStyle(0xffffff, 1).fillCircle(8, 8, 8); g.generateTexture('fx:dot', 16, 16);
  g.clear().fillStyle(0xffffff, 1).fillEllipse(5, 9, 10, 18); g.generateTexture('fx:drop', 10, 18);
  g.destroy();
}

const COLORS = [C.sun, C.leaf, 0xff8370, C.blue, 0xffffff];

export function burst(scene: Phaser.Scene, x: number, y: number, n = 14, depth = 1000) {
  const p = scene.add.particles(x, y, 'fx:star', {
    speed: { min: 140, max: 360 }, angle: { min: 0, max: 360 }, scale: { start: 0.9, end: 0 },
    lifespan: 700, tint: COLORS, gravityY: 300, emitting: false,
  });
  p.setDepth(depth);
  p.explode(n);
  scene.time.delayedCall(900, () => p.destroy());
}

export function confetti(scene: Phaser.Scene, depth = 1000) {
  const p = scene.add.particles(0, -20, 'fx:conf', {
    x: { min: 0, max: W }, speedY: { min: 220, max: 420 }, speedX: { min: -60, max: 60 },
    rotate: { min: 0, max: 360 }, lifespan: 2600, tint: [C.sun, C.leaf, C.coral, C.blue, C.dust], quantity: 6, frequency: 30,
  });
  p.setDepth(depth);
  scene.time.delayedCall(900, () => p.stop());
  scene.time.delayedCall(3600, () => p.destroy());
}

/** a number or word that pops up, hangs a moment and floats away; `big` for crits and other highlights */
export function floatText(scene: Phaser.Scene, x: number, y: number, s: string, color = C.sunShade, big = false) {
  const t = text(scene, x + (Math.random() - 0.5) * 24, y, s, big ? 48 : 40, { display: true, color }).setDepth(1000).setStroke(halo('#ffffff'), big ? 8 : 6);
  t.setShadow(0, 4, 'rgba(23,50,58,0.35)', 4, true, true);
  t.setScale(0.3);
  scene.tweens.chain({ targets: t, tweens: [
    { scale: big ? 1.35 : 1.15, duration: 140, ease: 'Back.out' },
    { scale: 1, duration: 120, ease: 'Sine.out' },
    { y: y - 80, alpha: 0, duration: 750, delay: big ? 380 : 260, ease: 'Sine.in' },
  ], onComplete: () => t.destroy() });
}

/** a hit landing: a white ring that spreads and a spray of sparks */
export function impact(scene: Phaser.Scene, x: number, y: number, color = 0xffffff, strong = false) {
  const ring = scene.add.circle(x, y, 20).setStrokeStyle(strong ? 10 : 7, color, 1).setDepth(999);
  scene.tweens.add({ targets: ring, scale: strong ? 3.6 : 2.6, alpha: 0, duration: strong ? 380 : 300, ease: 'Quad.out', onComplete: () => ring.destroy() });
  const core = scene.add.circle(x, y, strong ? 34 : 24, 0xffffff, 0.9).setDepth(999);
  scene.tweens.add({ targets: core, scale: 0.2, alpha: 0, duration: 180, onComplete: () => core.destroy() });
  const p = scene.add.particles(x, y, 'fx:star', {
    speed: { min: 180, max: strong ? 520 : 380 }, angle: { min: 0, max: 360 }, scale: { start: strong ? 0.7 : 0.5, end: 0 },
    lifespan: 380, tint: [0xffffff, color, C.sun], emitting: false,
  }).setDepth(1000);
  p.explode(strong ? 16 : 9);
  scene.time.delayedCall(500, () => p.destroy());
}

export function flash(scene: Phaser.Scene) {
  const r = scene.add.rectangle(W / 2, H / 2, W, H, 0xffffff, 0.75).setDepth(1001);
  scene.tweens.add({ targets: r, alpha: 0, duration: 450, onComplete: () => r.destroy() });
}

export function rain(scene: Phaser.Scene, x: number, y: number, w: number) {
  const p = scene.add.particles(x, y, 'fx:drop', {
    x: { min: -w / 2, max: w / 2 }, speedY: { min: 380, max: 520 }, lifespan: 420, tint: C.rain, alpha: { start: 0.9, end: 0.2 },
    quantity: 3, frequency: 25,
  });
  p.setDepth(900);
  scene.time.delayedCall(700, () => p.stop());
  scene.time.delayedCall(1300, () => p.destroy());
}

export function wobble(scene: Phaser.Scene, target: Phaser.GameObjects.Components.Transform & Phaser.GameObjects.GameObject) {
  scene.tweens.add({ targets: target, angle: { from: -10, to: 10 }, duration: 90, yoyo: true, repeat: 2, onComplete: () => { target.angle = 0; } });
}
export function hop(scene: Phaser.Scene, target: Phaser.GameObjects.Components.Transform & Phaser.GameObjects.GameObject) {
  const y = target.y;
  scene.tweens.add({ targets: target, y: y - 24, duration: 160, yoyo: true, ease: 'Quad.out', onComplete: () => { target.y = y; } });
}

/** the study-book texture, drawn on first use: a blue cover, white pages and a gold star (pixel-crisp) */
function bookTexture(scene: Phaser.Scene) {
  if (scene.textures.exists('fx:book')) return;
  const g = scene.add.graphics();
  g.fillStyle(0x1d3f8a, 1).fillRect(0, 2, 30, 24);          // dark outline
  g.fillStyle(0x3d7be0, 1).fillRect(2, 4, 26, 20);          // cover
  g.fillStyle(0xffffff, 1).fillRect(4, 22, 24, 3);          // page edges
  g.fillStyle(0xd6e4ff, 1).fillRect(4, 24, 24, 1);
  g.fillStyle(0x24539f, 1).fillRect(14, 4, 2, 18);          // spine line
  g.fillStyle(0xffd34d, 1).fillRect(20, 9, 4, 4).fillRect(21, 7, 2, 8).fillRect(19, 10, 6, 2); // star
  g.fillStyle(0x9cc2ff, 1).fillRect(4, 6, 6, 2);            // shine
  g.generateTexture('fx:book', 30, 28);
  g.destroy();
}

/**
 * 学识喷泉 (GDD §4, first right answer to a question type; effect only, no extra reward): a banner "新题型！" with the type's name, a jet of water
 * sparkles and spinning study books shooting up from (x, y), raining down, then flying into a 📖 counter that pops up
 * in the top-right corner and counts up to the new total (no counter when the answer earned no points). Taps pass
 * through; it clears itself in about 3 s.
 * Example: `knowledgeFountain(this, W / 2, H - 160, r.points, S().currencies.points, '听音选图片')`.
 * @param amount the study points this answer earned (its usual reward)
 * @param total the study points after the reward (the counter counts from total − amount up to it)
 * @param typeName the question type's name shown on the banner
 */
export function knowledgeFountain(scene: Phaser.Scene, x: number, y: number, amount: number, total: number, typeName: string, depth = 1200) {
  bookTexture(scene);
  sfx.fountain();
  // the banner: slides down from the top, holds, leaves
  const ban = scene.add.container(W / 2, -90).setDepth(depth + 3);
  const bw = 640, bh = 120;
  const bbg = scene.add.graphics().fillStyle(0x1d3f8a, 1).fillRoundedRect(-bw / 2 - 5, -bh / 2 - 5, bw + 10, bh + 10, 26)
    .fillStyle(0xeaf2ff, 1).fillRoundedRect(-bw / 2, -bh / 2, bw, bh, 22).fillStyle(0x3d7be0, 1).fillRoundedRect(-bw / 2, -bh / 2, bw, 44, { tl: 22, tr: 22, bl: 0, br: 0 });
  const t1 = text(scene, 0, -bh / 2 + 22, '✨ 新题型首次答对！学识喷泉 ✨', 26, { weight: 800, color: 0xffffff });
  const t2 = text(scene, 0, 20, amount > 0 ? `「${typeName}」  📖 +${amount}` : `「${typeName}」`, 34, { display: true, color: C.ink });
  ban.add([bbg, t1, t2]);
  scene.tweens.chain({ targets: ban, tweens: [
    { y: 130, duration: 320, ease: 'Back.out' },
    { scale: 1.06, duration: 160, yoyo: true, ease: 'Sine.inOut' },
    { y: -90, duration: 280, ease: 'Back.in', delay: 1900 },
  ], onComplete: () => ban.destroy() });
  // the jet: a column of water sparkles rising from the spout
  const jet = scene.add.particles(x, y, 'fx:drop', {
    x: { min: -14, max: 14 }, speedY: { min: -900, max: -620 }, speedX: { min: -140, max: 140 }, gravityY: 1300,
    lifespan: 1100, scale: { start: 1.2, end: 0.4 }, alpha: { start: 0.95, end: 0 }, tint: [0x7cc8ff, 0xb8e4ff, 0xffffff, 0x3d7be0],
    quantity: 4, frequency: 22,
  }).setDepth(depth);
  const glitter = scene.add.particles(x, y, 'fx:star', {
    x: { min: -20, max: 20 }, speedY: { min: -820, max: -520 }, speedX: { min: -220, max: 220 }, gravityY: 1000,
    lifespan: 1300, scale: { start: 0.6, end: 0 }, rotate: { min: 0, max: 360 }, tint: [C.sun, 0xffffff, 0x9cc2ff],
    quantity: 1, frequency: 45,
  }).setDepth(depth + 1);
  // a pool ring splashing at the spout
  const ring = scene.add.ellipse(x, y + 8, 60, 18).setStrokeStyle(5, 0x7cc8ff, 1).setDepth(depth);
  scene.tweens.add({ targets: ring, scaleX: 4, scaleY: 3, alpha: 0, duration: 700, repeat: 2 });
  scene.time.delayedCall(1300, () => { jet.stop(); glitter.stop(); });
  scene.time.delayedCall(2600, () => { jet.destroy(); glitter.destroy(); ring.destroy(); });
  // the counter: a blue pill in the top-right corner
  const px = W - 150;
  const pill = scene.add.container(px, -60).setDepth(depth + 2).setVisible(amount > 0);
  const bg = scene.add.graphics().fillStyle(0x1d3f8a, 1).fillRoundedRect(-112, -30, 224, 60, 30).fillStyle(0xeaf2ff, 1).fillRoundedRect(-108, -26, 216, 52, 26);
  const icon = scene.add.image(-74, 0, 'fx:book').setScale(1.5);
  const label = text(scene, 22, 0, String(total - amount), 30, { display: true, color: C.ink });
  pill.add([bg, icon, label]);
  scene.tweens.add({ targets: pill, y: 56, duration: 260, ease: 'Back.out' });
  // the books: shoot up with the water, spin, fall, then fly into the counter
  const n = Math.min(24, 10 + Math.round(amount / 3));
  let landed = 0;
  for (let i = 0; i < n; i++) {
    scene.time.delayedCall(80 + i * Math.min(45, 1000 / n), () => {
      if (!scene.sys.isActive()) return;
      const b = scene.add.image(x + (Math.random() - 0.5) * 24, y, 'fx:book').setDepth(depth + 1).setScale(1.2 + Math.random() * 0.5);
      scene.tweens.add({ targets: b, angle: (Math.random() < 0.5 ? -1 : 1) * 360, duration: 700 + Math.random() * 400, repeat: -1 });
      const topY = y - 300 - Math.random() * 220, side = (Math.random() - 0.5) * 560, fallY = y - 20 + Math.random() * 60;
      scene.tweens.chain({ targets: b, tweens: [
        { x: b.x + side * 0.5, y: topY, duration: 460, ease: 'Quad.out' },
        { x: b.x + side, y: fallY, duration: 480, ease: 'Quad.in' },
        amount > 0 ? { x: px - 74, y: 56, scale: 0.9, duration: 420 + Math.random() * 160, ease: 'Cubic.in', delay: 40 } : { alpha: 0, scale: 0.4, duration: 300 },
      ], onComplete: () => {
        b.destroy();
        landed++;
        if (label.active) label.setText(String(total - amount + Math.round(amount * landed / n)));
        if (amount <= 0) return;
        if (icon.active) scene.tweens.add({ targets: icon, scale: 1.9, duration: 70, yoyo: true });
        if (landed % 2) sfx.bookIn(landed);
        if (landed === n) {
          sfx.star(4);
          scene.time.delayedCall(900, () => { if (pill.active) scene.tweens.add({ targets: pill, y: -60, duration: 260, ease: 'Back.in', onComplete: () => pill.destroy() }); });
        }
      } });
    });
  }
}

/** the coin texture, drawn on first use: a gold disc with a darker rim, a stamped star and a shine (pixel-crisp) */
function coinTexture(scene: Phaser.Scene) {
  if (scene.textures.exists('fx:coin')) return;
  const g = scene.add.graphics();
  g.fillStyle(0x8a5a00, 1).fillCircle(14, 14, 14);
  g.fillStyle(0xf2b400, 1).fillCircle(14, 14, 12);
  g.fillStyle(0xffd34d, 1).fillCircle(14, 14, 9);
  g.fillStyle(0xd79a00, 1).fillRect(12, 7, 4, 14).fillRect(7, 12, 14, 4);
  g.fillStyle(0xfff6c8, 1).fillRect(7, 6, 4, 3).fillRect(6, 9, 2, 3);
  g.generateTexture('fx:coin', 28, 28);
  g.destroy();
}

/**
 * 金币喷泉 (story gold, GDD §10.2.1): coins shoot up from (x, y) like a fountain, spin, rain down, then fly into a 🪙
 * counter that pops up in the top-left corner and counts up to the new total. More gold → more coins (6 … 40).
 * Example: `coinFountain(this, W / 2, H - 200, 12, S().currencies.gold)` after a reward of 12 was paid.
 * @param total the gold after the reward (the counter counts from total − amount up to it)
 */
export function coinFountain(scene: Phaser.Scene, x: number, y: number, amount: number, total: number, depth = 1200) {
  if (amount <= 0) return;
  coinTexture(scene);
  const n = Math.min(40, 6 + Math.round(amount * 1.5));
  // the counter: a gold pill that slides in, counts up and leaves
  const pill = scene.add.container(150, -60).setDepth(depth + 1);
  const bg = scene.add.graphics().fillStyle(0x8a5a00, 1).fillRoundedRect(-112, -30, 224, 60, 30).fillStyle(0xfff3c4, 1).fillRoundedRect(-108, -26, 216, 52, 26);
  const icon = scene.add.image(-74, 0, 'fx:coin').setScale(1.5);
  const label = text(scene, 22, 0, String(total - amount), 30, { display: true, color: C.sunInk });
  pill.add([bg, icon, label]);
  scene.tweens.add({ targets: pill, y: 56, duration: 260, ease: 'Back.out' });
  let shown = total - amount, landed = 0;
  const plus = text(scene, x, y - 40, `+${amount}`, 56, { display: true, color: 0xffd34d }).setDepth(depth + 2).setStroke(halo('#5a3a00'), 10).setScale(0.3);
  scene.tweens.chain({ targets: plus, tweens: [
    { scale: 1.3, duration: 180, ease: 'Back.out' },
    { y: y - 120, scale: 1, duration: 900, ease: 'Sine.out' },
    { alpha: 0, duration: 300 },
  ], onComplete: () => plus.destroy() });
  for (let i = 0; i < n; i++) {
    const delay = i * Math.min(35, 900 / n);
    scene.time.delayedCall(delay, () => {
      if (!scene.sys.isActive()) return;
      const c = scene.add.image(x + (Math.random() - 0.5) * 30, y, 'fx:coin').setDepth(depth).setScale(1.1 + Math.random() * 0.5);
      if (i % 3 === 0) sfx.coin();
      // the spin: the coin's width flips back and forth
      scene.tweens.add({ targets: c, scaleX: { from: c.scaleX, to: 0.15 }, duration: 120 + Math.random() * 80, yoyo: true, repeat: -1 });
      const topY = y - 220 - Math.random() * 200, side = (Math.random() - 0.5) * 520, fallY = y + 40 + Math.random() * 60;
      scene.tweens.chain({ targets: c, tweens: [
        { x: c.x + side * 0.5, y: topY, duration: 420, ease: 'Quad.out' },
        { x: c.x + side, y: fallY, duration: 460, ease: 'Quad.in' },
        { x: pill.x - 74, y: 56, scale: 0.9, duration: 420 + Math.random() * 160, ease: 'Cubic.in', delay: 60 },
      ], onComplete: () => {
        c.destroy();
        landed++;
        shown = total - amount + Math.round(amount * landed / n);
        if (label.active) label.setText(String(shown));
        if (icon.active) scene.tweens.add({ targets: icon, scale: 1.9, duration: 70, yoyo: true });
        if (landed === n) {
          sfx.star(4);
          scene.time.delayedCall(900, () => { if (pill.active) scene.tweens.add({ targets: pill, y: -60, duration: 260, ease: 'Back.in', onComplete: () => pill.destroy() }); });
        }
      } });
    });
  }
}
