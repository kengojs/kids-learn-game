/* Skill effects for battle, all drawn in code (generated textures + graphics), coloured by element.
   playFx(scene, fx, from, targets, element) runs one effect and resolves at the moment of impact, so the
   damage numbers pop exactly when the spell lands; the tail of the effect keeps fading on its own.
   The skills table names each skill's effect in its `fx` column; enemies and plain attacks use
   claw / heavy / curse / pounce / slash / counter. Unknown names fall back to a coloured burst.
   Normal blending throughout: additive glow washes out to white on the light battle background. */
import Phaser from 'phaser';
import { PIXEL } from './pixel';
import { hasSheet } from './packart';
import { PIXELLAB_FX } from './fx-pixellab';
import { SKILL_FX, type Motif as MotifName, type Scene as SceneName } from './skillfx-spec';

export interface Pt { x: number; y: number }
/** opt.tier: the skill's level (1–4), 0 / absent for plain blows; the tiered effects (TFX) grow with it */
type Fx = (s: Phaser.Scene, from: Pt, to: Pt[], c: number, opt: { heavy?: boolean; dir: number; tier?: number }) => Promise<void>;

export const EL_COLOR: Record<string, number> = {
  fire: 0xff6a2b, water: 0x3aa7ff, thunder: 0xffd42e, wind: 0x5fe0a8, earth: 0xc08a45, light: 0xffc93a, dark: 0x9b6bff, none: 0xffffff,
};
const DEPTH = 950;
const wait = (s: Phaser.Scene, ms: number) => new Promise<void>(r => s.time.delayedCall(ms, () => r()));

/** extra textures for skills (fx:star / fx:dot / fx:drop come from makeFxTextures) */
export function makeSkillTextures(scene: Phaser.Scene) {
  if (scene.textures.exists('fx:glow')) return;
  const g = scene.add.graphics();
  g.clear(); for (let r = 32; r > 0; r -= 2) g.fillStyle(0xffffff, 0.06 + (1 - r / 32) * 0.12).fillCircle(32, 32, r); g.generateTexture('fx:glow', 64, 64);
  g.clear().lineStyle(5, 0xffffff, 1).strokeCircle(32, 32, 28); g.generateTexture('fx:ring', 64, 64);
  g.clear().fillStyle(0xffffff, 1).fillEllipse(10, 5, 20, 9); g.generateTexture('fx:leaf', 20, 10);
  g.clear().lineStyle(2, 0xffffff, 1).strokeCircle(12, 12, 10).fillStyle(0xffffff, 0.9).fillCircle(8, 8, 3); g.generateTexture('fx:bubble', 24, 24);
  g.clear().fillStyle(0xffffff, 1).fillTriangle(0, 14, 7, 0, 14, 14); g.generateTexture('fx:shard', 14, 14);
  g.clear(); for (let r = 40; r > 0; r -= 4) g.fillStyle(0xffffff, 0.08).fillCircle(40, 40, r); g.generateTexture('fx:puff', 80, 80);
  // hero skills: an arrow and a small sword (both pointing right), a rock
  g.clear().fillStyle(0xffffff, 1).fillRect(0, 4, 34, 3).fillTriangle(34, 0, 46, 5.5, 34, 11).fillStyle(0xdddddd, 1).fillTriangle(0, 0, 8, 4, 0, 4).fillTriangle(0, 11, 8, 7, 0, 7); g.generateTexture('fx:arrow', 46, 11);
  g.clear().fillStyle(0xffffff, 1).fillTriangle(12, 2, 46, 6, 12, 10).fillRect(9, 0, 4, 12).fillStyle(0xdddddd, 1).fillRect(0, 4, 10, 4); g.generateTexture('fx:blade', 46, 12);
  // a heart (血盾) and a feather (羽翼护盾)
  g.clear().fillStyle(0xffffff, 1).fillCircle(9, 9, 8).fillCircle(23, 9, 8).fillTriangle(1.5, 12, 30.5, 12, 16, 29); g.generateTexture('fx:heart', 32, 30);
  g.clear().fillStyle(0xffffff, 1).fillEllipse(16, 6, 30, 9).fillStyle(0xdddddd, 1).fillRect(0, 5, 30, 2); g.generateTexture('fx:feather', 32, 12);
  g.clear().fillStyle(0xffffff, 1).fillPoints([{ x: 4, y: 6 }, { x: 12, y: 1 }, { x: 22, y: 4 }, { x: 25, y: 14 }, { x: 17, y: 22 }, { x: 5, y: 19 }, { x: 0, y: 12 }].map(q => new Phaser.Math.Vector2(q.x, q.y)), true); g.generateTexture('fx:rock', 26, 23);
  g.destroy();
}

/* ---- building blocks ---- */
function glow(s: Phaser.Scene, p: Pt, color: number, scale = 1.5, dur = 400) {
  const i = s.add.image(p.x, p.y, 'fx:glow').setTint(color).setScale(scale * 0.4).setDepth(DEPTH);
  s.tweens.add({ targets: i, scale, alpha: 0, duration: dur, ease: 'Quad.out', onComplete: () => i.destroy() });
}
function ring(s: Phaser.Scene, p: Pt, color: number, scale = 2, dur = 450) {
  const i = s.add.image(p.x, p.y, 'fx:ring').setTint(color).setScale(0.3).setDepth(DEPTH);
  s.tweens.add({ targets: i, scale, alpha: 0, duration: dur, ease: 'Quad.out', onComplete: () => i.destroy() });
}
function burstAt(s: Phaser.Scene, p: Pt, tex: string, tint: number | number[], n: number, cfg: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig = {}) {
  const e = s.add.particles(p.x, p.y, tex, {
    speed: { min: 80, max: 260 }, angle: { min: 0, max: 360 }, scale: { start: 0.8, end: 0 }, lifespan: 550, tint, emitting: false, ...cfg,
  }).setDepth(DEPTH);
  e.explode(n);
  s.time.delayedCall(((cfg.lifespan as number) ?? 550) + 200, () => e.destroy());
}
/** an image flying from → to on an arc, with an optional particle trail; resolves on arrival */
function fly(s: Phaser.Scene, from: Pt, to: Pt, tex: string, tint: number, o: { scale?: number; dur?: number; arc?: number; trail?: number | number[]; spin?: boolean } = {}) {
  return new Promise<void>(res => {
    const img = s.add.image(from.x, from.y, tex).setTint(tint).setScale(o.scale ?? 1).setDepth(DEPTH + 1);
    const trail = o.trail !== undefined ? s.add.particles(0, 0, 'fx:dot', {
      follow: img, speed: { min: 5, max: 40 }, scale: { start: 0.7 * (o.scale ?? 1), end: 0 }, lifespan: 320, tint: o.trail, frequency: 16,
    }).setDepth(DEPTH) : null;
    const arc = o.arc ?? -60, mid = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) + arc };
    const curve = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(from.x, from.y), new Phaser.Math.Vector2(mid.x, mid.y), new Phaser.Math.Vector2(to.x, to.y));
    s.tweens.addCounter({
      from: 0, to: 1, duration: o.dur ?? 380, ease: 'Sine.in',
      onUpdate: t => { const v = curve.getPoint(t.getValue() ?? 0); img.setPosition(v.x, v.y); if (o.spin) img.angle += 18; },
      onComplete: () => { img.destroy(); trail?.stop(); s.time.delayedCall(400, () => trail?.destroy()); res(); },
    });
  });
}
/** a crescent swipe across p */
function swipe(s: Phaser.Scene, p: Pt, color: number, r: number, angle: number, width = 10) {
  const g = s.add.graphics({ x: p.x, y: p.y }).setDepth(DEPTH + 1).setAngle(angle);
  g.lineStyle(width, color, 1).beginPath().arc(0, 0, r, Phaser.Math.DegToRad(-70), Phaser.Math.DegToRad(70)).strokePath();
  g.lineStyle(width * 0.4, 0xffffff, 1).beginPath().arc(0, 0, r - 3, Phaser.Math.DegToRad(-55), Phaser.Math.DegToRad(55)).strokePath();
  g.setScale(0.5);
  s.tweens.add({ targets: g, scale: 1.15, alpha: 0, duration: 260, ease: 'Quad.out', onComplete: () => g.destroy() });
}
function claws(s: Phaser.Scene, p: Pt, color: number, big: boolean) {
  const g = s.add.graphics({ x: p.x, y: p.y }).setDepth(DEPTH + 1);
  const L = big ? 90 : 60;
  for (let i = -1; i <= 1; i++) {
    g.lineStyle(big ? 9 : 6, color, 1).lineBetween(-L / 2 + i * 18, -L / 2, L / 2 + i * 18, L / 2);
    g.lineStyle(big ? 3 : 2, 0xffffff, 1).lineBetween(-L / 2 + i * 18, -L / 2, L / 2 + i * 18, L / 2);
  }
  g.setScale(0.3);
  s.tweens.add({ targets: g, scale: 1, duration: 120, ease: 'Quad.out' });
  s.tweens.add({ targets: g, alpha: 0, delay: 200, duration: 250, onComplete: () => g.destroy() });
}
function bolt(s: Phaser.Scene, p: Pt, color: number) {
  const g = s.add.graphics().setDepth(DEPTH + 1);
  const draw = () => {
    g.clear();
    const pts: Pt[] = [{ x: p.x + Phaser.Math.Between(-60, 60), y: -10 }];
    for (let y = 60; y < p.y; y += 55) pts.push({ x: p.x + Phaser.Math.Between(-36, 36), y });
    pts.push(p);
    for (const [w, c] of [[14, color], [5, 0xffffff]] as [number, number][]) {
      g.lineStyle(w, c, 1).beginPath().moveTo(pts[0].x, pts[0].y);
      pts.slice(1).forEach(q => g.lineTo(q.x, q.y));
      g.strokePath();
    }
  };
  draw();
  s.time.delayedCall(70, () => { g.clear(); });
  s.time.delayedCall(120, draw);
  s.time.delayedCall(260, () => g.destroy());
}

/* ---- effects ---- */
const castGlow = (s: Phaser.Scene, from: Pt, c: number) => { glow(s, from, c, 1.6, 420); ring(s, from, c, 1.6, 380); };

const FX: Record<string, Fx> = {
  slash: async (s, _f, to, c) => { for (const p of to) { swipe(s, p, c === 0xffffff ? 0xffe08a : c, 52, -30, 10); burstAt(s, p, 'fx:star', [0xffffff, 0xffe08a], 6); } await wait(s, 120); },
  counter: async (s, _f, to, c) => { for (const p of to) swipe(s, p, c === 0xffffff ? 0xcfd8ff : c, 42, 150, 7); await wait(s, 100); },
  pounce: async (s, _f, to, c) => { for (const p of to) { glow(s, p, c, 1.2, 300); burstAt(s, p, 'fx:star', [c, 0xffffff], 8, { speed: { min: 60, max: 180 } }); } await wait(s, 80); },
  claw: async (s, _f, to, c, o) => { for (const p of to) { claws(s, p, c === 0xffffff ? 0xff8a7a : c, !!o.heavy); if (o.heavy) { glow(s, p, 0xff5a4a, 2.2, 450); s.cameras.main.shake(220, 0.012); } } await wait(s, 120); },
  heavy: async (s, f, to, c, o) => FX.claw(s, f, to, c, { ...o, heavy: true }),
  curse: async (s, _f, to) => {
    for (const p of to) for (let i = 0; i < 3; i++) s.time.delayedCall(i * 90, () => { const r = s.add.image(p.x, p.y, 'fx:ring').setTint(0x9b6bff).setScale(2.2).setDepth(DEPTH); s.tweens.add({ targets: r, scale: 0.2, angle: 180, alpha: 0.2, duration: 420, onComplete: () => r.destroy() }); });
    await wait(s, 380);
  },
  fireball: async (s, f, to, c) => {
    castGlow(s, f, c);
    await wait(s, 120);
    await Promise.all(to.map(p => fly(s, f, p, 'fx:glow', 0xffb02e, { scale: 0.9, dur: 380, arc: -70, trail: [0xffe08a, 0xff6a2b, 0xff3d2e] })));
    for (const p of to) { glow(s, p, 0xff6a2b, 2.6, 500); ring(s, p, 0xffb02e, 2.4); burstAt(s, p, 'fx:dot', [0xffe08a, 0xff6a2b, 0xff3d2e], 22, { speed: { min: 120, max: 340 } }); }
    s.cameras.main.shake(140, 0.006);
  },
  ember: async (s, f, to) => {
    await Promise.all(to.map(p => fly(s, f, p, 'fx:glow', 0xff8a3d, { scale: 0.5, dur: 300, arc: -40, trail: [0xffe08a, 0xff6a2b] })));
    for (const p of to) { glow(s, p, 0xff6a2b, 1.6, 350); burstAt(s, p, 'fx:dot', [0xffe08a, 0xff6a2b], 12); }
  },
  lightning: async (s, f, to, c) => {
    castGlow(s, f, c);
    await wait(s, 150);
    for (const p of to) { bolt(s, p, c); glow(s, p, c, 2.4, 380); burstAt(s, p, 'fx:star', [c, 0xffffff], 12, { speed: { min: 150, max: 380 } }); }
    s.cameras.main.flash(90, 255, 240, 160);
  },
  beam: async (s, f, to, c) => {
    castGlow(s, f, c);
    await wait(s, 140);
    for (const p of to) {
      const b = s.add.rectangle(p.x, p.y / 2, 16, p.y + 40, c, 0.9).setDepth(DEPTH);
      const core = s.add.rectangle(p.x, p.y / 2, 5, p.y + 40, 0xffffff, 1).setDepth(DEPTH + 1);
      s.tweens.add({ targets: b, width: 90, alpha: 0, duration: 520, ease: 'Quad.out', onComplete: () => b.destroy() });
      s.tweens.add({ targets: core, alpha: 0, duration: 420, onComplete: () => core.destroy() });
      glow(s, p, c, 2.8, 500);
      burstAt(s, p, 'fx:star', [c, 0xffffff], 16, { speedY: { min: -300, max: -80 }, gravityY: 200 });
    }
    await wait(s, 120);
  },
  crack: async (s, _f, to) => {
    for (const p of to) {
      const g = s.add.graphics({ x: p.x, y: p.y }).setDepth(DEPTH + 1);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + Math.random() * 0.4, r = 40 + Math.random() * 40;
        g.lineStyle(5, 0xffe08a, 1).lineBetween(0, 0, Math.cos(a) * r, Math.sin(a) * r);
        g.lineStyle(2, 0xffffff, 1).lineBetween(0, 0, Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8);
      }
      g.setScale(0.2);
      s.tweens.add({ targets: g, scale: 1, duration: 140, ease: 'Back.out' });
      s.tweens.add({ targets: g, alpha: 0, delay: 260, duration: 260, onComplete: () => g.destroy() });
      burstAt(s, p, 'fx:shard', [0xc9d2e0, 0xffffff, 0xffe08a], 14, { speed: { min: 150, max: 360 }, rotate: { min: 0, max: 360 }, gravityY: 500 });
    }
    s.cameras.main.shake(120, 0.008);
    await wait(s, 120);
  },
  wave: async (s, f, to, c) => {
    castGlow(s, f, c);
    await wait(s, 120);
    for (const p of to) {
      burstAt(s, { x: p.x, y: p.y + 40 }, 'fx:drop', [c, 0xbfe6ff, 0xffffff], 22, { angle: { min: 240, max: 300 }, speed: { min: 260, max: 480 }, gravityY: 900, lifespan: 700, scale: { start: 1, end: 0.4 } });
      ring(s, { x: p.x, y: p.y + 40 }, c, 2.6, 500);
    }
    await wait(s, 100);
  },
  gust: async (s, f, to, c) => {
    castGlow(s, f, c);
    for (const p of to) for (let i = 0; i < 3; i++) {
      const g = s.add.graphics({ x: p.x, y: p.y }).setDepth(DEPTH + 1);
      g.lineStyle(6 - i, i ? 0xffffff : c, 1).beginPath().arc(0, 0, 30 + i * 16, 0, Math.PI * 1.3).strokePath();
      g.setAlpha(0);
      s.tweens.add({ targets: g, alpha: 1, angle: 540, duration: 520, delay: i * 70, ease: 'Sine.inOut', onComplete: () => s.tweens.add({ targets: g, alpha: 0, duration: 180, onComplete: () => g.destroy() }) });
      burstAt(s, { x: p.x - 120, y: p.y }, 'fx:leaf', [c, 0xffffff], 6, { angle: { min: -15, max: 15 }, speed: { min: 300, max: 520 }, rotate: { min: 0, max: 360 }, lifespan: 500 });
    }
    await wait(s, 300);
  },
  leaf: async (s, f, to, c) => {
    await Promise.all(to.map(p => fly(s, f, p, 'fx:leaf', c, { scale: 2.4, dur: 320, arc: -30, spin: true, trail: [c, 0xffffff] })));
    for (const p of to) { swipe(s, p, c, 46, 20, 8); burstAt(s, p, 'fx:leaf', [c, 0x2fa35e], 10, { rotate: { min: 0, max: 360 } }); }
  },
  seeds: async (s, f, to) => {
    for (let i = 0; i < 3; i++) { void Promise.all(to.map(p => fly(s, f, { x: p.x + (i - 1) * 16, y: p.y + (i - 1) * 10 }, 'fx:dot', 0x8a5a2b, { scale: 0.9, dur: 260, arc: -50 }))); await wait(s, 80); }
    await wait(s, 200);
    for (const p of to) burstAt(s, p, 'fx:dot', [0xc08a45, 0x6b4421], 10, { speed: { min: 60, max: 200 } });
  },
  petals: async (s, f, to) => {
    castGlow(s, f, 0xff9cc8);
    await Promise.all(to.map(p => fly(s, f, p, 'fx:leaf', 0xff9cc8, { scale: 2, dur: 420, arc: -110, spin: true, trail: [0xffc4dd, 0xffffff] })));
    for (const p of to) { burstAt(s, p, 'fx:leaf', [0xff9cc8, 0xffc4dd, 0xffffff], 16, { rotate: { min: 0, max: 360 }, gravityY: 120, lifespan: 800 }); glow(s, p, 0xff9cc8, 1.8, 400); }
  },
  bubbles: async (s, f, to, c) => {
    for (let i = 0; i < 4; i++) { void Promise.all(to.map(p => fly(s, f, { x: p.x + Phaser.Math.Between(-30, 30), y: p.y + Phaser.Math.Between(-30, 20) }, 'fx:bubble', c, { scale: 1 + Math.random(), dur: 480, arc: -40 }))); await wait(s, 70); }
    await wait(s, 300);
    for (const p of to) { ring(s, p, c, 2, 380); burstAt(s, p, 'fx:bubble', [c, 0xffffff], 8, { speed: { min: 60, max: 160 }, scale: { start: 0.8, end: 0.2 } }); }
  },
  vines: async (s, _f, to) => {
    for (const p of to) {
      const g = s.add.graphics().setDepth(DEPTH + 1);
      s.tweens.addCounter({
        from: 0, to: 1, duration: 420, ease: 'Sine.out',
        onUpdate: t => {
          const k = t.getValue() ?? 0;
          g.clear().lineStyle(8, 0x2fa35e, 1).beginPath();
          for (let i = 0; i <= 60 * k; i++) { const a = i * 0.32, r = 62 - i * 0.35, x = p.x + Math.cos(a) * r, y = p.y + 50 - i * 1.8 + Math.sin(a) * r * 0.35; if (i === 0) g.moveTo(x, y); else g.lineTo(x, y); }
          g.strokePath();
        },
        onComplete: () => s.tweens.add({ targets: g, alpha: 0, delay: 350, duration: 300, onComplete: () => g.destroy() }),
      });
      burstAt(s, p, 'fx:leaf', [0x2fa35e, 0x7bd389], 10, { rotate: { min: 0, max: 360 }, delay: 300 });
    }
    await wait(s, 420);
  },
  heal: async (s, f, to) => {
    castGlow(s, f, 0x7bd389);
    for (const p of to) {
      glow(s, p, 0x7bd389, 2.4, 700);
      const e = s.add.particles(p.x, p.y + 40, 'fx:star', { x: { min: -50, max: 50 }, speedY: { min: -160, max: -80 }, scale: { start: 0.7, end: 0 }, lifespan: 800, tint: [0x7bd389, 0xffffff, 0xd6ffb0], frequency: 40 }).setDepth(DEPTH);
      s.time.delayedCall(500, () => e.stop()); s.time.delayedCall(1400, () => e.destroy());
    }
    await wait(s, 300);
  },
  shield: async (s, _f, to, c) => {
    for (const p of to) {
      const g = s.add.graphics({ x: p.x, y: p.y }).setDepth(DEPTH);
      const hex = (r: number) => { const pts = Array.from({ length: 6 }, (_, i) => new Phaser.Math.Vector2(Math.cos(Math.PI / 6 + (i * Math.PI) / 3) * r, Math.sin(Math.PI / 6 + (i * Math.PI) / 3) * r)); return pts; };
      g.fillStyle(c === 0xffffff ? 0x9fd0ff : c, 0.22).fillPoints(hex(95), true);
      g.lineStyle(6, c === 0xffffff ? 0x9fd0ff : c, 1).strokePoints(hex(95), true);
      g.lineStyle(2, 0xffffff, 0.9).strokePoints(hex(82), true);
      g.setScale(0.2);
      s.tweens.add({ targets: g, scale: 1, duration: 300, ease: 'Back.out' });
      s.tweens.add({ targets: g, alpha: 0, delay: 700, duration: 350, onComplete: () => g.destroy() });
      burstAt(s, p, 'fx:shard', [c, 0xffffff], 10, { speed: { min: 40, max: 120 }, gravityY: 300 });
    }
    await wait(s, 300);
  },
  mist: async (s, f, to) => {
    castGlow(s, f, 0xdde6f0);
    for (const p of to) {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2, puff = s.add.image(p.x + Math.cos(a) * 70, p.y + Math.sin(a) * 50, 'fx:puff').setTint(0xdde6f0).setAlpha(0).setScale(0.6).setDepth(DEPTH);
        s.tweens.add({ targets: puff, x: p.x + Math.cos(a) * 30, y: p.y + Math.sin(a) * 20, alpha: 0.85, scale: 1.4, duration: 380, delay: i * 40, ease: 'Sine.out',
          onComplete: () => s.tweens.add({ targets: puff, alpha: 0, duration: 500, delay: 300, onComplete: () => puff.destroy() }) });
      }
    }
    await wait(s, 450);
    await FX.shield(s, f, to, 0xb8c6d6, { dir: 1 });
  },
};

