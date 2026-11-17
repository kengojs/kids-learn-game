/* Code-drawn scenery behind every screen: a sky gradient, a soft sun, drifting clouds, layered hills with trees,
   grass and flowers, and slow floating pollen. The land is drawn once per look into a texture and reused, so a
   screen costs one image plus a few clouds. A region picks its look from its theme tags (forest or meadow). */
import Phaser from 'phaser';
import { W, H, mix, lighter, darker } from './kit';
import { PIXEL, pixelizeTexture } from './pixel';

export type Look = 'meadow' | 'forest';
export const lookOf = (tags: string[]): Look => (tags.some(t => t === 'nature' || t === 'forest') ? 'forest' : 'meadow');

/** a small seeded random so the same region always draws the same land */
function rand(seed: number) {
  let t = seed >>> 0;
  return () => { t += 0x6d2b79f5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
}

const LAND_H = 380;

function hill(g: Phaser.GameObjects.Graphics, base: number, amp: number, waves: number, phase: number, color: number) {
  const pts: Phaser.Math.Vector2[] = [new Phaser.Math.Vector2(0, LAND_H)];
  for (let x = 0; x <= W; x += 20) pts.push(new Phaser.Math.Vector2(x, base - amp * (0.6 * Math.sin((x / W) * Math.PI * waves + phase) + 0.4 * Math.sin((x / W) * Math.PI * waves * 2.3 + phase * 1.7))));
  pts.push(new Phaser.Math.Vector2(W, LAND_H));
  g.fillStyle(color, 1).fillPoints(pts, true);
  return (x: number) => base - amp * (0.6 * Math.sin((x / W) * Math.PI * waves + phase) + 0.4 * Math.sin((x / W) * Math.PI * waves * 2.3 + phase * 1.7));
}

function tree(g: Phaser.GameObjects.Graphics, x: number, y: number, s: number, leaf: number, pine: boolean) {
  g.fillStyle(darker(leaf, 0.55), 1).fillRect(x - s * 0.08, y - s * 0.35, s * 0.16, s * 0.4);
  if (pine) {
    for (let i = 0; i < 3; i++) {
      const w = s * (0.62 - i * 0.14), top = y - s * (0.55 + i * 0.32), c = i % 2 ? lighter(leaf, 0.08) : leaf;
      g.fillStyle(c, 1).fillTriangle(x - w / 2, top + s * 0.42, x + w / 2, top + s * 0.42, x, top);
    }
  } else {
    g.fillStyle(leaf, 1).fillCircle(x, y - s * 0.62, s * 0.34).fillCircle(x - s * 0.24, y - s * 0.46, s * 0.25).fillCircle(x + s * 0.24, y - s * 0.46, s * 0.25);
    g.fillStyle(lighter(leaf, 0.25), 1).fillCircle(x - s * 0.1, y - s * 0.74, s * 0.13);
  }
}

/** draws (once) and returns the texture key of the land for this look and these colours */
function landTexture(scene: Phaser.Scene, look: Look, top: number, bottom: number) {
  const key = `land:${look}:${top.toString(16)}:${bottom.toString(16)}`;
  if (scene.textures.exists(key)) return key;
  const r = rand(look === 'forest' ? 7 : 3), g = scene.add.graphics();
  const forest = look === 'forest';
  const green = forest ? 0x4f9a63 : 0x7cc98c;
  const far = mix(mix(green, top, 0.55), 0xffffff, 0.15), mid = mix(green, bottom, 0.25), near = green;

  // far hills with small trees
  const y1 = hill(g, 150, 30, 3, 0.4, far);
  for (let i = 0; i < (forest ? 26 : 9); i++) { const x = r() * W; tree(g, x, y1(x) + 6, 30 + r() * 20, mix(far, 0x2f6b45, 0.25), forest && r() < 0.6); }
  // middle hills
  const y2 = hill(g, 225, 34, 2, 2.1, mid);
  for (let i = 0; i < (forest ? 16 : 6); i++) { const x = r() * W; tree(g, x, y2(x) + 8, 56 + r() * 30, mix(mid, 0x23633a, 0.35), forest && r() < 0.5); }
  // the ground in front
  const y3 = hill(g, 300, 16, 1.5, 4.0, near);
  g.fillStyle(lighter(near, 0.18), 1);
  for (let x = 0; x < W; x += 10) g.fillRect(x, y3(x) - 1, 10, 6); // a light rim along the top of the ground
  // grass tufts and flowers (meadow) or mushrooms (forest)
  for (let i = 0; i < 70; i++) {
    const x = r() * W, y = y3(x) + 14 + r() * (LAND_H - y3(x) - 20), c = darker(near, 0.2 + r() * 0.15);
    g.fillStyle(c, 1).fillTriangle(x - 6, y, x - 2, y - 14 - r() * 6, x + 1, y).fillTriangle(x - 1, y, x + 4, y - 12 - r() * 8, x + 7, y);
  }
  const petals = forest ? [0xffffff, 0xf7c873] : [0xffffff, 0xffd34d, 0xff9eb5, 0xc6a8ff];
  for (let i = 0; i < (forest ? 14 : 40); i++) {
    const x = r() * W, y = y3(x) + 20 + r() * (LAND_H - y3(x) - 30);
    if (forest && r() < 0.5) { // mushroom
      g.fillStyle(0xfff4e0, 1).fillRect(x - 3, y - 8, 6, 10);
      g.fillStyle(0xe2574a, 1).fillEllipse(x, y - 9, 18, 10);
      g.fillStyle(0xffffff, 1).fillCircle(x - 3, y - 11, 1.6).fillCircle(x + 4, y - 10, 1.4);
    } else {
      const c = petals[Math.floor(r() * petals.length)];
      g.fillStyle(c, 1); for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; g.fillCircle(x + Math.cos(a) * 4, y + Math.sin(a) * 4, 3.2); }
      g.fillStyle(0xffb31a, 1).fillCircle(x, y, 2.6);
    }
  }
  g.generateTexture(key, W, LAND_H);
  g.destroy();
  pixelizeTexture(scene, key);
  return key;
}

