/* Spelling feel (GDD §4.3 拼写, 2026-11-24): the letter tiles of a spelling question come alive.
   - letterTap: the moment a letter is tapped — a flash ring and sparks under the finger, a wiggle, and a sparkle trail
     behind it as it flies to its slot (blue when tapped back to the tray);
   - letterLand: a letter drops into its slot — it pops, a little ring of light and sparks, and a note that climbs the
     scale with each letter, so a word "plays a tune" as it is spelt;
   - slotPulse: the next empty slot breathes with a soft glow, so the child sees where the next letter goes;
   - spellWin: right — the letters hop one after another in gold with a rising chime, a shine sweeps across the word,
     stars burst and the screen gives a small happy bump;
   - spellFail: wrong — the letters shake and flash red, the screen gives a short buzz-shake.
   - choice cards: every tap presses the card down and springs it back; right = gold light, sparks all round, a hop
     and a small bump; wrong = red flash, shake and a buzz-shake, then the right card breathes green until read;
   - word tiles (排句): each tile pops with a puff of light as it drops into the sentence box.
   Only tweens, particles and the shared fx textures: no image files. */
import Phaser from 'phaser';
import { C, UI, PU, stepBox } from './kit';
import { PIXEL } from './pixel';
import { sfx } from '../core/audio';
import { burst } from './fx';
import { makeSkillTextures } from './skillfx';

const DEPTH = 520; // above the question layer (500) and its answer box (501)
type Obj = Phaser.GameObjects.Container;

/** a soft round glow that grows and fades */
function glowAt(s: Phaser.Scene, x: number, y: number, color: number, scale: number, ms: number) {
  makeSkillTextures(s);
  // normal blending: additive light vanishes on the cream question panel
  const g = s.add.image(x, y, 'fx:glow').setTint(color).setScale(scale * 0.4).setDepth(DEPTH).setAlpha(0.95);
  s.tweens.add({ targets: g, scale, alpha: 0, duration: ms, ease: 'Quad.out', onComplete: () => g.destroy() });
}
/** a ring of light that spreads out */
function ringAt(s: Phaser.Scene, x: number, y: number, color: number, scale: number, ms: number) {
  makeSkillTextures(s);
  const r = s.add.image(x, y, 'fx:ring').setTint(color).setScale(0.3).setDepth(DEPTH);
  s.tweens.add({ targets: r, scale, alpha: 0, duration: ms, ease: 'Quad.out', onComplete: () => r.destroy() });
}
/** a few small sparks thrown up from a point */
function sparks(s: Phaser.Scene, x: number, y: number, color: number, n: number) {
  const p = s.add.particles(x, y, 'fx:star', {
    speed: { min: 80, max: 200 }, angle: { min: 200, max: 340 }, scale: { start: 0.45, end: 0 },
    lifespan: 420, tint: [color, 0xffffff, C.sun], gravityY: 260, emitting: false,
  }).setDepth(DEPTH);
  p.explode(n);
  s.time.delayedCall(600, () => p.destroy());
}

/** letter `k` (0-based) has just been sent to its slot at (x, y); `scale` = the size it settles at there */
export function letterLand(s: Phaser.Scene, card: Obj, k: number, x: number, y: number, scale: number) {
  sfx.letter(k);
  // after the slide (160 ms) the tile lands: a squash-and-pop and a flash of light under it
  s.time.delayedCall(170, () => {
    if (!card.active || Math.abs(card.y - y) > 2) return; // taken back already
    s.tweens.add({ targets: card, scaleX: scale * 1.22, scaleY: scale * 0.86, duration: 70, yoyo: true, ease: 'Quad.out',
      onComplete: () => { if (card.active && Math.abs(card.y - y) <= 2) card.setScale(scale); } });
    glowAt(s, x, y, C.sun, 1.6, 360);
    ringAt(s, x, y, 0xffffff, 1.4, 320);
    sparks(s, x, y - 20, C.sun, 6);
  });
}

