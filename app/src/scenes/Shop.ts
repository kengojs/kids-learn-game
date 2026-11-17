/* Shop: spend in-game coins (earned by learning and battles) on berries, XP candy, star pieces and hats.
   There is no real-money purchase and no random draw. */
import Phaser from 'phaser';
import { C, W, Button, art, text, panel, chip } from '../ui/kit';
import { burst, floatText } from '../ui/fx';
import { enter, backButton, go, title, coinPill } from './common';
import { U, buy, canBuy, itemCount } from '../core/rules';
import { sfx } from '../core/audio';

const KIND_ZH = { heal: '对战道具', xp: '成长', material: '合成材料', hat: '装扮' } as const;

export class ShopScene extends Phaser.Scene {
  constructor() { super('Shop'); }
  create(d: { back?: string; w?: string } = {}) {
    enter(this);
    const back = d.back ?? 'Map';
    backButton(this, back === 'Map' ? '← 地图' : '← 返回', () => go(this, back, d.w ? { w: d.w } : undefined));
    const pill = coinPill(this, W - 150, 44);
    title(this, 110, '商城', '用金币买东西。金币靠过关、复习和对战赚。');
    const ids = Object.keys(U.items);
    const cols = 4, cw = 270, ch = 236, gx = 18, gy = 18;
    const rows = Math.ceil(ids.length / cols);
    const top = 250 + (rows === 1 ? ch / 2 : 0);
    ids.forEach((id, i) => {
      const it = U.items[id];
      const x = W / 2 + ((i % cols) - (cols - 1) / 2) * (cw + gx), y = top + Math.floor(i / cols) * (ch + gy) + ch / 2 - 10;
      const card = panel(this, x, y, cw, ch);
      const owned = itemCount(id), hatOwned = it.kind === 'hat' && owned > 0;
      card.add([art(this, -cw / 2 + 50, -ch / 2 + 50, it.emoji, 54), text(this, 30, -ch / 2 + 36, it.zh, 24, { display: true }),
        chip(this, 30, -ch / 2 + 70, KIND_ZH[it.kind], it.kind === 'hat' ? 'gold' : 'wait'),
        text(this, 0, -2, it.desc, 16, { color: C.muted, wrap: cw - 30 }),
        text(this, 0, 36, it.kind === 'hat' ? (hatOwned ? '已拥有' : '') : `已有 ${owned}`, 16, { weight: 800, color: C.muted })]);
      const btn: Button = new Button(this, 0, 80, {
        label: hatOwned ? '已拥有' : `🪙 ${it.price}`, w: 170, h: 54, size: 24,
        onClick: () => {
          if (!buy(id)) { sfx.bad(); return; }
          sfx.pop(); burst(this, x, y - 40, 10); floatText(this, x, y - 70, `-${it.price}`, C.sunShade);
          pill.redraw();
          this.time.delayedCall(350, () => this.scene.restart(d));
        },
      });
      btn.setEnabled(canBuy(id));
      card.add(btn);
    });
    text(this, W / 2, 760, '帽子在宠物详情页里戴上。对战道具在战斗中从背包使用。', 16, { color: C.muted });
  }
}
