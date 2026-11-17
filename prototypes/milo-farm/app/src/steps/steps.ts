/* The nine step types. Each draws into ctx.layer inside ctx.area and calls ctx.done() when solved. */
import Phaser from 'phaser';
import { C, Card, Button, art, text, roundRect } from '../ui/kit';
import { hop } from '../ui/fx';
import type { Step, InkLine, InkChoice } from '../core/types';
import { shuffle, word } from '../core/rules';
import { say, sfx } from '../core/audio';

export interface StepCtx {
  scene: Phaser.Scene;
  layer: Phaser.GameObjects.Container;
  area: { x: number; y: number; w: number; h: number; cx: number; cy: number };
  feed: boolean;
  alive(): boolean;
  later(ms: number, fn: () => void): void;
  cheer(at?: { x: number; y: number }): void;
  miss(card?: Card): void;
  done(msg?: string, at?: { x: number; y: number }): void;
  /** take over the 继续 button (multi-page stories) */
  setGo(label: string, fn: () => void): void;
  /** go to the next step */
  advance(): void;
}
type Of<T extends Step['type']> = Extract<Step, { type: T }>;

const add = <T extends Phaser.GameObjects.GameObject>(c: StepCtx, o: T) => { c.layer.add(o); return o; };
const hint = (c: StepCtx, s: string, y = c.area.y + 36) => add(c, text(c.scene, c.area.cx, y, s, 24, { color: C.muted }));
function speaker(c: StepCtx, x: number, y: number, line: string | (() => string), d = 84) {
  return add(c, new Button(c.scene, x, y, { kind: 'round', emoji: '🔊', w: d, size: d * 0.5, onClick: () => say(typeof line === 'string' ? line : line()) }));
}
/** lay cards in a centred row */
function cardRow(c: StepCtx, items: { emoji?: string; label?: string }[], y: number, w: number, h: number, onTap: (card: Card, i: number) => void, size?: number) {
  const gap = 24, total = items.length * w + (items.length - 1) * gap;
  return items.map((it, i) => add(c, new Card(c.scene, c.area.cx - total / 2 + w / 2 + i * (w + gap), y, w, h, { ...it, size }, card => onTap(card, i))));
}