/* ---- hero skill effects (2026-12-04, GDD §5.5 技能特效): every warrior and mage class skill has its own effect.
   Blades are light: a crescent with a soft wide glow, its colour and a white core; the weapon gathers light before
   a big blow and light rays burst where it lands. Hammers shake the ground, bows fire real arrows, the top spells
   come out of the sky. Drawn in code like the effects above (no image files), coloured by the skill's element
   (a plain 'none' skill uses the weapon's own colour). ---- */
const WHITE = 0xffffff, GOLD = 0xffd75e, STEEL = 0x9fe3ff, SHADOW = 0xc9a0ff;
const tone = (c: number, d: number) => (c === WHITE ? d : c);
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** a crescent of light, like a blade's swing (angle 0 = bulging right), sweeping open and fading */
function lightArc(s: Phaser.Scene, p: Pt, color: number, r: number, angle: number, o: { w?: number; dur?: number; sweep?: number; delay?: number } = {}) {
  const w = o.w ?? 12, sw = Phaser.Math.DegToRad(o.sweep ?? 150), dur = o.dur ?? 320;
  const g = s.add.graphics({ x: p.x, y: p.y }).setDepth(DEPTH + 1).setAngle(angle).setAlpha(0).setScale(0.55);
  for (const [lw, c, a] of [[w * 2.6, color, 0.22], [w, color, 1], [w * 0.4, WHITE, 1]] as [number, number, number][]) g.lineStyle(lw, c, a).beginPath().arc(0, 0, r, -sw / 2, sw / 2).strokePath();
  s.tweens.add({ targets: g, alpha: 1, scale: 1.1, duration: dur * 0.4, delay: o.delay ?? 0, ease: 'Quad.out',
    onComplete: () => s.tweens.add({ targets: g, alpha: 0, scale: 1.25, duration: dur * 0.6, onComplete: () => g.destroy() }) });
}
/** a straight streak of light through p (a thrust or a cut), `len` long at `angle` degrees */
function lightSlash(s: Phaser.Scene, p: Pt, color: number, len: number, angle: number, o: { w?: number; delay?: number } = {}) {
  const w = o.w ?? 10, g = s.add.graphics({ x: p.x, y: p.y }).setDepth(DEPTH + 1).setAngle(angle).setAlpha(0);
  g.fillStyle(color, 0.25).fillEllipse(0, 0, len * 1.1, w * 2.8).fillStyle(color, 1).fillEllipse(0, 0, len, w).fillStyle(WHITE, 1).fillEllipse(0, 0, len * 0.8, w * 0.35);
  g.scaleX = 0.2;
  s.tweens.add({ targets: g, alpha: 1, scaleX: 1, duration: 90, delay: o.delay ?? 0, ease: 'Quad.out',
    onComplete: () => s.tweens.add({ targets: g, alpha: 0, scaleY: 0.2, duration: 220, onComplete: () => g.destroy() }) });
}
/** a crescent that keeps turning round p (a spinning blade) */
function spinArc(s: Phaser.Scene, p: Pt, color: number, r: number, o: { dur?: number; delay?: number; turns?: number; w?: number } = {}) {
  const w = o.w ?? 10, g = s.add.graphics({ x: p.x, y: p.y }).setDepth(DEPTH + 1).setAlpha(0);
  for (const [lw, c, a] of [[w * 2.6, color, 0.22], [w, color, 1], [w * 0.4, WHITE, 1]] as [number, number, number][]) g.lineStyle(lw, c, a).beginPath().arc(0, 0, r, 0, Math.PI * 1.1).strokePath();
  g.scaleY = 0.55; // a flat circle: the blade sweeps round the body
  s.tweens.add({ targets: g, alpha: 1, duration: 80, delay: o.delay ?? 0 });
  s.tweens.add({ targets: g, angle: 360 * (o.turns ?? 1.5), duration: o.dur ?? 520, delay: o.delay ?? 0, ease: 'Sine.inOut',
    onComplete: () => s.tweens.add({ targets: g, alpha: 0, duration: 160, onComplete: () => g.destroy() }) });
}
/** light rays bursting out of p */
function rays(s: Phaser.Scene, p: Pt, color: number, n = 8, len = 90, dur = 380) {
  const g = s.add.graphics({ x: p.x, y: p.y }).setDepth(DEPTH + 1).setScale(0.3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd(0, 0.3), x = Math.cos(a), y = Math.sin(a);
    g.lineStyle(6, color, 0.9).lineBetween(x * 18, y * 18, x * len, y * len);
    g.lineStyle(2, WHITE, 1).lineBetween(x * 18, y * 18, x * len * 0.8, y * len * 0.8);
  }
  s.tweens.add({ targets: g, scale: 1, alpha: 0, duration: dur, ease: 'Quad.out', onComplete: () => g.destroy() });
}
/** the weapon gathers light before a big blow: a ring closing in, motes rising, then a flare */
function chargeUp(s: Phaser.Scene, p: Pt, color: number, ms = 240) {
  const r = s.add.image(p.x, p.y, 'fx:ring').setTint(color).setScale(2.6).setAlpha(0.25).setDepth(DEPTH);
  s.tweens.add({ targets: r, scale: 0.5, alpha: 1, duration: ms, ease: 'Quad.in', onComplete: () => { r.destroy(); glow(s, p, color, 1.8, 320); } });
  const e = s.add.particles(p.x, p.y + 30, 'fx:star', { x: { min: -40, max: 40 }, speedY: { min: -180, max: -80 }, scale: { start: 0.5, end: 0 }, lifespan: 420, tint: [color, WHITE], frequency: 25 }).setDepth(DEPTH);
  s.time.delayedCall(ms, () => e.stop()); s.time.delayedCall(ms + 500, () => e.destroy());
}
/** a flat ring running out along the ground under p, kicking up dust */
function shockwave(s: Phaser.Scene, p: Pt, color: number, size = 1) {
  const y = p.y + 46;
  for (let i = 0; i < 2; i++) {
    const g = s.add.graphics({ x: p.x, y }).setDepth(DEPTH).setScale(0.3 * size);
    g.lineStyle(8 - i * 3, i ? WHITE : color, 1).strokeEllipse(0, 0, 120, 36);
    s.tweens.add({ targets: g, scale: 2.2 * size, alpha: 0, duration: 480, delay: i * 90, ease: 'Quad.out', onComplete: () => g.destroy() });
  }
  burstAt(s, { x: p.x, y }, 'fx:dot', [0xc9a26b, 0x9a7448, WHITE], 14, { angle: { min: 200, max: 340 }, speed: { min: 120, max: 300 }, gravityY: 700 });
}
/** cracks spreading out on the ground under p */
function groundCracks(s: Phaser.Scene, p: Pt, color: number) {
  const g = s.add.graphics({ x: p.x, y: p.y + 46 }).setDepth(DEPTH).setScale(0.2);
  for (let i = 0; i < 6; i++) {
    const a = Math.PI + (i / 5) * Math.PI + rnd(-0.2, 0.2), r = rnd(50, 95);
    const mx = Math.cos(a) * r * 0.5 + rnd(-8, 8), my = Math.sin(a) * r * 0.16;
    g.lineStyle(6, 0x3b2414, 1).beginPath().moveTo(0, 0).lineTo(mx, my).lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.32 + (i % 2 ? 6 : -4)).strokePath();
    g.lineStyle(2, color, 1).beginPath().moveTo(0, 0).lineTo(mx, my).strokePath();
  }
  s.tweens.add({ targets: g, scale: 1, duration: 160, ease: 'Back.out' });
  s.tweens.add({ targets: g, alpha: 0, delay: 520, duration: 320, onComplete: () => g.destroy() });
}
/** a column of light coming down on p */
function pillar(s: Phaser.Scene, p: Pt, color: number, w = 60) {
  const h = p.y + 60, b = s.add.rectangle(p.x, h / 2, w * 0.3, h, color, 0.85).setDepth(DEPTH);
  const core = s.add.rectangle(p.x, h / 2, w * 0.1, h, WHITE, 1).setDepth(DEPTH + 1);
  s.tweens.add({ targets: b, width: w * 1.6, alpha: 0, duration: 560, ease: 'Quad.out', onComplete: () => b.destroy() });
  s.tweens.add({ targets: core, alpha: 0, duration: 440, onComplete: () => core.destroy() });
  glow(s, p, color, 2.6, 520);
}
/** a texture flying from → to, pointing along its path, leaving a light trail; resolves on arrival */
function dart(s: Phaser.Scene, from: Pt, to: Pt, tex: string, tint: number, o: { scale?: number; dur?: number; arc?: number; trail?: number[]; delay?: number } = {}) {
  return new Promise<void>(res => s.time.delayedCall(o.delay ?? 0, () => {
    const im = s.add.image(from.x, from.y, tex).setTint(tint).setScale(o.scale ?? 1.4).setDepth(DEPTH + 1);
    const tr = o.trail ? s.add.particles(0, 0, 'fx:dot', { follow: im, lifespan: 260, scale: { start: 0.7, end: 0 }, alpha: { start: 0.9, end: 0 }, tint: o.trail, frequency: 16 }).setDepth(DEPTH) : null;
    const arc = o.arc ?? -30, mid = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) + arc };
    const curve = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(from.x, from.y), new Phaser.Math.Vector2(mid.x, mid.y), new Phaser.Math.Vector2(to.x, to.y));
    s.tweens.addCounter({
      from: 0, to: 1, duration: o.dur ?? 320, ease: 'Sine.in',
      onUpdate: t => { const k = t.getValue() ?? 0, v = curve.getPoint(k), d = curve.getTangent(k); im.setPosition(v.x, v.y).setRotation(Math.atan2(d.y, d.x)); },
      onComplete: () => { im.destroy(); tr?.stop(); s.time.delayedCall(300, () => tr?.destroy()); res(); },
    });
  }));
}
/** `n` things falling out of the sky onto p (blades, arrows, rocks, meteors); resolves when the last one lands */
function skyFall(s: Phaser.Scene, p: Pt, tex: string, tint: number, n: number, o: { spread?: number; gap?: number; dur?: number; scale?: number; trail?: number[]; slant?: number; land?: (q: Pt) => void } = {}) {
  const jobs: Promise<void>[] = [];
  for (let i = 0; i < n; i++) {
    const q = { x: p.x + rnd(-(o.spread ?? 50), o.spread ?? 50), y: p.y + rnd(-25, 25) }, slant = o.slant ?? 80;
    jobs.push(dart(s, { x: q.x - slant, y: -60 }, q, tex, tint, { scale: o.scale, dur: o.dur ?? 300, arc: 0, trail: o.trail, delay: i * (o.gap ?? 60) })
      .then(() => { if (o.land) o.land(q); else burstAt(s, q, 'fx:star', [tint, WHITE], 4, { speed: { min: 60, max: 160 } }); }));
  }
  return Promise.all(jobs).then(() => undefined);
}
/** a light crescent flying from → to (a sword wave), facing its way */
function crescent(s: Phaser.Scene, from: Pt, to: Pt, color: number, dir: number, dur = 300) {
  return new Promise<void>(res => {
    const g = s.add.graphics({ x: from.x, y: from.y }).setDepth(DEPTH + 1).setAngle(dir > 0 ? 0 : 180).setScale(0.6);
    for (const [lw, c, a] of [[26, color, 0.22], [10, color, 1], [4, WHITE, 1]] as [number, number, number][]) g.lineStyle(lw, c, a).beginPath().arc(0, 0, 40, -1.1, 1.1).strokePath();
    const tr = s.add.particles(0, 0, 'fx:star', { follow: g, lifespan: 240, scale: { start: 0.5, end: 0 }, tint: [color, WHITE], frequency: 20 }).setDepth(DEPTH);
    s.tweens.add({ targets: g, x: to.x, y: to.y, scale: 1.2, duration: dur, ease: 'Quad.in', onComplete: () => { g.destroy(); tr.stop(); s.time.delayedCall(300, () => tr.destroy()); res(); } });
  });
}
/** a jagged bolt between two points */
function arcBolt(s: Phaser.Scene, a: Pt, b: Pt, color: number) {
  const g = s.add.graphics().setDepth(DEPTH + 1), pts: Pt[] = [a];
  for (let k = 1; k < 6; k++) pts.push({ x: a.x + (b.x - a.x) * k / 6 + rnd(-18, 18), y: a.y + (b.y - a.y) * k / 6 + rnd(-18, 18) });
  pts.push(b);
  for (const [w, c] of [[12, color], [4, WHITE]] as [number, number][]) { g.lineStyle(w, c, 1).beginPath().moveTo(a.x, a.y); pts.slice(1).forEach(q => g.lineTo(q.x, q.y)); g.strokePath(); }
  s.tweens.add({ targets: g, alpha: 0, delay: 140, duration: 200, onComplete: () => g.destroy() });
}
/** an explosion of fire at p */
function blast(s: Phaser.Scene, p: Pt, big = 1) {
  glow(s, p, 0xff6a2b, 2.6 * big, 520); ring(s, p, 0xffb02e, 2.4 * big);
  burstAt(s, p, 'fx:dot', [0xffe08a, 0xff6a2b, 0xff3d2e], Math.round(20 * big), { speed: { min: 120, max: 340 * big } });
}

