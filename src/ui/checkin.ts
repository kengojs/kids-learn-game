/* The daily sign-in panel as this month's calendar (GDD §9, 2026-12-11): one card per date, 7 a row (by date, not by
   weekday, so 31 days fit in 5 rows). Signed dates are stamped ✅, today's glows, a missed earlier date shows its 补签
   price (tap → confirm → pay gold), later dates wait. Every 7th date is a gold weekly prize. Under the calendar the
   month's chests (7 / 14 / 21 days, every day) light up when reached and open on a tap. Opens over any scene;
   `onClose` runs when it is dismissed. */
import Phaser from 'phaser';
import { C, W, H, Button, art, text, cardShape, pxBox } from './kit';
import { PIXEL } from './pixel';
import { burst, floatText } from './fx';
import { dialog, gainsText, toast, tryAct } from '../scenes/common';
import { S } from '../core/progress/save';
import { checkinDays, checkinChests, canCheckIn, calendarOf, monthOf, makeupCost, makeupProblem, chestNeed, chestState } from '../core/progress/checkin';
import { G, cfg } from '../core/data/content';
import type { Reward } from '../core/data/types';
import type { Gains } from '../core/progress/adventure';
import { sfx } from '../core/audio';

/** the picture and short lines for one reward */
function rewardLook(r: Reward) {
  const items = Object.entries(r.items ?? {}).map(([id, n]) => ({ it: G().common.items[id], n }));
  const emoji = items.map(x => x.it?.emoji ?? '🎁').join('') || (r.gold ? '🪙' : r.points ? '📖' : '🎁');
  const lines = [
    ...(r.gold ? [`🪙${r.gold}`] : []), ...(r.points ? [`📖${r.points}`] : []),
    ...items.map(x => `${x.it?.name ?? '?'}×${x.n}`),
  ];
  return { emoji, lines };
}

const COLS = 7, CW = 150, CH = 84, GAP = 8;
/** where date `d` (1-based) sits in the panel */
const cellAt = (d: number) => ({ x: (((d - 1) % COLS) - (COLS - 1) / 2) * (CW + GAP), y: -215 + Math.floor((d - 1) / COLS) * (CH + GAP) });

/** open the sign-in calendar over `scene`
 *  @example showCheckin(this, () => this.scene.restart({})) */
