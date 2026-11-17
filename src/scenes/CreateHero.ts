/* Hero creation: pick a look and a name. The name appears in the story ({hero} in Ink). */
import Phaser from 'phaser';
import { C, W, Button, Card, text, cardShape } from '../ui/kit';
import { enter, title, go, toast } from './common';
import { G } from '../core/data/content';
import { S, nowMs, commit } from '../core/progress/save';
import { cfg } from '../core/data/content';

const NAMES = ['小勇', '星星', '豆豆', '乐乐', '安安', '天天', '朵朵', '阳阳'];

export class CreateHeroScene extends Phaser.Scene {
  constructor() { super('CreateHero'); }
  create() {
    enter(this, { region: false });
    title(this, 70, '创建你的勇者', `语灵大陆在召唤你！选一个形象，再起个名字吧。前 ${cfg().trialDays} 天免费体验。`);
    let avatar = G().common.avatars[0].id;
    const cards: Card[] = [];
    G().common.avatars.forEach((a, i) => {
      const x = W / 2 + (i - (G().common.avatars.length - 1) / 2) * 170;
      const c = new Card(this, x, 260, 150, 170, { emoji: a.emoji, size: 96 }, () => {
        avatar = a.id; cards.forEach(k => k.setState('idle')); c.setState('sel');
      });
      text(this, x, 365, a.name, 18, { color: C.muted });
      cards.push(c);
    });
    cards[0].setState('sel');

    // name field: a real <input> so tablets get their own keyboard (Chinese input works)
    this.add.container(W / 2, 450, [cardShape(this, 520, 80, 24, C.surface, C.line, { strokeW: 3 })]);
    const input = document.createElement('input');
    input.maxLength = 8; input.placeholder = '输入名字（最多 8 个字）';
    Object.assign(input.style, { width: '460px', height: '56px', font: '700 28px Nunito, "Microsoft YaHei", sans-serif', border: 'none', outline: 'none', textAlign: 'center', background: 'transparent', color: '#17323a' });
    this.add.dom(W / 2, 450, input);
    NAMES.forEach((n, i) => new Button(this, W / 2 + (i - 3.5) * 120, 540, { label: n, kind: 'ghost', w: 108, h: 44, size: 20, onClick: () => { input.value = n; } }));
    new Button(this, W / 2, 660, {
      label: '出发！', w: 280, h: 80, pulse: true, onClick: () => {
        const name = input.value.trim();
        if (!name) { toast(this, '先给勇者起个名字吧', 'bad'); return; }
        S().profile = { heroName: name, avatar, createdAt: nowMs() };
        commit();
        go(this, 'Placement', { next: 'Story' }); // then pick a grade and find the start
      },
    });
  }
}