/** a soft glow on the next empty slot, breathing until moved or cleared; returns move(x, y) / hide() */
export function slotPulse(s: Phaser.Scene, layer: Phaser.GameObjects.Container, w: number, h: number) {
  const g = s.add.graphics();
  if (PIXEL) { // a gold frame two art pixels thick with stepped corners (the "selected" edge of design/pixel-art-system.md 4.6)
    const x = -Math.round(w / 2 / PU) * PU, y = -Math.round(h / 2 / PU) * PU, ww = -x * 2, hh = -y * 2;
    g.fillStyle(UI.K, 1); stepBox(g, x - PU, y - PU, ww + PU * 2, hh + PU * 2, 2);
    g.fillStyle(UI.Y, 1); stepBox(g, x, y, ww, hh, 1);
    g.fillStyle(UI.M, 1).fillRect(x + PU * 2, y + PU * 2, ww - PU * 4, hh - PU * 4);
  } else g.fillStyle(C.sun, 0.22).fillRoundedRect(-w / 2, -h / 2, w, h, 14).lineStyle(4, C.sun, 0.9).strokeRoundedRect(-w / 2, -h / 2, w, h, 14);
  const box = s.add.container(0, 0, [g]).setVisible(false);
  layer.add(box);
  s.tweens.add({ targets: g, alpha: PIXEL ? 0.55 : 0.35, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  return {
    move(x: number, y: number) { box.setPosition(x, y).setVisible(true); },
    hide() { box.setVisible(false); },
  };
}

/** the word is right: letters hop in a wave with a climbing chime, a shine sweeps across, stars burst.
    Returns how long the show takes, so the question can wait for it before closing. */
export function spellWin(s: Phaser.Scene, cards: Obj[], at: { x: number; y: number }, wordW: number, h: number): number {
  const step = 75;
  cards.forEach((c, i) => s.time.delayedCall(i * step, () => {
    if (!c.active) return;
    const y0 = c.y;
    s.tweens.add({ targets: c, y: y0 - 26, angle: i % 2 ? 6 : -6, duration: 140, yoyo: true, ease: 'Quad.out', onComplete: () => { if (c.active) { c.y = y0; c.angle = 0; } } });
    glowAt(s, c.x, y0, C.sun, 2, 480);
    sparks(s, c.x, y0 - 30, C.sun, 5);
    sfx.letter(i + 2);
  }));
  const wave = cards.length * step;
  // the shine: a bright slanted bar sweeping left to right over the word
  s.time.delayedCall(wave, () => {
    const bar = s.add.rectangle(at.x - wordW / 2 - 40, at.y, 34, h + 30, 0xffffff, 0.75).setAngle(18).setDepth(DEPTH).setBlendMode(Phaser.BlendModes.ADD);
    s.tweens.add({ targets: bar, x: at.x + wordW / 2 + 40, duration: 380, ease: 'Sine.inOut', onComplete: () => bar.destroy() });
    ringAt(s, at.x, at.y, C.sun, Math.max(3, wordW / 50), 520);
    burst(s, at.x, at.y, 22, DEPTH);
    s.cameras.main.shake(120, 0.004);
    sfx.found();
  });
  return wave + 420;
}

/** the word is wrong: every placed letter shakes and flashes red, and the screen buzzes */
export function spellFail(s: Phaser.Scene, cards: Obj[], at: { x: number; y: number }, wordW: number) {
  s.cameras.main.shake(220, 0.008);
  cards.forEach((c, i) => {
    const x0 = c.x;
    s.tweens.add({ targets: c, x: x0 + (i % 2 ? -8 : 8), duration: 50, yoyo: true, repeat: 3, onComplete: () => { if (c.active) c.x = x0; } });
    glowAt(s, c.x, c.y, C.coral, 1.5, 420);
  });
  const flashBar = s.add.rectangle(at.x, at.y, wordW + 30, 90, C.coral, 0.25).setDepth(DEPTH);
  s.tweens.add({ targets: flashBar, alpha: 0, duration: 450, onComplete: () => flashBar.destroy() });
}

/* ---- choice cards (2026-11-24): every tap on an answer card gets its own feel ---- */

/** the press: the card squashes down and springs back with a white flash ring */
function press(s: Phaser.Scene, card: Obj) {
  const k = card.scaleX || 1;
  s.tweens.add({ targets: card, scaleX: k * 0.9, scaleY: k * 0.9, duration: 60, yoyo: true, ease: 'Quad.out',
    onComplete: () => { if (card.active) s.tweens.add({ targets: card, scaleX: k * 1.08, scaleY: k * 1.08, duration: 90, yoyo: true, ease: 'Back.out', onComplete: () => { if (card.active) card.setScale(k); } }); } });
  ringAt(s, card.x, card.y, 0xffffff, 2.2, 300);
}

/** a right answer: the card springs up in gold light with sparks all round and a happy bump */
export function choiceRight(s: Phaser.Scene, card: Obj) {
  press(s, card);
  glowAt(s, card.x, card.y, C.sun, 3.2, 600);
  glowAt(s, card.x, card.y, C.leaf, 2.2, 450);
  s.time.delayedCall(120, () => {
    if (!card.active) return;
    ringAt(s, card.x, card.y, C.sun, 3.4, 520);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; sparks(s, card.x + Math.cos(a) * 50, card.y + Math.sin(a) * 30, C.sun, 3); }
    const y0 = card.y;
    s.tweens.add({ targets: card, y: y0 - 16, duration: 130, yoyo: true, ease: 'Quad.out', onComplete: () => { if (card.active) card.y = y0; } });
    s.cameras.main.shake(100, 0.003);
  });
}

/** a wrong answer: the card flashes red and shakes, the screen gives a short buzz */
export function choiceWrong(s: Phaser.Scene, card: Obj) {
  press(s, card);
  glowAt(s, card.x, card.y, C.coral, 2.6, 480);
  s.cameras.main.shake(200, 0.007);
}

/** after a wrong pick (or 不认识): the right card breathes with a green glow so the eye finds it */
export function choiceReveal(s: Phaser.Scene, card: Obj) {
  const k = card.scaleX || 1;
  for (let i = 0; i < 3; i++) s.time.delayedCall(150 + i * 420, () => { if (card.active) { glowAt(s, card.x, card.y, C.leaf, 2.8, 520); ringAt(s, card.x, card.y, C.leaf, 2.4, 480); } });
  s.tweens.add({ targets: card, scaleX: k * 1.06, scaleY: k * 1.06, duration: 210, yoyo: true, repeat: 2, delay: 150, ease: 'Sine.inOut', onComplete: () => { if (card.active) card.setScale(k); } });
}

/** a word tile drops into the sentence box: a small pop and a puff of light (no note — words are not a tune) */
export function wordLand(s: Phaser.Scene, card: Obj, still: () => boolean) {
  s.time.delayedCall(170, () => {
    if (!card.active || !still()) return; // taken back already
    const k = card.scaleX || 1;
    s.tweens.add({ targets: card, scaleX: k * 1.12, scaleY: k * 0.9, duration: 70, yoyo: true, ease: 'Quad.out', onComplete: () => { if (card.active) card.setScale(k); } });
    glowAt(s, card.x, card.y, C.sun, 1.8, 340);
    sparks(s, card.x, card.y - 16, C.sun, 4);
  });
}

/** a letter tile is tapped: a white flash ring and sparks where the finger is, a quick wiggle, and a sparkle trail
    that follows the tile as it flies (to its slot, or back to the tray when `back`) */
export function letterTap(s: Phaser.Scene, card: Obj, back = false) {
  const x = card.x, y = card.y;
  ringAt(s, x, y, back ? C.blue : 0xffffff, 2, 260);
  glowAt(s, x, y, back ? C.blue : C.sun, 1.8, 300);
  if (!back) sparks(s, x, y - 10, C.sun, 5);
  // the wiggle uses the angle, so it never fights the slide (which tweens position and scale)
  s.tweens.add({ targets: card, angle: back ? -10 : 10, duration: 55, yoyo: true, repeat: 1, ease: 'Sine.inOut', onComplete: () => { if (card.active) card.angle = 0; } });
  const trail = s.add.particles(0, 0, 'fx:star', {
    follow: card, lifespan: 260, speed: { min: 10, max: 40 }, scale: { start: 0.35, end: 0 }, alpha: { start: 0.9, end: 0 },
    tint: back ? [C.blue, 0xffffff] : [C.sun, 0xffffff], frequency: 18, quantity: 1,
  }).setDepth(DEPTH - 1);
  s.time.delayedCall(170, () => trail.stop());
  s.time.delayedCall(500, () => trail.destroy());
}
