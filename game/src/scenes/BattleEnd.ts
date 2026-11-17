/* After a battle: rewards and level-ups on a win; on a loss, no penalty and a pointer to training or review. */
import Phaser from 'phaser';
import { C, W, H, Button, art, text, cardShape } from '../ui/kit';
import { confetti, burst } from '../ui/fx';
import { sfx, music } from '../core/audio';
import { enter, go, gainsText } from './common';
import type { Gains } from '../core/progress/adventure';
import { G } from '../core/data/content';
import { S } from '../core/progress/save';
import { chapterStep, chapterScene } from '../story/story';
import { heroMax, heroNow, type AfterBattle } from '../core/progress/vitals';
import { cfg } from '../core/data/content';

export class BattleEndScene extends Phaser.Scene {
  constructor() { super('BattleEnd'); }
  create(d: { win: boolean; gains?: Gains; vit?: AfterBattle; battle: string; advanced?: boolean; answered: number; correct: number }) {
    enter(this);
    music.stop();
    if (d.win) sfx.win(); else sfx.lose();
    if (d.win && d.gains?.gold) this.time.delayedCall(1500, () => sfx.coin());
    if (d.win && (d.gains?.levelUp || d.gains?.pets?.some(p => p.to > p.from))) this.time.delayedCall(2000, () => sfx.levelUp());
    // the village tune comes back after the fanfare
    this.time.delayedCall(4200, () => music.play('village'));
    const box = this.add.container(W / 2, H / 2 - 20);
    box.setScale(0.85).setAlpha(0); this.tweens.add({ targets: box, scale: 1, alpha: 1, duration: 260, ease: 'Back.out' });
    box.add(cardShape(this, 900, 560, 34, C.surface, C.line, { strokeW: 3 }));
    if (d.win) { // slow-turning light rays behind the trophy
      const rays = this.add.graphics();
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; rays.fillStyle(C.sun, 0.22).fillTriangle(0, 0, Math.cos(a - 0.12) * 190, Math.sin(a - 0.12) * 190, Math.cos(a + 0.12) * 190, Math.sin(a + 0.12) * 190); }
      rays.setPosition(0, -200); box.add(rays);
      this.tweens.add({ targets: rays, angle: 360, duration: 14000, repeat: -1 });
    }
    const trophy = art(this, 0, -200, d.win ? '🏆' : '🌧️', 110);
    box.add(trophy);
    trophy.y = -420; trophy.setAlpha(0);
    this.tweens.add({ targets: trophy, y: -200, alpha: 1, duration: 520, ease: 'Bounce.out', delay: 120 });
    if (d.win) this.time.delayedCall(560, () => burst(this, W / 2, H / 2 - 220, 22));
    const head = text(this, 0, -110, d.win ? '胜利！' : '这次没打赢', 52, { display: true, color: d.win ? C.leaf : C.muted }).setStroke('#ffffff', 8);
    box.add(head); head.setScale(0); this.tweens.add({ targets: head, scale: 1, duration: 380, ease: 'Back.out', delay: 380 });
    box.add(text(this, 0, -60, `答题 ${d.answered} 道，答对 ${d.correct} 道`, 22, { color: C.muted }));
    // what happened to HP/MP: blessing, gourd, level-up, or nothing (they carry over)
    if (d.vit) {
      const s = S(), now = heroNow(s), max = heroMax(s), full = now.hp >= max.hp && now.mp >= max.mp;
      const line = d.vit.blessed ? `🌟 新手祝福：体力和魔力已经回满（${cfg().blessLevel} 级前每场都有）`
        : d.gains?.levelUp ? '⬆️ 升级了：体力和魔力回满！'
        : d.vit.poolUsed ? `🍯 回春葫芦补了 ${d.vit.poolUsed} 点，还剩 ${d.vit.poolLeft}`
        : full ? '' : `❤️ ${now.hp}/${max.hp}　🔷 ${now.mp}/${max.mp}　体力魔力不会自己恢复：喝药，或者买「回春葫芦」`;
      if (line) box.add(text(this, 0, 150, line, 17, { color: d.vit.blessed || d.gains?.levelUp || d.vit.poolUsed ? C.leaf : C.coral, weight: 800, wrap: 840 }));
    }
    if (d.win && d.gains) {
      const g = d.gains;
      confetti(this);
      box.add(text(this, 0, -14, (g.first ? '首次通关！ ' : '') + gainsText(g), 24, { wrap: 820, weight: 800 }));
      // exp is per receiver and drops when it is above the monsters' level
      const cut = (got: number, full: number) => (full > 0 && got < full * 0.995 ? `（等级比怪物高，只拿到 ${Math.round((got / full) * 100)}%）` : '');
      const heroCut = cut(g.exp, g.expFull ?? g.exp);
      if (heroCut) box.add(text(this, 0, 22, `${S().profile?.heroName ?? '勇者'}经验${heroCut}`, 17, { color: C.coral, weight: 800 }));
      if (g.pets?.length) box.add(text(this, 0, 112, g.pets.map(p => {
        const d = G().common.pets[p.base];
        return `${d.emoji}${d.name} 经验 +${p.exp}${p.to > p.from ? ` ⬆️Lv${p.to}` : ''}${cut(p.exp, p.full) ? ' ↓' + Math.round((p.exp / p.full) * 100) + '%' : ''}`;
      }).join('　'), 19, { wrap: 840, color: C.ink, weight: 800 }));
      if (g.levelUp) box.add(text(this, 0, 64, `⬆️ 冒险等级 ${g.levelUp.from} → ${g.levelUp.to}` + (g.levelUp.skills.length ? `　学会新技能：${g.levelUp.skills.map(s => G().common.skills[s].name).join('、')}` : ''), 26, { display: true, color: C.dust, wrap: 820 }));
      const story = d.advanced && chapterStep(S().currentRegion) !== 'done';
      const next = chapterScene(S().currentRegion);
      box.add(new Button(this, -170, 200, { label: story ? (next.key === 'Explore' ? '🔍 继续探索' : '📜 继续剧情') : '回村子', w: 280, h: 74, pulse: true, onClick: () => (story ? go(this, next.key, next.data) : go(this, 'Hub')) }));
      box.add(new Button(this, 170, 200, { label: '再打一次', kind: 'alt', w: 240, h: 74, onClick: () => go(this, 'Battle', { battle: d.battle }) }));
    } else {
      box.add(text(this, 0, 20, '不会损失金币和物品。\n可以去野外修炼升级、换上更好的装备，\n或者去「学习」里复习一下古语再来！\n小提示：看清敌人的意图，蓄力时先举护盾，用克制它的属性。', 22, { wrap: 800 }));
      box.add(new Button(this, -170, 200, { label: '回村子', w: 240, h: 74, onClick: () => go(this, 'Hub') }));
      box.add(new Button(this, 170, 200, { label: '再试一次', kind: 'alt', w: 240, h: 74, onClick: () => go(this, 'Battle', { battle: d.battle }) }));
    }
  }
}
