/* World map, one zone at a time: the zone's levels along a path, the wild grass (battles to level up),
   and the gym trainer at the end. Beating a zone's gym opens the next zone. Farm, shop and fusion below. */
import Phaser from 'phaser';
import { C, W, art, text, roundRect, chip, Button, row, type Sized } from '../ui/kit';
import { Grumbo } from '../ui/grumbo';
import { enter, header, go, title, coinPill } from './common';
import {
  U, levelOpen, levelDone, ownedPets, dueWords, petOf, zoneOpen, zoneLevels, wildOpen, gymOpen, trainerWins, currentZone, zoneCleared, recipeCheck,
} from '../core/rules';
import { progress, resetProgress } from '../core/save';
import { sfx } from '../core/audio';

export class MapScene extends Phaser.Scene {
  constructor() { super('Map'); }
  create(d: { zone?: number } = {}) {
    enter(this);
    header(this, () => { resetProgress(); this.scene.restart(); });
    coinPill(this, W - 640, 44);
    const zi = Phaser.Math.Clamp(d.zone ?? currentZone(), 0, U.zones.length - 1), z = U.zones[zi], open = zoneOpen(zi);
    title(this, 120, `${z.emoji} ${z.zh} ${z.name}`, `区域 ${zi + 1} / ${U.zones.length}` + (zoneCleared(z) ? ' · 已通关' : ''));
    if (zi > 0) new Button(this, 150, 140, { label: '◀ ' + U.zones[zi - 1].zh, kind: 'ghost', w: 200, h: 50, onClick: () => this.scene.restart({ zone: zi - 1 }) });
    if (zi < U.zones.length - 1) new Button(this, W - 150, 140, { label: U.zones[zi + 1].zh + ' ▶', kind: 'ghost', w: 200, h: 50, onClick: () => this.scene.restart({ zone: zi + 1 }) });

    const levels = zoneLevels(z);
    const n = levels.length + 2;
    const gap = Math.min(220, 1000 / (n - 1)), x0 = W / 2 - (gap * (n - 1)) / 2;
    const pos = (i: number) => ({ x: x0 + i * gap, y: i % 2 ? 380 : 320 });
    const path = this.add.graphics();
    path.fillStyle(C.surface, 0.8);
    for (let i = 0; i < n - 1; i++) {
      const a = pos(i), b = pos(i + 1);
      for (let t = 0.2; t < 0.85; t += 0.13) path.fillCircle(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 6);
    }
    const lock = () => art(this, 0, 0, '🔒', 46).setAlpha(0.5);
    const here = levels.find(i => !levelDone(i));
    levels.forEach((lv, k) => {
      const { x, y } = pos(k), lo = levelOpen(lv), done = levelDone(lv), L = U.levels[lv];
      this.node(x, y, {
        fill: !lo ? C.surface : done ? C.leafSoft : C.sun, shade: !lo ? C.line : done ? C.leaf : C.sunShade,
        icon: lo ? art(this, 0, 0, L.icon, 54) : lock(),
        title: `${lv + 1}. ${L.title}`, sub: L.zh, stars: done ? '★'.repeat(progress.stars[lv]) + '☆'.repeat(3 - progress.stars[lv]) : '',
        here: lv === here && lo, onTap: () => (lo ? go(this, 'Level', { mode: 'level', level: lv }) : sfx.bad()),
      });
    });
    // wild grass
    {
      const { x, y } = pos(levels.length), wo = wildOpen(zi);
      this.node(x, y, {
        fill: wo ? C.leafSoft : C.surface, shade: wo ? C.leaf : C.line, icon: wo ? art(this, 0, 0, '🌿', 56) : lock(),
        title: '草丛', sub: `野生宠物 Lv ${z.wildLevel[0]}-${z.wildLevel[1]}`, stars: wo ? z.wild.map(id => petOf(id).name).join(' ') : `过第 ${z.levels[0] + 1} 关开放`,
        here: false, onTap: () => (wo ? go(this, 'Team', { opp: { kind: 'wild', zone: zi } }) : sfx.bad()),
      });
    }
    // gym
    if (z.gym) {
      const t = U.trainers[z.gym], { x, y } = pos(levels.length + 1), go_ = gymOpen(zi), wins = trainerWins(z.gym);
      const face = t.emoji === 'grumbo' ? new Grumbo(this, 0, 0, 0.42, wins ? 'happy' : 'grumpy') : art(this, 0, 0, t.emoji, 56);
      this.node(x, y, {
        fill: go_ && wins ? C.sun : C.stormSoft, shade: go_ && wins ? C.sunShade : C.storm,
        icon: go_ ? face : (face.destroy(), lock()),
        title: '道馆：' + t.zh, sub: t.team.map(m => 'Lv' + m.level).join(' '), stars: wins ? `胜 ${wins} 次` : go_ ? '可以挑战！' : '先过完本区关卡',
        here: go_ && !wins && here === undefined, onTap: () => (go_ ? go(this, 'Team', { opp: { kind: 'trainer', zone: zi, id: z.gym } }) : sfx.bad()),
      });
    }
    if (!open) {
      const prev = U.zones[zi - 1];
      const veil = this.add.container(W / 2, 350, [roundRect(this, 1120, 250, 30, C.surface, C.line, 3, 0.92),
        art(this, 0, -50, '🔒', 60), text(this, 0, 30, `打赢 ${prev.zh} 的道馆（${U.trainers[prev.gym!].zh}）才能来这里`, 26, { display: true })]);
      veil.setDepth(5);
    }

    // farm, shop, fusion
    const owned = ownedPets(), due = dueWords().length;
    const farm = this.add.container(W / 2, 560);
    const items: Sized[] = [
      text(this, 0, 0, '宠物农场', 26, { display: true }),
      ...owned.slice(0, 7).map(p => art(this, 0, 0, p.art, p.words.length > 1 ? 34 : 46)),
      owned.length ? chip(this, 0, 0, due ? `${due} 个词该复习` : '都吃饱了', due ? 'hungry' : 'full') : chip(this, 0, 0, '过第 1 关领养第一批宠物', 'wait'),
    ];
    const w = row(items, 14) + 48;
    farm.add([this.add.graphics().fillStyle(C.line, 1).fillRoundedRect(-w / 2, -36 + 5, w, 72, 24), roundRect(this, w, 72, 24, C.surface, C.line, 3), ...items]);
    farm.setSize(w, 77).setInteractive({ useHandCursor: true }).on('pointerup', () => { sfx.tap(); go(this, 'Farm'); });
    const canFuse = U.recipes.some(r => recipeCheck(r).ok);
    const btns: Sized[] = [
      new Button(this, 0, 668, { label: '商城', emoji: '🛒', kind: 'alt', w: 170, h: 60, onClick: () => go(this, 'Shop', { back: 'Map' }) }),
      new Button(this, 0, 668, { label: '合成屋', emoji: '⚗️', kind: canFuse ? 'go' : 'alt', pulse: canFuse, w: 190, h: 60, onClick: () => go(this, 'Fusion') }),
      new Button(this, 0, 668, { label: '素材与许可', kind: 'ghost', w: 160, h: 44, size: 18, onClick: () => go(this, 'Credits') }),
    ];
    row(btns, 20, W / 2);
  }

  private node(x: number, y: number, o: { fill: number; shade: number; icon: Phaser.GameObjects.Container; title: string; sub: string; stars: string; here: boolean; onTap: () => void }) {
    const c = this.add.container(x, y);
    const disc = this.add.container(0, 0);
    disc.add([this.add.graphics().fillStyle(o.shade, 1).fillCircle(0, 7, 52), this.add.graphics().fillStyle(o.fill, 1).fillCircle(0, 0, 52), o.icon]);
    c.add(disc);
    c.add(text(this, 0, 78, o.title, 19, { display: true, wrap: 190 }));
    c.add(text(this, 0, 104, o.sub, 15, { color: C.muted }));
    if (o.stars) c.add(text(this, 0, 127, o.stars, 16, { color: C.sunShade, weight: 800 }));
    if (o.here) {
      this.tweens.add({ targets: disc, y: -8, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      const milo = art(this, 40, -62, '🦊', 44);
      c.add(milo);
      this.tweens.add({ targets: milo, y: -72, duration: 350, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
    c.setSize(130, 140).setInteractive({ useHandCursor: true }).on('pointerup', o.onTap);
    return c;
  }
}
