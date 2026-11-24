/* 地宫 backgrounds (GDD §5.8), built in code for every one of the 999 floors from a few small GPT-drawn pieces
   (tools/art-gen/gen_dungeon.py → export_dungeon.py → public/assets/dungeon, sizes in dungeon-art.ts):
     - the wall and floor textures are tiled from a mirrored 2 × 2 copy (so no seam shows) and tinted by the theme;
     - the props (archway, pillars, torches, banners, crystals, mushrooms, rubble) are placed by the floor number, so a
       floor always looks the same and the next one looks different;
     - code adds the light: flickering torch glows, glowing crystals, drifting dust, darker corners, a little darker with depth.
   The theme changes every THEME_FLOORS floors (sandstone → moss → ice → lava → amethyst → gold, then round again). */
import Phaser from 'phaser';
import { DUNGEON_ART } from './dungeon-art';
import { makeRng } from '../core/rng';

const W = 1280, H = 800, K = 2; // pieces are drawn 2x
export { THEME_FLOORS, DUNGEON_THEMES, dungeonTheme, dungeonGloom, type DungeonTheme } from './dungeon-theme';
import { dungeonTheme, dungeonGloom } from './dungeon-theme';

/** queue the pieces on a loader (Boot does it with the other HD art) */
export function queueDungeonArt(load: Phaser.Loader.LoaderPlugin) {
  for (const n of Object.keys(DUNGEON_ART)) load.image('dg:' + n, 'assets/dungeon/' + n + '.png');
}
export const dungeonArtReady = (scene: Phaser.Scene) => scene.textures.exists('dg:wall') && scene.textures.exists('dg:floor');

