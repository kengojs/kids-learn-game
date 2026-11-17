/* Fusion house: two pets that are both strong enough, plus coins and star pieces, make a new pet.
   The two parents stay; the new pet stands for both of their words. Recipes come from the recipes sheet. */
import Phaser from 'phaser';
import { C, W, Button, art, text, panel, chip, row, type Sized } from '../ui/kit';
import { burst, confetti } from '../ui/fx';
import { petView, typeChip } from '../ui/pet';
import { playLottie } from '../ui/lottie';
import { enter, backButton, go, title, coinPill } from './common';
import { U, petOf, petState, petName, recipeCheck, fuse, itemCount } from '../core/rules';
import { say, sfx } from '../core/audio';

export class FusionScene extends Phaser.Scene {
  constructor() { super('Fusion'); }
  create() {
    enter(this);
    backButton(this, '← 农场', () => go(this, 'Farm'));
    coinPill(this, W - 150, 44);
    title(this, 110, '合成屋', '两只宠物都练到够强，再加上金币和星星碎片，就能合成一只新宠物。原来的两只会留下。');
    U.recipes.forEach((r, i) => {
      const y = 290 + i * 230, chk = recipeCheck(r);
      const card = panel(this, W / 2, y, 1100, 210);
      const parent = (id: string, x: number) => {
        const own = !!petState(id);
        card.add(petView(this, x, -24, id, 110, { locked: !own }));
        card.add(text(this, x, 50, own ? `${petName(id)}  Lv ${petState(id)!.level}` : '还没有', 18, { weight: 800, color: own && petState(id)!.level >= r.minLevel ? C.leaf : C.muted }));
      };
      parent(r.a, -460);
      card.add(text(this, -365, -24, '+', 44, { display: true, color: C.muted }));
      parent(r.b, -270);
      card.add(text(this, -170, -24, '→', 44, { display: true, color: C.muted }));
      card.add(petView(this, -60, -24, r.result, 130, { locked: !chk.owned && !chk.ok }));
      card.add(text(this, -60, 60, chk.owned || chk.ok ? petOf(r.result).name : '???', 22, { display: true }));
      card.add(typeChip(this, -60, 88, petOf(r.result).type, 14));
      // requirements
      const reqs: [boolean, string][] = [
        [chk.levels, `两只都到 Lv ${r.minLevel}`],
        [chk.coins, `🪙 ${r.coins} 金币`],
        ...r.items.map(it => [itemCount(it.id) >= it.n, `${U.items[it.id].emoji} ${U.items[it.id].zh} ${itemCount(it.id)}/${it.n}`] as [boolean, string]),
      ];
      reqs.forEach(([ok, label], k) => {
        const c = this.add.container(230, -62 + k * 40, [text(this, 0, 0, (ok ? '✓ ' : '· ') + label, 19, { weight: 800, color: ok ? C.leaf : C.muted })]);
        card.add(c);
      });
      if (chk.owned) card.add(chip(this, 450, 0, '已经合成过', 'full'));
      else {
        const btn: Button = new Button(this, 450, 0, {
          label: '合成！', w: 160, h: 70, pulse: chk.ok,
          onClick: () => {
            if (!fuse(r)) { sfx.bad(); return; }
            btn.setEnabled(false);
            sfx.whoosh(); playLottie(this, 'evolve', W / 2 - 60, y - 24, 380);
            this.time.delayedCall(800, () => { sfx.win(); confetti(this); burst(this, W / 2 - 60, y - 24, 24); say(`Hello, ${petOf(r.result).name}!`); });
            this.time.delayedCall(2200, () => go(this, 'Pet', { w: r.result, note: '合成成功！新伙伴加入了' }));
          },
        });
        btn.setEnabled(chk.ok);
        card.add(btn);
      }
    });
    if (!U.recipes.length) text(this, W / 2, 360, '还没有配方。', 24, { color: C.muted });
    const tip: Sized[] = [art(this, 0, 0, '⭐', 30) as unknown as Sized, text(this, 0, 0, '星星碎片：打野生宠物有机会掉落，道馆首胜必得，也能在商城买。', 17, { color: C.muted }) as unknown as Sized];
    row(tip, 10, W / 2);
    tip.forEach(o => ((o as unknown as Phaser.GameObjects.Container).y = 765));
  }
}