const HFX: Record<string, Fx> = {
  /* sword: crescents of light */
  sword_wave: async (s, f, to, c, o) => { // 剑气斩: the blade throws a crescent of light
    const k = tone(c, STEEL); chargeUp(s, f, k, 180); await wait(s, 150);
    await Promise.all(to.map(p => crescent(s, f, p, k, o.dir)));
    for (const p of to) { lightArc(s, p, k, 58, o.dir > 0 ? -25 : 205, { w: 13 }); spark(s, p); rays(s, p, k, 6, 70); }
    await wait(s, 60);
  },
  sword_spin: async (s, _f, to, c) => { // 回旋剑: the blade circles each enemy
    const k = tone(c, STEEL);
    for (const p of to) { spinArc(s, p, k, 62, { dur: 460 }); spinArc(s, p, WHITE, 46, { dur: 460, delay: 60, w: 6 }); }
    await wait(s, 300); for (const p of to) spark(s, p); await wait(s, 80);
  },
  sword_break: async (s, f, to, c) => { // 破甲重斩: gathers light, one huge downward cut, armour shards fly
    const k = tone(c, GOLD); chargeUp(s, f, k, 260); await wait(s, 240);
    for (const p of to) {
      lightArc(s, { x: p.x, y: p.y - 20 }, k, 90, 90, { w: 20, sweep: 120, dur: 420 }); glow(s, p, k, 2.8, 460); rays(s, p, k, 10, 120);
      burstAt(s, p, 'fx:shard', [0xc9d2e0, WHITE, k], 14, { speed: { min: 150, max: 360 }, rotate: { min: 0, max: 360 }, gravityY: 500 });
    }
    s.cameras.main.shake(200, 0.01); await wait(s, 100);
  },
  sword_rain: async (s, f, to, c) => { // 万剑归一: swords of light rain down on every enemy
    const k = tone(c, STEEL); chargeUp(s, f, k, 240); await wait(s, 200);
    await Promise.all(to.map(p => skyFall(s, p, 'fx:blade', k, 6, { spread: 55, gap: 45, scale: 1.5, slant: 0, trail: [k, WHITE] })));
    for (const p of to) { pillar(s, p, k, 56); rays(s, p, k, 8, 100); }
    s.cameras.main.shake(160, 0.008);
  },
  /* blade: fast streaks */
  blade_rush: async (s, _f, to, c, o) => { // 疾风连刺: four quick thrusts
    const k = tone(c, STEEL);
    for (let i = 0; i < 4; i++) for (const p of to) lightSlash(s, { x: p.x - o.dir * 10, y: p.y + rnd(-26, 26) }, k, 120, rnd(-8, 8), { delay: i * 70 });
    await wait(s, 240); for (const p of to) { spark(s, p); rays(s, p, k, 6, 70); } await wait(s, 60);
  },
  blade_dance: async (s, _f, to, c) => { // 影刃乱舞: shadowy cuts from every side
    const k = tone(c, SHADOW);
    for (const p of to) for (let i = 0; i < 6; i++) lightArc(s, { x: p.x + rnd(-14, 14), y: p.y + rnd(-14, 14) }, i % 2 ? WHITE : k, rnd(40, 60), rnd(0, 360), { w: 8, delay: i * 55, dur: 260 });
    await wait(s, 330); for (const p of to) spark(s, p); await wait(s, 60);
  },
  blade_storm: async (s, f, to, c) => { // 千刃突袭: a spray of blades, then a cross cut
    const k = tone(c, STEEL);
    await Promise.all(to.flatMap(p => [0, 1, 2, 3, 4].map(i => dart(s, f, { x: p.x + rnd(-24, 24), y: p.y + rnd(-30, 30) }, 'fx:blade', k, { scale: 1.3, dur: 260, arc: rnd(-60, 20), trail: [k, WHITE], delay: i * 45 }))));
    for (const p of to) { lightSlash(s, p, k, 150, 45, { w: 12 }); lightSlash(s, p, k, 150, -45, { w: 12, delay: 60 }); rays(s, p, k, 8, 100); }
    await wait(s, 120);
  },
  blade_cyclone: async (s, _f, to, c) => { // 刀光旋风: a whirl of blade light
    const k = tone(c, STEEL);
    for (const p of to) {
      [70, 54, 38].forEach((r, i) => spinArc(s, { x: p.x, y: p.y + 10 - i * 18 }, i === 1 ? WHITE : k, r, { dur: 560, delay: i * 50, turns: 2 }));
      burstAt(s, p, 'fx:star', [k, WHITE], 12, { speed: { min: 80, max: 220 }, rotate: { min: 0, max: 360 } });
    }
    await wait(s, 380); for (const p of to) spark(s, p); await wait(s, 60);
  },
  /* hammer: the ground shakes */
  hammer_smash: async (s, f, to, c) => { // 重锤击: a golden flash and a shockwave
    const k = tone(c, GOLD); chargeUp(s, f, k, 200); await wait(s, 180);
    for (const p of to) { glow(s, p, k, 2.4, 420); rays(s, p, k, 10, 110); shockwave(s, p, k); spark(s, p); }
    s.cameras.main.shake(200, 0.012); await wait(s, 100);
  },
  hammer_quake: async (s, _f, to, c) => { // 震地锤: the ground cracks under every enemy
    const k = tone(c, GOLD);
    for (const p of to) { shockwave(s, p, k, 1.3); groundCracks(s, p, k); glow(s, p, k, 1.8, 360); }
    s.cameras.main.shake(260, 0.012); await wait(s, 160);
  },
  hammer_rocks: async (s, f, to, c) => { // 山崩锤: rocks crash down after the blow
    const k = tone(c, GOLD); chargeUp(s, f, k, 220); await wait(s, 200);
    for (const p of to) { glow(s, p, k, 2.2, 400); shockwave(s, p, k); }
    await Promise.all(to.map(p => skyFall(s, p, 'fx:rock', 0xb08a5a, 4, { spread: 45, gap: 70, scale: 1.6, slant: 30, land: q => burstAt(s, q, 'fx:shard', [0xc9a26b, 0x9a7448], 6, { speed: { min: 80, max: 220 }, gravityY: 500 }) })));
    s.cameras.main.shake(220, 0.012);
  },
  hammer_cataclysm: async (s, f, to, c) => { // 地裂天崩: a pillar of light, the earth splits, rocks fall
    const k = tone(c, GOLD); chargeUp(s, f, k, 280); await wait(s, 240);
    for (const p of to) { pillar(s, p, k, 70); groundCracks(s, p, k); shockwave(s, p, k, 1.6); }
    void Promise.all(to.map(p => skyFall(s, p, 'fx:rock', 0xb08a5a, 3, { spread: 50, gap: 60, scale: 1.4, slant: 20 })));
    s.cameras.main.shake(320, 0.016); await wait(s, 200);
  },
  /* bow: arrows */
  arrow_shot: async (s, f, to, c) => { // 连珠箭: three arrows one after another
    const k = tone(c, GOLD);
    await Promise.all(to.flatMap(p => [0, 1, 2].map(i => dart(s, f, { x: p.x, y: p.y + (i - 1) * 14 }, 'fx:arrow', WHITE, { dur: 240, arc: -20, trail: [k, WHITE], delay: i * 90 }).then(() => spark(s, p)))));
  },
  arrow_rain: async (s, f, to, c) => { // 箭雨: arrows fall on every enemy
    const k = tone(c, GOLD); glow(s, f, k, 1.4, 300);
    await Promise.all(to.map(p => skyFall(s, p, 'fx:arrow', WHITE, 7, { spread: 60, gap: 40, dur: 260, slant: 60, trail: [k] })));
  },
  arrow_pierce: async (s, f, to, c, o) => { // 穿云箭: one huge glowing arrow straight through
    const k = tone(c, GOLD); chargeUp(s, f, k, 260); await wait(s, 230);
    await Promise.all(to.map(p => dart(s, f, p, 'fx:arrow', k, { scale: 2.4, dur: 220, arc: 0, trail: [k, WHITE, WHITE] })));
    for (const p of to) { lightSlash(s, { x: p.x + o.dir * 60, y: p.y }, k, 220, 0, { w: 14 }); rays(s, p, k, 10, 120); glow(s, p, k, 2.4, 420); }
    s.cameras.main.shake(140, 0.008);
  },
  arrow_meteor: async (s, f, to, c) => { // 流星箭雨: burning arrows streak down like meteors
    const k = tone(c, 0xffb02e); chargeUp(s, f, k, 240); await wait(s, 200);
    await Promise.all(to.map(p => skyFall(s, p, 'fx:arrow', 0xffe08a, 6, { spread: 60, gap: 55, dur: 300, scale: 1.7, slant: 120, trail: [0xffe08a, 0xff8a3d, 0xff3d2e], land: q => { glow(s, q, k, 1.4, 300); burstAt(s, q, 'fx:dot', [0xffe08a, 0xff6a2b], 6); } })));
    s.cameras.main.shake(160, 0.008);
  },
  /* mage tiers 2–4 */
  fire_ring: async (s, f, to) => { // 火圈术: a ring of fire closes on each enemy
    castGlow(s, f, 0xff6a2b);
    for (const p of to) for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, im = s.add.image(p.x + Math.cos(a) * 90, p.y + Math.sin(a) * 40, 'fx:glow').setTint(i % 2 ? 0xffb02e : 0xff5a2b).setScale(0.9).setDepth(DEPTH);
      s.tweens.add({ targets: im, x: p.x + Math.cos(a) * 20, y: p.y + Math.sin(a) * 10, scale: 0.5, duration: 380, ease: 'Quad.in', onComplete: () => im.destroy() });
    }
    await wait(s, 380); for (const p of to) blast(s, p, 0.8);
  },
  fire_dragon: async (s, f, to) => { // 炎龙破: a dragon of flame winds its way in
    castGlow(s, f, 0xff6a2b); await wait(s, 120);
    await Promise.all(to.map(p => Promise.all(Array.from({ length: 9 }, (_, i) => {
      const mid = { x: (f.x + p.x) / 2, y: (f.y + p.y) / 2 + (i % 2 ? -60 : 60) };
      return dart(s, f, p, 'fx:glow', i ? 0xff8a3d : 0xffe08a, { scale: 1.3 - i * 0.08, dur: 460, arc: mid.y - Math.min(f.y, p.y), trail: [0xffe08a, 0xff6a2b, 0xff3d2e], delay: i * 28 });
    }))));
    for (const p of to) blast(s, p, 1.4);
    s.cameras.main.shake(200, 0.01);
  },
  fire_meteor: async (s, f, to) => { // 天火陨落: meteors fall from the sky
    castGlow(s, f, 0xff6a2b); await wait(s, 120);
    await Promise.all(to.map(p => skyFall(s, p, 'fx:glow', 0xff8a3d, 3, { spread: 40, gap: 110, dur: 380, scale: 1.4, slant: 140, trail: [0xffe08a, 0xff6a2b, 0xff3d2e], land: q => blast(s, q, 0.8) })));
    for (const p of to) shockwave(s, p, 0xff6a2b);
    s.cameras.main.shake(220, 0.012);
  },
  torrent: async (s, f, to, c) => { // 激流冲: a jet of water
    castGlow(s, f, c); await wait(s, 100);
    await Promise.all(to.flatMap(p => Array.from({ length: 12 }, (_, i) => dart(s, f, { x: p.x + rnd(-12, 12), y: p.y + rnd(-12, 12) }, 'fx:drop', i % 3 ? c : WHITE, { scale: 1.6, dur: 240, arc: -10, delay: i * 22 }))));
    for (const p of to) { ring(s, p, c, 2.4, 420); burstAt(s, p, 'fx:drop', [c, 0xbfe6ff, WHITE], 16, { speed: { min: 140, max: 320 }, gravityY: 700 }); }
  },
  tsunami: async (s, f, to, c) => { // 怒海狂涛: a great wave rises under everyone
    castGlow(s, f, c); await wait(s, 120);
    for (const p of to) for (let i = 0; i < 5; i++) s.time.delayedCall(i * 50, () => {
      burstAt(s, { x: p.x - 80 + i * 40, y: p.y + 50 }, 'fx:drop', [c, 0xbfe6ff, WHITE], 10, { angle: { min: 250, max: 290 }, speed: { min: 320, max: 560 }, gravityY: 900, lifespan: 700, scale: { start: 1.2, end: 0.4 } });
    });
    for (const p of to) { shockwave(s, p, c, 1.4); ring(s, p, c, 2.8, 520); }
    s.cameras.main.shake(200, 0.01); await wait(s, 220);
  },
  vacuum: async (s, f, to, c, o) => { // 真空斩: a wind crescent, then a cross cut
    await Promise.all(to.map(p => crescent(s, f, p, c, o.dir, 260)));
    for (const p of to) { lightSlash(s, p, c, 150, 40, { w: 12 }); lightSlash(s, p, c, 150, -40, { w: 12, delay: 70 }); burstAt(s, p, 'fx:leaf', [c, WHITE], 10, { rotate: { min: 0, max: 360 } }); }
    await wait(s, 120);
  },
  tornado: async (s, f, to, c) => { // 龙卷风暴: a tornado over every enemy
    castGlow(s, f, c);
    for (const p of to) {
      const g = s.add.graphics().setDepth(DEPTH + 1);
      s.tweens.addCounter({ from: 0, to: 1, duration: 700, onUpdate: t => {
        const k = t.getValue() ?? 0; g.clear();
        for (let i = 0; i < 7; i++) { const w = 30 + i * 16, y = p.y + 50 - i * 22, x = p.x + Math.sin(k * 14 + i) * 10; g.lineStyle(5, i % 2 ? WHITE : c, 0.9).strokeEllipse(x, y, w, w * 0.3); }
      }, onComplete: () => s.tweens.add({ targets: g, alpha: 0, duration: 200, onComplete: () => g.destroy() }) });
      burstAt(s, { x: p.x, y: p.y + 40 }, 'fx:leaf', [c, WHITE], 14, { angle: { min: 240, max: 300 }, speed: { min: 150, max: 320 }, rotate: { min: 0, max: 360 }, lifespan: 700 });
    }
    await wait(s, 420);
  },
  spikes: async (s, f, to, c) => { // 地刺阵: stone spikes burst up from the ground
    castGlow(s, f, c);
    for (const p of to) for (let i = 0; i < 5; i++) {
      const x = p.x + (i - 2) * 26, g = s.add.graphics({ x, y: p.y + 56 }).setDepth(DEPTH + 1);
      g.fillStyle(0x3b2414, 1).fillTriangle(-13, 0, 0, -62, 13, 0).fillStyle(c, 1).fillTriangle(-9, -2, 0, -54, 9, -2).fillStyle(WHITE, 0.8).fillTriangle(-2, -6, 0, -48, 3, -6);
      g.scaleY = 0;
      s.tweens.add({ targets: g, scaleY: i % 2 ? 0.8 : 1.1, duration: 140, delay: i * 40, ease: 'Back.out' });
      s.tweens.add({ targets: g, alpha: 0, delay: 520 + i * 40, duration: 260, onComplete: () => g.destroy() });
    }
    await wait(s, 260); for (const p of to) burstAt(s, p, 'fx:shard', [c, 0x9a7448], 8, { speed: { min: 80, max: 220 }, gravityY: 500 });
  },
  boulder: async (s, f, to, c) => { // 巨岩崩: a huge rock drops
    castGlow(s, f, c); await wait(s, 100);
    await Promise.all(to.map(p => skyFall(s, p, 'fx:rock', 0xb08a5a, 1, { spread: 0, dur: 360, scale: 4, slant: 40 })));
    for (const p of to) { groundCracks(s, p, c); shockwave(s, p, c, 1.3); burstAt(s, p, 'fx:shard', [0xc9a26b, 0x9a7448, WHITE], 16, { speed: { min: 150, max: 360 }, rotate: { min: 0, max: 360 }, gravityY: 600 }); }
    s.cameras.main.shake(240, 0.014);
  },
  quake: async (s, f, to, c) => { // 大地震怒: the whole ground heaves
    castGlow(s, f, c); await wait(s, 120);
    for (const p of to) { shockwave(s, p, c, 1.6); groundCracks(s, p, c); }
    await HFX.spikes(s, f, to, c, { dir: 1 });
    s.cameras.main.shake(320, 0.016);
  },
  chain: async (s, f, to, c) => { // 连锁闪电: a bolt jumps from enemy to enemy
    castGlow(s, f, c); await wait(s, 120);
    let at = f;
    for (const p of to) { arcBolt(s, at, p, c); glow(s, p, c, 2, 320); burstAt(s, p, 'fx:star', [c, WHITE], 8, { speed: { min: 120, max: 300 } }); at = p; await wait(s, 90); }
  },
  thunder_big: async (s, f, to, c) => { // 雷霆一击: one great thunderbolt
    castGlow(s, f, c); await wait(s, 160);
    for (const p of to) { bolt(s, p, c); pillar(s, p, c, 70); rays(s, p, c, 10, 120); shockwave(s, p, c); }
    s.cameras.main.shake(200, 0.012); await wait(s, 80);
  },
  thunder_storm: async (s, f, to, c) => { // 天雷万钧: bolt after bolt rains down
    castGlow(s, f, c);
    for (let i = 0; i < 3; i++) { for (const p of to) { bolt(s, { x: p.x + rnd(-30, 30), y: p.y + rnd(-20, 20) }, c); glow(s, p, c, 2, 300); } await wait(s, 140); }
    for (const p of to) burstAt(s, p, 'fx:star', [c, WHITE], 12, { speed: { min: 150, max: 380 } });
    s.cameras.main.shake(220, 0.012);
  },
};
/* ---- tiered skill effects (2026-12-12): every pet style and support school has its own look, and the skill's level
   (opt.tier 1–4) decides how much of it there is: more hits, more glyphs, more particles, bigger rings ---- */
