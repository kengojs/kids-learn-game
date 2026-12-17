/* A character body: its pixel picture (the 256 HD art or a drawn sprite), else its emoji.
   act(body, move) plays the picture's pose for that move with a short code motion on top, so every character
   reacts the same way. (The old Spine skeletons were removed on 2026-11-18: every one had HD art that won.) */
import Phaser from 'phaser';
import { iconFx } from './aura';
import { art } from './kit';
import { G } from '../core/data/content';
import { pixelIdFor, pixelTexture, poseTexture, playPose, drawnPose, spriteCanvas, spriteScale, smoothAt, facesLeft, PIXEL, type Pose } from './pixel';
import { icon48Canvas } from './px48-icons';
import { lookOf } from '../core/forge/looks';
import { webpCopy } from './art-url';

export type Move = 'idle' | 'attack' | 'cast' | 'hit' | 'die';

/** a container holding the body, sized to about `size` px and centred on (0, 0); `id` = monster / pet / avatar id */
export function actorBody(scene: Phaser.Scene, id: string, emoji: string, size: number, opts: { flip?: boolean; exact?: boolean } = {}): Phaser.GameObjects.Container {
  const box = scene.add.container(0, 0);
  // the pixel picture wins over the emoji
  const px = pixelIdFor(id);
  if (px) {
    const sp = poseSprite(scene, px, size, opts.exact);
    if (!!opts.flip !== facesLeft(px)) sp.setScale(-sp.scaleY, sp.scaleY); // everyone ends up facing the way the old sprites did
    box.add(sp);
    box.setData({ pose: sp });
    return box;
  }
  box.add(art(scene, 0, 0, emoji, size));
  return box;
}

/** a pixel character as a sprite playing its idle loop (from a random point, so a crowd does not breathe in step) */
function poseSprite(scene: Phaser.Scene, px: string, size: number, exact = false) {
  const k = spriteScale(px, size, spriteCanvas(px)!.height, exact); // drawn sprites: whole numbers keep every pixel the same size
  const sp = scene.add.sprite(0, 0, poseTexture(scene, px, smoothAt(k)), 0).setScale(k).setData('px', px);
  playPose(sp, 'idle');
  sp.anims.setProgress(Math.random());
  return sp;
}

/** colour a body (its pixel picture or emoji art): the 地宫 monsters' later rounds (GDD §5.8) */
export function tintBody(body: Phaser.GameObjects.Container, tint: number) {
  body.each((o: Phaser.GameObjects.GameObject) => { const t = o as unknown as { setTint?: (c: number) => void }; t.setTint?.(tint); });
}

/** a picture of a character by id: its pixel sprite (breathing; still when small) in the pixel look, else its emoji art */
export function charArt(scene: Phaser.Scene, x: number, y: number, id: string, emoji: string, size: number) {
  const px = pixelIdFor(id);
  if (!px) return art(scene, x, y, emoji, size);
  if (size < 40) {
    const k = spriteScale(px, size, spriteCanvas(px)!.height);
    const img = scene.add.image(0, 0, pixelTexture(scene, px, smoothAt(k))).setScale(k);
    return scene.add.container(x, y, [img]).setSize(size, size);
  }
  const sp = poseSprite(scene, px, size);
  return scene.add.container(x, y, [sp]).setSize(size, size).setData({ pose: sp });
}

/** switch a pixel character (from actorBody or charArt) to a pose: 'walk' / 'idle' loop, the others play once.
   faceLeft = which way it should look: true left, false right (whichever way its picture was drawn). Does nothing
   for emoji bodies. */
export function setPose(body: Phaser.GameObjects.Container | undefined, pose: Pose, faceLeft?: boolean) {
  const sp = body?.getData('pose') as Phaser.GameObjects.Sprite | undefined;
  if (!sp?.active) return;
  // a picture that already looks left (facesLeft) is mirrored to look right, so it walks face first both ways
  if (faceLeft !== undefined) sp.setScale(faceLeft !== facesLeft(sp.getData('px') ?? '') ? -Math.abs(sp.scaleX) : Math.abs(sp.scaleX), sp.scaleY);
  playPose(sp, pose);
}

