/* Story: plays one Ink knot as a dialogue (speaker, line, choices). Without a knot it plays the
   current chapter of the current region; at its end the chapter battle (if any) is offered.
   Bilingual lines are written "English ｜ 中文": the English is shown large and read aloud (🔊 replays it),
   the Chinese sits underneath and can be hidden with the 中文 switch (remembered in settings.storyZh).
   Branching (GDD §10.5): a beat tagged "# fail: why" is a wrong turn. The scene shows why and offers to redo the part
   from the last checkpoint, or the whole chapter; a chapter finished without a wrong turn earns a ⭐ toast. */
import Phaser from 'phaser';
import { C, W, H, Button, text, roundRect, cardShape } from '../ui/kit';
import { enter, go, toast, gainsText } from './common';
import { StoryRun, applyTags, speakerInfo, currentChapter, finishReading, failOf, type Beat } from '../story/story';
import { S, commit } from '../core/progress/save';
import { region, findBattle } from '../core/data/content';
import { rng } from '../app';
import { sfx, say, stopVoice } from '../core/audio';
import { charArt } from '../ui/actor';

/** "English ｜ 中文" → both halves; a line without the bar is Chinese only */
export function splitLine(s: string): { en: string; zh: string } {
  const i = s.indexOf('｜');
  if (i < 0) return { en: '', zh: s.trim() };
  return { en: s.slice(0, i).trim(), zh: s.slice(i + 1).trim() };
}
/** the part of a line to read aloud: its English, without a Chinese lead-in ("日记：Stay on the path!" → "Stay on the path!") */
const spoken = (en: string) => en.replace(/^.*[一-鿿：]\s*/, '').trim();
const showZh = () => S().settings.storyZh !== false;

export class StoryScene extends Phaser.Scene {
  constructor() { super('Story'); }
  private run!: StoryRun;
  private layer!: Phaser.GameObjects.Container;
  private isChapter = false;
  private regionId = '';
  private back = 'Hub';
  private backData?: object;
  private ended = false;
  private fails = 0;
  private choicesMade = 0;
  /** a wrong turn written on a line with text: shown after that line */
  private pendingFail: string | null = null;

  create(d: { knot?: string; back?: string; backData?: object } = {}) {
    enter(this);
    this.ended = false;
    this.fails = 0; this.choicesMade = 0; this.pendingFail = null;
    this.regionId = S().currentRegion;
    this.back = d.back ?? 'Hub'; this.backData = d.backData;
    const ch = currentChapter(this.regionId);
    this.isChapter = !d.knot;
    const knot = d.knot ?? ch?.knot;
    if (!knot) { go(this, 'Hub'); return; }
    if (this.isChapter && ch) text(this, W / 2, 60, `${region(this.regionId).name} · ${ch.title}`, 30, { display: true });
    new Button(this, W - 100, 50, { label: '跳过 ⏭', kind: 'ghost', w: 140, h: 48, onClick: () => this.skip() }).setDepth(100); // above the tap-to-continue area
    this.zhButton();
    this.layer = this.add.container(0, 0);
    this.run = new StoryRun(this.regionId, knot, S().profile?.heroName ?? '勇者');
    this.step();
  }

  /** the 中文 on/off switch; flipping it redraws the beat on screen */
  private zhButton() {
    const btn = new Button(this, W - 260, 50, { label: showZh() ? '中文 ✓' : '中文 ✗', kind: 'ghost', w: 140, h: 48, onClick: () => {
      S().settings.storyZh = !showZh(); commit();
      btn.destroy(); this.zhButton();
      if (this.cur && !this.ended) { this.layer.removeAll(true); this.show(this.cur, false); }
    } }).setDepth(100);
  }

  private apply(b: Beat) {
    const g = applyTags(S(), this.regionId, b.tags, rng);
    if (g) { toast(this, '获得：' + gainsText(g), 'ok'); commit(); }
  }

  private cur: Beat | null = null;

  private step() {
    const b = this.run.next();
    this.layer.removeAll(true);
    stopVoice();
    this.cur = null;
    if (!b) { this.end(); return; }
    this.apply(b);
    const why = failOf(b);
    if (why !== null && (b.kind !== 'line' || !b.text)) { this.failCard(why); return; }
    if (why !== null) this.pendingFail = why;
    if (b.kind === 'line' && !b.text) { this.step(); return; }
    this.cur = b;
    this.show(b, true);
  }

  private show(b: Beat, speak: boolean) {
    if (b.kind === 'line') this.line(b, speak);
    else this.choices(b.options);
  }