const RED = 0xff3d5a, LEAF = 0x6fcf5a, AQUA = 0x5fd4ff, STONE = 0xc08a45, MOON = 0x9fa8ff;
const RAINBOW = [0xff6a2b, 0xffd42e, 0x5fe0a8, 0x3aa7ff, 0x9b6bff];
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
/** a big letter or sign (Z, ?, !, ♪, +) floating up from p and fading */
function glyph(s: Phaser.Scene, p: Pt, str: string, color: number, o: { size?: number; dx?: number; dy?: number; delay?: number; dur?: number } = {}) {
  const t = s.add.text(p.x + (o.dx ?? 0), p.y, str, { fontFamily: 'sans-serif', fontSize: `${o.size ?? 30}px`, fontStyle: 'bold', color: hex(color), stroke: '#ffffff', strokeThickness: 5 })
    .setOrigin(0.5).setDepth(DEPTH + 2).setAlpha(0).setScale(0.6);
  s.tweens.add({ targets: t, alpha: 1, scale: 1, y: p.y + (o.dy ?? -70), duration: o.dur ?? 650, delay: o.delay ?? 0, ease: 'Sine.out',
    onComplete: () => s.tweens.add({ targets: t, alpha: 0, duration: 220, onComplete: () => t.destroy() }) });
}
/** things rising from under p (flames, leaves, drops, notes): `n` of them over `ms` */
function rise(s: Phaser.Scene, p: Pt, tex: string, tint: number | number[], n: number, o: { spread?: number; ms?: number; scale?: number; speed?: number } = {}) {
  const e = s.add.particles(p.x, p.y + 40, tex, {
    x: { min: -(o.spread ?? 40), max: o.spread ?? 40 }, speedY: { min: -(o.speed ?? 220), max: -(o.speed ?? 220) * 0.45 }, speedX: { min: -30, max: 30 },
    scale: { start: o.scale ?? 0.7, end: 0 }, rotate: { min: 0, max: 360 }, lifespan: 620, tint, quantity: 1, frequency: Math.max(12, (o.ms ?? 320) / n),
  }).setDepth(DEPTH);
  s.time.delayedCall(o.ms ?? 320, () => e.stop()); s.time.delayedCall((o.ms ?? 320) + 700, () => e.destroy());
}
/** things gathering into p from a circle round it (armour, rocks) */
function gather(s: Phaser.Scene, p: Pt, tex: string, tint: number, n: number, r = 90, scale = 1) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, im = s.add.image(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.6, tex).setTint(tint).setScale(scale).setDepth(DEPTH + 1).setAlpha(0);
    s.tweens.add({ targets: im, alpha: 1, x: p.x + Math.cos(a) * 16, y: p.y + Math.sin(a) * 10, angle: 180, duration: 280, delay: i * 25, ease: 'Quad.in',
      onComplete: () => s.tweens.add({ targets: im, alpha: 0, scale: scale * 0.4, duration: 160, onComplete: () => im.destroy() }) });
  }
}
/** a dome of light standing over p for a moment (shields, walls) */
function dome(s: Phaser.Scene, p: Pt, color: number, size = 1) {
  const g = s.add.graphics({ x: p.x, y: p.y + 10 }).setDepth(DEPTH + 1).setScale(0.4).setAlpha(0);
  g.fillStyle(color, 0.18).fillEllipse(0, 0, 150, 160).lineStyle(6, color, 0.9).strokeEllipse(0, 0, 150, 160).lineStyle(2, WHITE, 1).strokeEllipse(0, 0, 138, 148);
  s.tweens.add({ targets: g, alpha: 1, scale: size, duration: 200, ease: 'Back.out',
    onComplete: () => s.tweens.add({ targets: g, alpha: 0, scale: size * 1.12, delay: 260, duration: 260, onComplete: () => g.destroy() }) });
}
/** stars circling over p's head (迷惑) */
function orbit(s: Phaser.Scene, p: Pt, n: number, ms = 700) {
  const head = { x: p.x, y: p.y - 58 };
  for (let i = 0; i < n; i++) {
    const st = s.add.image(head.x, head.y, 'fx:star').setTint(RAINBOW[i % RAINBOW.length]).setScale(0.7).setDepth(DEPTH + 2);
    s.tweens.addCounter({ from: 0, to: 1, duration: ms, onUpdate: t => { const a = (t.getValue() ?? 0) * Math.PI * 4 + (i / n) * Math.PI * 2; st.setPosition(head.x + Math.cos(a) * 40, head.y + Math.sin(a) * 13); },
      onComplete: () => s.tweens.add({ targets: st, alpha: 0, duration: 160, onComplete: () => st.destroy() }) });
  }
}

/** the layer every leveled skill gets around its own effect: a charge on the caster before (level 2+), rings, stars and
    a screen shake on the targets after (level 2–4, more each level; shaking only for blows at the other side) */
async function tierLayer(s: Phaser.Scene, from: Pt, to: Pt[], c: number, tier: number, hostile: boolean, run: () => Promise<void>, own?: number) {
  const k = own ?? tone(c, GOLD);
  if (tier >= 2) { glow(s, from, k, 1.2 + 0.4 * tier, 360); ring(s, from, k, 1.2 + 0.35 * tier, 360); }
  if (tier >= 3) rays(s, from, k, 6 + 2 * tier, 60 + 15 * tier, 360);
  if (tier >= 4) burstAt(s, from, 'fx:star', [k, WHITE], 16, { speed: { min: 120, max: 320 } });
  await run();
  for (const p of to) {
    if (tier >= 2) ring(s, p, k, 1.4 + 0.45 * tier, 420 + 40 * tier);
    if (tier >= 3) { glow(s, p, k, 1.6 + 0.4 * tier, 460); burstAt(s, p, 'fx:star', [k, WHITE], 6 * tier, { speed: { min: 100, max: 220 + 40 * tier } }); }
    if (tier >= 4) { rays(s, p, k, 12, 130, 460); if (hostile) shockwave(s, p, k, 1.2); }
  }
  if (hostile && tier >= 3) s.cameras.main.shake(100 + 50 * tier, 0.0025 * tier);
  if (tier >= 4) s.cameras.main.flash(110, 255, 244, 200);
}

/** the colour of each tiered effect's extra layer (else the element's colour, or gold) */
const TCOLOR: Record<string, number> = {
  pet_combo: 0xff8a7a, pet_crit: GOLD, pet_pierce: STEEL, pet_chase: SHADOW, pet_blood: RED, pet_tank: STONE, pet_thorns: LEAF, pet_guard: GOLD,
  pet_bulwark: RED, pet_heal: LEAF, pet_regen: AQUA, pet_shield: 0x7cc4ff, buff_atk: 0xff5a3a, buff_spd: 0x5fe0a8, buff_def: STEEL, buff_res: 0xc9a0ff,
  sk_sleep: MOON, sk_confuse: 0xc06bff,
};
const lv = (o: { tier?: number }) => Math.max(1, Math.min(4, o.tier ?? 1));
const TFX: Record<string, Fx> = {
  /* 物理攻击：单体重击，阶越高下数越多、光越大 */
  pet_combo: async (s, _f, to, c, o) => { // 连击: one claw swipe more each level
    const k = tone(c, 0xff8a7a), n = lv(o) + 1;
    for (let i = 0; i < n; i++) for (const p of to) lightArc(s, { x: p.x + rnd(-10, 10), y: p.y + rnd(-14, 14) }, k, 44 + 6 * lv(o), i % 2 ? 210 : -30 + rnd(-15, 15), { w: 8 + 2 * lv(o), delay: i * 85, dur: 260 });
    await wait(s, 85 * n);
    for (const p of to) { spark(s, p); burstAt(s, p, 'fx:star', [k, WHITE], 4 + 3 * n); }
  },
  pet_crit: async (s, f, to, c, o) => { // 暴击: gathers gold, an X of light, a burst of stars and a "!"
    const t = lv(o); chargeUp(s, f, GOLD, 140 + 60 * t); await wait(s, 120 + 50 * t);
    for (const p of to) {
      lightSlash(s, p, GOLD, 110 + 30 * t, 45, { w: 12 + 3 * t }); lightSlash(s, p, GOLD, 110 + 30 * t, -45, { w: 12 + 3 * t, delay: 60 });
      glow(s, p, GOLD, 1.8 + 0.5 * t, 420); burstAt(s, p, 'fx:star', [GOLD, WHITE, 0xff8a3d], 8 + 6 * t, { speed: { min: 140, max: 300 + 40 * t } });
      if (t >= 2) glyph(s, p, '!'.repeat(t - 1), 0xff8a3d, { size: 30 + 6 * t, dy: -90 });
    }
    if (t >= 2) s.cameras.main.shake(120 + 40 * t, 0.004 + 0.002 * t);
    await wait(s, 90);
  },
  pet_pierce: async (s, _f, to, c, o) => { // 破防: thrusts straight through, armour shards fly out the back
    const t = lv(o), k = tone(c, STEEL);
    for (let i = 0; i < t; i++) for (const p of to) lightSlash(s, { x: p.x, y: p.y + (i - (t - 1) / 2) * 16 }, k, 150 + 30 * t, o.dir > 0 ? 0 : 180, { w: 10 + 2 * t, delay: i * 70 });
    await wait(s, 70 * t + 40);
    for (const p of to) {
      burstAt(s, { x: p.x + o.dir * 30, y: p.y }, 'fx:shard', [0xc9d2e0, WHITE, k], 8 + 5 * t, { angle: o.dir > 0 ? { min: -35, max: 35 } : { min: 145, max: 215 }, speed: { min: 200, max: 420 }, rotate: { min: 0, max: 360 }, gravityY: 400 });
      spark(s, p); if (t >= 2) ring(s, p, k, 1.6 + 0.3 * t, 320);
    }
  },
  pet_chase: async (s, _f, to, c, o) => { // 击杀追击: shadow afterimages rush in one after another
    const t = lv(o), k = tone(c, SHADOW);
    for (let i = 0; i <= t; i++) for (const p of to) lightArc(s, { x: p.x - o.dir * (36 - i * 14), y: p.y + rnd(-10, 10) }, k, 50, o.dir > 0 ? -20 : 200, { w: 9, delay: i * 70, dur: 240 });
    await wait(s, 70 * (t + 1));
    for (const p of to) { glow(s, p, 0x6a4bd6, 1.4 + 0.4 * t, 360); spark(s, p); if (t >= 2) burstAt(s, p, 'fx:dot', [k, 0x6a4bd6], 6 * t, { speed: { min: 80, max: 240 } }); }
  },
  pet_blood: async (s, f, to, _c, o) => { // 吸血: a red bite, then drops of blood fly back to the pet
    const t = lv(o);
    for (const p of to) { lightArc(s, { x: p.x, y: p.y - 18 }, RED, 46 + 6 * t, 90, { w: 10 + 2 * t, sweep: 120 }); lightArc(s, { x: p.x, y: p.y + 18 }, RED, 46 + 6 * t, 270, { w: 10 + 2 * t, sweep: 120 }); }
    await wait(s, 140);
    for (const p of to) {
      spark(s, p); burstAt(s, p, 'fx:drop', [RED, 0xb0123a], 6 + 4 * t, { speed: { min: 80, max: 220 }, gravityY: 500 });
      for (let i = 0; i < t + 1; i++) void dart(s, p, f, 'fx:drop', RED, { scale: 1.2, dur: 380, arc: -50 - i * 20, delay: 120 + i * 70, trail: [RED, 0xff8a9a] });
    }
    s.time.delayedCall(520, () => glow(s, f, RED, 1.2 + 0.3 * t, 360));
  },
  /* 防御 / 血量：护盾与回复，阶越高越厚 */
  pet_tank: async (s, _f, to, c, o) => { // 减伤: stones gather into a shell
    const t = lv(o);
    for (const p of to) gather(s, p, 'fx:rock', STONE, 4 + 2 * t, 80 + 10 * t, 0.9 + 0.1 * t);
    await wait(s, 320);
    for (const p of to) { dome(s, p, STONE, 0.9 + 0.12 * t); ring(s, p, STONE, 1.6 + 0.3 * t); }
    await wait(s, 120);
  },
  pet_thorns: async (s, _f, to, c, o) => { // 反震: thorns burst out all round
    const t = lv(o);
    for (let w = 0; w < Math.min(t, 3); w++) s.time.delayedCall(w * 120, () => { for (const p of to) burstAt(s, p, 'fx:shard', [LEAF, 0x3f8f3a, WHITE], 10 + 4 * t, { speed: { min: 120, max: 260 + 30 * t }, rotate: { min: 0, max: 360 }, lifespan: 420 }); });
    for (const p of to) { dome(s, p, LEAF, 0.9 + 0.12 * t); ring(s, p, LEAF, 1.6 + 0.3 * t); }
    await wait(s, 260);
  },
  pet_guard: async (s, _f, to, c, o) => { // 每回合护盾: a golden dome, rays at higher levels
    const t = lv(o);
    for (const p of to) { dome(s, p, GOLD, 1 + 0.15 * t); if (t >= 2) rays(s, p, GOLD, 6 + 2 * t, 80 + 10 * t); if (t >= 3) pillar(s, p, GOLD, 50); }
    await wait(s, 300);
  },
  pet_bulwark: async (s, _f, to, c, o) => { // 血盾: hearts of blood rise and close round the teammate
    const t = lv(o);
    for (const p of to) { rise(s, p, 'fx:heart', [RED, 0xff8a9a], 3 + 3 * t, { scale: 0.6 + 0.1 * t }); dome(s, p, RED, 0.9 + 0.12 * t); }
    await wait(s, 320);
  },
  pet_heal: async (s, _f, to, c, o) => { // 治疗: a spring breeze, leaves spiralling up, green crosses
    const t = lv(o);
    for (const p of to) { rise(s, p, 'fx:leaf', [LEAF, 0xb7f0a0, WHITE], 6 + 5 * t, { spread: 50 }); glow(s, p, LEAF, 1.6 + 0.3 * t, 420); for (let i = 0; i < t; i++) glyph(s, p, '+', LEAF, { size: 34, dx: (i - (t - 1) / 2) * 30, delay: i * 90 }); }
    await wait(s, 300);
  },
  pet_regen: async (s, _f, to, c, o) => { // 再生: a spring of water drops rising
    const t = lv(o);
    for (const p of to) { rise(s, p, 'fx:drop', [AQUA, 0x9fe9ff, WHITE], 8 + 5 * t, { spread: 36, speed: 280 }); ring(s, p, AQUA, 1.4 + 0.3 * t); if (t >= 3) glyph(s, p, '+', AQUA, { size: 40 }); }
    await wait(s, 300);
  },
  pet_shield: async (s, _f, to, c, o) => { // 护盾: feathers of light float down onto a blue shield
    const t = lv(o);
    for (const p of to) {
      const e = s.add.particles(p.x, p.y - 110, 'fx:feather', { x: { min: -60, max: 60 }, speedY: { min: 90, max: 160 }, speedX: { min: -40, max: 40 }, rotate: { min: -40, max: 40 }, scale: { start: 1, end: 0.4 }, lifespan: 700, tint: [WHITE, 0xcfe8ff], frequency: 300 / (3 + 3 * t) }).setDepth(DEPTH + 1);
      s.time.delayedCall(300, () => e.stop()); s.time.delayedCall(1000, () => e.destroy());
      dome(s, p, 0x7cc4ff, 0.9 + 0.12 * t);
    }
    await wait(s, 320);
  },
  /* 加攻 / 加速 / 加防 / 加抗性（宠物和人物共用一套，按阶放大） */
  buff_atk: async (s, f, to, c, o) => { // red flames rise, a ⚔ / ↑ over the head
    const t = lv(o); glow(s, f, 0xff5a3a, 1.4, 300);
    for (const p of to) { rise(s, p, 'fx:dot', [0xff5a3a, 0xffb02e, 0xffe08a], 8 + 6 * t, { speed: 260 }); glyph(s, p, '↑'.repeat(Math.min(3, t)), 0xff5a3a, { size: 30 + 4 * t }); if (t >= 3) rays(s, p, 0xff5a3a, 8, 90); }
    await wait(s, 300);
  },
  buff_spd: async (s, _f, to, c, o) => { // streaks of wind rush past
    const t = lv(o);
    for (const p of to) for (let i = 0; i < 2 + 2 * t; i++) lightSlash(s, { x: p.x + rnd(-30, 30), y: p.y + rnd(-40, 40) }, i % 2 ? 0x5fe0a8 : WHITE, 90 + 20 * t, 0, { w: 6, delay: i * 45 });
    for (const p of to) burstAt(s, p, 'fx:leaf', [0x5fe0a8, WHITE], 4 + 3 * t, { angle: { min: -15, max: 15 }, speed: { min: 260, max: 460 }, rotate: { min: 0, max: 360 } });
    await wait(s, 280);
  },
  buff_def: async (s, _f, to, c, o) => { // steel plates close in, a steel dome
    const t = lv(o);
    for (const p of to) gather(s, p, 'fx:shard', STEEL, 4 + 2 * t, 90, 1.4);
    await wait(s, 300);
    for (const p of to) { dome(s, p, STEEL, 0.95 + 0.12 * t); if (t >= 3) ring(s, p, WHITE, 2.4); }
    await wait(s, 100);
  },
  buff_res: async (s, _f, to, c, o) => { // rainbow rings, one colour more each level
    const t = lv(o);
    for (const p of to) for (let i = 0; i < 2 + t; i++) s.time.delayedCall(i * 80, () => ring(s, p, RAINBOW[i % RAINBOW.length], 1.6 + 0.25 * i, 420));
    await wait(s, 100 + 80 * t);
    for (const p of to) glow(s, p, WHITE, 1.4 + 0.3 * t, 380);
  },
  /* 人物辅助系：昏睡、迷惑 */
  sk_sleep: async (s, f, to, c, o) => { // a moon glow, then Z Z Z float up from each enemy (more each level)
    const t = lv(o); glow(s, f, MOON, 1.5, 360);
    await Promise.all(to.map(p => dart(s, f, p, 'fx:glow', MOON, { scale: 0.6, dur: 360, arc: -60, trail: [MOON, WHITE] })));
    for (const p of to) { glow(s, p, MOON, 1.8 + 0.3 * t, 520); for (let i = 0; i < t + 1; i++) glyph(s, p, 'Z', i % 2 ? 0x6a74d6 : 0x4a55c8, { size: 30 + 8 * i, dx: 24 + i * 18, dy: -70 - i * 24, delay: i * 120, dur: 900 }); }
    await wait(s, 200);
  },
  sk_confuse: async (s, f, to, c, o) => { // stars circle the head, a ? pops up
    const t = lv(o); glow(s, f, 0xc06bff, 1.5, 360);
    for (const p of to) { orbit(s, p, 2 + t, 600 + 80 * t); glyph(s, p, '?'.repeat(Math.min(3, Math.ceil(t / 2) + 1)), 0xc06bff, { size: 30 + 4 * t, dy: -100 }); }
    await FX.curse(s, f, to, c, o);
  },
  /* 魔法宠 3 阶全体大招：每个敌人头上都落一场元素风暴 */
  pspell_fire: async (s, f, to, c, o) => { castGlow(s, f, c); await wait(s, 140); await Promise.all(to.map(p => skyFall(s, p, 'fx:glow', 0xff8a3d, 2 + lv(o), { spread: 40, scale: 0.7, trail: [0xffe08a, 0xff6a2b], land: q => blast(s, q, 0.7) }))); },
  pspell_water: async (s, f, to, c, o) => { castGlow(s, f, c); await wait(s, 140); for (const p of to) { spinArc(s, p, AQUA, 60, { dur: 520 }); spinArc(s, p, WHITE, 44, { dur: 520, delay: 80, w: 6 }); burstAt(s, p, 'fx:bubble', [AQUA, WHITE], 10 + 4 * lv(o), { speed: { min: 80, max: 260 } }); } await wait(s, 340); },
  pspell_thunder: async (s, f, to, c, o) => { castGlow(s, f, c); await wait(s, 140); for (let i = 0; i < lv(o); i++) s.time.delayedCall(i * 110, () => { for (const p of to) bolt(s, { x: p.x + rnd(-24, 24), y: p.y }, c); }); await wait(s, 110 * lv(o)); for (const p of to) burstAt(s, p, 'fx:star', [c, WHITE], 12, { speed: { min: 150, max: 380 } }); s.cameras.main.flash(80, 255, 240, 160); },
  pspell_wind: async (s, f, to, c, o) => { castGlow(s, f, c); for (const p of to) { spinArc(s, p, c, 64, { dur: 560, turns: 2 }); burstAt(s, p, 'fx:leaf', [c, WHITE], 10 + 4 * lv(o), { speed: { min: 160, max: 380 }, rotate: { min: 0, max: 360 } }); } await wait(s, 380); },
  pspell_earth: async (s, f, to, c, o) => { castGlow(s, f, c); await wait(s, 120); await Promise.all(to.map(p => skyFall(s, p, 'fx:rock', STONE, 2 + lv(o), { spread: 40, scale: 1.4, land: q => burstAt(s, q, 'fx:dot', [STONE, 0x9a7448], 6, { gravityY: 600 }) }))); for (const p of to) { groundCracks(s, p, STONE); shockwave(s, p, STONE); } },
  pspell_light: async (s, f, to, c, o) => { castGlow(s, f, c); await wait(s, 160); for (const p of to) { pillar(s, p, GOLD, 50 + 6 * lv(o)); rays(s, p, GOLD, 10, 110); } await wait(s, 160); },
  pspell_dark: async (s, f, to, c, o) => { castGlow(s, f, 0x9b6bff); await wait(s, 120); for (const p of to) { glow(s, p, 0x4a2f8f, 2.4, 520); burstAt(s, p, 'fx:dot', [0x9b6bff, 0x4a2f8f], 10 + 4 * lv(o), { speed: { min: -260, max: -80 } }); } await FX.curse(s, f, to, c, o); },
};
/** effects where the caster runs up to the target and strikes (the battle scene moves it first) */
export const MELEE_FX = ['pet_combo', 'pet_crit', 'pet_pierce', 'pet_chase', 'pet_blood', 'slash', 'pounce', 'claw', 'heavy', 'counter', 'sword_spin', 'sword_break', 'blade_rush', 'blade_dance', 'blade_cyclone', 'hammer_smash', 'hammer_quake', 'hammer_rocks', 'hammer_cataclysm'];
/** the light added to a hero's or a pet's plain melee blow (近战光效): a crescent of light and a flare where it lands */
function shine(s: Phaser.Scene, to: Pt[], c: number, dir: number) {
  const k = tone(c, GOLD);
  for (const p of to) { lightArc(s, p, k, 54, dir > 0 ? -25 : 205, { w: 10, dur: 300 }); glow(s, p, k, 1.6, 320); rays(s, p, k, 6, 64, 300); }
}

