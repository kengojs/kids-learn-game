/* Living gear (GDD §7.7, 2026-12-12): code layers round the drawn pictures, so the icons themselves stay clean.
   - iconFx: the layers of one equipment icon by quality — blue a soft breathing glow; purple adds a twinkle; 套装 a
     green-gold glow with twinkles; orange a golden glow, a shine sweeping across and gold sparkles; red a flickering
     crimson glow with embers rising. White and green have none.
   - heroAura: the glow round the hero for a whole outfit (core/forge/aura.ts): a set in its school's colour (a turning
     ring at the feet, motes rising), all orange (a golden pillar of light, stars rising), all red (flames and embers).
   Everything uses the shared fx textures (fx:glow, fx:star, fx:dot, fx:ring from Boot), and every tween dies with its
   object. */
import Phaser from 'phaser';
import type { Aura } from '../core/forge/aura';
import { EL_COLOR } from './skillfx';

/** the colour of each school's set aura (elements use their element colour) */
const SCHOOL_COLOR: Record<string, number> = { ...EL_COLOR, sword: 0x5aa8ff, blade: 0x2ee6d6, hammer: 0xffb347, bow: 0x8ee05a,
  heavy: 0xffb347, combo: 0x2ee6d6, sweep: 0x5aa8ff, break: 0xffd84a, sleep: 0x9b7bff }; // 套装词条 schools (equipment 3.0 §6)

/** start a tween that is killed when its object is destroyed */
function live(scene: Phaser.Scene, obj: Phaser.GameObjects.GameObject, cfg: Omit<Phaser.Types.Tweens.TweenBuilderConfig, 'targets'>) {
  obj.once('destroy', () => scene.tweens.killTweensOf(obj));
  return scene.tweens.add({ targets: obj, ...cfg });
}

/** a soft glow of colour `tint` that breathes between two alphas (normal blending: the cards are light, where an
    added glow would hardly show) */
