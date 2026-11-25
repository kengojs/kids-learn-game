/* Spliced equipment frames (GDD §7.6): every equipment card, slot, list row and reveal is framed by its quality's kit
   of GPT-drawn pieces (tools/art-gen/gen_frames.py → public/assets/gear/, sizes in gear-art.ts):
   - the corner is mirrored into all four corners and the edge strip is tiled (mirrored, so no seam) along the four
     edges, so one kit makes a frame of any size; the result is cached as a canvas texture per tier and size;
   - plain (white / green / blue / purple) is pale silver tinted to the quality colour; 套装 has vines and leaves,
     橙装 gold filigree, 红装 crimson and black iron;
   - special tiers add gem studs, a crest on top (cards and reveals) and a little life: a gold glint running along the
     top (orange), embers rising (red), green twinkles at the corners (set).
   When the pieces are not loaded (code-drawn look, ?px=0), the old code-drawn card is the fallback. */
import Phaser from 'phaser';
import { GEAR_ART } from './gear-art';
import { RES } from './hdart';
import { C, cardShape } from './kit';
import { gearTier, frameScale, studSpots, type GearTier } from './gearlayout';
import { qualityColor } from '../scenes/common';

/** the inside colour of each kit's card: paper, a fresh green, warm gold cream, a soft rose */
const FILL: Record<GearTier, number> = { plain: C.surface, set: 0xeefbe6, orange: 0xfff5dc, red: 0xffeee8 };
/** the stroke of the code-drawn fallback */
const STROKE: Record<GearTier, number> = { plain: C.line, set: 0x3fa860, orange: 0xe8a21c, red: 0xc8323c };

const img = (scene: Phaser.Scene, key: string) => scene.textures.get(key).getSourceImage() as HTMLImageElement;

/** the frame (corners and tiled edges, inside left clear) wa × ha art px, built once per tier and size */
function frameTexture(scene: Phaser.Scene, tier: GearTier, wa: number, ha: number): string {
  const key = `gf:${tier}:${wa}x${ha}`;
  if (scene.textures.exists(key)) return key;
  const a = GEAR_ART[tier], corner = img(scene, `gear:${tier}_corner`), edge = img(scene, `gear:${tier}_edge`);
  const ct = scene.textures.createCanvas(key, wa, ha)!, ctx = ct.getContext();
  ctx.imageSmoothingEnabled = false;
  // the top edge strip from x = C to len − C, every other copy mirrored so the joins match
  const strip = (len: number) => {
    let x = a.C, flip = false;
    while (x < len - a.C) {
      const n = Math.min(a.edge, len - a.C - x);
      ctx.save();
      if (flip) { ctx.translate(x + n, 0); ctx.scale(-1, 1); ctx.drawImage(edge, a.edge - n, 0, n, a.T, 0, 0, n, a.T); }
      else ctx.drawImage(edge, 0, 0, n, a.T, x, 0, n, a.T);
      ctx.restore();
      x += n; flip = !flip;
    }
  };
  const at = (f: () => void) => { ctx.save(); f(); ctx.restore(); };
  at(() => strip(wa));                                                                          // top
  at(() => { ctx.translate(0, ha); ctx.scale(1, -1); strip(wa); });                            // bottom
  at(() => { ctx.translate(0, ha); ctx.rotate(-Math.PI / 2); strip(ha); });                    // left
  at(() => { ctx.translate(wa, 0); ctx.scale(-1, 1); ctx.translate(0, ha); ctx.rotate(-Math.PI / 2); strip(ha); }); // right
  for (const [fx, fy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]])
    at(() => { ctx.translate(fx < 0 ? wa : 0, fy < 0 ? ha : 0); ctx.scale(fx, fy); ctx.drawImage(corner, 0, 0); });
  ct.refresh();
  ct.setFilter(Phaser.Textures.FilterMode.NEAREST);
  return key;
}

export type GearFrameOpts = {
  /** how many game px one art px is drawn (made smaller for small boxes); default 2 */
  k?: number;
  /** the crest on the middle of the top edge (special tiers; cards and reveals) */
  crest?: boolean;
  /** gem studs along the edges (default: special tiers) */
  studs?: boolean;
  /** 'full': glint / embers / twinkles; 'lite': only the studs glint now and then; 'none' (default 'lite') */
  fx?: 'full' | 'lite' | 'none';
  /** the inside colour (default the kit's own); null leaves the inside clear */
  fill?: number | null;
};

/** a w × h frame for an equipment piece of `quality`, centred on (0, 0) in a container (setSize w × h)
 *  @example c.add(gearFrame(this, e.quality, 360, 104, { k: 1 })) */
