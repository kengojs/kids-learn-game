/* The class choice (GDD §5 职业): two big cards, 战士 and 魔法师, each with its schools; the first pick is free,
   a change costs cfg.classChangePoints. Used by the skills page, the village (when the level is reached) and 书爷爷. */
import Phaser from 'phaser';
import { C, W, H, Button, art, text, cardShape } from './kit';
import { PIXEL } from './pixel';
import { cfg } from '../core/data/content';
import { S, commit } from '../core/progress/save';
import { chooseClass, classOf, schoolsOf } from '../core/progress/classes';
import { WEAPON_ZH, toast } from '../scenes/common';
import { sfx } from '../core/audio';

/** show the choice; resolves true when a class was picked or changed */
export function chooseClassDialog(scene: Phaser.Scene): Promise<boolean> {
  return new Promise(resolve => {
    const s = S(), cur = classOf(s), cost = cur ? cfg().classChangePoints : 0;
    const shade = scene.add.rectangle(W / 2, H / 2, W, H, PIXEL ? 0x2a160a : 0x17323a, 0.45).setInteractive().setDepth(1500);
    const box = scene.add.container(W / 2, H / 2).setDepth(1501);
    const close = (picked: boolean) => { shade.destroy(); box.destroy(); resolve(picked); };
    box.add(cardShape(scene, 1100, 640, 30, C.surface, C.line, { wood: true }));
    box.add(text(scene, 0, -272, cur ? '🎓 转职' : '🎓 选择职业', 32, { display: true }));
    box.add(text(scene, 0, -234, cur ? `转职要 ${cost} 学识积分（你有 ${s.currencies.points}）。学过的技能都留着，只能用新职业的。`
      : `${cfg().classLevel} 级了，选一条路吧！以后也可以在书爷爷那里花学识积分转职。`, 17, { color: C.muted, wrap: 1000 }));
    cfg().classes.forEach((c, i) => {
      const x = (i - 0.5) * 520, mine = cur === c.id;
      box.add(cardShape(scene, 490, 420, 24, mine ? C.goldSoft : C.bg, mine ? C.sunShade : C.line, { strokeW: 3 }).setPosition(x, 30));
      box.add(art(scene, x, -128, c.emoji, 56));
      box.add(text(scene, x, -78, c.name + (mine ? '（现在的职业）' : ''), 28, { display: true }));
      box.add(text(scene, x, -40, c.desc, 15, { color: C.muted, wrap: 440 }));
      schoolsOf(c.id).forEach((sc, j) => box.add(text(scene, x - 210, 6 + j * 30, `${sc.emoji} ${sc.name}（${WEAPON_ZH[sc.weapon]}）：${sc.trait}`, 15, { align: 'left', wrap: 430 }).setOrigin(0, 0.5)));
      box.add(new Button(scene, x, 200, { label: mine ? '现在就是' : `选${c.name}${cost ? `（📖${cost}）` : ''}`, kind: mine ? 'ghost' : 'go', w: 260, h: 56, size: 22,
        onClick: () => {
          if (mine) return;
          const r = chooseClass(S(), c.id);
          if (!r.ok) { toast(scene, r.why, 'bad'); return; }
          commit(); sfx.levelUp(); close(true);
        } }));
    });
    box.add(new Button(scene, 0, 284, { label: '以后再说', kind: 'alt', w: 200, h: 48, size: 18, onClick: () => close(false) }));
  });
}
