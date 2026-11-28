/* Hit feel: what makes a blow land with weight. One call per hit does, in this order:
   1. white flash: the target turns pure white for a few frames;
   2. hit-stop: every tween and sprite animation freezes for a moment (longer for big hits), so the blow "sticks";
   3. after the freeze: knockback away from the attacker, screen shake, a spray of pixel chips and dust, and the
      damage number bouncing out sideways.
   The layered sound is sfx.hit / crit / hurt (synth.ts). */
import Phaser from 'phaser';
import { C, text, W, H, halo } from './kit';

export interface HitOpts {
  /** the hit unit's container (moved for knockback) and body (flashed white) */
  target?: Phaser.GameObjects.Container;
  body?: Phaser.GameObjects.Container;
  /** +1 the blow travels right (an enemy is hit), -1 left (an ally is hit) */
  dir: number;
  /** a crit or a super-effective hit */
  strong: boolean;
  /** the hero's side is the one hurt */
  toAlly: boolean;
  /** the number, and a small word above it (暴击 克制 …), and the colour of the number */
  amount: string;
  tag?: string;
  color: number;
  /** colour of the chips flying off */
  chip?: number;
}

/** how long the freeze lasts, in ms */
export const HITSTOP = { normal: 55, strong: 110 } as const;

function chipTexture(scene: Phaser.Scene) {
  if (scene.textures.exists('fx:chip')) return;
  const g = scene.add.graphics();
  g.fillStyle(0xffffff, 1).fillRect(0, 0, 6, 6); g.generateTexture('fx:chip', 6, 6);
  g.clear().fillStyle(0xffffff, 1).fillRect(3, 0, 6, 12).fillRect(0, 3, 12, 6); g.generateTexture('fx:puff', 12, 12);
  g.destroy();
}

/** turn every image / sprite in a body pure white for `ms` */
function whiteFlash(scene: Phaser.Scene, body: Phaser.GameObjects.Container | undefined, ms: number) {
  if (!body) return;
  const parts = body.list.filter(o => 'setTintMode' in o) as unknown as Phaser.GameObjects.Sprite[];
  for (const p of parts) p.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
  scene.time.delayedCall(ms, () => { for (const p of parts) if (p.active) p.clearTint().setTintMode(Phaser.TintModes.MULTIPLY); });
}

/** freeze tweens and sprite animations for `ms`; the scene clock keeps running so the game itself never stalls */
export function hitStop(scene: Phaser.Scene, ms: number) {
  const tw = scene.tweens;
  if (tw.timeScale === 0) return; // already frozen by an earlier hit
  tw.timeScale = 0;
  scene.anims.pauseAll();
  scene.time.delayedCall(ms, () => { tw.timeScale = 1; scene.anims.resumeAll(); });
}

/** pixel chips flying off away from the attacker, plus a few dust puffs that drift up */
export function chips(scene: Phaser.Scene, x: number, y: number, dir: number, color: number, strong: boolean) {
  chipTexture(scene);
  const ang = dir > 0 ? { min: -70, max: 40 } : { min: 140, max: 250 };
  const p = scene.add.particles(x, y, 'fx:chip', {
    speed: { min: 160, max: strong ? 460 : 320 }, angle: ang, gravityY: 900, rotate: { min: 0, max: 360 },
    scale: { start: strong ? 1.4 : 1, end: 0.4 }, lifespan: { min: 300, max: 560 }, tint: [color, 0xffffff, C.ink], emitting: false,
  }).setDepth(1000);
  p.explode(strong ? 18 : 10);
  const d = scene.add.particles(x, y + 30, 'fx:puff', {
    speedX: { min: -40, max: 40 }, speedY: { min: -70, max: -20 }, scale: { start: 1.2, end: 2 }, alpha: { start: 0.7, end: 0 },
    lifespan: 420, tint: 0xf3ead2, emitting: false,
  }).setDepth(998);
  d.explode(strong ? 6 : 3);
  scene.time.delayedCall(700, () => { p.destroy(); d.destroy(); });
}