/* ---- pixel effects: animated sheets from the Ninja Adventure pack (packart.ts) and PixelLab (fx-pixellab.ts: the fireball,
   the hit spark), drawn at whole-number scale ---- */
/** play one sheet once at p; resolves when it ends */
function sheet(s: Phaser.Scene, p: Pt, name: string, o: { scale?: number; tint?: number; flip?: boolean; angle?: number; dy?: number; depth?: number } = {}) {
  return new Promise<void>(res => {
    const key = 'na:fx:' + name;
    const sp = s.add.sprite(p.x, p.y + (o.dy ?? 0), key).setScale(o.scale ?? 4).setDepth(o.depth ?? DEPTH + 1).setFlipX(!!o.flip).setAngle(o.angle ?? 0);
    if (o.tint !== undefined) sp.setTint(o.tint);
    sp.play(key);
    sp.once('animationcomplete', () => { sp.destroy(); res(); });
  });
}
/** an animated projectile (looping its frames, pointing along its path) from → to; resolves on arrival */
function shoot(s: Phaser.Scene, from: Pt, to: Pt, name: string, o: { scale?: number; dur?: number; arc?: number; tint?: number } = {}) {
  return new Promise<void>(res => {
    const key = 'na:fx:' + name;
    const pl = PIXELLAB_FX[name.replace(/^pl_/, '')], sp = s.add.sprite(from.x, from.y, key).setScale(o.scale ?? 4).setDepth(DEPTH + 1);
    if (name.startsWith('pl_') && pl) sp.setOrigin(pl.px, pl.py); // a PixelLab projectile flies head first (its anchor)
    if (o.tint !== undefined) sp.setTint(o.tint);
    sp.play({ key, repeat: -1 });
    const arc = o.arc ?? -60, mid = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) + arc };
    const curve = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(from.x, from.y), new Phaser.Math.Vector2(mid.x, mid.y), new Phaser.Math.Vector2(to.x, to.y));
    s.tweens.addCounter({
      from: 0, to: 1, duration: o.dur ?? 380, ease: 'Sine.in',
      onUpdate: t => { const k = t.getValue() ?? 0, v = curve.getPoint(k), d = curve.getTangent(k); sp.setPosition(v.x, v.y).setRotation(Math.atan2(d.y, d.x)); },
      onComplete: () => { sp.destroy(); res(); },
    });
  });
}
/** the PixelLab effect `name` (fx-pixellab.ts) when it is loaded, else the pack's `fallback` */
const pick = (s: Phaser.Scene, name: string, fallback: string) => (hasSheet(s, 'pl_' + name) ? 'pl_' + name : fallback);
/** the impact spark of a blow: the PixelLab hit spark, else a few code stars */
function spark(s: Phaser.Scene, p: Pt) {
  if (hasSheet(s, 'pl_hit')) void sheet(s, { x: p.x, y: p.y - 10 }, 'pl_hit', { scale: 2 });
  else burstAt(s, p, 'fx:star', [0xffffff, 0xffe08a], 6);
}
const cast = (s: Phaser.Scene, from: Pt, c: number) => void sheet(s, from, 'circle_white', { scale: 3, tint: c === 0xffffff ? 0xffe08a : c, depth: DEPTH });

const PFX: Record<string, Fx> = {
  slash: async (s, _f, to, _c, o) => { for (const p of to) { void sheet(s, p, 'slash_curved', { flip: o.dir < 0 }); spark(s, p); } await wait(s, 140); },
  counter: async (s, _f, to, _c, o) => { for (const p of to) void sheet(s, p, 'slash_double', { scale: 3, flip: o.dir > 0 }); await wait(s, 120); },
  pounce: async (s, _f, to, _c, o) => { for (const p of to) { void sheet(s, p, 'claw', { scale: 3, flip: o.dir < 0 }); spark(s, p); } await wait(s, 120); },
  claw: async (s, _f, to, _c, o) => {
    for (const p of to) { void sheet(s, p, o.heavy ? 'claw_double' : 'claw', { scale: o.heavy ? 5 : 4, flip: o.dir < 0 }); spark(s, p); if (o.heavy) s.cameras.main.shake(220, 0.012); }
    await wait(s, 140);
  },
  heavy: async (s, f, to, c, o) => PFX.claw(s, f, to, c, { ...o, heavy: true }),
  curse: async (s, _f, to) => { for (const p of to) void sheet(s, p, 'spirit', { tint: 0x9b6bff }); await wait(s, 300); },
  fireball: async (s, f, to, c) => {
    cast(s, f, c);
    await wait(s, 120);
    const ball = pick(s, 'fireball', 'proj_fireball');
    await Promise.all(to.map(p => shoot(s, f, p, ball, { scale: ball === 'proj_fireball' ? 4 : 2, arc: -70, dur: 420 })));
    for (const p of to) { void sheet(s, p, 'explosion', { scale: 4 }); spark(s, p); }
    s.cameras.main.shake(140, 0.006);
  },
  ember: async (s, f, to) => {
    const ball = pick(s, 'fireball', 'proj_fireball');
    await Promise.all(to.map(p => shoot(s, f, p, ball, { scale: ball === 'proj_fireball' ? 3 : 1, dur: 300, arc: -40 })));
    for (const p of to) void sheet(s, p, 'flam', { scale: 3, dy: -10 });
  },
  lightning: async (s, f, to, c) => {
    cast(s, f, c);
    await wait(s, 150);
    for (const p of to) { void sheet(s, p, 'thunder', { scale: 5, dy: -30 }); burstAt(s, p, 'fx:star', [c, 0xffffff], 10, { speed: { min: 150, max: 380 } }); }
    s.cameras.main.flash(90, 255, 240, 160);
    await wait(s, 120);
  },
  beam: async (s, f, to, c) => { cast(s, f, c); await wait(s, 140); for (const p of to) void sheet(s, p, 'spark', { scale: 4 }); await wait(s, 200); },
  crack: async (s, _f, to) => {
    for (const p of to) { void sheet(s, p, 'cut_x', { scale: 4 }); burstAt(s, p, 'fx:shard', [0xc9d2e0, 0xffffff, 0xffe08a], 12, { speed: { min: 150, max: 360 }, rotate: { min: 0, max: 360 }, gravityY: 500 }); }
    s.cameras.main.shake(120, 0.008);
    await wait(s, 140);
  },
  wave: async (s, f, to, c) => { cast(s, f, c); await wait(s, 120); for (const p of to) void sheet(s, p, 'water', { scale: 4, dy: 10 }); await wait(s, 220); },
  gust: async (s, f, to, c, o) => {
    cast(s, f, c);
    for (const p of to) {
      void sheet(s, p, 'circular_slash', { scale: 4, tint: c, flip: o.dir < 0 });
      burstAt(s, { x: p.x - 120 * o.dir, y: p.y }, 'fx:leaf', [c, 0xffffff], 6, { angle: o.dir > 0 ? { min: -15, max: 15 } : { min: 165, max: 195 }, speed: { min: 300, max: 520 }, rotate: { min: 0, max: 360 }, lifespan: 500 });
    }
    await wait(s, 260);
  },
  leaf: async (s, f, to) => {
    await Promise.all(to.map(p => shoot(s, f, p, 'proj_plant', { scale: 3, dur: 320, arc: -30 })));
    for (const p of to) void sheet(s, p, 'plant', { scale: 4 });
  },
  seeds: async (s, f, to) => {
    for (let i = 0; i < 3; i++) { void Promise.all(to.map(p => shoot(s, f, { x: p.x + (i - 1) * 16, y: p.y + (i - 1) * 10 }, 'proj_rock', { scale: 2, dur: 260, arc: -50 }))); await wait(s, 80); }
    await wait(s, 200);
    for (const p of to) void sheet(s, p, 'rock', { scale: 3 });
  },
  vines: async (s, _f, to) => { for (const p of to) void sheet(s, p, 'plant_b', { scale: 4, dy: 10 }); await wait(s, 300); },
  heal: async (s, f, to) => { cast(s, f, 0x7bd389); for (const p of to) void sheet(s, p, 'aura', { scale: 4, dy: -10 }); await wait(s, 300); },
  shield: async (s, _f, to, c) => { for (const p of to) void sheet(s, p, c === EL_COLOR.earth || c === EL_COLOR.light ? 'shield_yellow' : 'shield_blue', { scale: 5 }); await wait(s, 300); },
  mist: async (s, f, to) => {
    cast(s, f, 0xdde6f0);
    for (const p of to) for (let i = 0; i < 4; i++) s.time.delayedCall(i * 70, () => void sheet(s, { x: p.x + Math.cos(i * 1.6) * 50, y: p.y + Math.sin(i * 1.6) * 30 }, 'smoke', { scale: 4, tint: 0xdde6f0 }));
    await wait(s, 400);
    await PFX.shield(s, f, to, 0xb8c6d6, { dir: 1 });
  },
};
const PFX_SHEETS: Record<string, string[]> = { fireball: ['proj_fireball', 'explosion'], ember: ['proj_fireball', 'flam'], leaf: ['proj_plant', 'plant'], seeds: ['proj_rock', 'rock'] };

/* ---- one effect of its own for every skill (2026-12-12, GDD §5.5) ------------------------------------
   skillfx-spec.ts gives each of the 154 skills a spec: a composition (a Motif below), two colours, a signature
   mark and — only for a skill that hits or blesses everyone — a big-scene layer (a Scene below: the sky, the
   ground or the weather changes across the whole field). The skill's level (tier 1–4) makes its own effect a
   little bigger and longer, never a different one, so a child recognises the spell as it grows. ---------------- */
interface FxCtx { from: Pt; to: Pt[]; dir: number; a: number; b: number; g?: string; n: number; tier: number; hostile: boolean; el: string }
type MotifFx = (s: Phaser.Scene, x: FxCtx) => Promise<void>;
type SceneFx = (s: Phaser.Scene, x: FxCtx) => Promise<void>;

/** the flying thing an element uses when a motif needs one (leaves, drops, rocks, bolts, blades) */
const EL_TEX: Record<string, string> = {
  fire: 'fx:glow', water: 'fx:drop', wind: 'fx:leaf', earth: 'fx:rock', thunder: 'fx:star', light: 'fx:star', dark: 'fx:dot', none: 'fx:blade',
};
const cnt = (n: number) => Math.max(1, Math.round(n));
const W = (s: Phaser.Scene) => s.scale.width;
const H = (s: Phaser.Scene) => s.scale.height;

/** a colour wash over the whole field, behind the fighters: the sky itself changes */
function wash(s: Phaser.Scene, color: number, alpha: number, hold = 340, ms = 200) {
  const r = s.add.rectangle(W(s) / 2, H(s) / 2, W(s), H(s), color, 1).setDepth(-6).setAlpha(0);
  s.tweens.add({ targets: r, alpha, duration: ms, yoyo: true, hold, onComplete: () => r.destroy() });
}
/** many small things crossing the whole field at once (embers, drops, leaves, snow, notes); they keep to the
    battlefield, above the command panel at the bottom of the screen */
function weather(s: Phaser.Scene, tex: string, tint: number | number[], n: number, o: { down?: boolean; speed?: number; ms?: number; scale?: number; angle?: { min: number; max: number } } = {}) {
  const e = s.add.particles(0, 0, tex, {
    x: { min: 0, max: W(s) }, y: o.down ? -30 : H(s) * 0.6,
    speedX: o.down ? { min: -70, max: 70 } : { min: -520, max: -260 },
    speedY: o.down ? { min: 200, max: 360 } : { min: -240, max: 60 },
    angle: o.angle ?? { min: 0, max: 360 }, rotate: { min: 0, max: 360 },
    scale: { start: o.scale ?? 0.9, end: (o.scale ?? 0.9) * 0.4 }, lifespan: o.ms ?? 1000, tint,
    quantity: 1, frequency: Math.max(10, 520 / Math.max(1, n)),
  }).setDepth(900);
  s.time.delayedCall(620, () => e.stop());
  s.time.delayedCall(1800, () => e.destroy());
  return wait(s, 400);
}
/** a band of colour sweeping right across the field (a wave, a shadow tide, a gust) */
function sweepBand(s: Phaser.Scene, color: number, o: { alpha?: number; h?: number; y?: number; ms?: number; from?: number; right?: boolean } = {}) {
  const h = o.h ?? 150, y = o.y ?? H(s) * 0.55;
  const start = o.from ?? (o.right ? -W(s) * 0.4 : W(s) * 1.4), end = o.right ? W(s) * 1.4 : -W(s) * 0.4;
  const r = s.add.rectangle(start, y, W(s) * 1.1, h, color, 1).setDepth(890).setAlpha(o.alpha ?? 0.55);
  s.tweens.add({ targets: r, x: end, alpha: 0, duration: o.ms ?? 620, ease: 'Sine.in', onComplete: () => r.destroy() });
  return r;
}

