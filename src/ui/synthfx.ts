/* 合成特效 (2026-12-12, user: synthesis success and failure each get an effect and a message).
   The three pieces fly into a glowing magic circle and spin together; then
   - 成功: a white flash, a ring and a light pillar in the new quality's colour, stars, and 「合成成功！」 with the new colour's name;
   - 失败: the circle cracks, grey smoke puffs, the lost pieces break into falling bits, and 「合成失败……」 says how many
     were lost and that the rest went back to the bag.
   Resolves when the show is over (success: by itself; failure: on 知道了 or a tap). Tap the shade to skip ahead. */
import Phaser from 'phaser';
import { W, H, Button, text } from './kit';
import { equipArt } from './actor';
import { gearFrame } from './gearframe';
import { sfx } from '../core/audio';
import type { EquipInstance } from '../core/progress/save';
import type { Quality } from '../core/data/types';

/** a quality's glow colour */
const GLOW: Record<string, number> = { white: 0xf2f2f2, green: 0x4cd07a, blue: 0x4da3ff, purple: 0xb06bff, orange: 0xff9a2e, red: 0xff4a4a, set: 0xffd84a };

/** plays the synthesis show for `pieces` (the three put in). `made` = the quality made (success), `lost` = how many of
    the three were lost (failure). */