/** the damage number: pops big, bounces out to the side and falls with a little hop, then fades. The tag rides above. */
export function damagePop(scene: Phaser.Scene, x: number, y: number, o: Pick<HitOpts, 'amount' | 'tag' | 'color' | 'strong' | 'dir'>) {
  const size = o.strong ? 60 : 46;
  const t = text(scene, x, y, o.amount, size, { display: true, color: o.color }).setDepth(1001).setStroke(halo('#ffffff'), o.strong ? 10 : 8);
  t.setShadow(0, 4, 'rgba(23,50,58,0.4)', 0, true, true).setScale(0.2);
  const dx = (18 + Math.random() * 22) * o.dir;
  scene.tweens.add({ targets: t, scale: o.strong ? 1.5 : 1.25, duration: 110, ease: 'Back.out',
    onComplete: () => scene.tweens.add({ targets: t, scale: 1, duration: 140, ease: 'Sine.out' }) });
  scene.tweens.add({ targets: t, x: x + dx * 2, duration: 900, ease: 'Sine.out' });
  scene.tweens.chain({ targets: t, tweens: [
    { y: y - 56, duration: 260, ease: 'Quad.out' },
    { y: y - 10, duration: 300, ease: 'Bounce.out' },
    { alpha: 0, y: y - 30, duration: 380, delay: o.strong ? 380 : 220, ease: 'Sine.in' },
  ], onComplete: () => t.destroy() });
  if (o.tag) {
    const w = text(scene, x, y - size * 0.75, o.tag, 26, { display: true, color: o.strong ? C.sunShade : C.ink }).setDepth(1001).setStroke(halo('#ffffff'), 6).setAlpha(0);
    scene.tweens.chain({ targets: w, tweens: [
      { alpha: 1, y: w.y - 16, duration: 160, ease: 'Back.out' },
      { alpha: 0, y: w.y - 40, duration: 400, delay: 520 },
    ], onComplete: () => w.destroy() });
  }
}

/** the whole hit; resolves once the freeze is over (Battle waits on it so the next event follows the blow) */
export function landHit(scene: Phaser.Scene, x: number, y: number, o: HitOpts): Promise<void> {
  const stop = o.strong ? HITSTOP.strong : HITSTOP.normal;
  whiteFlash(scene, o.body, stop + 50);
  hitStop(scene, stop);
  if (o.strong) { // a faint full-screen flash for the big ones
    const r = scene.add.rectangle(W / 2, H / 2, W, H, 0xffffff, 0.35).setDepth(1002);
    scene.time.delayedCall(stop, () => scene.tweens.add({ targets: r, alpha: 0, duration: 160, onComplete: () => r.destroy() }));
  }
  return new Promise(res => scene.time.delayedCall(stop, () => {
    const cam = scene.cameras.main;
    if (o.strong) cam.shake(200, 0.009); else if (o.toAlly) cam.shake(140, 0.005); else cam.shake(100, 0.003);
    const tg = o.target;
    if (tg?.active) { // knockback: snap away, hang, slide home
      const x0 = (tg.getData('kx0') as number | undefined) ?? tg.x;
      tg.setData('kx0', x0);
      scene.tweens.killTweensOf(tg);
      tg.setScale(1.14, 0.86);
      scene.tweens.chain({ targets: tg, tweens: [
        { x: x0 + (o.strong ? 34 : 20) * o.dir, scaleX: 1, scaleY: 1, duration: 80, ease: 'Expo.out' },
        { x: x0, duration: 260, delay: o.strong ? 90 : 40, ease: 'Quad.inOut' },
      ], onComplete: () => tg.setPosition(x0, tg.y).setScale(1) });
    }
    chips(scene, x, y, o.dir, o.chip ?? o.color, o.strong);
    damagePop(scene, x + 10 * o.dir, y - 30, o);
    res();
  }));
}
