/* Loot effects (GDD §10.4.1, §12.4.1): the drawn magic chest, its opening, and the "you got equipment" reveal used by
   chests, battle drops and 地宫 floor prizes. Everything is drawn in code: no image files. */
import Phaser from 'phaser';
import { C, W, H, text } from './kit';
import { burst } from './fx';
import { equipArt } from './actor';
import { equipmentName } from '../core/forge/forge';
import { showEquipCard } from './equipcard';
import { qualityColor, qualityLabel } from '../scenes/common';
import { G } from '../core/data/content';
import type { SaveData, EquipInstance } from '../core/progress/save';
import { sfx } from '../core/audio';

const WOOD = 0xa8622a, WOOD_DARK = 0x6b3a17, BAND = 0xf2c641, BAND_DARK = 0xb8871c;

/** a magic chest as a container at (x, y), ~92 px wide. The lid is its own child (named 'lid'), so it can swing open.
 *  @example const c = chestArt(scene, 400, 300); c.on('pointerup', ...) */
export function chestArt(scene: Phaser.Scene, x: number, y: number, open = false) {
  const c = scene.add.container(x, y);
  const glow = scene.add.circle(0, 0, 62, 0xfff3a0, open ? 0 : 0.35).setName('glow');
  const shadow = scene.add.ellipse(0, 40, 96, 20, 0x000000, 0.16);
  const body = scene.add.graphics();
  body.fillStyle(WOOD_DARK, 1).fillRoundedRect(-46, -8, 92, 50, 8);
  body.fillStyle(WOOD, 1).fillRoundedRect(-42, -4, 84, 42, 6);
  body.fillStyle(BAND_DARK, 1).fillRect(-30, -8, 10, 50).fillRect(20, -8, 10, 50);
  body.fillStyle(BAND, 1).fillRect(-28, -8, 6, 50).fillRect(22, -8, 6, 50);
  const inside = scene.add.graphics().setName('inside').setVisible(open); // the open mouth: dark, with gold glinting
  inside.fillStyle(0x2a160a, 1).fillRoundedRect(-42, -16, 84, 14, 4);
  inside.fillStyle(BAND, 1).fillCircle(-18, -8, 5).fillCircle(-4, -10, 5).fillCircle(12, -8, 5).fillCircle(26, -10, 4);
  const lid = scene.add.container(0, -8).setName('lid');
  const lg = scene.add.graphics();
  lg.fillStyle(WOOD_DARK, 1).fillRoundedRect(-48, -30, 96, 32, { tl: 18, tr: 18, bl: 4, br: 4 });
  lg.fillStyle(WOOD, 1).fillRoundedRect(-44, -26, 88, 26, { tl: 15, tr: 15, bl: 2, br: 2 });
  lg.fillStyle(BAND_DARK, 1).fillRect(-30, -30, 10, 32).fillRect(20, -30, 10, 32);
  lg.fillStyle(BAND, 1).fillRect(-28, -30, 6, 32).fillRect(22, -30, 6, 32);
  lg.fillStyle(BAND_DARK, 1).fillRoundedRect(-10, -8, 20, 20, 4);
  lg.fillStyle(BAND, 1).fillRoundedRect(-7, -5, 14, 14, 3);
  lg.fillStyle(WOOD_DARK, 1).fillCircle(0, 1, 3);
  lid.add(lg);
  if (open) lid.setPosition(0, -44).setScale(1, 0.55).setAngle(-6); // flipped up and back: seen from below
  c.add([glow, shadow, body, inside, lid]);
  c.setSize(110, 100);
  return c;
}

