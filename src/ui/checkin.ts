/* The daily sign-in panel: the 7-box week as cards (taken ones stamped ✅, today's glowing), a big sign-in button,
   and a little celebration when a box is taken. Opens over any scene; `onClose` runs when it is dismissed. */
import Phaser from 'phaser';
import { C, W, H, Button, art, text, cardShape, pxBox } from './kit';
import { PIXEL } from './pixel';
import { burst, floatText } from './fx';
import { gainsText, toast, tryAct } from '../scenes/common';
import { S } from '../core/progress/save';
import { checkinWeek, canCheckIn, boxesTaken, nextBox } from '../core/progress/checkin';
import { G } from '../core/data/content';
import type { Reward } from '../core/data/types';
import type { Gains } from '../core/progress/adventure';
import { sfx } from '../core/audio';

/** the picture and short lines for one box */
function rewardLook(r: Reward) {
  const items = Object.entries(r.items ?? {}).map(([id, n]) => ({ it: G().common.items[id], n }));
  const emoji = items.map(x => x.it?.emoji ?? '🎁').join('') || (r.gold ? '🪙' : r.points ? '📖' : '🎁');
  const lines = [
    ...(r.gold ? [`🪙 ${r.gold}`] : []), ...(r.points ? [`📖 ${r.points}`] : []),
    ...items.map(x => `${x.it?.name ?? '?'}×${x.n}`),
  ];
  return { emoji, lines };
}

export function showCheckin(scene: Phaser.Scene, onClose?: () => void) {
  const save = S();
  const shade = scene.add.rectangle(W / 2, H / 2, W, H, 0x17323a, 0).setInteractive().setDepth(1500);
  scene.tweens.add({ targets: shade, fillAlpha: 0.45, duration: 180 });
  const box = scene.add.container(W / 2, H / 2).setDepth(1501);
  box.add(cardShape(scene, 1120, 540, 34, C.surface, C.sunShade, { shadow: 14, strokeW: 4 }));
  box.add(text(scene, 0, -222, '📅 每日签到', 38, { display: true }));
  box.add(text(scene, 0, -180, '每天来领下一格，漏签不会清零！第 7 天有大奖', 19, { color: C.muted }));

  const cards: Phaser.GameObjects.Container[] = [];
  const draw = () => {
    cards.forEach(c => c.destroy()); cards.length = 0;
    const taken = boxesTaken(save), can = canCheckIn(save), next = nextBox(save);
    const week = checkinWeek();
    week.forEach((r, i) => {
      const big = i === week.length - 1, done = i < taken, today = can && i === next;
      const x = -444 + i * 148, c = scene.add.container(x, -20);
      const fill = done ? C.leafSoft : big ? C.goldSoft : C.surface, stroke = today ? C.sunShade : done ? C.leaf : big ? C.gold : C.line;
      if (today) { // a soft glow behind today's box
        const glow = PIXEL ? pxBox(scene.add.graphics().fillStyle(C.sun, 0.35), -80, -107, 160, 214, 28) : scene.add.graphics().fillStyle(C.sun, 0.35).fillRoundedRect(-80, -107, 160, 214, 28);
        c.add(glow); scene.tweens.add({ targets: glow, alpha: 0.3, duration: 700, yoyo: true, repeat: -1 });
      }
      c.add(cardShape(scene, 136, 192, 20, fill, stroke, { strokeW: today ? 5 : 3, shadow: 5 }));
      c.add(text(scene, 0, -74, `第 ${i + 1} 天`, 18, { display: true, color: big ? C.sunShade : C.ink }));
      const look = rewardLook(r);
      c.add(art(scene, 0, -20, look.emoji, look.emoji.length > 2 ? 38 : 50));
      look.lines.forEach((l, k) => c.add(text(scene, 0, 30 + k * 22, l, 15, { weight: 800, color: C.ink })));
      if (done) {
        c.add(scene.add.rectangle(0, 0, 136, 192, C.surface, 0.35));
        c.add(art(scene, 32, -50, '✅', 46).setAngle(-12));
      }
      if (today) scene.tweens.add({ targets: c, scale: 1.05, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      box.add(c); cards.push(c);
    });
  };
  draw();

  const total = text(scene, 0, 150, '', 18, { color: C.muted }); box.add(total);
  const setTotal = () => total.setText(`已累计签到 ${save.checkin.count} 天`);
  setTotal();
  const close = () => { shade.destroy(); box.destroy(); onClose?.(); };
  const can0 = canCheckIn(save);
  const main = new Button(scene, -120, 215, {
    label: can0 ? '✨ 签到领奖' : '明天再来哦', w: 280, h: 70, pulse: can0, onClick: async () => {
      if (!canCheckIn(save)) return;
      const r = await tryAct<{ box: number; gains: Gains }>(scene, 'checkin.claim');
      if (!r || !box.active) return;
      draw();
      const c = cards[r.box], p = { x: W / 2 + c.x, y: H / 2 + c.y };
      // the stamp lands with a thump
      const stamp = art(scene, p.x + 32, p.y - 50, '✅', 46).setDepth(1600).setScale(3).setAlpha(0).setAngle(-12);
      scene.tweens.add({ targets: stamp, scale: 1, alpha: 1, duration: 260, ease: 'Back.in', onComplete: () => { stamp.destroy(); sfx.stamp(); burst(scene, p.x, p.y, 18, 1600); scene.cameras.main.shake(90, 0.003); scene.time.delayedCall(350, () => sfx.coin()); } });
      floatText(scene, p.x, p.y - 110, '签到成功！', C.leaf, true);
      toast(scene, '领到：' + gainsText(r.gains), 'ok');
      setTotal();
      main.setLabel('明天再来哦').setEnabled(false);
    },
  });
  if (!can0) main.setEnabled(false);
  box.add(main);
  box.add(new Button(scene, 170, 215, { label: '关闭', kind: 'alt', w: 180, h: 70, onClick: close }));
  box.setScale(0.85); scene.tweens.add({ targets: box, scale: 1, duration: 220, ease: 'Back.out' });
}