const MOTIF: Record<MotifName, MotifFx> = {
  /* ---------- physical ---------- */
  cut: async (s, x) => { // a crescent of light per cut
    for (const p of x.to) {
      for (let i = 0; i < Math.min(3, cnt(x.n)); i++) lightArc(s, { x: p.x + rnd(-8, 8), y: p.y + rnd(-10, 10) }, i % 2 ? x.b : x.a, 48 + 8 * x.n, i % 2 ? 200 : -25, { w: 9 + 2 * x.n, delay: i * 70, dur: 280 });
      burstAt(s, p, 'fx:star', [x.a, x.b], 4 + 2 * cnt(x.n));
      if (x.g) glyph(s, p, x.g, x.a, { dy: -82 });
    }
    await wait(s, 230);
  },
  flurry: async (s, x) => { // many quick cuts from every side
    for (const p of x.to) for (let i = 0; i < 3 + 2 * cnt(x.n); i++) lightArc(s, { x: p.x + rnd(-16, 16), y: p.y + rnd(-16, 16) }, i % 2 ? x.b : x.a, rnd(38, 58), rnd(0, 360), { w: 7 + x.n, delay: i * 55, dur: 240 });
    await wait(s, 120 + 55 * (3 + 2 * cnt(x.n)));
    for (const p of x.to) { spark(s, p); if (x.g) glyph(s, p, x.g, x.b, { dy: -80 }); }
  },
  crosscut: async (s, x) => { // an X of light
    for (const p of x.to) {
      const w = 10 + 3 * x.n;
      lightSlash(s, p, x.a, 110 + 26 * x.n, 45, { w }); lightSlash(s, p, x.a, 110 + 26 * x.n, -45, { w, delay: 60 });
      glow(s, p, x.b, 1.6 + 0.4 * x.n, 380); burstAt(s, p, 'fx:star', [x.a, x.b, 0xffffff], 8 + 4 * x.n, { speed: { min: 140, max: 260 + 30 * x.n } });
      if (x.g) glyph(s, p, x.g, x.a, { size: 30 + 6 * x.n, dy: -96 });
    }
    if (x.hostile) s.cameras.main.shake(100 + 30 * cnt(x.n), 0.003 + 0.002 * cnt(x.n));
    await wait(s, 100);
  },
  slashdown: async (s, x) => { // one great overhead cut
    chargeUp(s, x.from, x.a, 200);
    await wait(s, 180);
    for (const p of x.to) {
      lightArc(s, { x: p.x, y: p.y - 22 }, x.a, 84 + 8 * x.n, 90, { w: 18 + 3 * x.n, sweep: 120, dur: 400 });
      glow(s, p, x.a, 2.2 + 0.3 * x.n, 460); rays(s, p, x.b, 8 + 2 * x.n, 110 + 10 * x.n);
      burstAt(s, p, 'fx:shard', [0xc9d2e0, 0xffffff, x.a], 10 + 4 * x.n, { speed: { min: 150, max: 340 }, rotate: { min: 0, max: 360 }, gravityY: 480 });
      if (x.g) glyph(s, p, x.g, x.a, { dy: -96 });
    }
    s.cameras.main.shake(200, 0.011);
  },
  pierce: async (s, x) => { // a thrust that goes straight through
    for (const p of x.to) {
      for (let i = 0; i < Math.min(3, cnt(x.n / 2)); i++)
        lightSlash(s, { x: p.x - x.dir * 40, y: p.y + (i - (Math.min(3, cnt(x.n / 2)) - 1) / 2) * 14 }, i % 2 ? x.b : x.a, 140 + 24 * x.n, x.dir > 0 ? 0 : 180, { w: 8 + 2 * x.n, delay: i * 60 });
      burstAt(s, { x: p.x + x.dir * 44, y: p.y }, 'fx:shard', [0xc9d2e0, 0xffffff, x.a], 8 + 3 * x.n, { angle: x.dir > 0 ? { min: -30, max: 30 } : { min: 150, max: 210 }, speed: { min: 180, max: 380 }, rotate: { min: 0, max: 360 }, gravityY: 380 });
      spark(s, p);
      if (x.g) glyph(s, p, x.g, x.b, { dy: -78 });
    }
    await wait(s, 160);
  },
  charge: async (s, x) => { // a rush in a straight line, dust and a heavy landing
    burstAt(s, x.from, 'fx:dot', [0xc9a26b, 0x9a7448, 0xffffff], 8 + 3 * x.n, { speed: { min: 60, max: 180 }, angle: x.dir > 0 ? { min: -30, max: 30 } : { min: 150, max: 210 } });
    for (const p of x.to) {
      lightSlash(s, { x: (x.from.x + p.x) / 2, y: (x.from.y + p.y) / 2 - 10 }, x.a, Math.abs(p.x - x.from.x) * 0.85, 0, { w: 14 + 3 * x.n });
      lightArc(s, p, x.b, 58 + 8 * x.n, x.dir > 0 ? -20 : 200, { w: 12 + 2 * x.n });
      rays(s, p, x.a, 6 + 2 * x.n, 80 + 10 * x.n); shockwave(s, p, x.a);
      if (x.g) glyph(s, p, x.g, x.a, { dy: -84 });
    }
    s.cameras.main.shake(170, 0.01);
    await wait(s, 200);
  },
  clawmark: async (s, x) => { // three claw lines, more pairs at higher strength
    for (const p of x.to) {
      for (let i = 0; i < Math.min(3, cnt(x.n)); i++) claws(s, { x: p.x + (i - 1) * 10, y: p.y + rnd(-10, 10) }, i ? x.b : x.a, x.n >= 3);
      spark(s, p); glow(s, p, x.a, 1 + 0.3 * x.n, 300);
      if (x.g) glyph(s, p, x.g, x.a, { dy: -78 });
    }
    await wait(s, 170);
  },
  /* ---------- flying things ---------- */
  orb: async (s, x) => { // a ball of the skill's colour flies over and bursts
    castGlow(s, x.from, x.a);
    await wait(s, 100);
    await Promise.all(x.to.map(p => fly(s, x.from, p, 'fx:glow', x.a, { scale: 0.45 + 0.16 * x.n, dur: 340, arc: -60, trail: [x.b, x.a] })));
    for (const p of x.to) {
      glow(s, p, x.a, 1.4 + 0.5 * x.n, 460); ring(s, p, x.b, 1.5 + 0.4 * x.n, 420);
      burstAt(s, p, 'fx:dot', [x.b, x.a, 0xffffff], 10 + 5 * x.n, { speed: { min: 100, max: 240 + 40 * x.n } });
      if (x.g) glyph(s, p, x.g, x.a, { dy: -84 });
    }
    if (x.hostile) s.cameras.main.shake(110 + 30 * cnt(x.n), 0.004);
  },
  shot: async (s, x) => { // small fast things, one after another
    await Promise.all(x.to.flatMap(p => Array.from({ length: Math.min(4, cnt(x.n)), }, (_, i) =>
      dart(s, x.from, { x: p.x, y: p.y + (i - (Math.min(4, cnt(x.n)) - 1) / 2) * 12 }, EL_TEX[x.el] ?? 'fx:star', x.b, { scale: 1 + 0.18 * x.n, dur: 240, arc: -20 - i * 8, trail: [x.a, x.b], delay: i * 70 }).then(() => spark(s, p)))));
  },
  serpent: async (s, x) => { // a winding line of the colour, like a dragon's body
    castGlow(s, x.from, x.a);
    await wait(s, 90);
    const k = Math.min(10, 4 + cnt(x.n * 2));
    await Promise.all(x.to.map(p => Promise.all(Array.from({ length: k }, (_, i) =>
      dart(s, x.from, p, 'fx:glow', i % 2 ? x.a : x.b, { scale: 1.25 - i * 0.06, dur: 460, arc: (i % 2 ? -1 : 1) * (46 + i * 7), trail: [x.b, x.a], delay: i * 26 })))));
    for (const p of x.to) {
      glow(s, p, x.a, 2 + 0.3 * x.n, 480); ring(s, p, x.b, 2.2, 460);
      burstAt(s, p, 'fx:dot', [x.b, x.a, 0xffffff], 14 + 5 * x.n, { speed: { min: 140, max: 340 } });
      if (x.g) glyph(s, p, x.g, x.b, { dy: -94 });
    }
    if (x.hostile) s.cameras.main.shake(170, 0.009);
  },
  rain: async (s, x) => { // a shower straight down onto every target
    glow(s, x.from, x.a, 1.2, 300);
    await Promise.all(x.to.map(p => skyFall(s, p, EL_TEX[x.el] ?? 'fx:star', x.a, Math.min(8, 2 + cnt(x.n * 2)), { spread: 55, gap: 50, dur: 280, scale: 1.05 + 0.15 * x.n, slant: 60, trail: [x.b] })));
    for (const p of x.to) { ring(s, p, x.b, 1.4 + 0.3 * x.n, 380); if (x.g) glyph(s, p, x.g, x.a, { dy: -82 }); }
  },
  meteor: async (s, x) => { // big burning things falling out of the sky
    castGlow(s, x.from, x.a);
    await wait(s, 120);
    await Promise.all(x.to.map(p => skyFall(s, p, 'fx:glow', x.a, Math.min(4, 1 + cnt(x.n / 1.5)), {
      spread: 32, gap: 110, dur: 340, scale: 1.2 + 0.2 * x.n, slant: 140, trail: [x.b, x.a, 0xff3d2e],
      land: q => { glow(s, q, x.a, 2.2, 460); ring(s, q, x.b, 2.2, 460); burstAt(s, q, 'fx:dot', [x.b, x.a, 0xff3d2e], 10 + 4 * x.n, { speed: { min: 140, max: 340 } }); },
    })));
    s.cameras.main.shake(200, 0.012);
  },
  rock: async (s, x) => { // a boulder (or a few) crashing down, then cracks
    castGlow(s, x.from, x.a);
    await wait(s, 100);
    await Promise.all(x.to.map(p => skyFall(s, p, 'fx:rock', x.a, Math.min(5, 1 + cnt(x.n / 1.5)), { spread: 34, gap: 90, dur: 350, scale: 1.4 + 0.3 * x.n, slant: 40, land: q => burstAt(s, q, 'fx:shard', [x.b, 0x9a7448, 0xffffff], 8 + 3 * x.n, { speed: { min: 120, max: 300 }, gravityY: 520 }) })));
    for (const p of x.to) { groundCracks(s, p, x.b); shockwave(s, p, x.a, 1.1 + 0.1 * x.n); if (x.g) glyph(s, p, x.g, x.a, { dy: -80 }); }
    s.cameras.main.shake(230, 0.013);
  },
  /* ---------- the ground ---------- */
  spikes: async (s, x) => { // stone spikes burst up out of the ground
    castGlow(s, x.from, x.b);
    for (const p of x.to) for (let i = 0; i < 3 + cnt(x.n); i++) {
      const gx = p.x + (i - (3 + cnt(x.n)) / 2) * 26, g = s.add.graphics({ x: gx, y: p.y + 56 }).setDepth(DEPTH + 1);
      g.fillStyle(0x3b2414, 1).fillTriangle(-13, 0, 0, -58 - 6 * x.n, 13, 0)
        .fillStyle(x.a, 1).fillTriangle(-9, -2, 0, -50 - 6 * x.n, 9, -2)
        .fillStyle(0xffffff, 0.75).fillTriangle(-2, -6, 0, -44 - 6 * x.n, 3, -6);
      g.scaleY = 0;
      s.tweens.add({ targets: g, scaleY: i % 2 ? 0.85 : 1.15, duration: 140, delay: i * 40, ease: 'Back.out' });
      s.tweens.add({ targets: g, alpha: 0, delay: 560 + i * 40, duration: 260, onComplete: () => g.destroy() });
    }
    await wait(s, 260);
    for (const p of x.to) burstAt(s, p, 'fx:shard', [x.a, x.b], 8 + 2 * x.n, { speed: { min: 80, max: 220 }, gravityY: 500 });
    s.cameras.main.shake(160, 0.008);
  },
  quake: async (s, x) => { // the ground heaves under every target
    castGlow(s, x.from, x.b);
    await wait(s, 100);
    for (const p of x.to) {
      shockwave(s, p, x.a, 1.1 + 0.15 * x.n); groundCracks(s, p, x.b);
      glow(s, p, x.a, 1.4 + 0.3 * x.n, 380);
      if (x.g) glyph(s, p, x.g, x.a, { dy: -74 });
    }
    s.cameras.main.shake(240 + 30 * cnt(x.n), 0.011);
    await wait(s, 160);
  },
  /* ---------- sky ---------- */
  bolt: async (s, x) => { // lightning out of the sky
    castGlow(s, x.from, x.a);
    await wait(s, 120);
    for (let i = 0; i < Math.min(4, 1 + cnt(x.n / 2)); i++) {
      for (const p of x.to) { bolt(s, { x: p.x + rnd(-26, 26), y: p.y }, i % 2 ? x.b : x.a); glow(s, p, x.a, 1.8 + 0.3 * x.n, 340); }
      await wait(s, 110);
    }
    for (const p of x.to) { burstAt(s, p, 'fx:star', [x.a, 0xffffff], 10 + 3 * x.n, { speed: { min: 150, max: 360 } }); if (x.g) glyph(s, p, x.g, x.a, { dy: -86 }); }
    s.cameras.main.flash(80, 255, 244, 200);
  },
  chain: async (s, x) => { // one bolt that jumps from target to target
    castGlow(s, x.from, x.a);
    await wait(s, 100);
    let at = x.from;
    for (const p of x.to) {
      arcBolt(s, at, p, x.a); glow(s, p, x.b, 1.8, 320);
      burstAt(s, p, 'fx:star', [x.a, 0xffffff], 8 + 2 * x.n, { speed: { min: 120, max: 300 } });
      if (x.g) glyph(s, p, x.g, x.b, { dy: -80 });
      at = p; await wait(s, 90);
    }
  },
  beam: async (s, x) => { // a straight beam of light onto the target
    castGlow(s, x.from, x.a);
    await wait(s, 110);
    for (const p of x.to) {
      const h = p.y + 60, b = s.add.rectangle(p.x, h / 2, 18 + 4 * x.n, h, x.a, 0.9).setDepth(DEPTH);
      const core = s.add.rectangle(p.x, h / 2, 6, h, 0xffffff, 1).setDepth(DEPTH + 1);
      s.tweens.add({ targets: b, width: 70 + 20 * x.n, alpha: 0, duration: 520, ease: 'Quad.out', onComplete: () => b.destroy() });
      s.tweens.add({ targets: core, alpha: 0, duration: 420, onComplete: () => core.destroy() });
      glow(s, p, x.b, 2 + 0.3 * x.n, 480);
      burstAt(s, p, 'fx:star', [x.a, 0xffffff], 12 + 3 * x.n, { speedY: { min: -300, max: -80 }, gravityY: 200 });
      if (x.g) glyph(s, p, x.g, x.a, { dy: -92 });
    }
    await wait(s, 120);
  },
  pillar: async (s, x) => { // a pillar of light standing on the target
    castGlow(s, x.from, x.a);
    await wait(s, 130);
    for (const p of x.to) {
      pillar(s, p, x.a, 50 + 8 * x.n); rays(s, p, x.b, 8 + 2 * x.n, 100 + 12 * x.n);
      glow(s, p, x.b, 2.2 + 0.3 * x.n, 500);
      if (x.g) glyph(s, p, x.g, x.b, { dy: -100 });
    }
    await wait(s, 140);
  },
  sparkle: async (s, x) => { // a bright flash of light and stars
    glow(s, x.from, x.a, 1.6, 300);
    for (const p of x.to) {
      rays(s, p, x.a, 8 + 2 * x.n, 80 + 12 * x.n); ring(s, p, x.b, 1.6 + 0.3 * x.n, 380);
      burstAt(s, p, 'fx:star', [x.a, x.b, 0xffffff], 10 + 4 * x.n, { speed: { min: 100, max: 260 } });
      if (x.g) glyph(s, p, x.g, x.a, { dy: -84 });
    }
    s.cameras.main.flash(70, 255, 250, 220);
    await wait(s, 120);
  },
  /* ---------- water ---------- */
  wave: async (s, x) => { // a wave rises under every target and rolls on
    castGlow(s, x.from, x.a);
    await wait(s, 110);
    sweepBand(s, x.a, { alpha: 0.4, h: 110, y: H(s) * 0.58 });
    for (const p of x.to) {
      burstAt(s, { x: p.x, y: p.y + 44 }, 'fx:drop', [x.a, x.b, 0xffffff], 14 + 4 * x.n, { angle: { min: 240, max: 300 }, speed: { min: 260, max: 460 }, gravityY: 900, lifespan: 700, scale: { start: 1.1, end: 0.4 } });
      ring(s, { x: p.x, y: p.y + 40 }, x.b, 2 + 0.2 * x.n, 460); shockwave(s, p, x.a, 1.2);
    }
    if (x.hostile) s.cameras.main.shake(160, 0.008);
    await wait(s, 180);
  },
  jet: async (s, x) => { // a jet of drops straight at the target
    castGlow(s, x.from, x.a);
    await wait(s, 80);
    await Promise.all(x.to.flatMap(p => Array.from({ length: 8 + 2 * cnt(x.n) }, (_, i) =>
      dart(s, x.from, { x: p.x + rnd(-14, 14), y: p.y + rnd(-16, 16) }, 'fx:drop', i % 3 ? x.a : x.b, { scale: 1.1 + 0.15 * x.n, dur: 240, arc: -14, delay: i * 20 }))));
    for (const p of x.to) { ring(s, p, x.b, 1.8 + 0.2 * x.n, 400); burstAt(s, p, 'fx:drop', [x.a, x.b, 0xffffff], 12 + 3 * x.n, { speed: { min: 140, max: 320 }, gravityY: 700 }); }
  },
  bubble: async (s, x) => { // bubbles drift over and pop
    for (let i = 0; i < 3 + cnt(x.n / 2); i++) {
      await Promise.all(x.to.map(p => fly(s, x.from, { x: p.x + rnd(-26, 26), y: p.y + rnd(-24, 20) }, 'fx:bubble', i % 2 ? x.b : x.a, { scale: 0.9 + 0.15 * x.n, dur: 420, arc: -50 })));
      await wait(s, 60);
    }
    for (const p of x.to) { ring(s, p, x.b, 1.6 + 0.2 * x.n, 360); burstAt(s, p, 'fx:bubble', [x.a, x.b], 8 + 3 * x.n, { speed: { min: 60, max: 180 }, scale: { start: 0.8, end: 0.2 } }); }
  },
  /* ---------- wind ---------- */
  tornado: async (s, x) => { // a funnel standing on every target
    castGlow(s, x.from, x.a);
    for (const p of x.to) {
      const g = s.add.graphics().setDepth(DEPTH + 1);
      s.tweens.addCounter({ from: 0, to: 1, duration: 620, onUpdate: t => {
        const k = t.getValue() ?? 0; g.clear();
        for (let i = 0; i < 7; i++) { const w = 28 + i * (12 + 2 * x.n), y = p.y + 50 - i * 22, xx = p.x + Math.sin(k * 14 + i) * 10; g.lineStyle(5, i % 2 ? x.b : x.a, 0.9).strokeEllipse(xx, y, w, w * 0.3); }
      }, onComplete: () => s.tweens.add({ targets: g, alpha: 0, duration: 200, onComplete: () => g.destroy() }) });
      burstAt(s, { x: p.x, y: p.y + 40 }, 'fx:leaf', [x.a, x.b], 10 + 3 * x.n, { angle: { min: 230, max: 310 }, speed: { min: 150, max: 320 }, rotate: { min: 0, max: 360 }, lifespan: 700 });
      if (x.g) glyph(s, p, x.g, x.a, { dy: -96 });
    }
    await wait(s, 420);
  },
  swirl: async (s, x) => { // light arcs spinning round each target
    const k = tone(x.a, GOLD);
    for (const p of x.to) {
      [64, 48, 32].forEach((r, i) => spinArc(s, { x: p.x, y: p.y + 12 - i * 16 }, i === 1 ? x.b : k, r + 6 * x.n, { dur: 420 + 40 * x.n, delay: i * 50, turns: 1.6 + 0.2 * x.n }));
      burstAt(s, p, 'fx:star', [k, x.b], 8 + 3 * x.n, { speed: { min: 80, max: 220 }, rotate: { min: 0, max: 360 } });
      if (x.g) glyph(s, p, x.g, k, { dy: -84 });
    }
    await wait(s, 320);
  },
  leaf: async (s, x) => { // leaves fly over and cut
    await Promise.all(x.to.map(p => fly(s, x.from, p, 'fx:leaf', x.a, { scale: 1.8 + 0.2 * x.n, dur: 320, arc: -30, spin: true, trail: [x.b, 0xffffff] })));
    for (const p of x.to) { swipe(s, p, x.a, 44, 20, 8); burstAt(s, p, 'fx:leaf', [x.a, x.b], 8 + 3 * x.n, { rotate: { min: 0, max: 360 } }); if (x.g) glyph(s, p, x.g, x.a, { dy: -78 }); }
  },
  bloom: async (s, x) => { // flowers open in a burst of petals
    castGlow(s, x.from, x.a);
    await wait(s, 80);
    for (const p of x.to) {
      for (let i = 0; i < 8 + 3 * cnt(x.n); i++) {
        const a = (i / (8 + 3 * cnt(x.n))) * Math.PI * 2;
        const petal = s.add.image(p.x, p.y, 'fx:leaf').setTint(i % 3 ? x.a : x.b).setScale(1.6 + 0.2 * x.n).setDepth(DEPTH + 1);
        s.tweens.add({ targets: petal, x: p.x + Math.cos(a) * (70 + 12 * x.n), y: p.y + Math.sin(a) * (54 + 10 * x.n), angle: 220, alpha: 0, duration: 520, ease: 'Quad.out', onComplete: () => petal.destroy() });
      }
      glow(s, p, x.b, 1.6 + 0.3 * x.n, 420);
      if (x.g) glyph(s, p, x.g, x.a, { dy: -86 });
    }
    await wait(s, 260);
  },
  mist: async (s, x) => { // puff after puff of fog
    castGlow(s, x.from, x.b);
    for (const p of x.to) for (let i = 0; i < 4 + cnt(x.n); i++) {
      const a = (i / (4 + cnt(x.n))) * Math.PI * 2;
      const puff = s.add.image(p.x + Math.cos(a) * 66, p.y + Math.sin(a) * 44, 'fx:puff').setTint(i % 2 ? x.b : x.a).setAlpha(0).setScale(0.5 + 0.1 * x.n).setDepth(DEPTH);
      s.tweens.add({ targets: puff, x: p.x + Math.cos(a) * 24, y: p.y + Math.sin(a) * 16, alpha: 0.85, scale: 1.2 + 0.1 * x.n, duration: 360, delay: i * 40, ease: 'Sine.out',
        onComplete: () => s.tweens.add({ targets: puff, alpha: 0, duration: 460, delay: 260, onComplete: () => puff.destroy() }) });
    }
    await wait(s, 380);
  },
  /* ---------- growing things ---------- */
  vines: async (s, x) => { // vines climb and coil round the target
    for (const p of x.to) {
      const g = s.add.graphics().setDepth(DEPTH + 1);
      s.tweens.addCounter({ from: 0, to: 1, duration: 420, ease: 'Sine.out', onUpdate: t => {
        const k = t.getValue() ?? 0;
        g.clear().lineStyle(7 + x.n, x.a, 1).beginPath();
        for (let i = 0; i <= 60 * k; i++) { const a = i * 0.32, r = 56 + 6 * x.n - i * 0.35, xx = p.x + Math.cos(a) * r, yy = p.y + 46 - i * 1.9 + Math.sin(a) * r * 0.32; if (i === 0) g.moveTo(xx, yy); else g.lineTo(xx, yy); }
        g.strokePath();
      }, onComplete: () => s.tweens.add({ targets: g, alpha: 0, delay: 320, duration: 300, onComplete: () => g.destroy() }) });
      burstAt(s, p, 'fx:leaf', [x.a, x.b], 8 + 2 * x.n, { rotate: { min: 0, max: 360 }, delay: 280 });
      if (x.g) glyph(s, p, x.g, x.b, { dy: -80 });
    }
    await wait(s, 400);
  },
  grass: async (s, x) => { // a spring of green rising, with drops
    for (const p of x.to) {
      rise(s, p, 'fx:leaf', [x.a, x.b, 0xffffff], 6 + 2 * cnt(x.n), { spread: 44 });
      rise(s, p, 'fx:drop', [0x9fe9ff, 0xffffff], 4 + cnt(x.n), { spread: 30, speed: 260 });
      glow(s, p, x.a, 1.3 + 0.25 * x.n, 420);
      if (x.g) for (let i = 0; i < Math.min(3, cnt(x.n)); i++) glyph(s, p, x.g, x.a, { size: 30 + 4 * x.n, dx: (i - (Math.min(3, cnt(x.n)) - 1) / 2) * 30, delay: i * 90 });
    }
    await wait(s, 300);
  },
  thorn: async (s, x) => { // thorns burst out all round
    for (let w = 0; w < Math.min(3, cnt(x.n)); w++) s.time.delayedCall(w * 110, () => {
      for (const p of x.to) burstAt(s, p, 'fx:shard', [x.a, x.b, 0xffffff], 8 + 3 * x.n, { speed: { min: 120, max: 250 + 30 * x.n }, rotate: { min: 0, max: 360 }, lifespan: 420 });
    });
    for (const p of x.to) { dome(s, p, x.a, 0.85 + 0.1 * x.n); if (x.g) glyph(s, p, x.g, x.b, { dy: -80 }); }
    await wait(s, 260);
  },
  trap: async (s, x) => { // a clay pot drops over the target and snaps shut
    for (const p of x.to) {
      const g = s.add.graphics({ x: p.x, y: p.y - 120 }).setDepth(DEPTH + 1);
      g.fillStyle(x.a, 1).fillEllipse(0, 0, 86, 76).lineStyle(6, 0x3b2414, 1).strokeEllipse(0, 0, 86, 76)
        .fillStyle(x.b, 0.6).fillEllipse(-14, -18, 22, 14).lineStyle(5, 0x3b2414, 1).lineBetween(-40, -34, 40, -34);
      g.setScale(0.4);
      s.tweens.add({ targets: g, y: p.y, scale: 1, duration: 220, ease: 'Quad.in',
        onComplete: () => { spark(s, p); s.cameras.main.shake(140, 0.008);
          s.tweens.add({ targets: g, alpha: 0, y: p.y + 10, delay: 260, duration: 260, onComplete: () => g.destroy() }); } });
      burstAt(s, p, 'fx:shard', [x.b, 0x9a7448], 8 + 2 * x.n, { speed: { min: 80, max: 200 }, gravityY: 500, delay: 220 });
      if (x.g) glyph(s, p, x.g, x.a, { dy: -70, delay: 200 });
    }
    await wait(s, 300);
  },
  /* ---------- dark ---------- */
  void: async (s, x) => { // darkness gathers and swallows the target
    glow(s, x.from, x.b, 1.4, 340);
    for (const p of x.to) {
      glow(s, p, x.b, 2 + 0.3 * x.n, 520);
      for (let i = 0; i < 3; i++) s.time.delayedCall(i * 90, () => {
        const r = s.add.image(p.x, p.y, 'fx:ring').setTint(x.a).setScale(2.4).setDepth(DEPTH);
        s.tweens.add({ targets: r, scale: 0.2, angle: 200, alpha: 0.15, duration: 420, onComplete: () => r.destroy() });
      });
      burstAt(s, p, 'fx:dot', [x.a, x.b], 10 + 4 * x.n, { speed: { min: -260, max: -80 } });
      if (x.g) glyph(s, p, x.g, x.a, { dy: -88 });
    }
    await wait(s, 340);
  },
  curse: async (s, x) => { // rings shrink onto the target
    for (const p of x.to) for (let i = 0; i < 3; i++) s.time.delayedCall(i * 90, () => {
      const r = s.add.image(p.x, p.y, 'fx:ring').setTint(i % 2 ? x.b : x.a).setScale(2.2 + 0.2 * x.n).setDepth(DEPTH);
      s.tweens.add({ targets: r, scale: 0.2, angle: 180, alpha: 0.2, duration: 420, onComplete: () => r.destroy() });
    });
    if (x.g) for (const p of x.to) glyph(s, p, x.g, x.a, { dy: -84 });
    await wait(s, 380);
  },
  drain: async (s, x) => { // a bite, then drops of it fly back to the caster
    for (const p of x.to) {
      lightArc(s, { x: p.x, y: p.y - 16 }, x.a, 46 + 6 * x.n, 90, { w: 10 + 2 * x.n, sweep: 120 });
      lightArc(s, { x: p.x, y: p.y + 16 }, x.a, 46 + 6 * x.n, 270, { w: 10 + 2 * x.n, sweep: 120 });
    }
    await wait(s, 140);
    for (const p of x.to) {
      spark(s, p);
      burstAt(s, p, 'fx:drop', [x.a, x.b], 6 + 3 * x.n, { speed: { min: 80, max: 220 }, gravityY: 480 });
      for (let i = 0; i < Math.min(4, 1 + cnt(x.n)); i++) void dart(s, p, x.from, 'fx:drop', x.a, { scale: 1.1 + 0.1 * x.n, dur: 360, arc: -50 - i * 18, delay: 120 + i * 70, trail: [x.a, x.b] });
      if (x.g) glyph(s, p, x.g, x.b, { dy: -80 });
    }
    s.time.delayedCall(480, () => glow(s, x.from, x.a, 1.1 + 0.2 * x.n, 340));
  },
  /* ---------- protection ---------- */
  ward: async (s, x) => { // a dome of light standing over each target
    for (const p of x.to) {
      dome(s, p, x.a, 0.85 + 0.1 * x.n);
      ring(s, p, x.b, 1.4 + 0.2 * x.n, 380);
      burstAt(s, p, 'fx:shard', [x.a, 0xffffff], 8 + 2 * x.n, { speed: { min: 40, max: 120 }, gravityY: 260 });
      if (x.g) glyph(s, p, x.g, x.b, { dy: -88 });
    }
    await wait(s, 240);
  },
  shell: async (s, x) => { // stones gather into a shell
    for (const p of x.to) gather(s, p, 'fx:rock', x.a, 3 + 2 * cnt(x.n), 74 + 8 * x.n, 0.85 + 0.1 * x.n);
    await wait(s, 300);
    for (const p of x.to) { dome(s, p, x.b, 0.85 + 0.1 * x.n); ring(s, p, x.a, 1.4 + 0.2 * x.n); if (x.g) glyph(s, p, x.g, x.a, { dy: -84 }); }
    await wait(s, 120);
  },
  wall: async (s, x) => { // a wall of bricks rises in front of each target
    for (const p of x.to) {
      const g = s.add.graphics({ x: p.x, y: p.y + 16 }).setDepth(DEPTH + 1);
      for (let r = 0; r < 4; r++) for (let c = -1; c <= 1; c++)
        g.fillStyle(r % 2 ? x.a : x.b, 1).fillRect(c * 30 + (r % 2 ? 6 : 0) - 14, 40 - r * 20, 27, 18);
      g.lineStyle(3, 0x3b2414, 1).strokeRect(-44, -40, 88, 80);
      g.scaleY = 0.15;
      s.tweens.add({ targets: g, scaleY: 1, duration: 200, ease: 'Back.out' });
      s.tweens.add({ targets: g, alpha: 0, delay: 640, duration: 300, onComplete: () => g.destroy() });
      burstAt(s, { x: p.x, y: p.y + 40 }, 'fx:dot', [0xc9a26b, 0x9a7448], 8 + 2 * x.n, { speed: { min: 60, max: 180 }, gravityY: 600 });
      if (x.g) glyph(s, p, x.g, x.b, { dy: -84, delay: 120 });
    }
    await wait(s, 260);
  },
  plates: async (s, x) => { // steel plates close in
    for (const p of x.to) gather(s, p, 'fx:shard', x.a, 3 + 2 * cnt(x.n), 82, 1.2 + 0.2 * x.n);
    await wait(s, 280);
    for (const p of x.to) { dome(s, p, x.b, 0.9 + 0.1 * x.n); if (x.g) glyph(s, p, x.g, x.a, { dy: -82 }); }
    await wait(s, 100);
  },
  heart: async (s, x) => { // hearts float up inside a red dome
    for (const p of x.to) { rise(s, p, 'fx:heart', [x.a, x.b], 3 + 2 * cnt(x.n), { scale: 0.55 + 0.1 * x.n }); dome(s, p, x.a, 0.85 + 0.1 * x.n); }
    await wait(s, 300);
  },
  feather: async (s, x) => { // feathers drift down onto a soft shield
    for (const p of x.to) {
      const e = s.add.particles(p.x, p.y - 100, 'fx:feather', { x: { min: -60, max: 60 }, speedY: { min: 80, max: 150 }, speedX: { min: -40, max: 40 }, rotate: { min: -40, max: 40 }, scale: { start: 0.9, end: 0.4 }, lifespan: 700, tint: [x.b, x.a, 0xffffff], frequency: 300 / (3 + cnt(x.n)) }).setDepth(DEPTH + 1);
      s.time.delayedCall(300, () => e.stop()); s.time.delayedCall(1000, () => e.destroy());
      dome(s, p, x.a, 0.85 + 0.1 * x.n);
      if (x.g) glyph(s, p, x.g, x.b, { dy: -86 });
    }
    await wait(s, 320);
  },
  /* ---------- the caster's own side ---------- */
  aura: async (s, x) => { // gentle light and sparkles rising
    for (const p of x.to) {
      rise(s, p, 'fx:star', [x.a, x.b, 0xffffff], 6 + 2 * cnt(x.n), { spread: 44 });
      glow(s, p, x.a, 1.3 + 0.25 * x.n, 460);
      if (x.g) for (let i = 0; i < Math.min(3, cnt(x.n)); i++) glyph(s, p, x.g, x.a, { size: 30 + 4 * x.n, dx: (i - (Math.min(3, cnt(x.n)) - 1) / 2) * 30, delay: i * 90 });
    }
    await wait(s, 280);
  },
  song: async (s, x) => { // notes float up and rings spread
    for (const p of x.to) {
      ring(s, p, x.a, 1.2 + 0.2 * x.n, 460);
      for (let i = 0; i < Math.min(4, 1 + cnt(x.n)); i++) glyph(s, p, x.g ?? '♪', x.a, { size: 26 + 4 * x.n, dx: rnd(-30, 30), dy: -90 - i * 10, delay: i * 90, dur: 700 });
      glow(s, p, x.b, 1.1 + 0.2 * x.n, 380);
    }
    await wait(s, 300);
  },
  roar: async (s, x) => { // rings and rising flares: a shout
    for (const p of x.to) {
      for (let i = 0; i < 2 + cnt(x.n) % 3; i++) s.time.delayedCall(i * 80, () => ring(s, p, i % 2 ? x.b : x.a, 1.3 + 0.22 * i, 420));
      rise(s, p, 'fx:dot', [x.a, x.b, 0xffffff], 8 + 3 * cnt(x.n), { speed: 260 });
      if (x.g) glyph(s, p, x.g, x.a, { size: 30 + 5 * x.n, dy: -92 });
    }
    await wait(s, 300);
  },
  haste: async (s, x) => { // streaks of wind rushing past
    for (const p of x.to) for (let i = 0; i < 2 + 2 * cnt(x.n); i++)
      lightSlash(s, { x: p.x + rnd(-30, 30), y: p.y + rnd(-40, 40) }, i % 2 ? x.b : x.a, 84 + 18 * x.n, 0, { w: 6, delay: i * 45 });
    for (const p of x.to) { burstAt(s, p, 'fx:leaf', [x.a, x.b], 4 + 2 * cnt(x.n), { angle: { min: -15, max: 15 }, speed: { min: 260, max: 460 }, rotate: { min: 0, max: 360 } }); if (x.g) glyph(s, p, x.g, x.a, { dy: -84 }); }
    await wait(s, 260);
  },
  rainbow: async (s, x) => { // one coloured ring for each strength
    for (const p of x.to) for (let i = 0; i < Math.min(5, 2 + cnt(x.n)); i++)
      s.time.delayedCall(i * 80, () => ring(s, p, RAINBOW[i % RAINBOW.length], 1.4 + 0.24 * i, 420));
    await wait(s, 100 + 80 * Math.min(5, 2 + cnt(x.n)));
    for (const p of x.to) { glow(s, p, x.b, 1.2 + 0.25 * x.n, 380); if (x.g) glyph(s, p, x.g, x.a, { dy: -86 }); }
  },
  sleep: async (s, x) => { // a moon beam, then Z Z Z floating up
    glow(s, x.from, x.b, 1.3, 340);
    await Promise.all(x.to.map(p => dart(s, x.from, p, 'fx:glow', x.b, { scale: 0.55, dur: 340, arc: -60, trail: [x.a, 0xffffff] })));
    for (const p of x.to) {
      glow(s, p, x.a, 1.5 + 0.25 * x.n, 500);
      for (let i = 0; i < Math.min(4, 1 + cnt(x.n)); i++) glyph(s, p, x.g ?? 'Z', i % 2 ? x.b : x.a, { size: 28 + 7 * i, dx: 22 + i * 16, dy: -66 - i * 22, delay: i * 120, dur: 900 });
    }
    await wait(s, 220);
  },
  dizzy: async (s, x) => { // stars circle over the head, a ? pops up
    for (const p of x.to) {
      orbit(s, p, 2 + cnt(x.n), 560 + 70 * cnt(x.n));
      glyph(s, p, x.g ?? '?', x.a, { size: 28 + 4 * x.n, dy: -100 });
      glow(s, p, x.a, 1.3 + 0.2 * x.n, 420);
    }
    await wait(s, 120);
    for (const p of x.to) for (let i = 0; i < 2; i++) s.time.delayedCall(i * 90, () => {
      const r = s.add.image(p.x, p.y, 'fx:ring').setTint(x.b).setScale(2.2).setDepth(DEPTH);
      s.tweens.add({ targets: r, scale: 0.25, angle: 180, alpha: 0.2, duration: 420, onComplete: () => r.destroy() });
    });
  },
  /* ---------- special shapes ---------- */
  encircle: async (s, x) => { // the skill's own thing closes in from a circle
    for (const p of x.to) for (let i = 0; i < 7 + cnt(x.n); i++) {
      const a = (i / (7 + cnt(x.n))) * Math.PI * 2, im = s.add.image(p.x + Math.cos(a) * (96 + 10 * x.n), p.y + Math.sin(a) * (46 + 6 * x.n), 'fx:glow')
        .setTint(i % 2 ? x.a : x.b).setScale(0.55 + 0.08 * x.n).setDepth(DEPTH);
      s.tweens.add({ targets: im, x: p.x + Math.cos(a) * 16, y: p.y + Math.sin(a) * 10, scale: 0.3, duration: 360, ease: 'Quad.in',
        onComplete: () => { im.destroy(); burstAt(s, p, 'fx:dot', [x.a, x.b], 3 + cnt(x.n), { speed: { min: 80, max: 200 } }); } });
    }
    await wait(s, 400);
    for (const p of x.to) { glow(s, p, x.a, 1.8 + 0.3 * x.n, 420); if (x.g) glyph(s, p, x.g, x.b, { dy: -86 }); }
  },
  concert: async (s, x) => { // sound waves roll across the field
    for (let i = 0; i < 3; i++) s.time.delayedCall(i * 110, () => sweepBand(s, x.a, { alpha: 0.3, h: 90 + 20 * x.n, y: H(s) * (0.34 + i * 0.12), ms: 560 }));
    for (const p of x.to) {
      for (let i = 0; i < 2 + cnt(x.n) % 3; i++) s.time.delayedCall(i * 90, () => ring(s, p, i % 2 ? x.b : x.a, 1.3 + 0.2 * i, 460));
      glyph(s, p, x.g ?? '♪', x.a, { size: 32 + 4 * x.n, dy: -96 });
      burstAt(s, p, 'fx:star', [x.a, x.b], 6 + 2 * cnt(x.n), { speed: { min: 100, max: 260 } });
    }
    await wait(s, 420);
  },
};

