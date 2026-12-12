/* 头像 (2026-12-12, user: new pretty little portraits the child picks for themself, shown in the team bar, the team
   lobby and friend lists in place of the old cut-out head). The list is config `faces` ({ id, name }); each picture is
   public/assets/faces/<id>.png (made with the LAN tela service and cut round, design/ASSETS.md). A player who has not picked one, or a
   face whose picture is missing, shows their hero's pixel head as before. */
import Phaser from 'phaser';
import { C, art } from './kit';
import { pixelHead } from './pixel';
import { cfg } from '../core/data/content';

/** the portraits a child can pick (config faces) */
export const faceList = (): { id: string; name: string }[] => cfg().faces ?? [];
/** the texture key of a face picture */
export const faceKey = (id: string) => 'face:' + id;
/** queue every face picture (hdart preload) */
export function loadFaces(scene: Phaser.Scene) {
  for (const f of faceList()) if (!scene.textures.exists(faceKey(f.id))) scene.load.image(faceKey(f.id), 'assets/faces/' + f.id + '.png');
}

/** a round portrait: the chosen face, else the hero look's pixel head (`look`), else a child emoji. `size` = diameter. */
export function faceArt(scene: Phaser.Scene, x: number, y: number, face: string | undefined, size: number, look?: string): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  c.add(scene.add.circle(0, 0, size / 2 + 2, C.surface).setStrokeStyle(3, C.line));
  if (face && scene.textures.exists(faceKey(face))) {
    const img = scene.add.image(0, 0, faceKey(face));
    // the pictures are cut round when they are imported (tools/art-gen/faces_round.py), so no mask is needed
    img.setScale(size / Math.max(img.width, img.height));
    c.add(img);
  } else {
    const hk = look ? pixelHead(scene, look) : '';
    c.add(hk ? scene.add.image(0, 0, hk).setScale(size * 0.92 / scene.textures.get(hk).getSourceImage().width) : art(scene, 0, 0, '🧒', size * 0.8));
  }
  return c.setSize(size, size);
}
