/* 魔法试炼: the learning engine's questions played as little scene games instead of cards (GDD §4.9).
   The words never come from the place: every round asks the engine for the child's next item (by their own band)
   and the scene only decides how it looks. A question's type picks the game:
     - a picture question (pick the picture for a word)  → 寻物: things peek out of the grass / fog, tap the one you hear
     - fill the blank (word.cloze, sent.blank)            → 符文门: tap the rune that completes the sentence on the door
     - build a sentence from word tiles                   → 回声: the sentence's words float as echoes, catch them in order
     - anything else                                      → the usual question card
   The current region gives the backdrop and the decor (forest fog and fireflies, meadow petals). */
import Phaser from 'phaser';
import { C, W, H, Button, art, text, roundRect, cardShape, txt, halo } from '../ui/kit';
import { enter, go, backButton } from './common';
import { burst, floatText } from '../ui/fx';
import { lookOf, type Look } from '../ui/scenery';
import { G, cfg, region } from '../core/data/content';
import { S } from '../core/progress/save';
import { nextQuestion } from '../core/learn/engine';
import { sameTile, type Question } from '../core/learn/questions';
import { askQuestion } from '../ui/question';
import { recordAnswer } from './learning';
import { rng, day, now } from '../app';
import { say, sfx } from '../core/audio';

/** questions in one trial (cfg.trialRounds) */
const rounds = () => cfg().trialRounds;
type Data = { back?: string };

export class TrialScene extends Phaser.Scene {
  constructor() { super('Trial'); }
  private look: Look = 'meadow';
  private back = 'Learn';
  private dots: Phaser.GameObjects.Graphics[] = [];
  create(d: Data = {}) {
    this.back = d.back ?? 'Learn';
    enter(this);
    this.look = lookOf(region(S().currentRegion).themeTags);
    backButton(this, '← 返回', () => go(this, this.back));
    text(this, W / 2, 44, this.look === 'forest' ? '🌫️ 迷雾试炼' : '🌼 草地试炼', 32, { display: true }).setStroke(halo('#fff8e6'), 6);
    this.dots = [];
    for (let i = 0; i < rounds(); i++) { const g = this.add.graphics().setDepth(20); this.dots.push(g); this.dot(i, 'todo'); }
    this.ambient();
    void this.run();
  }
  private dot(i: number, st: 'todo' | 'now' | 'ok' | 'bad') {
    const g = this.dots[i], x = W / 2 + (i - (rounds() - 1) / 2) * 30, y = 84;
    g.clear().fillStyle(st === 'ok' ? C.leaf : st === 'bad' ? C.coral : st === 'now' ? C.sun : 0xffffff, 1).fillCircle(x, y, st === 'now' ? 9 : 7).lineStyle(2, C.ink, 0.5).strokeCircle(x, y, st === 'now' ? 9 : 7);
  }

  /** drifting fog and fireflies in the forest, falling petals on the meadow */
  private ambient() {
    if (this.look === 'forest') {
      for (let i = 0; i < 4; i++) {
        const fog = this.add.graphics().setDepth(4).setAlpha(0.32);
        for (let k = 0; k < 6; k++) fog.fillStyle(0xffffff, 1).fillEllipse(k * 90, Math.sin(k) * 14, 170, 60);
        fog.setPosition(-500 + i * 420, 260 + i * 110);
        this.tweens.add({ targets: fog, x: fog.x + 900, duration: 26000 + i * 5000, repeat: -1, yoyo: true, ease: 'Sine.inOut' });
      }
      for (let i = 0; i < 14; i++) {
        const f = this.add.circle(rng.int(40, W - 40), rng.int(180, H - 60), 3, 0xfff59a).setDepth(6).setAlpha(0);
        this.tweens.add({ targets: f, alpha: { from: 0, to: 0.9 }, y: f.y - 30, duration: 1400 + rng.int(0, 1400), yoyo: true, repeat: -1, delay: rng.int(0, 2000) });
      }
    } else {
      for (let i = 0; i < 16; i++) {
        const p = this.add.rectangle(rng.int(0, W), rng.int(-200, 0), 8, 6, i % 2 ? 0xffb7c5 : 0xfff1a8).setDepth(6).setAngle(rng.int(0, 90));
        this.tweens.add({ targets: p, y: H + 40, x: p.x + rng.int(-120, 120), angle: p.angle + 360, duration: 7000 + rng.int(0, 5000), repeat: -1, delay: rng.int(0, 6000) });
      }
    }
  }

