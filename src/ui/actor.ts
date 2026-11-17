/* A character body: the Spine skeleton listed for its id in the spines table, else its emoji.
   act(body, move) plays the skeleton's animation for that move (attack / cast / hit / die) once and goes back to
   idle; moves the skeleton does not have, and emoji bodies, get a short code motion instead, so every character
   reacts the same way whether or not it has Spine art. */
import Phaser from 'phaser';
import { SkinsAndAnimationBoundsProvider, type SpineGameObject } from '@esotericsoftware/spine-phaser-v4';
import { art } from './kit';
import { G } from '../core/data/content';
import type { SpineDef } from '../core/data/types';
import { pixelIdFor, pixelTexture, poseTexture, playPose, spriteCanvas, spriteScale, smoothAt, facesLeft, PIXEL, type Pose } from './pixel';
import { icon48Canvas } from './px48-icons';

export type Move = 'idle' | 'attack' | 'cast' | 'hit' | 'die';

const spineFor = (id: string): SpineDef | undefined => Object.values(G().common.spines ?? {}).find(s => s.use.includes(id));

function animName(sp: SpineGameObject, def: SpineDef, move: Move): string | undefined {
  const has = (n?: string) => !!n && !!sp.skeleton.data.findAnimation(n);
  const name = def.anims[move];
  if (has(name)) return name;
  if (move === 'cast' && has(def.anims.attack)) return def.anims.attack; // no spell animation: swing instead
  if (move === 'idle') return sp.skeleton.data.animations[0]?.name; // any loop beats a frozen pose
  return undefined;
}

/** a container holding the body, sized to about `size` px and centred on (0, 0); `id` = monster / pet / avatar id */
export function actorBody(scene: Phaser.Scene, id: string, emoji: string, size: number, opts: { flip?: boolean } = {}): Phaser.GameObjects.Container {
  const box = scene.add.container(0, 0);
  // the pixel-art sample (?px=1) wins over Spine and emoji
  const px = pixelIdFor(id);
  if (px) {
    const sp = poseSprite(scene, px, size);
    if (!!opts.flip !== facesLeft(px)) sp.setScale(-sp.scaleY, sp.scaleY); // everyone ends up facing the way the old sprites did
    box.add(sp);
    box.setData({ pose: sp });
    return box;
  }
  const def = spineFor(id);
  if (def) { // a skeleton that failed to load throws here and falls back to the emoji
    try {
      // measure over the idle loop, not the setup pose: setup poses often show every effect part at once
      const bounds = new SkinsAndAnimationBoundsProvider(def.anims.idle ?? null, def.skin ? [def.skin] : undefined);
      const sp = scene.add.spine(0, 0, 'spine:' + def.id, 'spine:' + def.id + ':atlas', bounds);
      if (def.skin) { sp.skeleton.setSkin(def.skin); sp.skeleton.setupPose(); sp.updateSize(); }
      const idle = animName(sp, def, 'idle');
      if (idle) sp.animationState.setAnimation(0, idle, true);
      const w = sp.width || size, h = sp.height || size;
      const k = (size * def.scale) / Math.max(w, h), kx = opts.flip ? -k : k;
      sp.setScale(kx, k);
      // the skeleton's origin is usually at its feet; move it so the middle of its bounds sits at (0, 0)
      sp.setPosition(-(w / 2 - sp.displayOriginX) * kx, -(h / 2 - sp.displayOriginY) * k);
      box.add(sp);
      box.setData({ spine: sp, def });
      return box;
    } catch (e) {
      console.warn('[spine] ' + def.id + ' not shown for ' + id + ':', e);
    }
  }
  box.add(art(scene, 0, 0, emoji, size));
  return box;
}

/** a pixel character as a sprite playing its idle loop (from a random point, so a crowd does not breathe in step) */
function poseSprite(scene: Phaser.Scene, px: string, size: number) {
  const k = spriteScale(px, size, spriteCanvas(px)!.height); // drawn sprites: whole numbers keep every pixel the same size
  const sp = scene.add.sprite(0, 0, poseTexture(scene, px, smoothAt(k)), 0).setScale(k);
  playPose(sp, 'idle');
  sp.anims.setProgress(Math.random());
  return sp;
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
   faceLeft turns it round (sprites face right). Does nothing for emoji and Spine bodies. */
export function setPose(body: Phaser.GameObjects.Container | undefined, pose: Pose, faceLeft?: boolean) {
  const sp = body?.getData('pose') as Phaser.GameObjects.Sprite | undefined;
  if (!sp?.active) return;
  if (faceLeft !== undefined) sp.setScale(faceLeft ? -Math.abs(sp.scaleX) : Math.abs(sp.scaleX), sp.scaleY);
  playPose(sp, pose);
}

export const hasSpine = (body?: Phaser.GameObjects.Container) => !!body?.getData('spine');

/** play a move. `dir` = +1 when the target is to the right, −1 to the left (for the lunge) */
export function act(scene: Phaser.Scene, body: Phaser.GameObjects.Container | undefined, move: Move, dir = 1) {
  if (!body || !body.active) return;
  const sp = body.getData('spine') as SpineGameObject | undefined, def = body.getData('def') as SpineDef | undefined;
  const name = sp && def ? animName(sp, def, move) : undefined;
  if (sp && def && name && move !== 'idle') {
    sp.animationState.setAnimation(0, name, false);
    const idle = animName(sp, def, 'idle');
    if (idle && move !== 'die') sp.animationState.addAnimation(0, idle, true, 0); // the fallen stay down
    return;
  }
  // pixel bodies: the pose frames, with the same body motion as below on top
  if (move !== 'idle' && move !== 'die') setPose(body, move as Pose);
  // code motion for moves without an animation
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
}

/** an equipment picture by equipment id: its drawn 48 × 48 icon (px48-icons.ts) in the pixel look, else its emoji */
export function equipArt(scene: Phaser.Scene, x: number, y: number, base: string, size: number) {
  const emoji = G().common.equipment[base]?.emoji ?? '❔', c = PIXEL ? icon48Canvas(base) : null;
  if (!c) return art(scene, x, y, emoji, size);
  const key = 'eq:' + base;
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, c)!.setFilter(Phaser.Textures.FilterMode.NEAREST);
  const img = scene.add.image(0, 0, key).setScale(Math.max(1, Math.round(size / 40))); // whole sizes keep the pixels even
  return scene.add.container(x, y, [img]).setSize(size, size);
}