export function synthFx(scene: Phaser.Scene, pieces: EquipInstance[], result: { success: true; made: Quality; name: string } | { success: false; lost: number }): Promise<void> {
  return new Promise(resolve => {
    const cx = W / 2, cy = H / 2 - 30, D = 1450;
    const objs: Phaser.GameObjects.GameObject[] = [];
    const keep = <T extends Phaser.GameObjects.GameObject>(o: T) => { objs.push(o); return o; };
    let done = false;
    const finish = () => { if (done) return; done = true; objs.forEach(o => o.destroy()); resolve(); };
    const shade = keep(scene.add.rectangle(W / 2, H / 2, W, H, 0x0b0a1a, 0).setDepth(D).setInteractive());
    scene.tweens.add({ targets: shade, fillAlpha: 0.78, duration: 250 });

    // the magic circle: two rings and a rune star, slowly turning
    const color = result.success ? GLOW[result.made] ?? 0xffffff : 0x9aa3b5;
    const circle = keep(scene.add.graphics().setDepth(D + 1).setPosition(cx, cy));
    circle.lineStyle(4, 0x9fd8ff, 0.9).strokeCircle(0, 0, 150).lineStyle(2, 0x9fd8ff, 0.6).strokeCircle(0, 0, 118);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, b = ((i + 2) / 6) * Math.PI * 2; circle.lineBetween(Math.cos(a) * 118, Math.sin(a) * 118, Math.cos(b) * 118, Math.sin(b) * 118); }
    circle.setScale(0.2).setAlpha(0);
    scene.tweens.add({ targets: circle, scale: 1, alpha: 1, duration: 350, ease: 'Back.out' });
    scene.tweens.add({ targets: circle, angle: 360, duration: 2600, repeat: -1 });
    const swirl = keep(scene.add.particles(cx, cy, 'fx:dot', { speed: { min: 20, max: 60 }, scale: { start: 0.5, end: 0 }, lifespan: 700, tint: [0x9fd8ff, 0xffffff, color], frequency: 30, emitZone: { type: 'edge', source: new Phaser.Geom.Circle(0, 0, 140), quantity: 24 } as never }).setDepth(D + 2));

    // the three pieces fly in from around the circle
    const cards = pieces.slice(0, 3).map((e, i) => {
      const a = -Math.PI / 2 + (i / 3) * Math.PI * 2, x = cx + Math.cos(a) * 260, y = cy + Math.sin(a) * 200;
      const c = keep(scene.add.container(x, y, [gearFrame(scene, e.quality, 96, 96, { k: 1, fx: 'full' }), equipArt(scene, 0, 0, e, 72)]).setDepth(D + 3).setScale(0.4).setAlpha(0));
      scene.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 260, delay: i * 120, ease: 'Back.out' });
      return { c, a };
    });
    sfx.whoosh();
    const title = keep(text(scene, cx, cy + 235, '⚗️ 合成中……', 32, { display: true, color: 0xffffff }).setDepth(D + 5));
    scene.tweens.add({ targets: title, alpha: 0.5, duration: 400, yoyo: true, repeat: 3 });

    // spin inward
    const spin = { t: 0 };
    scene.tweens.add({ targets: spin, t: 1, delay: 500, duration: 1100, ease: 'Cubic.in', onUpdate: () => {
      cards.forEach(({ c, a }) => { const ang = a + spin.t * Math.PI * 3, r = 250 * (1 - spin.t); c.setPosition(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r * 0.8); c.setScale(1 - spin.t * 0.6); });
    }, onComplete: () => { sfx.charge(); scene.cameras.main.shake(220, 0.006); scene.time.delayedCall(260, result.success ? win : fail); } });
    shade.on('pointerdown', () => { if (!result.success) return; finish(); });

    function win() {
      if (!result.success || done) return;
      cards.forEach(({ c }) => c.setVisible(false));
      swirl.destroy();
      scene.cameras.main.flash(260, 255, 255, 255);
      sfx.levelUp();
      // a ring and a light pillar in the new colour
      const ring = keep(scene.add.circle(cx, cy, 40).setStrokeStyle(10, color, 1).setDepth(D + 2));
      scene.tweens.add({ targets: ring, radius: 420, alpha: 0, duration: 800, ease: 'Cubic.out' });
      const pillar = keep(scene.add.rectangle(cx, cy - 120, 150, H * 1.4, color, 0.55).setDepth(D + 1).setScale(0.1, 1).setBlendMode(Phaser.BlendModes.ADD));
      scene.tweens.add({ targets: pillar, scaleX: 1, duration: 260, yoyo: true, hold: 500, ease: 'Sine.out' });
      const stars = keep(scene.add.particles(cx, cy, 'fx:star', { speed: { min: 200, max: 520 }, angle: { min: 0, max: 360 }, scale: { start: 1, end: 0 }, lifespan: 1000, tint: [color, 0xffffff, 0xffe27a], gravityY: 250, emitting: false }).setDepth(D + 4));
      stars.explode(48);
      title.setText(`✨ 合成成功！✨`).setColor('#ffe27a').setFontSize(46).setY(cy + 30).setAlpha(1).setScale(0.3);
      scene.tweens.killTweensOf(title);
      scene.tweens.add({ targets: title, scale: 1, duration: 420, ease: 'Back.out' });
      keep(text(scene, cx, cy + 95, `得到 ${result.name}`, 26, { weight: 900, color: 0xffffff }).setDepth(D + 5));
      scene.time.delayedCall(1700, finish);
    }
    function fail() {
      if (result.success || done) return;
      swirl.destroy();
      sfx.bad();
      scene.tweens.killTweensOf(circle);
      circle.setAlpha(0.6);
      // cracks across the circle
      const crack = keep(scene.add.graphics().setDepth(D + 4).setPosition(cx, cy));
      crack.lineStyle(5, 0x2a2a35, 1);
      for (let i = 0; i < 5; i++) { let x = 0, y = 0; const a = (i / 5) * Math.PI * 2 + 0.3; for (let s = 0; s < 4; s++) { const nx = x + Math.cos(a + (s % 2 ? 0.4 : -0.4)) * 40, ny = y + Math.sin(a + (s % 2 ? 0.4 : -0.4)) * 40; crack.lineBetween(x, y, nx, ny); x = nx; y = ny; } }
      // smoke
      const smoke = keep(scene.add.particles(cx, cy, 'fx:dot', { speed: { min: 30, max: 120 }, angle: { min: 200, max: 340 }, scale: { start: 1.5, end: 5 }, alpha: { start: 0.55, end: 0 }, lifespan: 1400, tint: [0x777a85, 0x5a5d66, 0x9a9ca5], quantity: 3, frequency: 40 }).setDepth(D + 3));
      scene.time.delayedCall(900, () => smoke.stop());
      // the lost pieces break into falling bits; the rest bounce back out
      cards.forEach(({ c }, i) => {
        c.setScale(0.9);
        if (i < result.lost) {
          c.setAlpha(0.9).setPosition(cx + (i - 1) * 110, cy);
          const bits = keep(scene.add.particles(c.x, c.y, 'fx:conf', { speed: { min: 80, max: 220 }, angle: { min: 180, max: 360 }, gravityY: 600, lifespan: 1100, tint: [0x8a8f9c, 0x6d6f78], scale: { start: 0.9, end: 0.3 }, rotate: { min: 0, max: 360 }, emitting: false }).setDepth(D + 4));
          scene.time.delayedCall(250 + i * 150, () => { bits.explode(18); scene.tweens.add({ targets: c, alpha: 0, scale: 0.4, angle: 30, duration: 300 }); });
        } else {
          c.setPosition(cx + (i - 1) * 110, cy);
          scene.tweens.add({ targets: c, y: cy + 150, scale: 0.7, alpha: 0.85, duration: 450, ease: 'Bounce.out' });
        }
      });
      title.setText('💨 合成失败……').setColor('#ff9a8a').setFontSize(42).setY(cy - 210).setAlpha(1);
      scene.tweens.killTweensOf(title);
      scene.cameras.main.shake(300, 0.01);
      keep(text(scene, cx, cy + 230, `失去了 ${result.lost} 件装备，碎片也用掉了。${3 - result.lost > 0 ? `其余 ${3 - result.lost} 件退回背包。` : ''}\n别灰心：多攒些碎片再来，成功率不会变低。`, 20, { weight: 800, color: 0xffffff, wrap: 760 }).setDepth(D + 5));
      keep(new Button(scene, cx, cy + 320, { label: '知道了', kind: 'go', w: 200, h: 60, size: 24, onClick: finish }).setDepth(D + 6));
    }
  });
}