  private async run() {
    let right = 0, points = 0, last: string | undefined;
    for (let i = 0; i < rounds(); i++) {
      this.dot(i, 'now');
      const q = nextQuestion(S(), day(), now(), rng, last);
      if (!q) break;
      last = q.itemId;
      const t0 = Date.now();
      let ok: boolean;
      if (q.optionsAreEmoji) ok = await this.find(q);
      else if (q.type === 'word.cloze' || q.type === 'sent.blank') ok = await this.rune(q);
      else if (q.mode === 'arrange' && q.joiner === ' ') ok = await this.echo(q);
      else ok = (await askQuestion(this, q, { cx: W / 2, top: 130, w: 1120, h: 600 })).correct;
      const r = await recordAnswer(this, q, ok, Date.now() - t0);
      if (ok) right++;
      points += r?.points ?? 0;
      this.dot(i, ok ? 'ok' : 'bad');
    }
    this.summary(right, points);
  }

  /* ---------- 寻物: hear a word, tap the thing ---------- */
  private find(q: Question): Promise<boolean> {
    return new Promise(resolve => {
      const L = this.add.container(0, 0).setDepth(10);
      const word = q.prompt.speak ?? '';
      L.add(cardShape(this, 560, 70, 24, C.surface, C.line, { strokeW: 3 }).setPosition(W / 2, 150));
      L.add(text(this, W / 2 - 30, 150, this.look === 'forest' ? '雾里藏着东西，听一听，找到它！' : '草丛里有东西，听一听，找到它！', 21, { weight: 800 }));
      L.add(new Button(this, W / 2 + 240, 150, { kind: 'round', emoji: '🔊', w: 56, size: 26, onClick: () => say(word) }));
      this.time.delayedCall(300, () => say(word));
      // the options plus two more things, so the field feels full
      const extra = rng.shuffle(G().knowledge.words.filter(w => w.emoji && !q.options!.includes(w.emoji)).map(w => w.emoji)).slice(0, 2);
      const things = rng.shuffle([...q.options!, ...extra]);
      const cells = rng.shuffle([0, 1, 2, 3, 4, 5, 6, 7]).slice(0, things.length);
      let done = false;
      const views: { c: Phaser.GameObjects.Container; e: string; sign?: Phaser.GameObjects.Text }[] = [];
      things.forEach((e, i) => {
        const cell = cells[i], x = 190 + (cell % 4) * 300 + rng.int(-40, 40), y = 440 + Math.floor(cell / 4) * 180 + rng.int(-20, 20);
        const c = this.add.container(x, y);
        // the hiding place: a fog bank in the forest, a drawn bush (three leafy humps) on the meadow
        const cover = this.add.graphics();
        if (this.look === 'forest') cover.fillStyle(0xffffff, 0.75).fillEllipse(0, 30, 150, 52);
        else {
          cover.fillStyle(0x3f8f4a, 1).fillEllipse(-38, 38, 70, 50).fillEllipse(38, 38, 70, 50).fillEllipse(0, 30, 84, 60);
          cover.fillStyle(0x5cb85f, 1).fillEllipse(-34, 32, 46, 30).fillEllipse(34, 32, 46, 30).fillEllipse(0, 22, 56, 34);
        }
        const thing = art(this, 0, 0, e, 84);
        // its Chinese meaning on a little sign in front of the hiding place (a picture alone can be unclear)
        const zh = q.options!.includes(e) ? q.optionsZh?.[q.options!.indexOf(e)] : G().knowledge.words.find(w => w.emoji === e)?.zh.split('；')[0];
        const sign = zh ? text(this, 0, 74, zh, 20, { weight: 800, color: C.ink }).setStroke(halo('#fff8e6'), 6) : undefined;
        c.add([thing, cover, ...(sign ? [sign] : [])]).setSize(130, 150).setInteractive({ useHandCursor: true });
        // peek-a-boo: each thing bobs up from its hiding place on its own beat
        this.tweens.add({ targets: thing, y: -16, duration: 700 + rng.int(0, 500), yoyo: true, repeat: -1, ease: 'Sine.inOut', delay: rng.int(0, 600) });
        c.setScale(0); this.tweens.add({ targets: c, scale: 1, duration: 300, ease: 'Back.out', delay: 100 + i * 80 });
        L.add(c); views.push({ c, e, sign });
        c.on('pointerup', () => {
          if (done) return; done = true;
          const good = e === q.answer, tv = views.find(v => v.e === q.answer)!, target = tv.c;
          if (good) { sfx.good(); burst(this, x, y, 16); }
          else {
            sfx.bad(); this.tweens.add({ targets: c, x: x + 10, duration: 50, yoyo: true, repeat: 4 }); c.setAlpha(0.45);
            const ring = this.add.circle(target.x, target.y, 74).setStrokeStyle(6, C.sun).setDepth(11); L.add(ring);
            this.tweens.add({ targets: ring, scale: 1.2, alpha: 0.4, duration: 400, yoyo: true, repeat: 2 });
          }
          // the right thing comes forward with its name
          this.time.delayedCall(good ? 150 : 900, () => {
            tv.sign?.setVisible(false); // the full answer line comes up under it instead
            this.tweens.add({ targets: target, x: W / 2, y: 400, scale: 1.7, duration: 450, ease: 'Back.out' });
            const label = text(this, W / 2, 520, q.reveal, 30, { display: true, color: good ? C.leaf : C.ink }).setStroke(halo('#fff8e6'), 6).setDepth(12);
            L.add(label); if (q.say) say(q.say);
          });
          this.time.delayedCall(good ? 1500 : 2300, () => { L.destroy(); resolve(good); });
        });
      });
    });
  }

