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

export interface Pt { x: number; y: number }
type Fx = (s: Phaser.Scene, from: Pt, to: Pt[], c: number, opt: { heavy?: boolean; dir: number }) => Promise<void>;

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

/** run effect `fx` from the caster to the targets; resolves at impact */
export function playFx(scene: Phaser.Scene, fx: string, from: Pt, targets: Pt[], element: string, opt: { heavy?: boolean } = {}): Promise<void> {
  const c = EL_COLOR[element] ?? 0xffffff;
  const pf = PIXEL ? PFX[fx] ?? (FX[fx] ? undefined : PFX.pounce) : undefined; // petals and bubbles keep the drawn ones
  const f = pf && (PFX_SHEETS[fx] ?? ['circle_white', 'claw']).every(n => hasSheet(scene, n)) ? pf : FX[fx] ?? FX.pounce;
  const dir = (targets[0]?.x ?? from.x) >= from.x ? 1 : -1;
  return f(scene, from, targets.length ? targets : [from], c, { ...opt, dir });
}
export const FX_NAMES = Object.keys(FX);