  private line(b: Extract<Beat, { kind: 'line' }>, speak: boolean) {
    const who = speakerInfo(this.regionId, b.speaker, S());
    const L = this.layer;
    if (who) {
      const face = charArt(this, b.speaker === 'hero' ? W - 220 : 220, 330, who.id, who.emoji, 200);
      L.add(face);
      this.tweens.add({ targets: face, y: 318, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
    const box = this.add.container(W / 2, H - 170);
    box.add(cardShape(this, 1160, 230, 30, C.surface, C.line, { strokeW: 3 }));
    if (who) box.add(this.add.container(-480, -110, [roundRect(this, 180, 50, 25, C.sun), text(this, 0, 0, who.name, 24, { display: true, color: C.sunInk })]));
    const { en, zh } = splitLine(b.text), color = who ? C.ink : C.muted;
    if (en) {
      const both = showZh() && zh;
      box.add(text(this, 30, both ? -30 : 0, en, 32, { wrap: 960, color, weight: 800 }));
      if (both) box.add(text(this, 30, 50, zh, 22, { wrap: 960, color: C.muted }));
      const voice = spoken(en);
      if (voice) {
        box.add(new Button(this, -500, both ? -30 : 0, { emoji: '🔊', kind: 'alt', w: 72, h: 72, onClick: () => say(voice) }));
        if (speak) say(voice);
      }
    } else box.add(text(this, 0, 0, zh, 28, { wrap: 1060, color }));
    box.add(text(this, 520, 90, '点一下继续 ▶', 16, { color: C.muted }));
    L.add(box);
    const hit = this.add.rectangle(W / 2, H / 2, W, H, 0, 0.001).setInteractive();
    hit.on('pointerup', () => {
      sfx.page();
      if (this.pendingFail !== null) { const why = this.pendingFail; this.pendingFail = null; this.layer.removeAll(true); this.failCard(why); }
      else this.step();
    });
    L.add(hit);
    L.bringToTop(box);
  }

  private choices(options: string[]) {
    options.forEach((o, i) => {
      const { en, zh } = splitLine(o);
      const label = en ? (showZh() && zh ? `${en}　${zh}` : en) : zh;
      this.layer.add(new Button(this, W / 2, H - 260 + i * 90 - (options.length - 1) * 30, {
        label, kind: 'alt', w: 860, h: 72, size: 24, onClick: () => { this.choicesMade++; this.run.choose(i); this.step(); },
      }));
    });
  }

  /** the story went the wrong way: say why, then redo the part (from the last checkpoint) or the whole chapter */
  private failCard(why: string) {
    stopVoice();
    this.cur = null;
    this.fails++;
    sfx.bad();
    const L = this.layer;
    L.add(this.add.rectangle(W / 2, H / 2, W, H, 0x2a2238, 0.45).setInteractive());
    const box = this.add.container(W / 2, H / 2, [cardShape(this, 820, 420, 34, C.surface, C.line, { strokeW: 4 }),
      text(this, 0, -150, '😢 故事走偏了', 40, { display: true, color: C.coral }),
      text(this, 0, -60, why, 24, { wrap: 700, color: C.ink, weight: 800 }),
      text(this, 0, 20, '换一个选择，让故事回到正轨吧！', 18, { color: C.muted })]);
    box.add(new Button(this, -190, 110, { label: '从这一段重来', emoji: '↩️', w: 320, h: 72, size: 22, pulse: true, onClick: () => { this.layer.removeAll(true); this.run.restore('checkpoint'); this.step(); } }));
    box.add(new Button(this, 190, 110, { label: '整章重来', emoji: '📖', kind: 'alt', w: 280, h: 72, size: 22, onClick: () => { this.layer.removeAll(true); this.run.restore('start'); this.step(); } }));
    box.add(new Button(this, 0, 180, { label: '先回村子', kind: 'ghost', w: 200, h: 44, size: 16, onClick: () => go(this, 'Hub') }));
    box.setScale(0.8); this.tweens.add({ targets: box, scale: 1, duration: 260, ease: 'Back.out' });
    L.add(box);
  }

  private skip() {
    if (this.ended) return;
    // skipping takes the first choice each time, and never a wrong turn: on one it goes back and takes the next option
    for (let i = 0; i < 600; i++) {
      const b = this.run.next();
      if (!b) break;
      this.apply(b);
      if (failOf(b) !== null) { if (this.run.retryNextOption()) continue; this.run.restore('start'); break; }
      if (b.kind === 'choice') this.run.choose(0);
    }
    this.pendingFail = null;
    this.end();
  }

  private end() {
    if (this.ended) return;
    this.ended = true;
    this.layer.removeAll(true);
    if (!this.isChapter) { go(this, this.back, this.backData); return; }
    const ch = currentChapter(this.regionId);
    this.run.saveVars(); // what the child chose carries on into the next chapters
    finishReading(this.regionId);
    commit();
    if (this.choicesMade > 0 && this.fails === 0) toast(this, '一次都没走偏！⭐', 'ok');
    if (ch?.battle) {
      const b = findBattle(ch.battle).battle;
      const box = this.add.container(W / 2, H / 2, [cardShape(this, 760, 300, 30, C.surface, C.line, { strokeW: 3 }),
        text(this, 0, -90, '⚔️ ' + b.name, 34, { display: true }),
        text(this, 0, -36, `推荐冒险等级 ${b.recLevel}　你现在 ${S().adventure.level} 级`, 22, { color: S().adventure.level >= b.recLevel ? C.leaf : C.coral })]);
      box.add(new Button(this, -150, 70, { label: '开始战斗', w: 240, h: 72, pulse: true, onClick: () => go(this, 'Battle', { battle: b.id }) }));
      box.add(new Button(this, 150, 70, { label: '先回村子', kind: 'alt', w: 240, h: 72, onClick: () => go(this, 'Hub') }));
    } else go(this, 'Hub');
  }
}