  /* ---------- 符文门: the rune that completes the sentence opens the door ---------- */
  private rune(q: Question): Promise<boolean> {
    return new Promise(resolve => {
      const L = this.add.container(0, 0).setDepth(10);
      const dx = W / 2, dy = 360, dw = 780, dh = 330;
      // light behind the door, seen when it opens
      const glow = this.add.graphics(); glow.fillStyle(0xfff2b0, 1).fillRect(dx - dw / 2 + 20, dy - dh / 2 + 20, dw - 40, dh - 40);
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; glow.fillStyle(0xffffff, 0.5).fillTriangle(dx, dy, dx + Math.cos(a - 0.1) * 400, dy + Math.sin(a - 0.1) * 400, dx + Math.cos(a + 0.1) * 400, dy + Math.sin(a + 0.1) * 400); }
      L.add(glow);
      const half = (side: -1 | 1) => {
        const c = this.add.container(dx + side * dw / 4, dy), g = this.add.graphics();
        g.fillStyle(0x4b4f5c, 1).fillRect(-dw / 4, -dh / 2, dw / 2, dh).fillStyle(0x5d6272, 1);
        for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) g.fillRect(-dw / 4 + 10 + k * (dw / 6 - 4) + (r % 2) * 20, -dh / 2 + 10 + r * (dh / 4), dw / 6 - 20, dh / 4 - 12);
        g.lineStyle(6, 0x2b2d35, 1).strokeRect(-dw / 4, -dh / 2, dw / 2, dh);
        c.add(g); return c;
      };
      const left = half(-1), right = half(1);
      L.add([left, right]);
      const runes = text(this, dx, dy - dh / 2 + 34, '✦ ᚱ ᚢ ᚾ ᛖ ✦', 22, { color: 0x9fd8ff, weight: 900 });
      const line = text(this, dx, dy - 10, q.prompt.en ?? '', 32, { display: true, color: 0xf3ead2, wrap: dw - 100 });
      const zh = text(this, dx, dy + dh / 2 - 46, q.prompt.zh ?? '', 19, { color: 0xc9c3b0, wrap: dw - 100 });
      L.add([runes, line, zh]);
      L.add(text(this, dx, dy + dh / 2 + 34, '选一块符文石放进空格，门就会打开', 18, { color: C.ink, weight: 800 }).setStroke(halo('#fff8e6'), 5));
      this.tweens.add({ targets: runes, alpha: 0.5, duration: 900, yoyo: true, repeat: -1 });
      let done = false;
      const stones: Phaser.GameObjects.Container[] = [];
      q.options!.forEach((o, i) => {
        const n = q.options!.length, x = dx + (i - (n - 1) / 2) * 280, y = 640;
        const tw = Math.max(150, this.make.text({ text: o, style: txt(26, { display: true }) }, false).width + 50);
        const c = this.add.container(x, y);
        const aura = this.add.ellipse(0, 0, tw + 30, 100, 0x9fd8ff, 0.35);
        c.add([aura, roundRect(this, tw, 76, 26, 0x6b7080, 0x2b2d35, 4), text(this, 0, 0, o, 26, { display: true, color: 0xe9f6ff })]);
        c.setSize(tw, 80).setInteractive({ useHandCursor: true });
        this.tweens.add({ targets: c, y: y - 10, duration: 900 + i * 150, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
        this.tweens.add({ targets: aura, scale: 1.15, alpha: 0.15, duration: 800, yoyo: true, repeat: -1 });
        L.add(c); stones.push(c);
        c.on('pointerup', () => {
          if (done) return; done = true;
          const good = o === q.answer, rightStone = stones[q.options!.indexOf(q.answer)];
          this.tweens.killTweensOf(c);
          const fill = () => { line.setText((q.prompt.en ?? '').replace('___', q.answer)).setColor('#ffe27a'); if (q.say) say(q.say); };
          if (good) {
            this.tweens.add({ targets: c, x: dx, y: dy - 10, scale: 0.6, alpha: 0, duration: 380, onComplete: () => {
              fill(); sfx.good(); burst(this, dx, dy, 18);
              this.time.delayedCall(450, () => {
                sfx.whoosh();
                this.tweens.add({ targets: left, x: left.x - dw / 2 - 40, duration: 700, ease: 'Cubic.in' });
                this.tweens.add({ targets: right, x: right.x + dw / 2 + 40, duration: 700, ease: 'Cubic.in' });
                this.tweens.add({ targets: [runes, line, zh], alpha: 0, duration: 400, delay: 300 });
              });
            } });
            this.time.delayedCall(2100, () => { L.destroy(); resolve(true); });
          } else {
            // the wrong rune cracks and falls; the right one glows and slides in, the door stays shut
            sfx.bad();
            this.tweens.add({ targets: c, x: c.x + 8, duration: 45, yoyo: true, repeat: 5, onComplete: () => this.tweens.add({ targets: c, y: H + 80, angle: 40, alpha: 0, duration: 500, ease: 'Quad.in' }) });
            this.time.delayedCall(700, () => { this.tweens.killTweensOf(rightStone); this.tweens.add({ targets: rightStone, x: dx, y: dy - 10, scale: 0.6, alpha: 0, duration: 450, onComplete: fill }); });
            this.time.delayedCall(2600, () => { L.destroy(); resolve(false); });
          }
        });
      });
    });
  }

