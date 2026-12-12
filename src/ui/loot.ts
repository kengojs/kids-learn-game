/* Loot effects (GDD §10.4.1, §12.4.1, §7.1.2–7.1.3): the drawn magic chest, its opening, the "you got equipment" reveal
   (set pieces and relics get a bigger one) and the "you got a gem" reveal, used by chests, battle drops and 地宫 floor prizes.
   The chest is a picture (public/assets/hd/chest/, closed and open, 2026-11-26; drawn in code when it is missing);
   everything else is drawn in code. */
import Phaser from 'phaser';
import { C, W, H, text } from './kit';
import { burst, confetti, flash } from './fx';
import { equipArt } from './actor';
import { equipmentName, specialKind } from '../core/forge/forge';
import { gearFrame } from './gearframe';
import { showEquipCard } from './equipcard';
import { qualityColor, qualityLabel } from '../scenes/common';
import { G } from '../core/data/content';
import type { SaveData, EquipInstance } from '../core/progress/save';
import { sfx } from '../core/audio';

/** the texture keys of the painted chest (queued by hdart.ts loadHdArt) */
export const CHEST_TEX = { closed: 'chest:closed', open: 'chest:open' } as const;
const WOOD = 0xa8622a, WOOD_DARK = 0x6b3a17, BAND = 0xf2c641, BAND_DARK = 0xb8871c;

/** a magic chest as a container at (x, y), ~92 px wide. The lid is its own child (named 'lid'), so it can swing open.
 *  @example const c = chestArt(scene, 400, 300); c.on('pointerup', ...) */