export function showCheckin(scene: Phaser.Scene, onClose?: () => void) {
  const save = S();
  const shade = scene.add.rectangle(W / 2, H / 2, W, H, 0x17323a, 0).setInteractive().setDepth(1500);
  scene.tweens.add({ targets: shade, fillAlpha: 0.45, duration: 180 });
  const box = scene.add.container(W / 2, H / 2).setDepth(1501);
  box.add(cardShape(scene, 1190, 750, 34, C.surface, C.sunShade, { shadow: 14, strokeW: 4 }));
  const cal0 = calendarOf();
  box.add(text(scene, 0, -330, `📅 每日签到 · ${cal0.month} 月`, 34, { display: true }));
  const sub = text(scene, 0, -291, '', 17, { color: C.muted }); box.add(sub);

  const layer = scene.add.container(0, 0); box.add(layer);
  let busy = false;
  const draw = () => {
    layer.removeAll(true);
    const cal = calendarOf(), m = monthOf(save), can = canCheckIn(save), cost = makeupCost(save);
    sub.setText(`每天领当天的奖励，每 7 天有大奖；漏掉的日子可以补签（这个月还能补 ${cfg().checkinMakeupGold.length - m.makeups} 次）`);
    /* ---- the calendar ---- */
    for (let d = 1; d <= cal.length; d++) {
      const r = checkinDays()[d - 1] ?? {}, { x, y } = cellAt(d);
      const done = m.days.includes(d), today = d === cal.date, big = d % 7 === 0;
      const missed = !done && d < cal.date, later = d > cal.date;
      const c = scene.add.container(x, y);
      if (today && can) { // a soft glow behind today's card
        const glow = PIXEL ? pxBox(scene.add.graphics().fillStyle(C.sun, 0.4), -CW / 2 - 8, -CH / 2 - 8, CW + 16, CH + 16, 18) : scene.add.graphics().fillStyle(C.sun, 0.4).fillRoundedRect(-CW / 2 - 8, -CH / 2 - 8, CW + 16, CH + 16, 18);
        c.add(glow); scene.tweens.add({ targets: glow, alpha: 0.3, duration: 700, yoyo: true, repeat: -1 });
      }
      const fill = done ? C.leafSoft : big ? C.goldSoft : C.surface, stroke = today ? C.sunShade : done ? C.leaf : big ? C.gold : C.line;
      c.add(cardShape(scene, CW, CH, 14, fill, stroke, { strokeW: today ? 4 : 2, shadow: 3 }));
      c.add(text(scene, -CW / 2 + 10, -CH / 2 + 13, today ? `${d}日 今天` : `${d}日`, 14, { weight: 800, color: today ? C.sunShade : big ? C.sunShade : C.muted, align: 'left' }).setOrigin(0, 0.5));
      const look = rewardLook(r);
      c.add(art(scene, -42, 10, look.emoji, look.emoji.length > 2 ? 26 : 34));
      look.lines.slice(0, 2).forEach((l, k, all) => c.add(text(scene, 22, (all.length > 1 ? -6 : 4) + k * 18, l, 13, { weight: 800, color: C.ink, wrap: 90 }))); // above the 补签 line
      if (done) {
        c.add(scene.add.rectangle(0, 0, CW, CH, C.surface, 0.3));
        c.add(art(scene, CW / 2 - 22, -CH / 2 + 18, '✅', 30).setAngle(-12));
      } else if (missed) {
        c.add(scene.add.rectangle(0, 0, CW, CH, 0x17323a, 0.12));
        c.add(text(scene, 0, CH / 2 - 10, cost === null ? '漏签了' : `补签 🪙${cost}`, 13, { weight: 800, color: cost === null ? C.muted : C.coral }));
        c.setSize(CW, CH).setInteractive({ useHandCursor: true }).on('pointerup', () => void makeup(d));
      } else if (later) c.setAlpha(0.75);
      if (today && can) scene.tweens.add({ targets: c, scale: 1.05, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      layer.add(c);
    }
    /* ---- the month's chests ---- */
    layer.add(text(scene, 0, 216, `这个月已经签了 ${m.days.length} / ${cal.length} 天　·　累计签到 ${save.checkin.count} 天`, 17, { weight: 800, color: C.ink }));
    checkinChests().forEach((ch, i, all) => {
      const st = chestState(save, ch.need), need = chestNeed(ch.need), x = (i - (all.length - 1) / 2) * 230, y = 268;
      const c = scene.add.container(x, y);
      c.add(cardShape(scene, 214, 64, 16, st === 'open' ? C.leafSoft : st === 'ready' ? C.goldSoft : C.surface, st === 'ready' ? C.sunShade : st === 'open' ? C.leaf : C.line, { strokeW: st === 'ready' ? 4 : 2, shadow: 3 }));
      c.add(art(scene, -78, 0, st === 'open' ? '✅' : '🎁', 36));
      c.add(text(scene, 12, -14, ch.need ? `签满 ${need} 天` : `全勤 ${need} 天`, 16, { weight: 800, color: st === 'locked' ? C.muted : C.ink }));
      c.add(text(scene, 12, 12, st === 'open' ? '已领取' : st === 'ready' ? '点我领取！' : `还差 ${need - m.days.length} 天`, 14, { weight: 800, color: st === 'ready' ? C.coral : C.muted }));
      if (st === 'locked') c.setAlpha(0.8);
      if (st === 'ready') scene.tweens.add({ targets: c, scale: 1.06, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      c.setSize(214, 64).setInteractive({ useHandCursor: true }).on('pointerup', () => void chest(ch.need, c));
      layer.add(c);
    });
    main.setLabel(can ? '✨ 签到领奖' : '明天再来哦').setEnabled(can);
  };

  /** the stamp landing on a card, the sparkles and the reward toast */
  const celebrate = (p: { x: number; y: number }, title: string, gains: Gains) => {
    const stamp = art(scene, p.x + 40, p.y - 20, '✅', 40).setDepth(1600).setScale(3).setAlpha(0).setAngle(-12);
    scene.tweens.add({ targets: stamp, scale: 1, alpha: 1, duration: 260, ease: 'Back.in', onComplete: () => { stamp.destroy(); sfx.stamp(); burst(scene, p.x, p.y, 18, 1600); scene.cameras.main.shake(90, 0.003); scene.time.delayedCall(350, () => sfx.coin()); } });
    floatText(scene, p.x, p.y - 70, title, C.leaf, true);
    toast(scene, '领到：' + gainsText(gains), 'ok');
  };
  const sign = async () => {
    if (busy || !canCheckIn(save)) return;
    busy = true;
    const r = await tryAct<{ date: number; gains: Gains }>(scene, 'checkin.claim');
    busy = false;
    if (!r || !box.active) return;
    draw();
    const at = cellAt(r.date);
    celebrate({ x: W / 2 + at.x, y: H / 2 + at.y }, '签到成功！', r.gains);
  };
  const makeup = async (d: number) => {
    if (busy) return;
    const why = makeupProblem(save, d);
    if (why) { toast(scene, why, 'bad'); return; }
    const look = rewardLook(checkinDays()[d - 1] ?? {});
    busy = true;
    const ok = await dialog(scene, `花 🪙${makeupCost(save)} 补签 ${d} 日，领到：${look.lines.join('、')}。\n这个月还能补签 ${cfg().checkinMakeupGold.length - monthOf(save).makeups} 次。`, ['补签', '算了'], { title: '📅 补签' });
    if (ok !== 0 || !box.active) { busy = false; return; }
    const r = await tryAct<{ date: number; gold: number; gains: Gains }>(scene, 'checkin.makeup', { date: d });
    busy = false;
    if (!r || !box.active) return;
    draw();
    const at = cellAt(r.date);
    celebrate({ x: W / 2 + at.x, y: H / 2 + at.y }, '补签成功！', r.gains);
  };
  const chest = async (need: number, c: Phaser.GameObjects.Container) => {
    if (busy) return;
    const st = chestState(save, need), ch = checkinChests().find(x => x.need === need)!;
    const { need: _n, ...reward } = ch;
    if (st !== 'ready') { toast(scene, st === 'open' ? '这个宝箱这个月已经领过了' : `签满 ${chestNeed(need)} 天能领：${rewardLook(reward).lines.join('、')}`, st === 'open' ? 'info' : 'info'); return; }
    busy = true;
    const r = await tryAct<{ need: number; gains: Gains }>(scene, 'checkin.chest', { need });
    busy = false;
    if (!r || !box.active) return;
    const p = { x: W / 2 + c.x, y: H / 2 + c.y };
    draw();
    celebrate(p, '宝箱打开啦！', r.gains);
  };

  const close = () => { shade.destroy(); box.destroy(); onClose?.(); };
  const main = new Button(scene, -120, 330, { label: '✨ 签到领奖', w: 280, h: 62, pulse: canCheckIn(save), onClick: () => void sign() });
  box.add(main);
  box.add(new Button(scene, 170, 330, { label: '关闭', kind: 'alt', w: 180, h: 62, onClick: close }));
  draw();
  box.setScale(0.85); scene.tweens.add({ targets: box, scale: 1, duration: 220, ease: 'Back.out' });
}