function glow(scene: Phaser.Scene, size: number, tint: number, lo: number, hi: number, ms: number, add = false) {
  const g = scene.add.image(0, 0, 'fx:glow').setTint(tint).setScale(size / 64).setAlpha(lo);
  if (add) g.setBlendMode(Phaser.BlendModes.ADD);
  live(scene, g, { alpha: hi, duration: ms, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  return g;
}

/** a star that pops up at a random spot inside the icon now and then */
function twinkle(scene: Phaser.Scene, size: number, tint: number, gap: number) {
  const t = scene.add.image(0, 0, 'fx:star').setTint(tint).setScale(0).setAlpha(0);
  const move = () => t.setPosition((Math.random() - 0.5) * size * 0.7, (Math.random() - 0.5) * size * 0.7);
  move();
  live(scene, t, { alpha: { from: 0, to: 1 }, scale: { from: 0.1, to: size / 150 }, angle: 90, duration: 360, yoyo: true,
    repeat: -1, repeatDelay: gap + Math.random() * gap, delay: Math.random() * gap, onRepeat: move });
  return t;
}

/** small dots that rise and fade from the bottom of a box w × h (embers, motes) */
function rising(scene: Phaser.Scene, w: number, h: number, tints: number[], every: number, big = 1) {
  return scene.add.particles(0, h / 2, 'fx:dot', {
    x: { min: -w / 2, max: w / 2 }, speedY: { min: -h * 0.9, max: -h * 0.45 }, speedX: { min: -8, max: 8 },
    scale: { start: Math.max(0.15, w / 400) * big, end: 0 }, alpha: { start: 0.95, end: 0 }, lifespan: 1100, tint: tints, frequency: every,
  });
}

/** the layers of one equipment icon of `quality` at size px: [behind the picture, in front of it] (both may be empty)
 *  @example const [back, front] = iconFx(scene, 'orange', 56); c.add([...back, img, ...front]) */
export function iconFx(scene: Phaser.Scene, quality: string, size: number): [Phaser.GameObjects.GameObject[], Phaser.GameObjects.GameObject[]] {
  if (!scene.textures.exists('fx:glow') || !scene.textures.exists('fx:star')) return [[], []];
  switch (quality) {
    case 'blue': return [[glow(scene, size * 1.2, 0x4a9cff, 0.35, 0.75, 1400)], []];
    case 'purple': return [[glow(scene, size * 1.25, 0xa35cff, 0.45, 0.9, 1200)], [twinkle(scene, size, 0xf0d8ff, 2200)]];
    case 'set': return [[glow(scene, size * 1.25, 0x5cc93a, 0.45, 0.9, 1300)], [twinkle(scene, size, 0xe6ffb0, 1500), twinkle(scene, size, 0xffe58a, 1900)]];
    case 'orange': {
      const shine = scene.add.image(-size * 0.45, -size * 0.45, 'fx:star').setTint(0xfff1a8).setScale(size / 110).setAlpha(0);
      live(scene, shine, { x: size * 0.45, y: size * 0.45, alpha: { from: 0, to: 1 }, angle: 180, duration: 700, yoyo: false,
        repeat: -1, repeatDelay: 1800, ease: 'Sine.inOut', onRepeat: () => shine.setPosition(-size * 0.45, -size * 0.45) });
      return [[glow(scene, size * 1.35, 0xffa51e, 0.6, 1, 1000)], [shine, twinkle(scene, size, 0xffe58a, 1200)]];
    }
    case 'red': return [[glow(scene, size * 1.35, 0xff3b30, 0.55, 1, 260)], [rising(scene, size * 0.7, size * 0.8, [0xff8a3d, 0xffc04d, 0xe8323c], 240)]];
    default: return [[], []];
  }
}

/** the aura round a hero standing in a size px box, centred on (0, 0): `back` goes behind the hero's picture (glow,
    ring at the feet), `front` over it (sparks rising, twinkles), both at the picture's position
 *  @example const a = heroAura(scene, wornAura(save), 160); if (a) box.add([a.back, hero, a.front]) */
export function heroAura(scene: Phaser.Scene, aura: Aura | null, size: number): { back: Phaser.GameObjects.Container; front: Phaser.GameObjects.Container } | null {
  if (!aura || !scene.textures.exists('fx:glow')) return null;
  const back = scene.add.container(0, 0), front = scene.add.container(0, 0), feet = size * 0.42;
  // added light (it brightens whatever is behind, so it reads as light on the warm rooms and the battle fields): a
  // coloured halo, a white core, a thick ring at the feet (two rings, one pulsing out)
  const ring = (col: number, out: boolean) => {
    const r = scene.add.image(0, feet, 'fx:ring').setTint(col).setScale(size * 1.0 / 64, size * 0.32 / 64).setBlendMode(Phaser.BlendModes.ADD);
    if (out) live(scene, r, { alpha: { from: 1, to: 0 }, scaleX: size * 1.6 / 64, scaleY: size * 0.5 / 64, duration: 1300, repeat: -1, ease: 'Sine.out' });
    else live(scene, r, { alpha: { from: 1, to: 0.6 }, duration: 700, yoyo: true, repeat: -1 });
    return r;
  };
  let col: number, sparks: number[];
  if (aura.kind === 'orange') { col = 0xffb020; sparks = [0xfff1a8, 0xffc23a, 0xffffff]; }
  else if (aura.kind === 'red') { col = 0xff2a1e; sparks = [0xff8a3d, 0xffd04d, 0xff3b30]; }
  else { col = SCHOOL_COLOR[aura.school] ?? 0x7ad35a; sparks = [col, 0xffffff]; }
  const beat = aura.kind === 'red' ? 260 : 1000;
  back.add([glow(scene, size, col, 0.75, 1, beat, true).setScale(size * 1.2 / 64, size * 1.6 / 64),
    glow(scene, size, 0xffffff, 0.3, 0.55, beat, true).setScale(size * 0.7 / 64, size * 1.1 / 64), ring(col, false), ring(col, true)]);
  front.add(rising(scene, size * 0.85, size * 1.0, sparks, aura.kind === 'red' ? 60 : 100, 1.6));
  for (let i = 0; i < (aura.kind === 'set' ? 3 : 4); i++) front.add(twinkle(scene, size, aura.kind === 'red' ? 0xffd0a0 : 0xffffff, 700));
  return { back, front };
}
