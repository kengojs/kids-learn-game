/* 选系 (GDD §5.5, 2026-12-12: there are no classes any more). One school slot opens at level 10, another at 15 and a
   third at 25 (config schoolSlotLevels). The 15 schools (4 战士 / 5 魔法师 / 6 辅助) are listed; tapping one that is not
   picked takes it into a free slot (free); tapping a picked one offers to forget it, which costs study points and gold
   (config schoolForgetCost) and wipes that school's skills and their levels. Used by the skills page and the village
   (once a session while a slot is free). */
import Phaser from 'phaser';
import { C, W, H, Button, text, cardShape } from './kit';
import { PIXEL } from './pixel';
import { S } from '../core/progress/save';
import { allSchools, chosenSchools, classDef, forgetCost, nextSlotLevel, schoolName, schoolSkills, schoolSlots, schoolSlotsMax } from '../core/progress/classes';
import { WEAPON_ZH, dialog, toast, tryAct } from '../scenes/common';
import { sfx } from '../core/audio';

/** show the picker; resolves true when a school was added or forgotten (the caller redraws its page) */
export function pickSchoolsDialog(scene: Phaser.Scene): Promise<boolean> {
  return new Promise(resolve => {
    let changed = false;
    const open = (first: boolean) => {
      const s = S(), cur = chosenSchools(s), slots = schoolSlots(s), next = nextSlotLevel(s), cost = forgetCost();
      const shade = scene.add.rectangle(W / 2, H / 2, W, H, PIXEL ? 0x2a160a : 0x17323a, first ? 0 : 0.45).setInteractive().setDepth(1500);
      if (first) scene.tweens.add({ targets: shade, fillAlpha: 0.45, duration: 160 });
      const box = scene.add.container(W / 2, H / 2).setDepth(1501);
      const close = () => { shade.destroy(); box.destroy(); };
      const reopen = () => { close(); open(false); };
      box.add(cardShape(scene, 1160, 780, 30, C.surface, C.line, { shadow: 14, wood: true }));
      box.add(text(scene, 0, -350, `🎯 选系（已选 ${cur.length} / ${slots}${slots < schoolSlotsMax() ? `，${next} 级再开一个` : ''}）`, 30, { display: true }));
      box.add(text(scene, 0, -296, `10 级选 1 个系，15 级、25 级各多选 1 个；战士、法师、辅助都能选。选进空位免费。点已选的系可以遗忘它：要 📖${cost.points} + 💰${cost.gold}，这个系学过的技能和等级都会清掉。`, 16, { color: C.muted, wrap: 1080 }));
      allSchools().forEach((sc, i) => {
        // rows 100 apart: the button (52 high) and, hanging under it, the trait on up to two lines (2026-12-12: the long
        // 辅助 traits wrapped upwards over their own button when the text was centred under it)
        const col = i % 3, row = Math.floor(i / 3), x = (col - 1) * 370, y = -222 + row * 100, on = cur.includes(sc.id);
        const group = sc.cls === 'support' ? '辅助' : classDef(sc.cls as 'warrior' | 'mage')?.name ?? '';
        box.add(new Button(scene, x, y, { label: `${on ? '✓ ' : ''}${sc.emoji} ${group} · ${sc.name}`, kind: on ? 'go' : 'alt', w: 350, h: 52, size: 18, onClick: async () => {
          if (on) {
            const learnt = schoolSkills(sc.id).filter(k => s.skills.owned[k.id]);
            const what = learnt.length ? `学过的 ${learnt.map(k => `${k.name} Lv${s.skills.owned[k.id]}`).join('、')} 都会清掉，` : '';
            const i2 = await dialog(scene, `遗忘「${sc.name}」系要 📖${cost.points} 学识积分 + 💰${cost.gold} 金币。${what}以后再选这个系要从头学。`, ['遗忘', '算了'], { title: '🧹 遗忘系', w: 820 });
            if (i2 !== 0) return;
            const r = await tryAct<{ why?: string }>(scene, 'school.forget', { school: sc.id });
            if (r) { changed = true; toast(scene, r.why ?? `遗忘了「${schoolName(sc.id)}」`, 'ok'); reopen(); }
            return;
          }
          if (cur.length >= slots) {
            toast(scene, slots === 0 ? '10 级才能选系' : next ? `${next} 级才能再选一个系，或者先点一个已选的系遗忘它` : '系选满了，先点一个已选的系遗忘它', 'info');
            return;
          }
          const r = await tryAct<{ why?: string }>(scene, 'school.add', { school: sc.id });
          if (r) { changed = true; sfx.levelUp(); toast(scene, r.why ?? '选好了', 'ok'); reopen(); }
        } }));
        box.add(text(scene, x, y + 31, `${sc.weapon ? WEAPON_ZH[sc.weapon] : '任意武器'} · ${sc.trait}`, 13, { color: C.muted, wrap: 350 }).setOrigin(0.5, 0));
      });
      box.add(new Button(scene, 0, 330, { label: changed ? '完成' : cur.length < slots ? '以后再说' : '关闭', kind: changed ? 'go' : 'alt', w: 240, h: 60, size: 20, onClick: () => { close(); resolve(changed); } }));
      if (first) { box.setScale(0.85); scene.tweens.add({ targets: box, scale: 1, duration: 180, ease: 'Back.out' }); sfx.open(); }
    };
    open(true);
  });
}
