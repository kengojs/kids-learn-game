/* Clear: a 5-second "the tale is finished" animation, played once when a region's story is cleared (GDD §10.7).
   It tells the region's own hook in pictures: the grey page gets its colour back, the tale's friends (the hero, the
   region's companion NPCs, the fairy-tale pet) hop in, "The End!" stamps on, then it goes back to the village.
   Everything comes from the region's data (final chapter picture, companions, storyPet), so every new tale gets
   its own version without code. A tap anywhere skips it.
   Usage: go(scene, 'Clear', { region: 'xinxin_meadow' }) */
import Phaser from 'phaser';
import { C, W, H, text, halo } from '../ui/kit';
import { burst, confetti } from '../ui/fx';
import { charArt } from '../ui/actor';
import { enter, go, paintedBackdrop } from './common';
import { sfx, say } from '../core/audio';
import { G, region } from '../core/data/content';
import { S } from '../core/progress/save';
import { clearCast } from '../story/story';

/** the beats of the animation, in ms from the start; END is when it leaves for the village */
const T = { colour: 200, colourMs: 1000, cast: 900, castGap: 220, title: 2300, pet: 3300, END: 5000 };

export class ClearScene extends Phaser.Scene {
  constructor() { super('Clear'); }
  private left = false;

  create(d: { region?: string } = {}) {
    enter(this);
    this.left = false;
    const r = region(d.region ?? S().currentRegion);
    const last = r.chapters[r.chapters.length - 1];
    // the tale's own ending picture (hd bg clear_<region>, drawn with ChatGPT), else its last chapter's picture
    if (!paintedBackdrop(this, `clear_${r.id}`, -11) && last) paintedBackdrop(this, `story_${r.id}_${last.knot}`, -11);

    // 1. the faded page gets its colours back (the tale's hook: the wolf stole the words, the story went grey)
    const grey = this.add.rectangle(W / 2, H / 2, W, H, 0x9a9a9a, 0.82).setDepth(-5);
    const ring = this.add.circle(W / 2, H / 2, 10, 0xffffff, 0.9).setDepth(-4).setScale(0);
    this.tweens.add({ targets: ring, scale: 120, alpha: 0, delay: T.colour, duration: T.colourMs, ease: 'Cubic.out' });
    this.tweens.add({ targets: grey, alpha: 0, delay: T.colour, duration: T.colourMs, ease: 'Sine.inOut' });
    this.time.delayedCall(T.colour, () => sfx.whoosh());

    // 2. the friends hop in one by one along the bottom
    const cast = clearCast(r.id, S()), gap = Math.min(220, (W - 200) / Math.max(1, cast.length));
    cast.forEach((c, i) => {
      const x = W / 2 + (i - (cast.length - 1) / 2) * gap, y = H - 170;
      const body = charArt(this, x, H + 160, c.id, c.emoji, 150).setDepth(5);
      this.tweens.add({ targets: body, y, delay: T.cast + i * T.castGap, duration: 420, ease: 'Back.out',
        onStart: () => sfx.pop(),
        onComplete: () => this.tweens.add({ targets: body, y: y - 22, duration: 260, yoyo: true, repeat: -1, repeatDelay: 380 + i * 60, ease: 'Sine.out' }) });
    });

    // 3. "The End!" stamps on, with the tale's name, and is read aloud
    const head = text(this, W / 2, 250, 'The End!', 96, { display: true, color: C.sunShade }).setStroke(halo('#ffffff'), 12).setDepth(10).setScale(3).setAlpha(0);
    const sub = text(this, W / 2, 345, `《${r.name}》全书完 · 故事的颜色回来了！`, 34, { display: true, color: C.ink }).setStroke(halo('#ffffff'), 8).setDepth(10).setAlpha(0);
    this.time.delayedCall(T.title, () => {
      sfx.stamp();
      say('The End!');
      this.cameras.main.shake(160, 0.006);
      burst(this, W / 2, 250, 26, 20);
      confetti(this, 20);
    });
    this.tweens.add({ targets: head, scale: 1, alpha: 1, delay: T.title, duration: 320, ease: 'Back.out' });
    this.tweens.add({ targets: sub, alpha: 1, y: 335, delay: T.title + 250, duration: 350 });

    // 4. the fairy-tale pet that comes with the finished tale
    const pet = r.storyPet ? G().common.pets[r.storyPet] : undefined;
    if (pet) {
      const line = text(this, W / 2, 420, `🎁 童话伙伴「${pet.emoji} ${pet.name}」加入了队伍！`, 28, { display: true, color: C.leaf }).setStroke(halo('#ffffff'), 7).setDepth(10).setAlpha(0).setScale(0.6);
      this.tweens.add({ targets: line, alpha: 1, scale: 1, delay: T.pet, duration: 300, ease: 'Back.out', onStart: () => sfx.levelUp() });
    }
    const skip = text(this, W - 20, H - 20, '点一下跳过', 18, { color: C.muted }).setOrigin(1, 1).setDepth(10);
    skip.setAlpha(0.7);

    this.time.delayedCall(T.END, () => this.leave());
    this.input.once('pointerdown', () => this.leave());
    this.input.keyboard?.once('keydown', () => this.leave());
  }

  private leave() {
    if (this.left) return;
    this.left = true;
    go(this, 'Hub');
  }
}