  /* ---------- 回声: the sentence's words float as echoes; catch them in order ---------- */
  private echo(q: Question): Promise<boolean> {
    return new Promise(resolve => {
      const L = this.add.container(0, 0).setDepth(10);
      const forest = this.look === 'forest';
      L.add(art(this, 150, 430, forest ? '🌳' : '🔔', forest ? 210 : 130));
      L.add(text(this, 150, 580, forest ? '回声之树' : '风铃', 18, { weight: 800 }).setStroke(halo('#fff8e6'), 5));
      L.add(cardShape(this, 900, 96, 24, C.surface, C.line, { strokeW: 3 }).setPosition(W / 2 + 80, 160));
      L.add(text(this, W / 2 + 80, 140, forest ? '回声之树把一句话打散了，按顺序把回声接回来' : '风把一句话吹散了，按顺序把词接回来', 17, { color: C.muted, weight: 800 }));
      L.add(text(this, W / 2 + 80, 174, q.prompt.zh ?? q.prompt.en ?? '', 24, { display: true, wrap: 860 }));
      if (q.prompt.speak) this.time.delayedCall(300, () => say(q.prompt.speak!));
      const gl = new Map((q.prompt.gloss ?? []).map(g => [g.en, g.zh.split('；')[0]]));
      const want = q.answer.split(' ');
      // answer line: one slot per word, wrapped into rows
      const size = 24, widths = want.map(w => this.make.text({ text: w, style: txt(size, { display: true }) }, false).width + 34);
      const maxW = 1000, rows: number[][] = [[]]; let used = 0;
      widths.forEach((w, i) => { if (rows[rows.length - 1].length && used + w + 10 > maxW) { rows.push([]); used = 0; } rows[rows.length - 1].push(i); used += w + 10; });
      const slot: { x: number; y: number }[] = [];
      rows.forEach((r, ri) => { const tot = r.reduce((s, i) => s + widths[i] + 10, -10); let x = W / 2 + 80 - tot / 2; r.forEach(i => { slot[i] = { x: x + widths[i] / 2, y: 610 + ri * 62 - (rows.length - 1) * 31 }; x += widths[i] + 10; }); });
      const lineG = this.add.graphics(); want.forEach((_, i) => lineG.fillStyle(0xffffff, 0.55).fillRoundedRect(slot[i].x - widths[i] / 2, slot[i].y - 24, widths[i], 48, 14).lineStyle(2, C.line, 1).strokeRoundedRect(slot[i].x - widths[i] / 2, slot[i].y - 24, widths[i], 48, 14));
      L.add(lineG);
      // the echoes: every tile drifts in the air above the line
      let next = 0, mistakes = 0, finished = false;
      const tiles = q.tiles!;
      const spots = rng.shuffle(Array.from({ length: Math.max(tiles.length, 12) }, (_, k) => k)).slice(0, tiles.length);
      tiles.forEach((t, i) => {
        const k = spots[i], cols = 4, x = 400 + (k % cols) * 200 + rng.int(-40, 40), y = 270 + Math.floor(k / cols) * 92 + rng.int(-14, 14);
        const tw = this.make.text({ text: t, style: txt(size, { display: true }) }, false).width + 40, sub = gl.get(t);
        const c = this.add.container(x, y);
        const glowRing = this.add.ellipse(0, 0, tw + 26, 74, forest ? 0xd8f4ff : 0xfff3b0, 0.5);
        c.add([glowRing, roundRect(this, tw, 54, 27, C.surface, forest ? 0x7cc4e8 : C.sunShade, 3), text(this, 0, sub ? -7 : 0, t, size, { display: true })]);
        if (sub) c.add(text(this, 0, 15, sub, 12, { color: C.muted, weight: 800 }));
        c.setSize(tw, 56).setInteractive({ useHandCursor: true }).setAlpha(0);
        this.tweens.add({ targets: c, alpha: 1, duration: 300, delay: 80 * i });
        const bob = this.tweens.add({ targets: c, x: x + rng.int(-18, 18), y: y + rng.int(-14, 14), duration: 1300 + rng.int(0, 900), yoyo: true, repeat: -1, ease: 'Sine.inOut' });
        this.tweens.add({ targets: glowRing, alpha: 0.15, scale: 1.12, duration: 900 + rng.int(0, 400), yoyo: true, repeat: -1 });
        L.add(c);
        c.on('pointerup', () => {
          if (finished || !c.input?.enabled) return;
          if (sameTile(t, want[next])) {
            const at = slot[next]; next++;
            c.disableInteractive(); bob.stop(); glowRing.setVisible(false); sfx.tap();
            this.tweens.add({ targets: c, x: at.x, y: at.y, duration: 320, ease: 'Back.out' });
            if (next === want.length) {
              finished = true;
              this.time.delayedCall(380, () => {
                if (q.say) say(q.say);
                if (!mistakes) { sfx.good(); burst(this, W / 2 + 80, slot[0].y, 18); }
                L.add(text(this, W / 2 + 80, slot[want.length - 1].y + 52, q.reveal, 18, { color: mistakes ? C.ink : C.leaf, weight: 800, wrap: 900 }).setStroke(halo('#fff8e6'), 4));
              });
              this.time.delayedCall(2000, () => { L.destroy(); resolve(mistakes === 0); });
            }
          } else {
            // not this one yet: it flashes and wobbles; three misses and the echoes line up by themselves
            mistakes++; sfx.bad();
            floatText(this, c.x, c.y - 30, '还不是它', C.coral);
            this.tweens.add({ targets: c, angle: 8, duration: 60, yoyo: true, repeat: 3 });
            if (mistakes >= 3) this.autoFinish(L, want, slot, () => { finished = true; this.time.delayedCall(1600, () => { L.destroy(); resolve(false); }); }, q);
          }
        });
      });
    });
  }
  /** after too many misses: the echoes fly into place on their own, so the child sees the sentence */
  private autoFinish(L: Phaser.GameObjects.Container, want: string[], slot: { x: number; y: number }[], done: () => void, q: Question) {
    const left = L.list.filter(o => o instanceof Phaser.GameObjects.Container && (o as Phaser.GameObjects.Container).input?.enabled) as Phaser.GameObjects.Container[];
    const used = new Set<Phaser.GameObjects.Container>();
    want.forEach((w, i) => {
      const c = left.find(x => !used.has(x) && sameTile((x.list[2] as Phaser.GameObjects.Text).text, w));
      if (!c) return;
      used.add(c); c.disableInteractive(); this.tweens.killTweensOf(c);
      this.tweens.add({ targets: c, x: slot[i].x, y: slot[i].y, duration: 400, delay: i * 120 });
    });
    if (q.say) this.time.delayedCall(want.length * 120 + 300, () => say(q.say!));
    done();
  }

  private summary(right: number, points: number) {
    const L = this.add.container(W / 2, H / 2).setDepth(30);
    L.add(cardShape(this, 640, 400, 34, C.surface, C.line, { strokeW: 3, wood: true }));
    L.add(art(this, 0, -120, right >= rounds() - 1 ? '🏆' : right >= rounds() / 2 ? '⭐' : '🌱', 90));
    L.add(text(this, 0, -40, '试炼完成！', 40, { display: true, color: C.leaf }));
    L.add(text(this, 0, 14, `答对 ${right} / ${rounds()}　　📖 学识积分 +${points}`, 24, { weight: 800 }));
    L.add(text(this, 0, 54, '这里的题和战斗里的一样，都按你自己的年级和进度来出。', 15, { color: C.muted }));
    L.add(new Button(this, -140, 130, { label: '再来一轮', w: 240, h: 66, pulse: true, onClick: () => this.scene.restart({ back: this.back }) }));
    L.add(new Button(this, 140, 130, { label: '返回', kind: 'alt', w: 200, h: 66, onClick: () => go(this, this.back) }));
    L.setScale(0.8).setAlpha(0); this.tweens.add({ targets: L, scale: 1, alpha: 1, duration: 260, ease: 'Back.out' });
  }
}