/** a texture of the piece and its mirror images (2 × 2), so tiling it never shows a seam */
function mirrored(scene: Phaser.Scene, name: string): string {
  const key = 'dgm:' + name;
  if (scene.textures.exists(key)) return key;
  const src = scene.textures.get('dg:' + name).getSourceImage() as HTMLImageElement, w = src.width, h = src.height;
  const ct = scene.textures.createCanvas(key, w * 2, h * 2)!, ctx = ct.getContext();
  ctx.imageSmoothingEnabled = false;
  for (const [fx, fy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    ctx.save(); ctx.translate(fx < 0 ? w * 2 : 0, fy < 0 ? h * 2 : 0); ctx.scale(fx, fy); ctx.drawImage(src, 0, 0); ctx.restore();
  }
  ct.refresh(); ct.setFilter(Phaser.Textures.FilterMode.NEAREST);
  return key;
}

/** Draws floor `floor`'s dungeon behind a scene (depth −8 … −6) and returns its container, or null when the pieces
    are not loaded (the caller keeps its old background). `wallH`: where the back wall meets the floor (game px); `keepClear`: x ranges where nothing stands at the foot of
    the wall (the battle keeps the hero and pet's spot clear). */
export function dungeonBackground(scene: Phaser.Scene, floor: number, opts: { wallH?: number; depth?: number; keepClear?: [number, number][] } = {}): Phaser.GameObjects.Container | null {
  if (!dungeonArtReady(scene)) return null;
  const t = dungeonTheme(floor), r = makeRng(floor * 7349 + 11), wallH = opts.wallH ?? 300;
  const c = scene.add.container(0, 0).setDepth(opts.depth ?? -8);
  const has = (n: string) => scene.textures.exists('dg:' + n);
  const prop = (n: string, x: number, y: number, tint?: number, oy = 1) => {
    const i = scene.add.image(x, y, 'dg:' + n).setOrigin(0.5, oy).setScale(K);
    if (tint !== undefined) i.setTint(tint);
    c.add(i); return i;
  };
  const glow = (x: number, y: number, color: number, size: number, flicker: boolean) => {
    if (!scene.textures.exists('fx:glow')) return;
    const g = scene.add.image(x, y, 'fx:glow').setTint(color).setScale(size).setAlpha(0.55).setBlendMode(Phaser.BlendModes.ADD);
    c.add(g);
    scene.tweens.add({ targets: g, alpha: flicker ? { from: 0.4, to: 0.7 } : { from: 0.3, to: 0.6 }, scale: size * (flicker ? 1.12 : 1.06),
      duration: flicker ? 180 + r.int(0, 140) : 1400 + r.int(0, 900), yoyo: true, repeat: -1, ease: 'Sine.inOut', delay: r.int(0, 400) });
  };

  // wall and floor, tiled from mirrored copies; each floor starts the pattern at its own place
  const wall = scene.add.tileSprite(0, 0, W, wallH, mirrored(scene, 'wall')).setOrigin(0, 0).setTileScale(K, K).setTint(t.wall);
  wall.tilePositionX = r.int(0, 191);
  const ground = scene.add.tileSprite(0, wallH, W, H - wallH, mirrored(scene, 'floor')).setOrigin(0, 0).setTileScale(K, K).setTint(t.floor);
  ground.tilePositionX = r.int(0, 191);
  const shade = scene.add.graphics();
  // the floor is darker far away (near the wall); a dark skirting where wall meets floor
  for (let i = 0; i < 8; i++) shade.fillStyle(0x140c26, 0.32 - i * 0.04).fillRect(0, wallH + i * 14, W, 14);
  shade.fillStyle(0x140c26, 0.55).fillRect(0, wallH - 6, W, 8);
  c.add([wall, ground, shade]);

  // the archway: the way down, somewhere in the middle third
  const archX = W / 2 + r.int(-180, 180);
  if (has('arch')) prop('arch', archX, wallH + 2, t.wall);
  const archHalf = has('arch') ? (DUNGEON_ART.arch[0] * K) / 2 + 30 : 60;
  // pillars at both ends, and sometimes a pair flanking the arch
  if (has('pillar')) {
    const pw = (DUNGEON_ART.pillar[0] * K) / 2;
    [pw + 6, W - pw - 6].forEach(x => prop('pillar', x, wallH + 10, t.wall));
    if (r.chance(0.5)) [archX - archHalf - 20, archX + archHalf + 20].forEach(x => { if (x > 220 && x < W - 220) prop('pillar', x, wallH + 10, t.wall); });
  }
  // spots along the wall away from the arch and the end pillars
  const clear = opts.keepClear ?? [];
  const spots = (n: number, margin: number, avoid: [number, number][] = []) => {
    const out: number[] = [];
    for (let k = 0; k < 40 && out.length < n; k++) {
      const x = r.int(170, W - 170);
      if (Math.abs(x - archX) < archHalf + margin || out.some(o => Math.abs(o - x) < margin * 2) || avoid.some(([a, b]) => x > a - margin && x < b + margin)) continue;
      out.push(x);
    }
    return out;
  };
  // banners hang from the top of the wall
  // banners and torches share the wall: each keeps clear of the ones already hung
  const hung: [number, number][] = [];
  const hang = (n: number, margin: number) => { const xs = spots(n, margin, hung); xs.forEach(x => hung.push([x - margin, x + margin])); return xs; };
  if (has('banner')) for (const x of hang(r.int(1, 2), 70)) prop('banner', x, 0, t.cloth, 0);
  // torches on the wall, each with a flickering glow
  if (has('torch')) for (const x of hang(r.int(2, 3), 50)) {
    const y = wallH - 120;
    prop('torch', x, y + DUNGEON_ART.torch[1], undefined);
    glow(x, y + 10, t.flame, 1.6, true);
  }
  // things at the foot of the wall: crystals glow in the theme's colour, mushrooms softly, rubble not at all
  const foot: [string, number][] = [['crystals', r.int(1, 3)], ['mushrooms', r.int(0, 2)], ['rubble', r.int(1, 2)]];
  for (const [n, count] of foot) if (has(n)) for (const x of spots(count, 50, clear)) {
    const y = wallH + r.int(4, 18);
    prop(n, x, y, n === 'rubble' ? t.wall : t.glow);
    if (n !== 'rubble') glow(x, y - DUNGEON_ART[n][1], t.glow, n === 'crystals' ? 1.3 : 0.8, false);
  }

  // dust motes drifting up through the light
  for (let i = 0; i < 18; i++) {
    const d = scene.add.rectangle(r.int(0, W), r.int(wallH - 120, H), 3, 3, t.glow).setAlpha(0);
    c.add(d);
    scene.tweens.add({ targets: d, y: d.y - r.int(60, 160), x: d.x + r.int(-40, 40), alpha: { from: 0, to: 0.7 }, duration: 3000 + r.int(0, 3000), yoyo: true, repeat: -1, delay: r.int(0, 3000) });
  }
  // darker corners (a cheap vignette) and the deeper-is-darker gloom
  const v = scene.add.graphics();
  for (let i = 0; i < 10; i++) {
    const a = 0.05, inset = i * 22;
    v.fillStyle(0x0b0618, a).fillRect(0, 0, W, inset + 22).fillRect(0, H - inset - 22, W, inset + 22).fillRect(0, 0, inset + 22, H).fillRect(W - inset - 22, 0, inset + 22, H);
  }
  v.fillStyle(0x0b0618, dungeonGloom(floor)).fillRect(0, 0, W, H);
  c.add(v);
  return c;
}
