/* Effects: sparkle bursts, confetti, floating numbers, screen flash, rain. All built from textures made in Boot. */
import Phaser from 'phaser';
import { C, text, W, H, halo } from './kit';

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
