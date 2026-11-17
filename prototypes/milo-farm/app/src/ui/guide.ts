/* Milo, the guide at the bottom of play screens. Uses the Rive character when milo.riv provides the expected
   state machine, otherwise the drawn PNG poses (art/cutout/milo-*.png). */
import Phaser from 'phaser';
import { hop, wobble } from './fx';
import { RiveActor } from './rive';

export type Pose = 'idle' | 'happy' | 'oops' | 'wave' | 'point';

export class Guide {
  readonly root: Phaser.GameObjects.Container;
  private img: Phaser.GameObjects.Image;
  private timer?: Phaser.Time.TimerEvent;
  private rive: RiveActor | null = null;
  constructor(private scene: Phaser.Scene, x: number, y: number, size: number, pose: Pose = 'point') {
    this.root = scene.add.container(x, y);
    this.img = scene.add.image(0, 0, 'art:milo-' + pose);
    this.img.setScale(size / this.img.height);
    this.root.add(this.img);
    scene.tweens.add({ targets: this.img, scaleY: this.img.scaleY * 0.95, scaleX: this.img.scaleX * 1.05, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    RiveActor.tryCreate(scene, x, y, size, 'milo').then(r => {
      if (!r || !this.root.active) { r?.destroy(); return; }
      this.rive = r; this.img.setVisible(false);
      this.root.once('destroy', () => r.destroy());
    });
  }
  pose(p: Pose, back?: Pose) {
    this.img.setTexture('art:milo-' + p);
    this.timer?.remove();
    if (back) this.timer = this.scene.time.delayedCall(1400, () => this.img.active && this.img.setTexture('art:milo-' + back));
  }
  happy() { this.pose('happy', 'point'); hop(this.scene, this.root); this.rive?.fire('correct'); }
  oops() { this.pose('oops', 'point'); wobble(this.scene, this.root); this.rive?.fire('wrong'); }
}