/** play a move. `dir` = +1 when the target is to the right, −1 to the left (for the lunge).
   A character with drawn frames for the move (PixelLab, ui/chars-anim.ts) plays just those: the lunge, the recoil and
   the fall are in the frames, so no code motion is added. Returns ms until the blow lands / the spell leaves / the
   fall ends for drawn frames, else 0 (the caller keeps its usual timing).
   e.g. `const lag = act(scene, body, 'attack', 1); await wait(lag || 110);` */
export function act(scene: Phaser.Scene, body: Phaser.GameObjects.Container | undefined, move: Move, dir = 1): number {
  if (!body || !body.active) return 0;
  const drawn = move === 'idle' ? null : drawnPose(body.getData('pose') as Phaser.GameObjects.Sprite | undefined, move);
  if (drawn) {
    scene.tweens.killTweensOf(body);
    setPose(body, move as Pose);
    return move === 'die' ? drawn.ms : move === 'hit' ? 0 : drawn.impactMs;
  }
  // pixel bodies: the pose frames, with the same body motion as below on top
  if (move !== 'idle' && move !== 'die') setPose(body, move as Pose);
  // code motion on top of the pose
  scene.tweens.killTweensOf(body);
  const x0 = body.getData('x0') ?? body.x, y0 = body.getData('y0') ?? body.y;
  body.setData({ x0, y0 });
  const back = () => body.setPosition(x0, y0).setAngle(0).setScale(1);
  switch (move) {
    case 'attack':
      scene.tweens.add({ targets: body, x: x0 + 46 * dir, y: y0 - 10, duration: 130, yoyo: true, ease: 'Quad.out', onComplete: back });
      break;
    case 'cast':
      scene.tweens.add({ targets: body, y: y0 - 22, scale: 1.08, duration: 180, yoyo: true, ease: 'Sine.out', onComplete: back });
      break;
    case 'hit':
      // a recoil tilt away from the blow; the push back itself and the white flash are in ui/hitfeel.ts
      scene.tweens.add({ targets: body, angle: 9 * dir, duration: 70, yoyo: true, repeat: 1, ease: 'Quad.out', onComplete: back });
      break;
    case 'die':
      scene.tweens.add({ targets: body, angle: 90 * dir, alpha: 0.3, duration: 350 });
      break;
  }
  return 0;
}

/** strips being loaded → the pictures waiting for them (they show the base picture until then) */
const waiting = new Map<string, { c: Phaser.GameObjects.Container; index: number; size: number; quality: string }[]>();

/** draw icon `index` of a loaded look strip into container c (replacing what it showed), with its quality's living
    layers round it (aura.ts iconFx: glow behind, twinkles / shine / embers in front) */
function showLook(scene: Phaser.Scene, c: Phaser.GameObjects.Container, strip: string, index: number, size: number, quality: string) {
  c.removeAll(true);
  const img = scene.add.image(0, 0, 'look:' + strip, index); img.setScale((size * 0.9) / img.height);
  const [back, front] = iconFx(scene, quality, size);
  c.add([...back, img, ...front]);
}

/** a piece's own look (GDD §7.7, core/forge/looks.ts) in the pixel look: drawn at once when its strip is loaded;
    otherwise the strip is loaded now (only strips a piece on screen needs are ever loaded) and the base picture is
    swapped for the look when it arrives. null: the piece keeps its base picture. */