/* ---- big scenes: a skill that hits (or blesses) everyone changes the whole field for a moment ---- */
const SCENE_FX: Record<SceneName, SceneFx> = {
  sky_fire: async (s, x) => { // the sky turns orange and burning things fall all over the field
    wash(s, 0xff5a1e, 0.22, 420);
    weather(s, 'fx:dot', [0xffe08a, 0xff8a3d, 0xff3d2e], 26, { speed: 300 });
    for (let i = 0; i < 3; i++) void skyFall(s, { x: rnd(W(s) * 0.15, W(s) * 0.85), y: rnd(H(s) * 0.3, H(s) * 0.55) }, 'fx:glow', 0xff8a3d, 1,
      { spread: 0, dur: 420, scale: 1.5, slant: 160, trail: [x.b, x.a, 0xff3d2e], land: q => { glow(s, q, x.a, 2.2, 420); burstAt(s, q, 'fx:dot', [x.b, x.a], 10); } });
    if (x.hostile) s.cameras.main.shake(300, 0.01);
    await wait(s, 520);
  },
  sky_water: async (s, x) => { // a great wave rolls right across the field
    wash(s, 0x1f6fd0, 0.24, 380);
    sweepBand(s, 0x2f8fff, { alpha: 0.55, h: 170, y: H(s) * 0.56, ms: 700 });
    sweepBand(s, 0xbfe6ff, { alpha: 0.35, h: 70, y: H(s) * 0.5, ms: 760 });
    weather(s, 'fx:drop', [x.a, x.b, 0xffffff], 24, { down: true, speed: 340 });
    await wait(s, 560);
  },
  sky_wind: async (s, x) => { // a gale crosses the field, leaves everywhere
    wash(s, 0x2fa35e, 0.16, 460);
    weather(s, 'fx:leaf', [x.a, x.b, 0xffffff], 30, { speed: 340, scale: 1.2 });
    for (const p of x.to) for (let i = 0; i < 2; i++) lightSlash(s, { x: p.x, y: p.y + rnd(-40, 40) }, i ? x.b : x.a, 200, 0, { w: 7, delay: i * 90 });
    if (x.hostile) s.cameras.main.shake(260, 0.006);
    await wait(s, 480);
  },
  sky_earth: async (s, x) => { // the ground heaves across the whole field, rocks fall
    wash(s, 0x7a4a1f, 0.2, 400);
    for (let i = 0; i < 4; i++) groundCracks(s, { x: rnd(W(s) * 0.1, W(s) * 0.9), y: rnd(H(s) * 0.45, H(s) * 0.62) }, x.b);
    for (let i = 0; i < 5; i++) void skyFall(s, { x: rnd(W(s) * 0.1, W(s) * 0.9), y: rnd(H(s) * 0.42, H(s) * 0.58) }, 'fx:rock', x.a, 1, { spread: 0, dur: 380, scale: 1.5, slant: 30 });
    burstAt(s, { x: W(s) / 2, y: H(s) * 0.66 }, 'fx:dot', [0xc9a26b, 0x9a7448, 0xffffff], 24, { angle: { min: 200, max: 340 }, speed: { min: 200, max: 420 }, gravityY: 700 });
    if (x.hostile) s.cameras.main.shake(340, 0.014);
    await wait(s, 560);
  },
  sky_thunder: async (s, x) => { // a storm over the whole field
    wash(s, 0x2a2a4a, 0.3, 420);
    for (let i = 0; i < 6; i++) {
      const p = { x: rnd(W(s) * 0.08, W(s) * 0.92), y: rnd(H(s) * 0.34, H(s) * 0.6) };
      s.time.delayedCall(i * 90, () => bolt(s, p, x.a));
    }
    s.cameras.main.flash(140, 255, 250, 210);
    if (x.hostile) s.cameras.main.shake(260, 0.01);
    await wait(s, 540);
  },
  sky_light: async (s, x) => { // dawn light pours over the field
    wash(s, 0xfff1c0, 0.34, 520);
    for (let i = 0; i < 9; i++) {
      const g = s.add.graphics().setDepth(890).setAlpha(0);
      g.fillStyle(x.a, 0.16).fillTriangle(W(s) * 0.5 + (i - 4) * 26, -20, W(s) * 0.5 + (i - 4) * 26 - 70, H(s), W(s) * 0.5 + (i - 4) * 26 + 70, H(s));
      s.tweens.add({ targets: g, alpha: 1, duration: 220, delay: i * 30, yoyo: true, hold: 260, onComplete: () => g.destroy() });
    }
    weather(s, 'fx:star', [x.a, x.b, 0xffffff], 20, { speed: 260, scale: 0.9 });
    await wait(s, 520);
  },
  sky_dark: async (s, x) => { // the light goes out and the field turns violet-black
    const r = s.add.rectangle(W(s) / 2, H(s) / 2, W(s), H(s), 0x1a0f2e, 1).setDepth(-6).setAlpha(0);
    s.tweens.add({ targets: r, alpha: 0.5, duration: 200, yoyo: true, hold: 460, onComplete: () => r.destroy() });
    weather(s, 'fx:dot', [x.a, x.b, 0x2a1a4a], 22, { down: true, speed: 200 });
    for (let i = 0; i < 5; i++) {
      const p = { x: rnd(W(s) * 0.12, W(s) * 0.88), y: rnd(H(s) * 0.36, H(s) * 0.6) };
      s.time.delayedCall(i * 100, () => { glow(s, p, x.a, 2.2, 460); burstAt(s, p, 'fx:dot', [x.a, x.b], 8, { speed: { min: -220, max: -60 } }); });
    }
    await wait(s, 480);
  },
  sky_bloom: async (s, x) => { // the field blooms: petals and green light everywhere
    wash(s, 0xffc4dd, 0.18, 420);
    weather(s, 'fx:leaf', [x.a, x.b, 0xffffff], 30, { down: true, speed: 200, scale: 1.3 });
    for (let i = 0; i < 6; i++) {
      const p = { x: rnd(W(s) * 0.1, W(s) * 0.9), y: rnd(H(s) * 0.5, H(s) * 0.64) };
      s.time.delayedCall(i * 80, () => { glow(s, p, x.a, 1.4, 460); burstAt(s, p, 'fx:leaf', [x.a, x.b, 0xffffff], 10, { rotate: { min: 0, max: 360 }, gravityY: -60, lifespan: 800 }); });
    }
    await wait(s, 480);
  },
  sky_song: async (s, x) => { // waves of sound and golden notes cross the field
    wash(s, 0xffd75e, 0.18, 420);
    for (let i = 0; i < 3; i++) s.time.delayedCall(i * 120, () => sweepBand(s, x.a, { alpha: 0.28, h: 100, y: H(s) * (0.3 + i * 0.13), ms: 640 }));
    for (let i = 0; i < 8; i++) {
      const p = { x: rnd(W(s) * 0.1, W(s) * 0.9), y: rnd(H(s) * 0.3, H(s) * 0.62) };
      s.time.delayedCall(i * 70, () => glyph(s, p, '♪', i % 2 ? x.a : x.b, { size: 26 + rnd(0, 10), dx: 0, dy: -70, dur: 900 }));
    }
    await wait(s, 480);
  },
  sky_frost: async (s, x) => { // snow and ice over the whole field
    wash(s, 0xcfe8ff, 0.26, 420);
    weather(s, 'fx:star', [0xffffff, x.b, x.a], 26, { down: true, speed: 220, scale: 0.8 });
    for (const p of x.to) { ring(s, p, 0xcfe8ff, 2.4, 520); burstAt(s, p, 'fx:shard', [0xffffff, 0xcfe8ff], 10, { speed: { min: 120, max: 300 }, gravityY: 300 }); }
    if (x.hostile) s.cameras.main.shake(240, 0.006);
    await wait(s, 480);
  },
  sky_chaos: async (s, x) => { // colours spin round the field
    for (let i = 0; i < 4; i++) s.time.delayedCall(i * 110, () => wash(s, RAINBOW[i % RAINBOW.length], 0.14, 260));
    for (let i = 0; i < 10; i++) {
      const p = { x: rnd(W(s) * 0.1, W(s) * 0.9), y: rnd(H(s) * 0.3, H(s) * 0.62) };
      s.time.delayedCall(i * 60, () => orbit(s, p, 3, 600));
    }
    if (x.hostile) s.cameras.main.shake(300, 0.005);
    await wait(s, 520);
  },
  sky_shadow: async (s, x) => { // a tide of shadow rises over the field
    const r = s.add.rectangle(W(s) / 2, H(s) / 2, W(s), H(s), 0x2a1a4a, 1).setDepth(-6).setAlpha(0);
    s.tweens.add({ targets: r, alpha: 0.36, duration: 240, yoyo: true, hold: 420, onComplete: () => r.destroy() });
    sweepBand(s, 0x4a2f8f, { alpha: 0.4, h: 170, y: H(s) * 0.56, ms: 760, right: true });
    weather(s, 'fx:dot', [0x9fa8ff, 0x4a55c8, 0x2a1a4a], 20, { down: true, speed: 220 });
    for (let i = 0; i < 4; i++) {
      const p = { x: rnd(W(s) * 0.12, W(s) * 0.88), y: rnd(H(s) * 0.4, H(s) * 0.6) };
      s.time.delayedCall(i * 100, () => { glow(s, p, x.b, 1.8, 420); ring(s, p, x.a, 2, 460); });
    }
    await wait(s, 520);
  },
};

