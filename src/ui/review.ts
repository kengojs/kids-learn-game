/* The story review ("故事回顾"): every chapter of the region with buttons to read its story again and to play
   its exploration again. Chapters not reached yet stay locked. Replays change nothing: stories replay without
   moving the chapter on, and an exploration's reward is only ever given once. */
import Phaser from 'phaser';
import { C, W, H, Button, text, cardShape } from './kit';
import { go, scrollList } from '../scenes/common';
import { S } from '../core/progress/save';
import { region } from '../core/data/content';
import { reviewable } from '../story/story';

export function showReview(scene: Phaser.Scene) {
  const rid = S().currentRegion, r = region(rid), rows = reviewable(rid);
  const shade = scene.add.rectangle(W / 2, H / 2, W, H, 0x17323a, 0).setInteractive().setDepth(1500);
  scene.tweens.add({ targets: shade, fillAlpha: 0.45, duration: 180 });
  // the card is never taller than the screen: the chapters scroll inside it (long lists always scroll: GDD「界面风格」, 长列表用滚动)
  const rowH = 78, listH = Math.min(rows.length * rowH, H - 250), h = 190 + listH;
  const box = scene.add.container(W / 2, H / 2).setDepth(1501);
  box.add(cardShape(scene, 980, h, 32, C.surface, C.sunShade, { shadow: 14, strokeW: 4 }));
  box.add(text(scene, 0, -h / 2 + 46, `📖 故事回顾 · ${r.name}`, 34, { display: true }));
  box.add(text(scene, 0, -h / 2 + 84, '重看读过的故事，再玩一遍探索（奖励只发一次）', 17, { color: C.muted }));
  const top = H / 2 - h / 2 + 108;
  const list = scrollList(scene, rows, { x: W / 2 - 470, y: top, w: 940, h: listH }, (row, i, layer) => {
    const open = row.story;
    const c = scene.add.container(W / 2 - 10, top + rowH / 2 + i * rowH);
    // an invisible box the row's full size, so the list measures the whole card (the drawn card has no bounds)
    c.add(scene.add.rectangle(0, 0, 900, 70, 0, 0));
    c.add(cardShape(scene, 900, 66, 18, open ? C.surface : C.bg, C.line, { shadow: 3, strokeW: 2, gloss: 0 }));
    c.add(text(scene, -420, 0, `${open ? '' : '🔒 '}第 ${i + 1} 章 · ${row.chapter.title}`, 22, { display: true, align: 'left', color: open ? C.ink : C.muted }).setOrigin(0, 0.5));
    if (open) c.add(new Button(scene, 120, 0, { label: '📜 重看故事', kind: 'alt', w: 190, h: 50, size: 19, onClick: () => go(scene, 'Story', { knot: row.chapter.knot, back: 'Hub', backData: { review: true } }) }));
    const ex = row.chapter.explore ? r.explores[row.chapter.explore] : null;
    if (ex) c.add(row.explore
      ? new Button(scene, 335, 0, { label: `🔍 ${ex.title}`, kind: 'go', w: 210, h: 50, size: 18, onClick: () => go(scene, 'Explore', { id: ex.id, replay: true }) })
      : text(scene, 335, 0, '🔒 探索', 18, { color: C.muted }));
    if (!open && !ex) c.add(text(scene, 200, 0, '还没读到', 17, { color: C.muted }));
    layer.add(c);
  }, { key: 'review:' + rid, depth: 1502 });
  list.layer.setAlpha(0); scene.tweens.add({ targets: list.layer, alpha: 1, duration: 220, delay: 80 });
  box.add(new Button(scene, 0, h / 2 - 50, { label: '关闭', kind: 'alt', w: 200, h: 60, onClick: () => { list.destroy(); shade.destroy(); box.destroy(); } }));
  box.setScale(0.85); scene.tweens.add({ targets: box, scale: 1, duration: 220, ease: 'Back.out' });
}
