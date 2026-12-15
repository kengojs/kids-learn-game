import type Phaser from 'phaser';
import type { RegionState } from '../core/progress/save';

// Gates in spectrum order. The last three stones are recovered together at the summit.
const stones = [0xf04c55, 0xff973b, 0xffdb48, 0x42ce80, 0x43bcff, 0x525bc8, 0xba74ef];
export function valleyColors(rs?: RegionState) {
  return [2, 7, 3, 6, 4, 7, 7].map((gate, i) => rs?.cleared || rs?.wins['rv_b' + gate] ? stones[i] : 0);
}

export function paintValley(bg: Phaser.GameObjects.Image, rs?: RegionState) {
  const missing = valleyColors(rs).filter(c => !c).length;
  if (missing && 'gl' in bg.scene.game.renderer) {
    bg.enableFilters();
    bg.filters!.internal.addColorMatrix().colorMatrix.grayscale(missing / stones.length);
  }
  return bg;
}

export function rainbowArc(g: Phaser.GameObjects.Graphics, x: number, y: number) {
  stones.forEach((color, i) => g.lineStyle(14, color, .76).beginPath().arc(x, y, 440 - i * 14, Math.PI, Math.PI * 2).strokePath());
  return g;
}
