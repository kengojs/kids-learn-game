/* Grumbo, the grumpy rain cloud boss, drawn with Graphics so it can change mood: grumpy → meh → happy. */
import Phaser from 'phaser';
import { C } from './kit';

export type Mood = 'grumpy' | 'meh' | 'happy';

export class Grumbo extends Phaser.GameObjects.Container {
  private g: Phaser.GameObjects.Graphics;
  mood: Mood = 'grumpy';
  constructor(scene: Phaser.Scene, x: number, y: number, private s = 1, mood: Mood = 'grumpy') {
    super(scene, x, y);
    this.g = scene.add.graphics();
    this.add(this.g);
    this.setMood(mood);
    this.setSize(200 * s, 140 * s);
    scene.add.existing(this);
  }
  setMood(m: Mood) {
    this.mood = m;
    const g = this.g.clear(), s = this.s;
    const P = (x: number, y: number) => [(x - 100) * s, (y - 75) * s] as const;
    g.fillStyle(m === 'happy' ? C.cloud : C.storm, 1);
    [[60, 80, 38], [100, 58, 46], [146, 80, 36]].forEach(([x, y, r]) => g.fillCircle(...P(x, y), r * s));
    g.fillRoundedRect(...P(38, 78), 128 * s, 44 * s, 22 * s);
    if (m === 'happy') g.lineStyle(2 * s, C.line, 1).strokeRoundedRect(...P(38, 78), 128 * s, 44 * s, 22 * s);
    const ink = C.stormInk;
    g.lineStyle(6 * s, ink, 1).fillStyle(ink, 1);
    const curve = (x1: number, y1: number, cx: number, cy: number, x2: number, y2: number) => {
      const c = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(...P(x1, y1)), new Phaser.Math.Vector2(...P(cx, cy)), new Phaser.Math.Vector2(...P(x2, y2)));
      c.draw(g, 16);
    };
    const line = (x1: number, y1: number, x2: number, y2: number) => g.lineBetween(...P(x1, y1), ...P(x2, y2));
    if (m === 'grumpy') {
      line(64, 62, 88, 72); line(136, 62, 112, 72);
      g.fillCircle(...P(82, 84), 6 * s).fillCircle(...P(118, 84), 6 * s);
      curve(84, 110, 100, 98, 116, 110);
    } else if (m === 'meh') {
      g.fillCircle(...P(82, 80), 6 * s).fillCircle(...P(118, 80), 6 * s);
      line(88, 104, 112, 104);
    } else {
      curve(72, 80, 81, 70, 90, 80); curve(110, 80, 119, 70, 128, 80);
      curve(82, 98, 100, 116, 118, 98);
      g.fillStyle(C.coral, 0.45).fillCircle(...P(68, 98), 9 * s).fillCircle(...P(132, 98), 9 * s);
    }
  }
  /** rainbow behind a happy Grumbo */
  static rainbow(scene: Phaser.Scene, x: number, y: number, s = 1) {
    const g = scene.add.graphics({ x, y });
    [C.coral, C.sun, C.leaf, C.blue].forEach((c, i) => {
      g.lineStyle(10 * s, c, 1).beginPath().arc(0, 40 * s, (100 - i * 12) * s, Math.PI, 0).strokePath();
    });
    return g;
  }
}