export function chestArt(scene: Phaser.Scene, x: number, y: number, open = false) {
  const c = scene.add.container(x, y);
  const glow = scene.add.circle(0, 0, 62, 0xfff3a0, open ? 0 : 0.35).setName('glow');
  if (scene.textures.exists(CHEST_TEX.closed) && scene.textures.exists(CHEST_TEX.open)) {
    // the painted chest (192 px picture, the chest standing on its bottom edge): drawn at half size, ~94 px wide
    const pic = scene.add.image(0, 46, open ? CHEST_TEX.open : CHEST_TEX.closed).setOrigin(0.5, 1).setScale(0.5).setName('pic');
    c.add([glow, scene.add.ellipse(0, 42, 92, 18, 0x000000, 0.18), pic]);
    c.setSize(110, 100);
    return c;
  }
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
    // always the same warm light (2026-12-13): the piece's colour is kept for the draw's flip, never given away here
    void quality;
    const x0 = c.x, y0 = c.y, col = 0xfff3a0;
    sfx.rustle();
    scene.tweens.chain({ targets: c, tweens: [
      { x: x0 - 5, duration: 60, yoyo: true, repeat: 2 },
      { x: x0 + 8, angle: 6, duration: 50, yoyo: true, repeat: 3 },
      { scale: 1.15, y: y0 - 12, duration: 160, ease: 'Quad.out' },
    ], onComplete: () => {
      c.setPosition(x0, y0 - 12).setAngle(0);
      sfx.unlock();
      const pic = c.getByName('pic') as Phaser.GameObjects.Image | null;
      if (pic) { // the painted chest: the open picture pops in with a squash and stretch
        pic.setTexture(CHEST_TEX.open);
        scene.tweens.add({ targets: pic, scaleX: { from: 0.58, to: 0.5 }, scaleY: { from: 0.42, to: 0.5 }, duration: 320, ease: 'Back.out' });
      } else {
        const lid = c.getByName('lid') as Phaser.GameObjects.Container;
        (c.getByName('inside') as Phaser.GameObjects.Graphics).setVisible(true);
        scene.tweens.add({ targets: lid, y: -44, scaleY: 0.55, angle: -6, duration: 260, ease: 'Back.out' });
      }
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
    await showEquipCard(scene, save, list[i], opts.note ?? '装备已经放进背包：想换就点「穿上」，以后也能在「勇者」页换。');
  }
}

/** sparkles that keep rising from below a point while a reveal is up (special gear and gems); added to container L */
function riseSparkles(scene: Phaser.Scene, L: Phaser.GameObjects.Container, x: number, y: number, tint: number[], w = 220) {
  const p = scene.add.particles(x, y + 90, 'fx:star', {
    x: { min: -w / 2, max: w / 2 }, speedY: { min: -160, max: -60 }, speedX: { min: -20, max: 20 }, scale: { start: 0.55, end: 0 },
    alpha: { start: 1, end: 0 }, lifespan: 1400, tint, frequency: 70, quantity: 1,
  });
  L.add(p);
  return p;
}

function revealOne(scene: Phaser.Scene, e: EquipInstance, from: { x: number; y: number } | undefined, count: string) {
  return new Promise<void>(resolve => {
    const def = G().common.equipment[e.base], col = e.quality === 'white' ? 0xfff3a0 : qualityColor(e.quality);
    const cx = W / 2, cy = H / 2 - 40, kind = specialKind(e);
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
    // special gear: a second ring of rays turning the other way, a ring pulsing out, sparkles rising (GDD §7.1.3)
    const extra: Phaser.GameObjects.GameObject[] = [];
    if (kind) {
      const gold = kind === 'legend' ? 0xffd34d : 0xb8f5a0;
      const rays2 = scene.add.graphics().setPosition(cx, cy).setAlpha(0);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + 0.2;
        rays2.fillStyle(gold, 0.35).fillTriangle(0, 0, Math.cos(a - 0.06) * 420, Math.sin(a - 0.06) * 420, Math.cos(a + 0.06) * 420, Math.sin(a + 0.06) * 420);
      }
      L.add(rays2); extra.push(rays2);
      scene.tweens.add({ targets: rays2, alpha: 1, duration: 300, delay: 300 });
      scene.tweens.add({ targets: rays2, angle: -360, duration: 6000, repeat: -1 });
      const ring = scene.add.circle(cx, cy, 70).setStrokeStyle(6, gold, 1).setScale(0.3).setAlpha(0);
      L.add(ring); extra.push(ring);
      scene.tweens.add({ targets: ring, scale: 2.6, alpha: { from: 1, to: 0 }, duration: 1100, repeat: -1, delay: 520, ease: 'Quad.out' });
      scene.time.delayedCall(520, () => { if (L.active) riseSparkles(scene, L, cx, cy, kind === 'legend' ? [0xffd34d, 0xff9f43, 0xffffff] : [0x8be07a, 0xd8ffb0, 0xffffff]); });
    }
    const halo = scene.add.circle(cx, cy, 90, col, 0.5).setScale(0);
    L.add(halo);
    // the piece's own spliced frame (gearframe.ts) opens up where it lands
    const frm = gearFrame(scene, e.quality, 210, 210, { k: 2, crest: true, fx: 'full' }).setPosition(cx, cy).setScale(0).setAlpha(0);
    L.add(frm); extra.push(frm);
    scene.tweens.add({ targets: frm, scale: 1, alpha: 1, duration: 360, delay: 380, ease: 'Back.out' });
    const pic = scene.add.container(from?.x ?? cx, from?.y ?? cy, [equipArt(scene, 0, 0, e, 120)]).setScale(0.2);
    L.add(pic);
    sfx.open();
    scene.tweens.add({ targets: pic, x: cx, y: cy, scale: 1.25, duration: 520, ease: 'Back.out', onComplete: () => {
      burst(scene, cx, cy, 28, 1401);
      if (kind || Object.keys(def.special ?? {}).length) burst(scene, cx, cy, 18, 1402);
      if (kind) { flash(scene); scene.cameras.main.shake(260, 0.006); burst(scene, cx, cy, 30, 1402); }
      if (kind === 'legend') { confetti(scene, 1403); sfx.win(); } else sfx.levelUp();
      scene.tweens.add({ targets: halo, scale: 1.4, duration: 300, ease: 'Back.out' });
      scene.tweens.add({ targets: halo, alpha: 0.2, scale: 1.6, duration: 900, yoyo: true, repeat: -1, delay: 300 });
      scene.tweens.add({ targets: pic, y: cy - 10, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    } });
    const title = kind === 'legend' ? '🌟 传说装备！' : kind === 'set' ? '🍀 套装装备！' : '✨ 获得装备！';
    const head = text(scene, cx, cy - 170, `${title}${count ? `（${count}）` : ''}`, kind ? 40 : 34, { display: true, color: kind === 'legend' ? 0xffd34d : kind === 'set' ? 0x9be88a : C.sun }).setStroke('#3e1f0e', 8).setScale(0);
    const name = text(scene, cx, cy + 130, `${equipmentName(e)}${e.enhance ? ` +${e.enhance}` : ''}`, 40, { display: true, color: e.quality === 'white' ? 0xffffff : col }).setStroke('#17323a', 8).setAlpha(0);
    const sub = text(scene, cx, cy + 180, `${qualityLabel(e.quality)} · Lv${def.level}`, 22, { weight: 800, color: 0xffffff }).setStroke('#17323a', 6).setAlpha(0);
    const tap = text(scene, cx, H - 60, '点一下看看它的属性 ▶', 18, { weight: 800, color: 0xffffff }).setAlpha(0);
    L.add([head, name, sub, tap]);
    // what makes it special, in one line: the relic's play effect, or which set it belongs to
    const set = def.setId ? G().common.sets[def.setId] : undefined;
    const why = kind === 'legend' ? `✨ ${def.lore}` : kind === 'set' && set ? `属于「${set.name}」：集齐 2 / 4 / 5 件有加成` : '';
    if (why) {
      const t = text(scene, cx, cy + 222, why, 19, { weight: 800, color: kind === 'legend' ? 0xffd34d : 0xc8f7b8, wrap: 760 }).setStroke('#17323a', 6).setAlpha(0);
      L.add(t); scene.tweens.add({ targets: t, alpha: 1, duration: 300, delay: 800 });
    }
    scene.tweens.add({ targets: head, scale: 1, duration: 320, ease: 'Back.out', delay: 380 });
    scene.tweens.add({ targets: [name, sub], alpha: 1, y: '-=10', duration: 300, delay: 560 });
    scene.tweens.add({ targets: tap, alpha: 0.9, duration: 300, delay: 1100 });
    let done = false;
    const close = () => {
      if (done) return; done = true;
      scene.tweens.add({ targets: L, alpha: 0, duration: 200, onComplete: () => { scene.tweens.killTweensOf([rays, halo, pic, ...extra]); L.destroy(); resolve(); } });
    };
    scene.time.delayedCall(700, () => shade.once('pointerup', close));
    scene.time.delayedCall(kind ? 6000 : 4000, close); // moves on by itself, so it never blocks; special gear stays longer
  });
}

/** a socket gem drawn in code: a cut stone in the gem's colour with a lighter top facet, a glint, and a dot per grade
    above 1; ~size px wide */
export function gemArt(scene: Phaser.Scene, x: number, y: number, gemId: string, size = 90) {
  // the drawn picture when it is loaded (tela, 2026-12-12), with the same twinkle
  if (scene.textures.exists('gem:' + gemId)) {
    const c = scene.add.container(x, y), img = scene.add.image(0, 0, 'gem:' + gemId);
    img.setScale(size * 1.3 / img.height);
    const glint = scene.add.image(size * 0.22, -size * 0.3, 'fx:star').setScale(0.6).setAlpha(0);
    c.add([img, glint]);
    scene.tweens.add({ targets: glint, alpha: { from: 0, to: 1 }, scale: { from: 0.2, to: 0.8 }, angle: 90, duration: 500, yoyo: true, repeat: -1, repeatDelay: 700 });
    return c;
  }
  const g = G().common.gems[gemId], col = Phaser.Display.Color.IntegerToColor(g?.color ?? 0x4ea8ff);
  const light = col.clone().lighten(28).color, dark = col.clone().darken(25).color, r = size / 2;
  const pts = (a: number[][]) => a.map(([px, py]) => new Phaser.Math.Vector2(px * r, py * r));
  const c = scene.add.container(x, y);
  const gr = scene.add.graphics();
  gr.fillStyle(dark, 1).fillPoints(pts([[-1, -0.25], [-0.55, -0.75], [0.55, -0.75], [1, -0.25], [0, 1]]), true);
  gr.fillStyle(col.color, 1).fillPoints(pts([[-0.82, -0.25], [-0.45, -0.62], [0.45, -0.62], [0.82, -0.25], [0, 0.78]]), true);
  gr.fillStyle(light, 1).fillPoints(pts([[-0.45, -0.62], [0.45, -0.62], [0.3, -0.25], [-0.3, -0.25]]), true);
  gr.fillStyle(0xffffff, 0.85).fillTriangle(-r * 0.38, -r * 0.5, -r * 0.18, -r * 0.5, -r * 0.5, -r * 0.05);
  for (let lv = 1; lv < (g?.level ?? 1); lv++) gr.fillStyle(0xffffff, 0.9).fillCircle(-r * 0.25 + (lv - 1) * r * 0.5, r * 1.15, r * 0.09);
  c.add(gr);
  const glint = scene.add.image(r * 0.35, -r * 0.55, 'fx:star').setScale(0.6).setAlpha(0);
  c.add(glint);
  scene.tweens.add({ targets: glint, alpha: { from: 0, to: 1 }, scale: { from: 0.2, to: 0.8 }, angle: 90, duration: 500, yoyo: true, repeat: -1, repeatDelay: 700 });
  return c;
}

const gemStats = (stats: Record<string, number>) => Object.entries(stats).map(([k, v]) => {
  const a = G().common.attributes.find(x => x.id === k);
  return `${a?.name ?? k} +${a?.kind === 'percent' ? Math.round(v * 1000) / 10 + '%' : Math.round(v)}`;
}).join('  ');

/** "you got a gem!": like the equipment reveal but in the gem's own colour: the stone spins up from `from`, sparkles
    rise around it, its name and what it adds once socketed show under it. Several: one reveal per kind ("×2").
    Resolves when the last one is closed.
 *  @example await revealGems(this, ['gear_gem_ruby_1'], { from: { x: 400, y: 300 } }) */
export async function revealGems(scene: Phaser.Scene, ids: string[], opts: { from?: { x: number; y: number } } = {}) {
  const kinds = [...new Set(ids)].filter(id => G().common.gems[id]);
  for (let i = 0; i < kinds.length; i++)
    await revealGem(scene, kinds[i], ids.filter(x => x === kinds[i]).length, i === 0 ? opts.from : undefined, kinds.length > 1 ? `${i + 1}/${kinds.length}` : '');
}

function revealGem(scene: Phaser.Scene, id: string, n: number, from: { x: number; y: number } | undefined, count: string) {
  return new Promise<void>(resolve => {
    const g = G().common.gems[id], col = g.color, cx = W / 2, cy = H / 2 - 40;
    const L = scene.add.container(0, 0).setDepth(1400);
    const shade = scene.add.rectangle(W / 2, H / 2, W, H, 0x17323a, 0).setInteractive();
    L.add(shade);
    scene.tweens.add({ targets: shade, fillAlpha: 0.6, duration: 200 });
    const rays = scene.add.graphics().setPosition(cx, cy).setAlpha(0);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      rays.fillStyle(col, k % 2 ? 0.2 : 0.4).fillTriangle(0, 0, Math.cos(a - 0.08) * 300, Math.sin(a - 0.08) * 300, Math.cos(a + 0.08) * 300, Math.sin(a + 0.08) * 300);
    }
    L.add(rays);
    scene.tweens.add({ targets: rays, alpha: 1, duration: 300, delay: 200 });
    scene.tweens.add({ targets: rays, angle: -360, duration: 8000, repeat: -1 });
    const halo = scene.add.circle(cx, cy, 80, col, 0.45).setScale(0);
    L.add(halo);
    const pic = gemArt(scene, from?.x ?? cx, from?.y ?? cy, id, 110).setScale(0.2).setAngle(-180);
    L.add(pic);
    sfx.open();
    scene.tweens.add({ targets: pic, x: cx, y: cy, scale: 1.2, angle: 0, duration: 620, ease: 'Back.out', onComplete: () => {
      burst(scene, cx, cy, 24, 1401);
      sfx.coin(); scene.time.delayedCall(120, () => { sfx.star(2); sfx.star(4); });
      riseSparkles(scene, L, cx, cy, [col, 0xffffff], 180);
      scene.tweens.add({ targets: halo, scale: 1.3, duration: 300, ease: 'Back.out' });
      scene.tweens.add({ targets: halo, alpha: 0.15, scale: 1.6, duration: 800, yoyo: true, repeat: -1, delay: 300 });
      scene.tweens.add({ targets: pic, y: cy - 10, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    } });
    const head = text(scene, cx, cy - 165, `💎 获得宝石！${count ? `（${count}）` : ''}`, 34, { display: true, color: col }).setStroke('#17323a', 8).setScale(0);
    const name = text(scene, cx, cy + 120, `${g.name}${n > 1 ? ` ×${n}` : ''}`, 38, { display: true, color: 0xffffff }).setStroke('#17323a', 8).setAlpha(0);
    const sub = text(scene, cx, cy + 168, `镶进装备：${gemStats(g.stats)}`, 22, { weight: 800, color: col }).setStroke('#17323a', 6).setAlpha(0);
    const hint = text(scene, cx, cy + 210, '宝石放进背包了，去「锻造」页的宝石孔镶上它吧！', 18, { weight: 800, color: 0xffffff }).setStroke('#17323a', 5).setAlpha(0);
    L.add([head, name, sub, hint]);
    scene.tweens.add({ targets: head, scale: 1, duration: 320, ease: 'Back.out', delay: 420 });
    scene.tweens.add({ targets: [name, sub, hint], alpha: 1, y: '-=10', duration: 300, delay: 640 });
    let done = false;
    const close = () => {
      if (done) return; done = true;
      scene.tweens.add({ targets: L, alpha: 0, duration: 200, onComplete: () => { scene.tweens.killTweensOf([rays, halo, pic]); L.destroy(); resolve(); } });
    };
    scene.time.delayedCall(700, () => shade.once('pointerup', close));
    scene.time.delayedCall(4000, close); // moves on by itself, so it never blocks
  });
}

/* ---- 抽卡式装备揭晓 (GDD §10.4 宝箱关卡, 2026-11-26) ---- */
/** the colours the light pillar spins through before the flip (the same for every piece, 2026-12-13: the colour is a
    surprise until the card turns over) */
const CLIMB: string[] = ['white', 'green', 'blue', 'purple', 'orange'];
/** how far up the climb a quality goes (red, set and relics count as the top) */
const tierOf = (q: string, special: boolean) => (special || CLIMB.indexOf(q) < 0 ? CLIMB.length - 1 : CLIMB.indexOf(q));
/** the colourless light of the draw before the flip */
const MYSTERY = 0xe8e4ff;
const glowOf = (q: string) => (q === 'white' ? 0xfff3a0 : qualityColor(q));

/** "draw a card" reveal of one piece of equipment, like a summon in a card game:
 *  1. the screen goes dark and a light orb rises from `from` to the middle, meteors streak in;
 *  2. a light pillar shoots up and spins through every colour, the same for every piece (2026-12-13: no hint yet);
 *  3. a colourless card back lands and floats: tap it (or wait) and it flips over — only now the quality's colour shows;
 *  4. the face: the piece in its frame, turning rays, a burst of stars, its name and quality; a tap shows its card.
 *  Resolves when the equipment card is closed.
 *  @example await gachaEquip(this, S(), r.equip, { from: { x: c.x, y: c.y } }) */
export async function gachaEquip(scene: Phaser.Scene, save: SaveData, e: EquipInstance, opts: { from?: { x: number; y: number }; note?: string } = {}) {
  await gachaOne(scene, e, opts.from);
  await showEquipCard(scene, save, e, opts.note ?? '装备已经放进背包：想换就点「穿上」，以后也能在「勇者」页换。');
}

function gachaOne(scene: Phaser.Scene, e: EquipInstance, from?: { x: number; y: number }) {
  return new Promise<void>(resolve => {
    const def = G().common.equipment[e.base], kind = specialKind(e), tier = tierOf(e.quality, !!kind);
    const col = kind === 'legend' ? 0xffd34d : glowOf(e.quality);
    const cx = W / 2, cy = H / 2 - 30, D = 1400;
    const L = scene.add.container(0, 0).setDepth(D);
    const stop: Phaser.GameObjects.GameObject[] = [];
    const wait = (ms: number) => new Promise<void>(r => scene.time.delayedCall(ms, r));
    // 1. dark, an orb rises, meteors streak in
    const shade = scene.add.rectangle(W / 2, H / 2, W, H, 0x07060f, 0).setInteractive();
    L.add(shade);
    scene.tweens.add({ targets: shade, fillAlpha: 0.88, duration: 280 });
    const orb = scene.add.circle(from?.x ?? cx, from?.y ?? H - 120, 16, 0xffffff, 1);
    const orbGlow = scene.add.circle(orb.x, orb.y, 40, 0xffffff, 0.35);
    L.add([orbGlow, orb]);
    stop.push(orb, orbGlow);
    sfx.rustle();
    scene.tweens.add({ targets: [orb, orbGlow], x: cx, y: cy, duration: 700, ease: 'Sine.inOut' });
    scene.tweens.add({ targets: orbGlow, scale: 1.6, alpha: 0.15, duration: 350, yoyo: true, repeat: -1 });
    const meteor = (i: number) => {
      const sx = Phaser.Math.Between(-100, W + 100), sy = -40, a = Phaser.Math.Angle.Between(sx, sy, cx, cy);
      const m = scene.add.rectangle(sx, sy, 90, 4, glowOf(CLIMB[i % CLIMB.length]), 0.9).setRotation(a);
      L.add(m);
      scene.tweens.add({ targets: m, x: cx, y: cy, scaleX: 0.2, duration: 520, delay: i * 140, ease: 'Quad.in', onComplete: () => m.destroy() });
    };
    for (let i = 0; i < 9; i++) meteor(i); // as many, in every colour, whatever the piece

    const run = async () => {
      await wait(760);
      if (!L.active) return;
      // 2. the light pillar spins through every colour (a roulette: the same length for every piece)
      orb.setVisible(false);
      const pillar = scene.add.rectangle(cx, cy, 120, H * 2, 0xffffff, 0.75).setScale(0.1, 0);
      const core = scene.add.rectangle(cx, cy, 34, H * 2, 0xffffff, 1).setScale(1, 0);
      L.addAt([pillar, core], 1);
      stop.push(pillar, core);
      sfx.cast('light');
      scene.tweens.add({ targets: [pillar, core], scaleY: 1, duration: 260, ease: 'Quad.out' });
      scene.tweens.add({ targets: pillar, scaleX: 1, duration: 360, ease: 'Back.out' });
      const spin = [...CLIMB].sort(() => Math.random() - 0.5);
      for (let k = 0; k < spin.length; k++) {
        await wait(300);
        if (!L.active) return;
        const c = glowOf(spin[k]);
        pillar.setFillStyle(c, 0.8);
        orbGlow.setFillStyle(c, 0.4).setPosition(cx, cy);
        burst(scene, cx, cy, 12, D + 2);
        sfx.star(k + 1);
        scene.tweens.add({ targets: pillar, scaleX: 1.3, duration: 140, yoyo: true });
      }
      await wait(300);
      if (!L.active) return;
      pillar.setFillStyle(MYSTERY, 0.8);
      flash(scene);
      // 3. the card back lands and floats
      scene.tweens.add({ targets: [pillar, core], alpha: 0, scaleX: 0.2, duration: 420 });
      orbGlow.setVisible(false);
      const rays = scene.add.graphics().setPosition(cx, cy).setAlpha(0);
      const paintRays = (c: number) => {
        rays.clear();
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          rays.fillStyle(c, k % 2 ? 0.18 : 0.38).fillTriangle(0, 0, Math.cos(a - 0.1) * 380, Math.sin(a - 0.1) * 380, Math.cos(a + 0.1) * 380, Math.sin(a + 0.1) * 380);
        }
      };
      paintRays(MYSTERY);
      L.add(rays); stop.push(rays);
      scene.tweens.add({ targets: rays, alpha: 1, duration: 300 });
      scene.tweens.add({ targets: rays, angle: 360, duration: 10000, repeat: -1 });
      const card = scene.add.container(cx, -200);
      const back = scene.add.graphics();
      // the card back is the same for every piece: its colour shows only when it turns over
      back.fillStyle(MYSTERY, 0.35).fillRoundedRect(-128, -168, 256, 336, 26); // outer glow
      back.fillStyle(0x2b1d4a, 1).fillRoundedRect(-116, -156, 232, 312, 20);
      back.lineStyle(6, MYSTERY, 1).strokeRoundedRect(-116, -156, 232, 312, 20);
      back.lineStyle(2, MYSTERY, 0.6).strokeRoundedRect(-100, -140, 200, 280, 14);
      for (let k = 0; k < 6; k++) back.fillStyle(MYSTERY, 0.18).fillCircle(0, 0, 90 - k * 14);
      const mark = text(scene, 0, 0, '?', 110, { display: true, color: 0xffffff }).setStroke('#2b1d4a', 10);
      card.add([back, mark]);
      L.add(card); stop.push(card, mark);
      sfx.open();
      scene.tweens.add({ targets: card, y: cy, duration: 520, ease: 'Bounce.out' });
      await wait(560);
      if (!L.active) return;
      scene.tweens.add({ targets: card, y: cy - 12, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      scene.tweens.add({ targets: mark, scale: 1.12, duration: 500, yoyo: true, repeat: -1 });
      const ring = scene.add.circle(cx, cy, 150).setStrokeStyle(5, MYSTERY, 1).setAlpha(0);
      L.add(ring); stop.push(ring);
      scene.tweens.add({ targets: ring, scale: { from: 0.6, to: 1.5 }, alpha: { from: 0.9, to: 0 }, duration: 1000, repeat: -1 });
      const tap = text(scene, cx, cy + 210, '👆 点一下翻开！', 26, { display: true, color: 0xffffff }).setStroke('#2b1d4a', 7);
      L.add(tap); stop.push(tap);
      scene.tweens.add({ targets: tap, alpha: 0.4, duration: 500, yoyo: true, repeat: -1 });
      // 4. the flip: a tap, or by itself after a while so it never blocks
      let flipped = false;
      const face = () => {
        paintRays(col); // now the colour shows
        if (tier >= 3) flash(scene);
        burst(scene, cx, cy, 26 + tier * 6, D + 2);
        if (tier >= 2) burst(scene, cx, cy, 20, D + 3);
        if (tier >= 3) { scene.cameras.main.shake(240, 0.006); riseSparkles(scene, L, cx, cy, [col, 0xffffff], 260); }
        if (tier >= 4 || kind) { confetti(scene, D + 4); sfx.win(); } else sfx.levelUp();
        scene.tweens.add({ targets: card, y: cy - 10, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut', delay: 260 });
        const title = kind === 'legend' ? '🌟 传说装备！' : kind === 'set' ? '🍀 套装装备！' : ['✨ 获得装备！', '✨ 不错哦！', '💎 稀有装备！', '🔮 史诗装备！', '🌟 超稀有！'][tier];
        const head = text(scene, cx, cy - 200, title, 42, { display: true, color: col }).setStroke('#140c26', 9).setScale(0);
        const name = text(scene, cx, cy + 165, `${equipmentName(e)}${e.enhance ? ` +${e.enhance}` : ''}`, 40, { display: true, color: e.quality === 'white' ? 0xffffff : col }).setStroke('#140c26', 8).setAlpha(0);
        const sub = text(scene, cx, cy + 212, `${qualityLabel(e.quality)} · Lv${def.level}`, 22, { weight: 800, color: 0xffffff }).setStroke('#140c26', 6).setAlpha(0);
        const more = text(scene, cx, H - 50, '点一下看看它的属性 ▶', 18, { weight: 800, color: 0xffffff }).setAlpha(0);
        L.add([head, name, sub, more]);
        scene.tweens.add({ targets: head, scale: 1, duration: 320, ease: 'Back.out', delay: 120 });
        scene.tweens.add({ targets: [name, sub], alpha: 1, y: '-=10', duration: 300, delay: 260 });
        scene.tweens.add({ targets: more, alpha: 0.9, duration: 300, delay: 900 });
        let done = false;
        const close = () => {
          if (done) return; done = true;
          scene.tweens.add({ targets: L, alpha: 0, duration: 220, onComplete: () => { scene.tweens.killTweensOf(stop); L.destroy(); resolve(); } });
        };
        scene.time.delayedCall(700, () => shade.once('pointerup', close));
        scene.time.delayedCall(kind || tier >= 3 ? 7000 : 5000, close);
      };
      const flip = () => {
        if (flipped || !L.active) return;
        flipped = true;
        tap.destroy(); ring.destroy();
        scene.tweens.killTweensOf([card, mark]);
        sfx.unlock();
        scene.tweens.add({ targets: card, scaleX: 0, scaleY: 1.08, duration: 180, ease: 'Quad.in', onComplete: () => {
          card.removeAll(true);
          card.add([scene.add.circle(0, 0, 120, col, 0.35), gearFrame(scene, e.quality, 230, 230, { k: 2, crest: true, fx: 'full' }), equipArt(scene, 0, 0, e, 130)]);
          scene.tweens.add({ targets: card, scaleX: 1.12, scaleY: 1.12, duration: 240, ease: 'Back.out' });
          face();
        } });
      };
      shade.once('pointerup', flip);
      scene.time.delayedCall(3500, flip);
    };
    void run();
  });
}
