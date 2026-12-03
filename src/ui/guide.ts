/* Spotlight guide (GDD §5.1 战斗引导, §3.5 战前修整): the screen dims except one framed spot, a hand bounces on it and
   a speech card says what it is. A tap anywhere goes on to the next step; the last tap closes it. Taps never reach
   the game underneath while a guide is open. Every guide is shown ONCE: which ones were shown is kept in the save
   (settings.guides) and also on this device (localStorage, per player), so a server that drops the setting — an older
   build — or a save replaced by the server's copy never brings a guide back (user, 2026-11-26). */
import Phaser from 'phaser';
import { C, W, H, text, cardShape, art } from './kit';
import { guideSeen, markGuide } from '../core/progress/guides';
import { sfx } from '../core/audio';

/** one guide step: the spot to frame (null = no spot, the card sits in the middle) and what to say */
export interface GuideStep { spot: { x: number; y: number; w: number; h: number } | null; say: string }

export { guideSeen, markGuide } from '../core/progress/guides';
type Spotted = { getBounds(): Phaser.Geom.Rectangle };
/** a game object's on-screen box: a container with its own size (buttons, signposts) by that size around its world
   position — drawn rings and shadows make container bounds far too big — anything else by its bounds */
function boxOf(o: Spotted) {
  const c = o as unknown as Phaser.GameObjects.Container;
  if (c instanceof Phaser.GameObjects.Container && c.width > 0 && c.height > 0) {
    const m = c.getWorldTransformMatrix(), w = c.width * Math.abs(m.scaleX), h = c.height * Math.abs(m.scaleY);
    return new Phaser.Geom.Rectangle(m.tx - w / 2, m.ty - h / 2, w, h);
  }
  return o.getBounds();
}
/** the spot around a game object, grown by `pad` on each side */
export function spotOf(o: Spotted, pad = 10) {
  const b = boxOf(o);
  return { x: b.x - pad, y: b.y - pad, w: b.width + pad * 2, h: b.height + pad * 2 };
}
/** the spot around several game objects together */
export function spotAround(list: Spotted[], pad = 10) {
  const bs = list.map(boxOf);
  const x0 = Math.min(...bs.map(b => b.x)), y0 = Math.min(...bs.map(b => b.y));
  const x1 = Math.max(...bs.map(b => b.right)), y1 = Math.max(...bs.map(b => b.bottom));
  return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 };
}

let open = false;
/** a guide is on screen right now */
export const guiding = () => open;

/** play the steps one after another; resolves when the last one is tapped away. Every guide has an `id` and is shown
   once: it is marked shown here, and does nothing when it already was.
 *  @example await coach(this, [{ spot: spotOf(btn, 8), say: '点这里' }], 'hub.fight') */
export function coach(scene: Phaser.Scene, steps: GuideStep[], id: string): Promise<void> {
  if (!steps.length || guideSeen(id) || open) return Promise.resolve();
  markGuide(id);
  open = true;
  return new Promise(resolve => {
    const layer = scene.add.container(0, 0).setDepth(4000);
    let i = 0;
    const finish = () => { open = false; layer.destroy(); resolve(); };
    scene.events.once('shutdown', () => { if (open) { open = false; resolve(); } });
    const show = () => {
      layer.removeAll(true);
      scene.tweens.killTweensOf(layer.list);
      const st = steps[i], sp = st.spot && clip(st.spot);
      const g = scene.add.graphics();
      g.fillStyle(0x17121f, 0.62);
      if (sp) { // four dark bands around the spot, then a gold frame on it
        g.fillRect(0, 0, W, sp.y).fillRect(0, sp.y + sp.h, W, H - sp.y - sp.h)
          .fillRect(0, sp.y, sp.x, sp.h).fillRect(sp.x + sp.w, sp.y, W - sp.x - sp.w, sp.h);
        g.lineStyle(6, C.sun, 1).strokeRoundedRect(sp.x, sp.y, sp.w, sp.h, 14);
      } else g.fillRect(0, 0, W, H);
      const hit = scene.add.rectangle(W / 2, H / 2, W, H, 0, 0.001).setInteractive();
      layer.add([g, hit]);
      // the card grows with its words (a long step, e.g. the 加点 list, is several lines) and goes where the spot is not:
      // below it when the spot is high, above it otherwise
      const say = text(scene, 40, 0, st.say, 22, { wrap: 560, weight: 800, color: C.ink });
      const cardH = Math.max(150, Math.ceil(say.height) + 76);
      say.setY(-14);
      const cy = !sp ? H / 2 : sp.y + sp.h / 2 < H / 2 ? Math.min(H - cardH / 2 - 20, sp.y + sp.h + cardH / 2 + 60) : Math.max(cardH / 2 + 20, sp.y - cardH / 2 - 60);
      const cx = !sp ? W / 2 : Phaser.Math.Clamp(sp.x + sp.w / 2, 380, W - 380);
      const card = scene.add.container(cx, cy, [cardShape(scene, 700, cardH, 26, C.surface, C.sunShade, { strokeW: 4, shadow: 6 }),
        art(scene, -300, -8, '🧙', 64),
        say,
        text(scene, 300, cardH / 2 - 23, `${steps.length > 1 ? `${i + 1}/${steps.length}  ` : ''}点一下继续 ▶`, 15, { color: C.muted }).setOrigin(1, 0.5)]);
      layer.add(card);
      card.setScale(0.85); scene.tweens.add({ targets: card, scale: 1, duration: 200, ease: 'Back.out' });
      if (sp) { // a hand pointing at the spot from below (or from above when the card sits above)
        const below = cy > sp.y + sp.h / 2;
        const hand = art(scene, sp.x + sp.w / 2, below ? sp.y + sp.h + 28 : sp.y - 28, below ? '👆' : '👇', 48);
        layer.add(hand);
        scene.tweens.add({ targets: hand, y: hand.y + (below ? 12 : -12), duration: 420, yoyo: true, repeat: -1, ease: 'Quad.out' });
      }
      let ready = false; // a tap that opened this step does not also close it
      scene.time.delayedCall(350, () => { ready = true; });
      hit.on('pointerup', () => {
        if (!ready) return;
        sfx.page();
        if (++i >= steps.length) finish(); else show();
      });
    };
    show();
  });
}
/** keep a spot on the screen */
function clip(s: { x: number; y: number; w: number; h: number }) {
  const x = Math.max(4, s.x), y = Math.max(4, s.y);
  return { x, y, w: Math.min(W - 4, s.x + s.w) - x, h: Math.min(H - 4, s.y + s.h) - y };
}