export const STEPS: { [K in Step['type']]: (c: StepCtx, s: Of<K>) => void } = {
  /* one or more narrated lines from an Ink knot */
  story(c, s) {
    const lines = s.beats.filter((b): b is InkLine => b.kind === 'line');
    let page = 0;
    const show = () => {
      c.layer.removeAll(true);
      const l = lines[page], { cx, y } = c.area;
      if (typeof l.tags.walk === 'string') {
        const [who, home] = l.tags.walk.split(/\s+/);
        add(c, art(c.scene, cx + 300, y + 170, home, 120));
        const walker = add(c, art(c.scene, cx - 360, y + 180, who, 100));
        c.scene.tweens.add({ targets: walker, x: cx + 180, duration: 3000, ease: 'Sine.inOut' });
        c.scene.tweens.add({ targets: walker, angle: { from: -6, to: 6 }, duration: 250, yoyo: true, repeat: 11 });
      } else if (typeof l.tags.art === 'string') {
        const a = add(c, art(c.scene, cx, y + 170, l.tags.art, 140));
        c.scene.tweens.add({ targets: a, y: y + 160, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      }
      add(c, text(c.scene, cx, y + 330, l.text, 44, { display: true, wrap: 1000 }));
      if (typeof l.tags.zh === 'string') add(c, text(c.scene, cx, y + 390, l.tags.zh, 24, { color: C.muted, wrap: 1000 }));
      speaker(c, cx, y + 470, l.text, 76);
      say(l.text);
      if (page < lines.length - 1) c.setGo('下一句', () => { page++; show(); });
      else c.setGo('继续', () => c.advance());
    };
    show();
  },

  /* knock on barn doors to meet new animals: exploration, no wrong answers */
  doors(c, s) {
    let left = s.hidden.length;
    const { cx, y } = c.area;
    hint(c, '敲敲门，看看谁藏在谷仓里');
    const cap = add(c, text(c.scene, cx, y + 470, 'Knock, knock!', 40, { display: true }));
    const n = s.hidden.length, dw = 170, gap = 50, total = n * dw + (n - 1) * gap;
    shuffle(s.hidden).forEach((w, i) => {
      const x = cx - total / 2 + dw / 2 + i * (dw + gap), dy = y + 250;
      const who = add(c, art(c.scene, x, dy + 10, word(w).art, 120).setAlpha(0));
      const door = c.scene.add.container(x, dy);
      const g = c.scene.add.graphics();
      g.fillStyle(0x8e2f20, 1).fillRoundedRect(-dw / 2, -120 + 8, dw, 240, 16).fillStyle(0xc9503c, 1).fillRoundedRect(-dw / 2, -120, dw, 240, 16);
      g.lineStyle(6, 0xf6e7c8, 1).strokeRoundedRect(-dw / 2 + 14, -106, dw - 28, 212, 10).lineBetween(-dw / 2 + 14, -106, dw / 2 - 14, 106).lineBetween(dw / 2 - 14, -106, -dw / 2 + 14, 106);
      door.add([g, art(c.scene, 0, 0, '❓', 56)]);
      add(c, door);
      door.setSize(dw, 240).setInteractive({ useHandCursor: true });
      c.scene.tweens.add({ targets: door, angle: { from: -2, to: 2 }, duration: 120, yoyo: true, repeat: 1, repeatDelay: 1800, loop: -1, delay: i * 500 });
      let open = false;
      door.on('pointerup', () => {
        cap.setText(word(w).intro); say(word(w).intro);
        if (open) return;
        open = true;
        c.scene.tweens.killTweensOf(door);
        c.scene.tweens.add({ targets: door, scaleX: 0.08, x: x - dw / 2 + 8, alpha: 0.7, duration: 380, ease: 'Quad.in' });
        c.scene.tweens.add({ targets: who, alpha: 1, y: dy, duration: 400, delay: 200, ease: 'Back.out' });
        c.cheer({ x, y: dy });
        if (--left === 0) c.later(1100, () => c.done('You found them all! 都找到了！', { x: cx, y: y + 470 }));
      });
    });
  },

  listen(c, s) {
    let solved = false;
    const { cx, y } = c.area;
    hint(c, '听一听，选出对的图');
    speaker(c, cx, y + 130, s.answer);
    cardRow(c, s.options.map(w => ({ emoji: word(w).art })), y + 340, 200, 200, (card, i) => {
      if (solved) return;
      if (s.options[i] === s.answer) { solved = true; card.setState('ok'); c.done(undefined, card); c.later(500, () => say(word(s.answer).sound)); }
      else c.miss(card);
    });
    say(s.answer);
  },

  /* animals run across a meadow; tap the one you hear */
  catch(c, s) {
    let r = 0;
    const { cx, y, w } = c.area;
    const count = add(c, text(c.scene, cx - 60, y + 40, '', 24, { color: C.muted }));
    speaker(c, cx + 170, y + 40, () => s.rounds[Math.min(r, s.rounds.length - 1)], 60);
    const field = c.scene.add.graphics().fillStyle(C.leafSoft, 1).fillRoundedRect(c.area.x + 30, y + 90, w - 60, 420, 30);
    add(c, field);
    const ask = () => { if (!c.alive()) return; count.setText(`听一听，抓住它！ ${r + 1} / ${s.rounds.length}`); say(s.rounds[r]); };
    const pool = shuffle(s.pool), lane = 400 / pool.length;
    pool.forEach((wd, i) => {
      const ry = y + 110 + lane * (i + 0.5), left = c.area.x + 110, right = c.area.x + w - 110;
      const runner = add(c, art(c.scene, Phaser.Math.Between(left, right), ry, word(wd).art, Math.min(90, lane * 0.95)));
      runner.setSize(110, Math.min(110, lane)).setInteractive({ useHandCursor: true });
      const run = () => {
        if (!runner.active) return;
        const to = runner.x < cx ? right : left;
        runner.scaleX = to > runner.x ? -1 : 1; // face where it runs
        c.scene.tweens.add({ targets: runner, x: to, duration: Phaser.Math.Between(2600, 4200), ease: 'Sine.inOut', onComplete: run });
      };
      c.scene.tweens.add({ targets: runner, y: ry - 8, duration: 220, yoyo: true, repeat: -1 });
      run();
      runner.on('pointerup', () => {
        if (r >= s.rounds.length) return;
        if (wd !== s.rounds[r]) { c.miss(); hop(c.scene, runner); return; }
        r++;
        if (r < s.rounds.length) { c.cheer({ x: runner.x, y: runner.y }); c.later(800, ask); }
        else { c.scene.tweens.killTweensOf(c.layer.list); c.done('All caught! 全抓到了！', { x: runner.x, y: runner.y }); }
      });
    });
    ask();
  },

  /* pair pictures with words */
  match(c, s) {
    let pick: { card: Card; w: string; side: 'pic' | 'word' } | null = null, left = s.words.length;
    const { y } = c.area;
    hint(c, '把图片和单词连起来');
    const tap = (card: Card, w: string, side: 'pic' | 'word') => {
      if (card.state_ === 'ok') return;
      if (side === 'word') say(w); else sfx.tap();
      if (!pick || pick.side === side) { pick?.card.setState('idle'); pick = { card, w, side }; card.setState('sel'); return; }
      if (pick.w === w) {
        card.setState('ok'); pick.card.setState('ok'); say(w);
        if (--left === 0) c.done(undefined, card); else c.cheer(card);
      } else { pick.card.setState('idle'); c.miss(card); }
      pick = null;
    };
    const pics = shuffle(s.words), names = shuffle(s.words);
    cardRow(c, pics.map(w => ({ emoji: word(w).art })), y + 180, 190, 170, (card, i) => tap(card, pics[i], 'pic'));
    cardRow(c, names.map(w => ({ label: w })), y + 390, 190, 100, (card, i) => tap(card, names[i], 'word'), 40);
  },

  spell(c, s) {
    sequence(c, {
      target: s.word.split(''), pool: shuffle((s.word + (s.extra || '')).split('')), emoji: word(s.word).art, audio: s.word,
      hint: s.feed ? '拼对它的名字，喂它星尘' : '它睡着了！拼出名字叫醒它', tile: true, sleepy: !s.feed,
      after: word(s.word).sound, msg: s.feed ? 'Yummy! 好吃！' : 'Wake up! 它醒啦！',
    });
  },

  order(c, s) {
    sequence(c, { target: s.words, pool: shuffle(s.words), emoji: s.art, audio: s.words.join(' '), hint: '按顺序点出句子：' + s.zh, tile: false });
  },

  /* repeat after the narrator. Speech scoring is not connected yet: pressing the mic passes after 2 s. */
  speak(c, s) {
    let busy = false;
    const { cx, y } = c.area;
    const pic = add(c, art(c.scene, cx, y + 130, word(s.word).art, 140));
    add(c, text(c.scene, cx, y + 260, s.en, 46, { display: true }));
    speaker(c, cx - 90, y + 360, s.en);
    const bars = [0, 1, 2, 3, 4].map(i => add(c, c.scene.add.rectangle(cx + 200 + i * 16, y + 360, 8, 30, C.coral).setAlpha(0.25)));
    const tip = add(c, text(c.scene, cx, y + 450, '先听，再按红色话筒大声读出来', 24, { color: C.muted }));
    add(c, text(c.scene, cx, y + 500, '原型演示：还没有接入语音评测，按下话筒 2 秒后自动通过。', 17, { color: C.muted }));
    const mic: Button = add(c, new Button(c.scene, cx + 70, y + 360, {
      kind: 'mic', emoji: '🎤', w: 104, size: 54, onClick: () => {
        if (busy) return;
        busy = true; tip.setText('正在听…');
        const tw = c.scene.tweens.add({ targets: bars, scaleY: { from: 0.4, to: 1.6 }, alpha: 1, duration: 200, yoyo: true, repeat: -1, delay: c.scene.tweens.stagger(60, {}) });
        c.later(2200, () => {
          tw.stop(); bars.forEach(b => b.setScale(1).setAlpha(0.25));
          tip.setText(word(s.word).sound); hop(c.scene, pic);
          c.done('Well done! 说得真好！', pic);
          c.later(500, () => say(word(s.word).sound));
        });
      },
    }));
    void mic;
    say(s.en);
  },

  /* answer the farmer: lines and choices come from the Ink knot */
  dialog(c, s) {
    const { cx, y, x, w } = c.area;
    hint(c, '替 Milo 选出正确的回答');
    // at most four bubbles on screen: older ones slide up and away
    const bubbles: Phaser.GameObjects.Container[] = [];
    const ROW = 74, MAX = 4, top = y + 80;
    const bubble = (s: string, mine: boolean, emoji?: string) => {
      if (bubbles.length === MAX) {
        const old = bubbles.shift()!;
        c.scene.tweens.add({ targets: old, alpha: 0, duration: 200, onComplete: () => old.destroy() });
        bubbles.forEach(o => c.scene.tweens.add({ targets: o, y: o.y - ROW, duration: 250 }));
      }
      const t = text(c.scene, 0, 0, s, 28, { display: true });
      const bw = t.width + (emoji ? 110 : 50), bh = 62;
      const bx = mine ? x + w - 60 - bw / 2 : x + 60 + bw / 2;
      const box = c.scene.add.container(bx, top + bubbles.length * ROW, [roundRect(c.scene, bw, bh, 20, mine ? C.leafSoft : C.bg, mine ? C.leaf : C.line, 2), t]);
      if (emoji) { t.x = -30; box.add(art(c.scene, bw / 2 - 40, 0, emoji, 46)); }
      box.add(art(c.scene, mine ? bw / 2 + 36 : -bw / 2 - 36, 0, mine ? '🦊' : '👨‍🌾', 50));
      add(c, box);
      bubbles.push(box);
      box.setScale(0.6).setAlpha(0);
      c.scene.tweens.add({ targets: box, scale: 1, alpha: 1, duration: 260, ease: 'Back.out' });
      return box;
    };
    let b = 0;
    let opts: Card[] = [];
    const turn = () => {
      if (!c.alive()) return;
      while (b < s.beats.length && s.beats[b].kind === 'line') {
        const l = s.beats[b++] as InkLine;
        bubble(l.text, false, typeof l.tags.art === 'string' ? l.tags.art : undefined);
        sfx.pop(); say(l.text);
      }
      const ch = s.beats[b] as InkChoice | undefined;
      if (!ch) return c.done('Great talk! 对话完成！', { x: cx, y: y + 300 });
      const items = ch.options.map(o => ({ label: o }));
      const gap = 20, ow = Math.min(340, (w - 80 - gap * (items.length - 1)) / items.length);
      opts = items.map((it, i) => add(c, new Card(c.scene, cx - ((items.length - 1) * (ow + gap)) / 2 + i * (ow + gap), y + 470, ow, 80, { ...it, size: 26 }, card => {
        if (ch.options[i] !== ch.answer) return c.miss(card);
        opts.forEach(o => o.destroy());
        const mine = bubble(ch.answer, true);
        say(ch.answer); b++;
        if (b < s.beats.length) { c.cheer(mine); c.later(1500, turn); } else c.done('Great talk! 对话完成！', mine);
      })));
    };
    turn();
  },
};

/* spelling and sentence building share one mechanic: tap pieces in the right order */
function sequence(c: StepCtx, o: { target: string[]; pool: string[]; emoji: string; audio: string; hint: string; tile: boolean; sleepy?: boolean; after?: string; msg?: string }) {
  let pos = 0;
  const { cx, y } = c.area;
  hint(c, o.hint);
  const pic = add(c, art(c.scene, cx - 60, y + 150, o.emoji, 130));
  if (o.sleepy) { pic.setAlpha(0.4); add(c, art(c.scene, cx + 10, y + 90, '💤', 50)); }
  speaker(c, cx + 110, y + 150, o.audio, 70);
  const sw = o.tile ? 86 : 150, gap = 16, total = o.target.length * sw + (o.target.length - 1) * gap;
  const slots = o.target.map((_, i) => {
    const x = cx - total / 2 + sw / 2 + i * (sw + gap);
    const g = c.scene.add.graphics({ x, y: y + 300 });
    g.lineStyle(4, C.line, 1).lineBetween(-sw / 2 + 6, 36, sw / 2 - 6, 36);
    add(c, g);
    return x;
  });
  const cw = o.tile ? 92 : 170;
  const tiles = cardRow(c, o.pool.map(p => ({ label: p })), y + 450, cw, 92, (card, i) => {
    if (pos >= o.target.length || card.state_ === 'ok') return;
    if (o.pool[i] !== o.target[pos]) return c.miss(card);
    sfx.pop();
    card.setState('ok').disableInteractive();
    c.scene.tweens.add({ targets: card, x: slots[pos], y: y + 290, scale: o.tile ? 0.95 : 1, duration: 250, ease: 'Quad.out' });
    pos++;
    if (pos === o.target.length) {
      c.scene.tweens.add({ targets: pic, alpha: 1, scale: pic.scale * 1.12, duration: 300, yoyo: true });
      say(o.audio, o.after ?? []); c.done(o.msg, { x: cx, y: y + 150 });
    }
  }, o.tile ? 44 : 34);
  void tiles;
  say(o.audio);
}