export function gearFrame(scene: Phaser.Scene, quality: string, w: number, h: number, opts: GearFrameOpts = {}) {
  const tier = gearTier(quality), a = GEAR_ART[tier], special = tier !== 'plain';
  const c = scene.add.container(0, 0).setSize(w, h);
  const fill = opts.fill === undefined ? FILL[tier] : opts.fill;
  if (!a || !scene.textures.exists(`gear:${tier}_corner`) || !scene.textures.exists(`gear:${tier}_edge`)) {
    c.add(cardShape(scene, w, h, 18, fill ?? C.surface, tier === 'plain' && quality !== 'white' ? qualityColor(quality) : STROKE[tier], { strokeW: special ? 4 : 3, shadow: 0 }));
    return c;
  }
  const s = frameScale(a.C, w, h, opts.k ?? 2, RES), band = a.T * s;
  if (fill !== null) c.add(scene.add.graphics().fillStyle(fill, 1).fillRoundedRect(-w / 2 + band / 2, -h / 2 + band / 2, w - band, h - band, Math.min(10, band)));
  const frame = scene.add.image(0, 0, frameTexture(scene, tier, Math.round(w / s), Math.round(h / s))).setScale(s);
  if (tier === 'plain' && quality !== 'white') frame.setTint(qualityColor(quality));
  c.add(frame);
  const studs: Phaser.GameObjects.Image[] = [];
  if ((opts.studs ?? special) && a.stud && scene.textures.exists(`gear:${tier}_stud`))
    for (const p of studSpots(w, h, band)) { const st = scene.add.image(p.x, p.y, `gear:${tier}_stud`).setScale(s); studs.push(st); c.add(st); }
  if (opts.crest && special && a.crest && scene.textures.exists(`gear:${tier}_crest`))
    c.add(scene.add.image(0, -h / 2 + band * 0.4, `gear:${tier}_crest`).setOrigin(0.5, 0.8).setScale(s));
  const fx = opts.fx ?? 'lite', tweened: Phaser.GameObjects.GameObject[] = [];
  if (special && fx !== 'none' && studs.length) { // a stud glints now and then
    const glint = scene.add.image(0, 0, 'fx:star').setScale(0.4).setAlpha(0).setTint(0xffffff);
    c.add(glint); tweened.push(glint);
    scene.tweens.add({ targets: glint, alpha: { from: 0, to: 1 }, scale: { from: 0.15, to: 0.5 }, angle: 90, duration: 380, yoyo: true,
      repeat: -1, repeatDelay: 1400 + Math.random() * 900, onRepeat: () => { const p = studs[Math.floor(Math.random() * studs.length)]; glint.setPosition(p.x - 2, p.y - 3); } });
    glint.setPosition(studs[0].x - 2, studs[0].y - 3);
  }
  if (special && fx === 'full') {
    if (tier === 'orange') { // a gold glint runs along the top edge
      const run = scene.add.image(-w / 2 + band, -h / 2 + band / 2, 'fx:star').setTint(0xfff1a8).setScale(0.7).setAlpha(0.95);
      c.add(run); tweened.push(run);
      scene.tweens.add({ targets: run, x: w / 2 - band, angle: 360, duration: 1500, repeat: -1, repeatDelay: 900, ease: 'Sine.inOut' });
    } else if (tier === 'red') { // embers rise from the bottom edge
      const p = scene.add.particles(0, h / 2 - band, 'fx:dot', {
        x: { min: -w / 2 + band, max: w / 2 - band }, speedY: { min: -70, max: -30 }, speedX: { min: -12, max: 12 },
        scale: { start: 0.35, end: 0 }, alpha: { start: 0.9, end: 0 }, lifespan: Math.min(1800, h * 9), tint: [0xff8a3d, 0xffc04d, 0xe8323c], frequency: 160,
      });
      c.add(p);
    } else { // green twinkles at the corners
      const tw = scene.add.image(0, 0, 'fx:star').setTint(0xd8ffb0).setScale(0.4).setAlpha(0);
      c.add(tw); tweened.push(tw);
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => ({ x: x * (w / 2 - band), y: y * (h / 2 - band) }));
      let i = 0;
      tw.setPosition(corners[0].x, corners[0].y);
      scene.tweens.add({ targets: tw, alpha: { from: 0, to: 1 }, scale: { from: 0.2, to: 0.6 }, duration: 420, yoyo: true, repeat: -1, repeatDelay: 500,
        onRepeat: () => { i = (i + 1) % 4; tw.setPosition(corners[i].x, corners[i].y); } });
    }
  }
  c.once('destroy', () => scene.tweens.killTweensOf(tweened));
  return c;
}
