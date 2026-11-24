/* Where learning starts: pick a grade, take a short test (or skip it), see the start band and confirm.
   Reached after hero creation, once from the village for saves made before this existed, and from 学习 (重新定级). */
import Phaser from 'phaser';
import { C, W, H, Button, Card, text, cardShape } from '../ui/kit';
import { enter, go } from './common';
import { G } from '../core/data/content';
import { S, commit } from '../core/progress/save';
import { GRADES, placementPer, placementAnswer, placementQuestion, startPlacement } from '../core/learn/placement';
import { askQuestion } from '../ui/question';
import { makeRng } from '../core/rng';
import { sfx } from '../core/audio';
import { burst } from '../ui/fx';

const rng = makeRng(Date.now() % 100000);
type Data = { next?: string };

export class PlacementScene extends Phaser.Scene {
  constructor() { super('Placement'); }
  private next = 'Hub';
  create(d: Data = {}) {
    this.next = d.next ?? 'Hub';
    enter(this, { region: false });
    this.pick();
  }

  /** ① which grade */
  private pick() {
    const layer = this.add.container(0, 0);
    layer.add([text(this, W / 2, 80, '你现在几年级？', 40, { display: true }), text(this, W / 2, 124, '选一个最接近的，再做一个 2 分钟的小测，帮你找到刚好合适的起点。', 18, { color: C.muted })]);
    const cur = S().learn.grade;
    let sel = GRADES.find(g => g.id === cur) ?? GRADES[0];
    const cards: Card[] = [];
    GRADES.forEach((g, i) => {
      const row = i < 4 ? 0 : 1, n = row ? 3 : 4, col = row ? i - 4 : i;
      const x = W / 2 + (col - (n - 1) / 2) * 250, y = 280 + row * 170;
      const band = G().knowledge.bands.find(b => b.id === g.band)!;
      const c = new Card(this, x, y, 220, 140, { label: g.label, size: 28, display: true }, () => { sel = g; cards.forEach(k => k.setState('idle')); c.setState('sel'); sfx.tap(); });
      layer.add([c, text(this, x, y + 46, g.desc ?? band.desc, 13, { color: C.muted, wrap: 200 })]);
      if (g === sel) c.setState('sel');
      cards.push(c);
    });
    layer.add(new Button(this, W / 2 - 170, 640, { label: '开始小测', emoji: '📝', w: 300, h: 76, pulse: true, onClick: () => { layer.destroy(); void this.test(sel.id, sel.band); } }));
    layer.add(new Button(this, W / 2 + 190, 640, { label: '跳过，就从这里开始', kind: 'ghost', w: 300, h: 64, size: 20, onClick: () => { layer.destroy(); this.result(sel.id, G().knowledge.bands.findIndex(b => b.id === sel.band)); } }));
    layer.add(text(this, W / 2, 720, '以后可以在「学习」里重新定级。所有内容都按年级难度排好，和冒险去哪个地方无关。', 15, { color: C.muted }));
  }

  /** ② the test: a few words per band, moving up or down */
  private async test(grade: string, band: string) {
    const p = startPlacement(band);
    const head = text(this, W / 2, 70, '', 26, { display: true });
    const sub = text(this, W / 2, 112, '不认识就点「不认识」，不用猜。', 16, { color: C.muted });
    let asked = 0;
    while (!p.done) {
      const q = placementQuestion(p, rng);
      if (!q) break;
      asked++;
      head.setText(`小测 · 第 ${asked} 题　正在试：${G().knowledge.bands[p.band].name}（${p.n + 1}/${placementPer()}）`);
      const r = await askQuestion(this, q, { cx: W / 2, top: 150, w: 1100, h: 560 });
      placementAnswer(p, r.correct);
    }
    head.destroy(); sub.destroy();
    this.result(grade, p.start);
  }

  /** ③ the start band; one step up or down if the child wants */
  private result(grade: string, start: number) {
    const bands = G().knowledge.bands;
    const layer = this.add.container(0, 0);
    const draw = () => {
      layer.removeAll(true);
      const b = bands[start];
      layer.add(cardShape(this, 820, 470, 34, C.surface, C.line, { strokeW: 3, wood: true }).setPosition(W / 2, H / 2 - 20));
      layer.add(text(this, W / 2, 190, '你的学习起点', 24, { color: C.muted, weight: 800 }));
      layer.add(text(this, W / 2, 250, `🎯 ${b.name}`, 46, { display: true, color: C.leaf }));
      layer.add(text(this, W / 2, 304, `${b.grades} · ${b.desc}`, 19, { color: C.ink }));
      layer.add(text(this, W / 2, 370, start > 0
        ? `比这简单的内容（${bands.slice(0, start).map(x => x.name).join('、')}）不会从头教：\n每天抽查几个，答对就算你已经会了，答错再学。`
        : '从最基础的开始，一步一步来！', 17, { color: C.muted, wrap: 720 }));
      if (start > 0) layer.add(new Button(this, W / 2 - 250, 450, { label: '◀ 简单一档', kind: 'ghost', w: 200, h: 52, size: 18, onClick: () => { start--; draw(); } }));
      if (start < bands.length - 1) layer.add(new Button(this, W / 2 + 250, 450, { label: '难一档 ▶', kind: 'ghost', w: 200, h: 52, size: 18, onClick: () => { start++; draw(); } }));
      layer.add(new Button(this, W / 2, 540, { label: '就从这里开始！', w: 320, h: 78, pulse: true, onClick: () => {
        const L = S().learn;
        L.grade = grade; L.band = bands[start].id; L.placed = true;
        commit(); sfx.levelUp(); burst(this, W / 2, 250, 20);
        this.time.delayedCall(500, () => go(this, this.next));
      } }));
    };
    draw();
  }
}
