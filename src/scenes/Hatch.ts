/* 孵蛋 (GDD §8): hatching an egg is a little quiz. The learning engine asks cfg.hatchQuestions of the child's own
   questions in a row; every one must be right. The egg wobbles and cracks a little more with each right answer.
   A wrong answer stops the try: the egg stays in the bag and the child can try again at once. Each answer still
   counts for learning like anywhere else. */
import Phaser from 'phaser';
import { C, W, H, Button, art, text, cardShape, halo } from '../ui/kit';
import { enter, go, backButton, tryAct } from './common';
import { burst, confetti } from '../ui/fx';
import { G, cfg } from '../core/data/content';
import { petRoleTag } from '../core/progress/pets';
import { S } from '../core/progress/save';
import { nextQuestion } from '../core/learn/engine';
import { askQuestion } from '../ui/question';
import { recordAnswer } from './learning';
import { hatchCheck } from '../core/progress/shop';
import { rng, day, now } from '../app';
import { sfx } from '../core/audio';
import { charArt } from '../ui/actor';

type Data = { egg: string };

export class HatchScene extends Phaser.Scene {
  constructor() { super('Hatch'); }
  private egg = '';
  private eggArt!: Phaser.GameObjects.Container;
  private dots: Phaser.GameObjects.Graphics[] = [];
  create(d: Data) {
    this.egg = d.egg;
    enter(this);
    const it = G().common.items[this.egg]; // the pet inside stays a secret until it hatches (GDD §8)
    backButton(this, '← 背包', () => go(this, 'Bag', { tab: 'items' }));
    const chk = hatchCheck(S(), this.egg);
    if (!it || !chk.ok) { text(this, W / 2, H / 2, chk.why, 26, { color: C.muted }); return; }
    const n = cfg().hatchQuestions;
    text(this, W / 2, 44, `🥚 孵化 ${it.name}`, 32, { display: true }).setStroke(halo('#fff8e6'), 6);
    text(this, W / 2, 84, `连续答对 ${n} 道题，蛋里的小伙伴就会出来！答错了蛋还在，可以再来`, 18, { weight: 800, color: C.ink }).setStroke(halo('#fff8e6'), 5);
    this.eggArt = this.add.container(110, 200, [art(this, 0, 0, it.emoji, 110)]).setDepth(5);
    this.dots = [];
    for (let i = 0; i < n; i++) { const g = this.add.graphics().setDepth(20); this.dots.push(g); this.dot(i, 'todo'); }
    void this.run(n);
  }
  private dot(i: number, st: 'todo' | 'now' | 'ok' | 'bad') {
    const n = this.dots.length, g = this.dots[i], x = W / 2 + (i - (n - 1) / 2) * 40, y = 118;
    g.clear().fillStyle(st === 'ok' ? C.leaf : st === 'bad' ? C.coral : st === 'now' ? C.sun : 0xffffff, 1).fillCircle(x, y, st === 'now' ? 11 : 9).lineStyle(2, C.ink, 0.5).strokeCircle(x, y, st === 'now' ? 11 : 9);
  }
  private async run(n: number) {
    let last: string | undefined;
    for (let i = 0; i < n; i++) {
      this.dot(i, 'now');
      const q = nextQuestion(S(), day(), now(), rng, last);
      if (!q) break; // nothing left to ask today: the questions answered so far are enough
      last = q.itemId;
      const t0 = Date.now();
      const a = await askQuestion(this, q, { cx: W / 2 + 60, top: 150, w: 1040, h: 620 });
      await recordAnswer(this, q, a.correct, Date.now() - t0);
      this.dot(i, a.correct ? 'ok' : 'bad');
      if (!a.correct) { void this.finish(false); return; }
      // the egg wobbles a bit more with every right answer
      this.tweens.add({ targets: this.eggArt, angle: { from: -6 - i * 2, to: 6 + i * 2 }, duration: 90, yoyo: true, repeat: 2 });
      sfx.tap();
    }
    void this.finish(true);
  }
  private async finish(allRight: boolean) {
    // the server hatches only when it saw the last hatchQuestions answers right (egg.hatch); a miss changes nothing
    const s = S();
    const r: { ok: boolean; why?: string; pet?: string } = allRight
      ? await tryAct(this, 'egg.hatch', { id: this.egg, allRight: true }) ?? { ok: false }
      : { ok: false };
    if (!this.sys.isActive()) return;
    const L = this.add.container(W / 2, H / 2).setDepth(600);
    L.add(this.add.rectangle(0, 0, W, H, 0x2a160a, 0.35).setInteractive());
    L.add(cardShape(this, 640, 400, 34, C.surface, C.line, { strokeW: 3, wood: true }));
    if (r.ok && r.pet) {
      const pet = G().common.pets[r.pet];
      L.add([charArt(this, 0, -90, pet.id, pet.emoji, 120),text(this, 0, 10, r.why ?? '', 32, { display: true, color: C.leaf }),
        text(this, 0, 46, `${petRoleTag(pet)}　技能「${G().common.skills[pet.skill]?.emoji ?? ''}${G().common.skills[pet.skill]?.name ?? ''}」`, 17, { weight: 800 }),
        text(this, 0, 74, '去宠物页看看它，记得带它出战哦', 18, { color: C.muted })]);
      L.add(new Button(this, -130, 140, { label: '🐾 看宠物', kind: 'go', w: 220, h: 64, onClick: () => go(this, 'Pets') }));
      L.add(new Button(this, 130, 140, { label: '← 背包', kind: 'alt', w: 220, h: 64, onClick: () => go(this, 'Bag', { tab: 'items' }) }));
      confetti(this); burst(this, W / 2, H / 2 - 90, 18); sfx.levelUp();
    } else {
      const left = hatchCheck(s, this.egg).ok;
      L.add([art(this, 0, -90, G().common.items[this.egg].emoji, 110), text(this, 0, 10, '孵化失败了', 32, { display: true, color: C.coral }),
        text(this, 0, 56, '蛋还好好的。再试一次，每道都答对它就会出来！', 18, { color: C.muted, wrap: 560 })]);
      if (left) L.add(new Button(this, -130, 140, { label: '🥚 再孵一次', kind: 'go', w: 220, h: 64, onClick: () => this.scene.restart({ egg: this.egg }) }));
      L.add(new Button(this, left ? 130 : 0, 140, { label: '← 背包', kind: 'alt', w: 220, h: 64, onClick: () => go(this, 'Bag', { tab: 'items' }) }));
    }
  }
}
