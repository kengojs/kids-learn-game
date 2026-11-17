/* A pet portrait: aura by evolution stage (green / silver / gold), the pet's body, star badge.
   The body is, in order of preference: the Spine form for its stage, an asset-pack sprite sheet, the word's art.
   petAct(view, 'attack') plays a one-shot Spine animation and returns to idle (no-op for non-Spine pets). */
import Phaser from 'phaser';
import { C, art, text, roundRect } from './kit';
import type { SpineGameObject } from '@esotericsoftware/spine-phaser-v4';
import { U, petOf, petState, formAt } from '../core/rules';
import type { Form, PetAct } from '../core/types';

function spineBody(scene: Phaser.Scene, f: Form, d: number): SpineGameObject | null {
  try {
    const s = scene.add.spine(0, 0, 'spine:' + f.id, 'spine:' + f.id + ':atlas');
    if (f.skin) { s.skeleton.setSkin(f.skin); s.skeleton.setupPose(); s.updateSize(); }
    if (f.anims.idle) s.animationState.setAnimation(0, f.anims.idle, true);
    const size = Math.max(s.width, s.height) || d;
    s.setScale((d * 0.9 * f.scale) / size);
    return s;
  } catch (e) {
    console.warn('[spine] ' + f.id + ' not shown:', e);
    return null;
  }
}

/** A locked pet's Spine body as a flat shadow. Spine colours only multiply and a see-through skeleton shows its
    overlapping parts, so the setup pose is drawn once into a texture, which then gets a solid fill tint. */
function silhouette(scene: Phaser.Scene, sp: SpineGameObject, d: number) {
  const size = Math.ceil(d * 1.3);
  const rt = scene.add.renderTexture(0, 0, size, size);
  sp.setPosition(size / 2, size / 2);
  rt.draw(sp).render();
  sp.destroy();
  return rt;
}

export function petAct(view: Phaser.GameObjects.Container, act: PetAct) {
  const s = view.getData('spine') as SpineGameObject | undefined, f = view.getData('form') as Form | undefined;
  const name = f?.anims[act];
  if (!s || !f || !name) return false;
  s.animationState.setAnimation(0, name, act === 'idle');
  if (act !== 'idle' && f.anims.idle) s.animationState.addAnimation(0, f.anims.idle, true, 0);
  return true;
}

/** opts.stage: draw at this stage instead of the player's (wild and trainer pets, which also wear no hat or badge) */
export function petView(scene: Phaser.Scene, x: number, y: number, w: string, d: number, opts: { locked?: boolean; badge?: boolean; stage?: number } = {}) {
  const box = scene.add.container(x, y);
  const mine = opts.stage === undefined;
  const stage = Math.min(opts.stage ?? petState(w)?.stage ?? 0, 2);
  const ring = scene.add.graphics();
  const fill = [C.leafSoft, C.silverSoft, C.goldSoft][stage], edge = [C.leafSoft, C.silver, C.gold][stage];
  if (stage > 0) ring.fillStyle(edge, 0.35).fillCircle(0, 0, d / 2 + 14);
  ring.fillStyle(fill, 1).fillCircle(0, 0, d / 2);
  if (stage > 0) ring.lineStyle(stage === 2 ? 6 : 4, edge, 1).strokeCircle(0, 0, d / 2);
  box.add(ring);
  if (stage === 2) scene.tweens.add({ targets: ring, alpha: 0.75, duration: 1200, yoyo: true, repeat: -1 });

  const p = petOf(w);
  let body: Phaser.GameObjects.Container | Phaser.GameObjects.Sprite | Phaser.GameObjects.Image | SpineGameObject;
  const key = 'pet:' + w;
  const form = formAt(w, stage), sp = form ? spineBody(scene, form, d) : null;
  if (sp && opts.locked) {
    body = silhouette(scene, sp, d);
  } else if (sp && form) {
    body = sp;
    box.setData({ spine: sp, form });
  } else if (p.sprite && scene.textures.exists(key)) {
    const s = scene.add.sprite(0, 0, key);
    s.setScale((d * 0.8) / s.height);
    if (scene.anims.exists(key + ':idle')) s.play(key + ':idle');
    body = s;
  } else {
    const two = p.words.length > 1; // a fusion pet without art of its own shows both animals
    body = art(scene, 0, 0, p.art, d * (two ? 0.42 : 0.62));
  }
  if (!sp) body.setScale(body.scale * [1, 1.08, 1.15][stage]); // Spine forms already look different per stage
  if (opts.locked) {
    body.setAlpha(0.18);
    (body instanceof Phaser.GameObjects.Container ? body.list : [body]).forEach(o => {
      if (o instanceof Phaser.GameObjects.Image || o instanceof Phaser.GameObjects.Sprite) { o.setTint(0x000000); o.tintMode = Phaser.TintModes.FILL; }
    });
  }
  box.add(body);
  const hatId = mine && !opts.locked ? petState(w)?.hat : undefined;
  const hat = hatId && U.items[hatId] ? art(scene, d * 0.05, -d * 0.4, U.items[hatId].emoji, d * 0.3).setAngle(-12) : null;
  if (hat) box.add(hat);
  if (!opts.locked) scene.tweens.add({ targets: hat ? [body, hat] : body, y: '-=6', duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.inOut', delay: Math.random() * 600 });

  if (opts.badge !== false && !opts.locked && stage > 0 && mine) {
    const t = text(scene, 0, 0, '★'.repeat(stage + 1), 18, { color: C.sunShade });
    const b = scene.add.container(d * 0.36, -d * 0.4, [roundRect(scene, t.width + 16, 28, 14, C.surface, C.line, 2), t]);
    box.add(b);
  }
  box.setSize(d, d);
  return box;
}

export const stageTitle = (w: string) => U.stages[petState(w)?.stage ?? 0].title;

/** a coloured pill with a type's emoji and Chinese name */
export function typeChip(scene: Phaser.Scene, x: number, y: number, type: string, size = 16) {
  const t = U.types[type];
  const label = text(scene, 0, 0, `${t.emoji} ${t.zh}`, size, { color: 0xffffff, weight: 800 });
  const w = label.width + 22, h = size + 14;
  const c = scene.add.container(x, y, [roundRect(scene, w, h, h / 2, t.color), label]);
  c.setSize(w, h);
  return c;
}