/** a closed chest's idle life: the glow breathes and now and then it hops a little */
export function chestIdle(scene: Phaser.Scene, c: Phaser.GameObjects.Container) {
  const glow = c.getByName('glow') as Phaser.GameObjects.Arc;
  scene.tweens.add({ targets: glow, scale: 1.18, alpha: 0.12, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  scene.time.addEvent({ delay: 2600 + Math.random() * 1400, loop: true, callback: () => {
    if (!c.active || c.getData('opening')) return;
    scene.tweens.add({ targets: c, y: c.y - 10, angle: { from: -5, to: 5 }, duration: 140, yoyo: true, repeat: 1, onComplete: () => c.setAngle(0) });
  } });
}

/** the chest opens: it shakes harder and harder, light bursts out, the lid flies back; resolves when it is open */
export function chestOpenFx(scene: Phaser.Scene, c: Phaser.GameObjects.Container, quality: string) {
  return new Promise<void>(resolve => {
    c.setData('opening', true);
    scene.tweens.killTweensOf(c);
    const x0 = c.x, y0 = c.y, col = quality === 'white' ? 0xfff3a0 : qualityColor(quality);
    sfx.rustle();
    scene.tweens.chain({ targets: c, tweens: [
      { x: x0 - 5, duration: 60, yoyo: true, repeat: 2 },
      { x: x0 + 8, angle: 6, duration: 50, yoyo: true, repeat: 3 },
      { scale: 1.15, y: y0 - 12, duration: 160, ease: 'Quad.out' },
    ], onComplete: () => {
      c.setPosition(x0, y0 - 12).setAngle(0);
      sfx.unlock();
      const lid = c.getByName('lid') as Phaser.GameObjects.Container;
      (c.getByName('inside') as Phaser.GameObjects.Graphics).setVisible(true);
      scene.tweens.add({ targets: lid, y: -44, scaleY: 0.55, angle: -6, duration: 260, ease: 'Back.out' });
      const glow = c.getByName('glow') as Phaser.GameObjects.Arc;
      scene.tweens.killTweensOf(glow);
      glow.setFillStyle(col, 0.9).setScale(0.6);
      scene.tweens.add({ targets: glow, scale: 2.4, alpha: 0, duration: 600, ease: 'Quad.out' });
      const beam = scene.add.rectangle(c.x, c.y - 120, 70, 240, col, 0.55).setDepth(c.depth + 1).setScale(0.2, 1);
      scene.tweens.add({ targets: beam, scaleX: 1.4, alpha: 0, duration: 700, ease: 'Quad.out', onComplete: () => beam.destroy() });
      burst(scene, c.x, c.y - 20, 22, c.depth + 2);
      scene.tweens.add({ targets: c, scale: 1, y: y0, duration: 300, ease: 'Bounce.out', delay: 120 });
      scene.time.delayedCall(420, resolve);
    } });
  });
}

/** "you got equipment!": the screen dims, rays of the quality's colour turn, the piece pops up from `from` (or the
    centre) and grows, its name in the quality colour, stars burst; then its card pops up. Several pieces: one after
    another. Resolves when the last card is closed.
 *  @example await revealEquip(this, S(), gains.equip, { from: { x: 400, y: 300 } }) */
export async function revealEquip(scene: Phaser.Scene, save: SaveData, list: EquipInstance[], opts: { from?: { x: number; y: number }; note?: string } = {}) {
  for (let i = 0; i < list.length; i++) {
    await revealOne(scene, list[i], i === 0 ? opts.from : undefined, list.length > 1 ? `${i + 1}/${list.length}` : '');
    await showEquipCard(scene, save, list[i], opts.note ?? '装备已经放进背包，去「勇者」页换上它吧！');
  }
}

function revealOne(scene: Phaser.Scene, e: EquipInstance, from: { x: number; y: number } | undefined, count: string) {
  return new Promise<void>(resolve => {
    const def = G().common.equipment[e.base], col = e.quality === 'white' ? 0xfff3a0 : qualityColor(e.quality);
    const cx = W / 2, cy = H / 2 - 40;
    const L = scene.add.container(0, 0).setDepth(1400);
    const shade = scene.add.rectangle(W / 2, H / 2, W, H, 0x17323a, 0).setInteractive();
    L.add(shade);
    scene.tweens.add({ targets: shade, fillAlpha: 0.55, duration: 200 });
    const rays = scene.add.graphics().setPosition(cx, cy).setAlpha(0);
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      rays.fillStyle(col, k % 2 ? 0.25 : 0.45).fillTriangle(0, 0, Math.cos(a - 0.11) * 330, Math.sin(a - 0.11) * 330, Math.cos(a + 0.11) * 330, Math.sin(a + 0.11) * 330);
    }
    L.add(rays);
    scene.tweens.add({ targets: rays, alpha: 1, duration: 300, delay: 200 });
    scene.tweens.add({ targets: rays, angle: 360, duration: 9000, repeat: -1 });
    const halo = scene.add.circle(cx, cy, 90, col, 0.5).setScale(0);
    L.add(halo);
    const pic = scene.add.container(from?.x ?? cx, from?.y ?? cy, [equipArt(scene, 0, 0, e.base, 120)]).setScale(0.2);
    L.add(pic);
    sfx.open();
    scene.tweens.add({ targets: pic, x: cx, y: cy, scale: 1.25, duration: 520, ease: 'Back.out', onComplete: () => {
      burst(scene, cx, cy, 28, 1401);
      if (def.effectId || Object.keys(def.special ?? {}).length) burst(scene, cx, cy, 18, 1402);
      sfx.levelUp();
      scene.tweens.add({ targets: halo, scale: 1.4, duration: 300, ease: 'Back.out' });
      scene.tweens.add({ targets: halo, alpha: 0.2, scale: 1.6, duration: 900, yoyo: true, repeat: -1, delay: 300 });
      scene.tweens.add({ targets: pic, y: cy - 10, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    } });
    const head = text(scene, cx, cy - 170, `✨ 获得装备！${count ? `（${count}）` : ''}`, 34, { display: true, color: C.sun }).setStroke('#3e1f0e', 8).setScale(0);
    const name = text(scene, cx, cy + 130, `${equipmentName(e)}${e.enhance ? ` +${e.enhance}` : ''}`, 40, { display: true, color: e.quality === 'white' ? 0xffffff : col }).setStroke('#17323a', 8).setAlpha(0);
    const sub = text(scene, cx, cy + 180, `${qualityLabel(e.quality)} · Lv${def.level}`, 22, { weight: 800, color: 0xffffff }).setStroke('#17323a', 6).setAlpha(0);
    const tap = text(scene, cx, H - 60, '点一下看看它的属性 ▶', 18, { weight: 800, color: 0xffffff }).setAlpha(0);
    L.add([head, name, sub, tap]);
    scene.tweens.add({ targets: head, scale: 1, duration: 320, ease: 'Back.out', delay: 380 });
    scene.tweens.add({ targets: [name, sub], alpha: 1, y: '-=10', duration: 300, delay: 560 });
    scene.tweens.add({ targets: tap, alpha: 0.9, duration: 300, delay: 1100 });
    let done = false;
    const close = () => {
      if (done) return; done = true;
      scene.tweens.add({ targets: L, alpha: 0, duration: 200, onComplete: () => { scene.tweens.killTweensOf([rays, halo, pic]); L.destroy(); resolve(); } });
    };
    scene.time.delayedCall(700, () => shade.once('pointerup', close));
    scene.time.delayedCall(4000, close); // moves on by itself, so it never blocks
  });
}