/** play one skill's own effect: its composition, plus its big scene when it hits (or blesses) everyone */
async function playSpec(s: Phaser.Scene, spec: NonNullable<(typeof SKILL_FX)[string]>, from: Pt, to: Pt[], el: string, o: { dir: number; tier: number; hostile: boolean }) {
  const n = Math.max(1, (spec.n ?? 1) * (1 + 0.15 * Math.max(0, o.tier - 1)));
  const x: FxCtx = { from, to, dir: o.dir, a: spec.a, b: spec.b, g: spec.g, n, tier: o.tier, hostile: o.hostile, el };
  glow(s, from, spec.a, 1 + 0.12 * n, 320);
  const jobs: Promise<void>[] = [MOTIF[spec.m](s, x)];
  if (spec.s) jobs.push(SCENE_FX[spec.s](s, x));
  if (o.tier >= 3) ring(s, from, spec.b, 1.3, 380);
  await Promise.all(jobs);
}

export const SKILL_FX_NAMES = Object.keys(SKILL_FX);

/** run effect `fx` from the caster to the targets; resolves at impact. `skill`: the skill's id, when the move is a
    skill of the table — its own effect (skillfx-spec.ts) then wins over the generic `fx` look. `shine`: the caster is
    on the player's side, so a plain melee blow also gets its light (the hero skills carry their own) */
export function playFx(scene: Phaser.Scene, fx: string, from: Pt, targets: Pt[], element: string, opt: { heavy?: boolean; shine?: boolean; tier?: number; hostile?: boolean; skill?: string } = {}): Promise<void> {
  const c = EL_COLOR[element] ?? 0xffffff;
  const to = targets.length ? targets : [from], dir = (targets[0]?.x ?? from.x) >= from.x ? 1 : -1;
  const tier = opt.tier ?? 0;
  // every skill of the table has an effect of its own: its composition, and a big scene when it goes at everyone
  const spec = opt.skill ? SKILL_FX[opt.skill] : undefined;
  if (spec) { makeSkillTextures(scene); return playSpec(scene, spec, from, to, element, { dir, tier, hostile: !!opt.hostile }); }
  // a skill with a level gets the tier layer around its own effect: more and bigger the higher the level
  const tiered = (run: () => Promise<void>) => (tier > 0 ? tierLayer(scene, from, to, c, tier, !!opt.hostile, run, TCOLOR[fx]) : run());
  const own = TFX[fx] ?? HFX[fx];
  if (own) { makeSkillTextures(scene); return tiered(() => own(scene, from, to, c, { ...opt, dir })); }
  const pf = PIXEL ? PFX[fx] ?? (FX[fx] ? undefined : PFX.pounce) : undefined; // petals and bubbles keep the drawn ones
  const f = pf && (PFX_SHEETS[fx] ?? ['circle_white', 'claw']).every(n => hasSheet(scene, n)) ? pf : FX[fx] ?? FX.pounce;
  if (opt.shine && MELEE_FX.includes(fx)) shine(scene, to, c, dir);
  if (tier > 0) makeSkillTextures(scene);
  return tiered(() => f(scene, from, to, c, { ...opt, dir }));
}
export const FX_NAMES = [...Object.keys(FX), ...Object.keys(HFX), ...Object.keys(TFX)];