function lookArt(scene: Phaser.Scene, x: number, y: number, e: { uid: string; base: string; quality: string; shop?: boolean }, size: number) {
  const look = PIXEL ? lookOf(e) : undefined;
  if (!look) return null;
  const key = 'look:' + look.strip;
  if (scene.textures.exists(key)) { const c = scene.add.container(x, y).setSize(size, size); showLook(scene, c, look.strip, look.index, size, e.quality); return c; }
  const c = scene.add.container(x, y, [baseArt(scene, 0, 0, e.base, size)]).setSize(size, size);
  const list = waiting.get(look.strip);
  if (list) { list.push({ c, index: look.index, size, quality: e.quality }); return c; }
  waiting.set(look.strip, [{ c, index: look.index, size, quality: e.quality }]);
  scene.load.spritesheet(key, webpCopy('assets/looks/' + look.strip + '.png'), { frameWidth: 96, frameHeight: 96 });
  const done = () => {
    const got = scene.textures.exists(key);
    for (const w of waiting.get(look.strip) ?? []) if (got && w.c.active) showLook(scene, w.c, look.strip, w.index, w.size, w.quality);
    waiting.delete(look.strip);
  };
  scene.load.once('filecomplete-spritesheet-' + key, done);
  scene.load.once('loaderror', (f: Phaser.Loader.File) => { if (f.key === key) waiting.delete(look.strip); });
  if (!scene.load.isLoading()) scene.load.start();
  return c;
}

/** an equipment picture: given a piece, its own look (lookArt); given an equipment id (or when the piece has no look),
   the image-model icon of the base (assets/equip, loaded in Boot), else its drawn 48 × 48 icon (px48-icons.ts) in the
   pixel look, else its emoji
 *  @example c.add(equipArt(this, 0, 0, e, 56)) // the piece's random look; equipArt(this, 0, 0, 'straw_hat', 56) */
export function equipArt(scene: Phaser.Scene, x: number, y: number, piece: string | { uid: string; base: string; quality: string; shop?: boolean }, size: number) {
  const base = typeof piece === 'string' ? piece : piece.base;
  if (G().common.equipment[base]?.pvp) return pvpArt(scene, x, y, base, size);
  return (typeof piece !== 'string' && lookArt(scene, x, y, piece, size)) || baseArt(scene, x, y, base, size);
}
/** 实时 PK gear (GDD §12.3.5) has no pictures of its own: it borrows the icon of the ordinary piece of the same slot
    (and weapon type) nearest its level, with a small ⚔️ in the corner so it is told apart at a glance */
function pvpArt(scene: Phaser.Scene, x: number, y: number, base: string, size: number) {
  const def = G().common.equipment[base];
  const pick = Object.values(G().common.equipment)
    .filter(e => !e.pvp && e.slot === def.slot && (e.wtype ?? '') === (def.wtype ?? '') && (!PIXEL || scene.textures.exists('eqhd:' + e.id)))
    .sort((a, b) => Math.abs((a.level ?? 0) - (def.level ?? 0)) - Math.abs((b.level ?? 0) - (def.level ?? 0)))[0];
  const c = baseArt(scene, x, y, pick?.id ?? base, size);
  const badge = scene.add.text(-size / 2 + 2, -size / 2 + 2, '⚔️', { fontSize: `${Math.max(12, Math.round(size * 0.34))}px` }).setOrigin(0, 0);
  c.add(badge);
  return c;
}
/** the base's own picture (see equipArt) */
function baseArt(scene: Phaser.Scene, x: number, y: number, base: string, size: number) {
  if (PIXEL && scene.textures.exists('eqhd:' + base)) {
    const img = scene.add.image(0, 0, 'eqhd:' + base); img.setScale((size * 0.9) / img.height); // 96 x 96 icons, shrunk smoothly
    return scene.add.container(x, y, [img]).setSize(size, size);
  }
  const emoji = G().common.equipment[base]?.emoji ?? '❔', c = PIXEL ? icon48Canvas(base) : null;
  if (!c) return art(scene, x, y, emoji, size);
  const key = 'eq:' + base;
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, c)!.setFilter(Phaser.Textures.FilterMode.NEAREST);
  const img = scene.add.image(0, 0, key).setScale(Math.max(1, Math.round(size / 40))); // whole sizes keep the pixels even
  return scene.add.container(x, y, [img]).setSize(size, size);
}