/** the sun and its glow rings, as one texture (pixel mode) */
function sunTexture(scene: Phaser.Scene) {
  const key = 'fx:sun';
  if (scene.textures.exists(key)) return key;
  const g = scene.add.graphics(), c = 160;
  for (let i = 5; i > 0; i--) g.fillStyle(0xfff6c9, 0.08 * (6 - i)).fillCircle(c, c, 40 + i * 22);
  g.fillStyle(0xfff3b0, 1).fillCircle(c, c, 46);
  g.generateTexture(key, c * 2, c * 2);
  g.destroy();
  pixelizeTexture(scene, key);
  return key;
}

/** a puffy cloud texture, made once */
function cloudTexture(scene: Phaser.Scene) {
  const key = 'fx:cloud';
  if (scene.textures.exists(key)) return key;
  const g = scene.add.graphics();
  g.fillStyle(0xffffff, 1).fillEllipse(110, 62, 200, 56).fillCircle(70, 48, 34).fillCircle(118, 36, 44).fillCircle(160, 52, 30);
  g.generateTexture(key, 220, 92);
  g.destroy();
  pixelizeTexture(scene, key);
  return key;
}

/** `stage`: the battle layout, with the ground raised to where the fighters stand and no sun behind the enemies */
export function scenery(scene: Phaser.Scene, top: number, bottom: number, look: Look = 'meadow', stage = false) {
  const sky = scene.add.graphics().setDepth(-12);
  if (PIXEL) { // pixel skies come in flat bands instead of a smooth gradient
    const n = 20, bh = Math.ceil(H / n);
    for (let i = 0; i < n; i++) sky.fillStyle(mix(top, bottom, Math.round((i / (n - 1)) * 6) / 6), 1).fillRect(0, i * bh, W, bh);
  } else sky.fillGradientStyle(top, top, bottom, bottom, 1).fillRect(0, 0, W, H);
  // sun with a soft glow
  const sun = PIXEL ? scene.add.image(W - 150, 210, sunTexture(scene)).setDepth(-12).setVisible(!stage) : scene.add.graphics().setDepth(-12).setVisible(!stage);
  if (sun instanceof Phaser.GameObjects.Graphics) {
    for (let i = 5; i > 0; i--) sun.fillStyle(0xfff6c9, 0.08 * (6 - i)).fillCircle(W - 150, 210, 40 + i * 22);
    sun.fillStyle(0xfff3b0, 1).fillCircle(W - 150, 210, 46);
  }
  scene.tweens.add({ targets: sun, alpha: 0.85, duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  // clouds drifting right, wrapping round
  const ck = cloudTexture(scene), r = rand(11);
  for (let i = 0; i < 4; i++) {
    const s = PIXEL ? (r() < 0.5 ? 0.75 : 1) : 0.55 + r() * 0.6, y = 90 + r() * 200, x0 = r() * (W + 300) - 150;
    const c = scene.add.image(x0, y, ck).setScale(s).setAlpha(0.75 + r() * 0.2).setDepth(-11);
    const speed = 9 + r() * 10; // px per second
    const drift = () => scene.tweens.add({ targets: c, x: W + 160, duration: ((W + 160 - c.x) / speed) * 1000, onComplete: () => { c.x = -160; drift(); } });
    drift();
  }
  // the land
  const landY = stage ? -25 : H - LAND_H, key = landTexture(scene, look, top, bottom);
  if (stage) scene.add.rectangle(0, landY + LAND_H - 2, W, H, look === 'forest' ? 0x4f9a63 : 0x7cc98c).setOrigin(0, 0).setDepth(-10);
  scene.add.image(0, landY, key).setOrigin(0, 0).setDepth(-10);
  // floating pollen
  if (scene.textures.exists('fx:dot')) {
    if (PIXEL && !scene.textures.exists('px:dot')) scene.add.graphics().fillStyle(0xffffff, 1).fillRect(0, 0, 4, 4).generateTexture('px:dot', 4, 4).destroy();
    scene.add.particles(0, 0, PIXEL ? 'px:dot' : 'fx:dot', {
      x: { min: 0, max: W }, y: { min: H * 0.35, max: H }, lifespan: 7000, speedY: { min: -14, max: -6 }, speedX: { min: -6, max: 10 },
      scale: PIXEL ? 1 : { start: 0.3, end: 0.1 }, alpha: { start: 0.7, end: 0 },
      tint: look === 'forest' ? [0xfff2a8, 0xd8ffb0] : [0xffffff, 0xfff2a8], frequency: 500, quantity: 1,
    }).setDepth(-9);
  }
}
