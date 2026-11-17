/* Level clear: stars, new pets, the words scheduled for review. */
import Phaser from 'phaser';
import { C, W, Button, art, text, panel, chip, row, type Sized } from '../ui/kit';
import { confetti } from '../ui/fx';
import { petView } from '../ui/pet';
import { enter, backButton, go } from './common';
import { U, petOf, zoneIndexOf, gymOpen } from '../core/rules';
import { say, sfx } from '../core/audio';

export class ResultScene extends Phaser.Scene {
  constructor() { super('Result'); }
  create(d: { level: number; stars: number; words: string[]; fresh: string[]; coins: number }) {
    enter(this);
    backButton(this, '← 地图', () => go(this, 'Map'));
    const zi = zoneIndexOf(d.level), zone = U.zones[zi];
    const last = d.level === zone.levels[1];
    panel(this, W / 2, 380, 1000, 520);
    art(this, W / 2, 200, last ? '🦊🦆🏡' : '🦊🎉', 110);
    text(this, W / 2, 300, last ? 'You did it!' : 'Level clear!', 56, { display: true });
    const stars = [0, 1, 2].map(i => text(this, W / 2 + (i - 1) * 80, 375, '★', 76, { color: C.sunShade }).setAlpha(0.2));
    for (let i = 0; i < d.stars; i++) {
      this.time.delayedCall(700 + i * 380, () => { stars[i].setAlpha(1).setScale(0.3); this.tweens.add({ targets: stars[i], scale: 1, duration: 400, ease: 'Back.out' }); sfx.star(i); });
    }
    if (d.coins) { const cc = chip(this, W / 2, 430, `🪙 +${d.coins} 金币`, 'gold'); cc.setAlpha(0); this.time.delayedCall(1800, () => { cc.setAlpha(1); sfx.pop(); }); }
    if (d.fresh.length) {
      const items: Sized[] = [text(this, 0, 0, '新伙伴', 24, { color: C.muted }), ...d.fresh.map(w => petView(this, 0, 0, w, 96))];
      row(items, 24, W / 2);
      items.forEach(o => (o as unknown as Phaser.GameObjects.Components.Transform).setY?.(480));
      text(this, W / 2, 580, d.fresh.map(w => petOf(w).name).join('、') + ' 住进了宠物农场！去草丛对战能升级，明天回来复习还能喂经验。', 22, { color: C.muted });
    } else {
      const items: Sized[] = [text(this, 0, 0, '复习计划', 24, { color: C.muted }), chip(this, 0, 0, d.words.join(' · ') || '这些单词已经在复习里了', 'wait')];
      row(items, 16, W / 2);
      items.forEach(o => (o as unknown as Phaser.GameObjects.Components.Transform).setY?.(480));
      text(this, W / 2, 560, last ? `${zone.zh}的关卡都过完了！去挑战道馆吧。` : '过关！这些单词明天会来找你复习。', 22, { color: C.muted });
    }
    const btns: Button[] = [new Button(this, 0, 712, { label: '回地图', kind: 'alt', w: 180, onClick: () => go(this, 'Map') })];
    if (d.fresh.length || last) btns.push(new Button(this, 0, 712, { label: '去农场', kind: 'alt', w: 180, onClick: () => go(this, 'Farm') }));
    if (!last) btns.push(new Button(this, 0, 712, { label: '下一关', w: 200, pulse: true, onClick: () => go(this, 'Level', { mode: 'level', level: d.level + 1 }) }));
    else if (zone.gym && gymOpen(zi)) btns.push(new Button(this, 0, 712, { label: '挑战道馆', w: 220, pulse: true, onClick: () => go(this, 'Team', { opp: { kind: 'trainer', zone: zi, id: zone.gym } }) }));
    row(btns as unknown as Sized[], 24, W / 2);
    sfx.win(); confetti(this);
    this.time.delayedCall(400, () => say(last ? 'You did it!' : 'Level clear!', d.fresh.map(w => `Hello, ${petOf(w).name}!`)));
  }
}
