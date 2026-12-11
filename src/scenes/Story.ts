/* Story: plays one Ink knot as a dialogue (speaker, line, choices). Without a knot it plays the
   current chapter of the current region; at its end the chapter battle (if any) is offered.
   Bilingual lines are written "English ｜ 中文": the English is shown large and read aloud (🔊 replays it).
   The Chinese is hidden (2026-12-11): tapping the English sentence shows it underneath; a choice shows its Chinese
   with the small 中 button next to it. (This replaces the 中文 on/off switch; settings.storyZh is no longer read.)
   Story gold (GDD §10.2.1, 2026-12-11): a right choice, a finished hands-on moment (tap / drag / timing, read aloud) and a
   filled word gap each pay gold once (story.moment), and reading a main chapter to the end pays more (story.finish);
   the amount grows chapter by chapter, and every payment plays the coin fountain (ui/fx.ts).
   Branching (GDD §10.5): a beat tagged "# fail: why" is a wrong turn. The scene shows why and offers to redo the part
   from the last checkpoint, or the whole chapter; a chapter finished without a wrong turn earns 🌟 on the end card.
   Cutscenes (GDD §10.8): a line's stage tags (# stage, # walk, # emote, # tap, # timing …) are played on the wide stage
   (ui/stage.ts) before the line is shown; while a stage is open the dialogue box moves to the top and the speaker is
   marked on the stage. A hero line tagged # speak waits for the child to read its English aloud (ui/speech.ts).
   Reading (2026-12-11): where 跳过 is offered (replays, not the main chapter) it asks 快进演出 (the cutscene jumps to its
   end and nothing is read out, but every line and choice still comes one by one) or 整章跳过 (as before). A line tagged
   # word has a blank the child fills from three words (story/reading.ts). A chapter ends with how many English lines
   were read: ⭐ 全读完了 for all of them, 🌟 一次都没走偏 as before. */
import Phaser from 'phaser';
import { C, W, H, Button, text, roundRect, cardShape, halo, UI } from '../ui/kit';
import { enter, go, toast, gainsText, paintedBackdrop, tryAct } from './common';
import { StoryRun, speakerInfo, voiceOf, currentChapter, failOf, firstViewing, prepPhase, chapterOfKnot, type Beat, type Tag } from '../story/story';
import { knotMoments } from '../core/actions/ink';
import { coinFountain } from '../ui/fx';
import { S, regionState } from '../core/progress/save';
import { G, cfg, region, findBattle } from '../core/data/content';
import { clearFilm } from '../story/film';
import type { Gains } from '../core/progress/adventure';
import { SAVE_TAGS } from '../core/actions/story';
import { sfx, say, stopVoice, voiced } from '../core/audio';
import { charArt } from '../ui/actor';
import { Stage, stopStage } from '../ui/stage';
import { directionsOf, speakVerdict } from '../story/stage';
import { readingLines, parseWord, shuffledOptions, fillBlank, type ReadTally } from '../story/reading';
import { listen, stopListening } from '../ui/speech';
/** "English ｜ 中文" → both halves; a line without the bar is Chinese only */
export function splitLine(s: string): { en: string; zh: string } {
  const i = s.indexOf('｜');
  if (i < 0) return { en: '', zh: s.trim() };
  return { en: s.slice(0, i).trim(), zh: s.slice(i + 1).trim() };
}
/** the part of a line to read aloud: its English, without a Chinese lead-in ("日记：Stay on the path!" → "Stay on the path!") */
const spoken = (en: string) => en.replace(/^.*[一-鿿：]\s*/, '').trim();

export class StoryScene extends Phaser.Scene {
  constructor() { super('Story'); }
  private run!: StoryRun;
  private layer!: Phaser.GameObjects.Container;
  private isChapter = false;
  private regionId = '';
  private back = 'Hub';
  private backData?: object;
  private ended = false;
  private skipping = false;
  private fails = 0;
  private choicesMade = 0;
  /** a wrong turn written on a line with text: shown after that line */
  private pendingFail: string | null = null;
  /** the region was already cleared when this story began (then the clear animation is not played again) */
  private wasCleared = false;
  /** the cutscene stage (hidden until a # stage tag opens it) */
  private stage!: Stage;
  private titleText?: Phaser.GameObjects.Text;
  private knot = '';
  /** first time this story is seen (GDD §10.8): no 跳过 button, and a line goes on only once its voice has finished */
  private firstView = false;
  /** the voice of the line on screen has played to the end (or there is none) */
  private heard = true;
  /** counts the line's voice plays, so a stale one (🔊 pressed again, the next line) does not open the tap */
  private voiceSeq = 0;
  /** 快进演出: stage directions jump to their end and lines are not read out; every line still waits for a tap */
  private fast = false;
  /** the English lines this run went through and showed (the chapter-end "你读了 N 句") */
  private tally: ReadTally = { total: 0, shown: 0, skipped: false };
  /** the # word blank on the line now on screen has been filled */
  private solved = false;
  /** the Chinese of the line on screen has been tapped open */
  private zhOpen = false;
  /** the choice options whose Chinese has been opened (by index) */
  private zhChoices = new Set<number>();
  /** story gold: each moment of this reading gets a number in the order it is first met (the same moment met again
     after a redo keeps its number, so it is not paid twice); the server pays each (knot, number) once ever */
  private moments = new Map<string, number>();
  private momentCap = 0;

  create(d: { knot?: string; back?: string; backData?: object } = {}) {
    enter(this);
    this.ended = this.skipping = this.fast = false;
    this.tally = { total: 0, shown: 0, skipped: false };
    this.fails = 0; this.choicesMade = 0; this.pendingFail = null;
    this.moments = new Map();
    this.regionId = S().currentRegion;
    this.wasCleared = regionState(this.regionId).cleared;
    this.back = d.back ?? 'Hub'; this.backData = d.backData;
    const ch = currentChapter(this.regionId);
    this.isChapter = !d.knot;
    const knot = d.knot ?? ch?.knot;
    if (!knot) { go(this, 'Hub'); return; }
    this.knot = knot;
    this.momentCap = chapterOfKnot(this.regionId, knot) ? knotMoments(this.regionId, knot) ?? 0 : 0;
    this.firstView = firstViewing(this.regionId, knot, this.isChapter);
    // the chapter's painted scene (hdart.ts): this knot's picture, else the picture of the chapter it belongs to
    const chapters = region(this.regionId).chapters ?? [];
    const own = chapters.find(c => c.knot === knot) ?? chapters.find(c => knot.startsWith(c.knot + '_'));
    paintedBackdrop(this, `story_${this.regionId}_${own?.knot ?? knot}`, -11);
    if (this.isChapter && ch) this.titleText = text(this, W / 2, 60, `${region(this.regionId).name} · ${ch.title}`, 30, { display: true }).setStroke(halo('#fff1d2'), 8);
    this.stage = new Stage(this, this.regionId, S, open => this.titleText?.setVisible(!open));
    this.events.once('shutdown', () => stopListening());
    // 跳过 (GDD §10.8): never in the main story itself — the chapter read from the village's 看故事 (user request
    // 2026-12-11; replaces 2026-12-03's "always there"). Replays (再看一遍, 故事回顾) and other scenes keep it.
    if (!this.isChapter) new Button(this, W - 100, 50, { label: '跳过 ⏭', kind: 'ghost', w: 140, h: 48, onClick: () => this.skipMenu() }).setDepth(100); // above the tap-to-continue area
    this.layer = this.add.container(0, 0);
    this.run = new StoryRun(this.regionId, knot, S().profile?.heroName ?? '勇者');
    this.step();
  }

  /** story gold for one moment (a right choice, a hands-on moment, a filled gap): asks the server, and on a payment
     plays the coin fountain from (x, y). `id` names the moment within this reading. Main chapters only; never while
     skipping; a moment already paid (a replay) quietly pays nothing. */
  private async payMoment(id: string, x: number, y: number) {
    if (!this.momentCap || this.skipping || this.ended) return;
    let n = this.moments.get(id);
    if (n === undefined) { n = this.moments.size; this.moments.set(id, n); }
    if (n >= this.momentCap) return;
    const g = await tryAct<Gains | null>(this, 'story.moment', { regionId: this.regionId, knot: this.knot, n });
    if (g?.gold && this.sys.isActive()) coinFountain(this, x, y, g.gold, S().currencies.gold);
  }

  /** a beat's reward tags, given by the server (story.tags); only the tags that change the save are sent */
  private async apply(tags: Tag[]) {
    const keep = tags.filter(t => SAVE_TAGS.includes(t.tag));
    for (let i = 0; i < keep.length; i += 50) {
      const g = await tryAct<Gains | null>(this, 'story.tags', { regionId: this.regionId, knot: this.knot, tags: keep.slice(i, i + 50) });
      if (g && this.sys.isActive()) toast(this, '获得：' + gainsText(g), 'ok');
    }
  }

  private cur: Beat | null = null;

  private async step() {
    const b = this.run.next();
    this.layer.removeAll(true);
    stopVoice();
    this.cur = null;
    if (!b) { void this.end(); return; }
    this.solved = false; this.zhOpen = false; this.zhChoices.clear();
    if (b.kind === 'line' && splitLine(b.text).en) this.tally.total++;
    await this.apply(b.tags);
    if (this.ended || this.skipping || !this.scene.isActive()) return;
    // the stage directions on this line play first (a cutscene); the line's text comes after them
    const ds = directionsOf(b.tags);
    if (ds.length) {
      const fastBefore = this.fast;
      await this.stage.run(ds);
      if (this.ended || !this.scene.isActive()) return;
      // a hands-on moment done by the child (not torn down by 快进演出) pays story gold
      if (!fastBefore && !this.fast) b.tags.filter(t => ['tap', 'drag', 'timing'].includes(t.tag)).forEach((t, i) => void this.payMoment(`${t.tag}:${t.arg}`, W / 2, H / 2 + 60 + i));
    }
    const why = failOf(b);
    if (why !== null && (b.kind !== 'line' || !b.text)) { this.failCard(why); return; }
    if (why !== null) this.pendingFail = why;
    if (b.kind === 'line' && !b.text) { this.step(); return; }
    this.cur = b;
    this.heard = true;
    if (b.kind === 'line' && splitLine(b.text).en) this.tally.shown++;
    this.show(b, true);
  }

  private show(b: Beat, speak: boolean) {
    if (b.kind === 'line') this.line(b, speak);
    else this.choices(b.options);
  }

  private line(b: Extract<Beat, { kind: 'line' }>, speak: boolean) {
    const who = speakerInfo(this.regionId, b.speaker, S());
    const L = this.layer;
    const staged = this.stage.open;
    this.stage.focus(b.speaker);
    if (who && !staged) {
      const face = charArt(this, b.speaker === 'hero' ? W - 220 : 220, 330, who.id, who.emoji, 200);
      L.add(face);
      this.tweens.add({ targets: face, y: 318, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
    // on a stage the characters stand at the bottom, so the dialogue box goes to the top
    const box = this.add.container(W / 2, staged ? 195 : H - 170);
    box.add(cardShape(this, 1160, staged ? 200 : 230, 30, C.surface, C.line, { strokeW: 3 }));
    if (who) {
      const chip = this.add.container(-480, staged ? -100 : -110, [roundRect(this, 180, 50, 25, C.sun), text(this, 0, 0, who.name, 24, { display: true, color: C.sun === UI.Y ? UI.K : C.sunInk })]);
      // someone talking who is not on the stage gets a small face next to the name
      if (staged && !this.stage.has(b.speaker!)) chip.add(charArt(this, 130, -4, who.id, who.emoji, 64));
      box.add(chip);
    }
    const wordTag = b.tags.find(t => t.tag === 'word');
    const gap = wordTag ? parseWord(wordTag.arg) : null;
    const fill = (s: string, w: string) => (gap && this.solved ? fillBlank(s, w) : s);
    const raw = splitLine(b.text), en = fill(raw.en, gap?.answer ?? ''), zh = fill(raw.zh, gap?.zh ?? ''), color = who ? C.ink : C.muted;
    let enText: Phaser.GameObjects.Text | undefined, zhText: Phaser.GameObjects.Text | undefined;
    const both = !!en && !!zh; // the English on top, its Chinese (or the 👆 hint) under it
    // in the speaker's own voice; a line with an unfilled blank is not read out (it would give the word away)
    const voice = en && spoken(en) && !(gap && !this.solved) ? voiced(spoken(en), voiceOf(this.regionId, b.speaker, S())) : '';
    if (en) {
      enText = text(this, 30, both ? -30 : 0, en, 32, { wrap: 960, color, weight: 800 });
      box.add(enText);
      if (both) {
        // the Chinese stays hidden until the sentence (or the hint) is tapped; tapping again hides it
        const zhNow = () => (gap && this.solved ? fillBlank(raw.zh, gap.zh) : zh);
        zhText = text(this, 30, 50, '', 22, { wrap: 960, color: C.muted });
        const paint = () => zhText!.setText(this.zhOpen ? zhNow() : '👆 点一下句子看中文').setFontSize(this.zhOpen ? 22 : 17).setAlpha(this.zhOpen ? 1 : 0.75);
        paint();
        const flip = () => { this.zhOpen = !this.zhOpen; sfx.page(); paint(); };
        for (const t of [enText, zhText]) t.setInteractive({ useHandCursor: true }).on('pointerup', flip);
        box.add(zhText);
      }
      if (voice) {
        box.add(new Button(this, -500, both ? -30 : 0, { emoji: '🔊', kind: 'alt', w: 72, h: 72, onClick: () => this.voice(voice) }));
        if (speak && !this.fast) { if (this.firstView) this.heard = false; this.voice(voice); }
      }
    } else box.add(text(this, 0, 0, zh, 28, { wrap: 1060, color }));
    if (gap && !this.solved) { // # word: the child fills the blank first; the tap to go on comes after
      L.add(box);
      this.wordCard(gap, raw.en, box.y + (staged ? 200 : -250), () => {
        enText?.setText(fillBlank(raw.en, gap.answer));
        if (this.zhOpen) zhText?.setText(fillBlank(raw.zh, gap.zh));
      });
      return;
    }
    const readAloud = !!en && !!spoken(en) && b.tags.some(t => t.tag === 'speak');
    // the first time through, "tap to go on" shows only once the voice has finished
    this.hint = readAloud ? undefined : text(this, 520, staged ? 80 : 90, this.heard ? '点一下继续 ▶' : '🔊 听完再继续…', 16, { color: C.muted });
    if (this.hint) box.add(this.hint);
    L.add(box);
    if (readAloud) { this.speakCard(spoken(en), box.y + (staged ? 175 : -235)); return; }
    const hit = this.add.rectangle(W / 2, H / 2, W, H, 0, 0.001).setInteractive();
    hit.on('pointerup', () => {
      if (!this.heard) { this.tweens.add({ targets: this.hint, scale: 1.15, duration: 120, yoyo: true }); return; } // still being read out
      sfx.page();
      if (this.pendingFail !== null) { const why = this.pendingFail; this.pendingFail = null; this.layer.removeAll(true); this.failCard(why); }
      else this.step();
    });
    L.add(hit);
    L.bringToTop(box);
  }

  private hint?: Phaser.GameObjects.Text;
  /** read a line out; when it has played to the end the line can be tapped away. A safety timer opens the tap anyway
     if a voice never reports its end (some WebViews), so the story cannot get stuck. */
  private voice(line: string) {
    const n = ++this.voiceSeq, opened = () => {
      if (n !== this.voiceSeq || !this.scene.isActive() || this.heard) return;
      this.heard = true;
      if (this.hint?.active) this.hint.setText('点一下继续 ▶');
    };
    void say(line).then(opened, opened);
    this.time.delayedCall(4000 + line.length * 220, opened);
  }

  /** read aloud (# speak): the child says the English line into the microphone. Lenient: half the words heard is
     enough, and after two tries it counts anyway; with no recogniser (or the microphone refused) an "I said it" button. */
  private speakCard(line: string, y: number) {
    const card = this.add.container(W / 2, y);
    card.add(cardShape(this, 620, 120, 28, C.goldSoft, C.sunShade, { strokeW: 4, shadow: 6 }));
    const msg = text(this, 60, -22, '🎤 轮到你说啦！', 26, { display: true });
    const sub = text(this, 60, 22, '点话筒，大声读出上面的英文', 18, { color: C.muted, weight: 800 });
    card.add([msg, sub]);
    this.layer.add(card);
    let tries = 0, busy = false;
    const next = () => { if (!this.ended) { this.layer.removeAll(true); this.step(); } };
    const said = (ok: boolean) => {
      sfx.good();
      if (!this.fast) void this.payMoment('speak:' + line, W / 2, y);
      msg.setText(ok ? '说得真好！⭐' : '很棒！继续加油！');
      sub.setText('');
      this.time.delayedCall(900, next);
    };
    const mic = new Button(this, -230, 0, { emoji: '🎤', kind: 'mic', w: 96, h: 96, pulse: true, onClick: async () => {
      if (busy) return;
      busy = true; stopVoice();
      msg.setText('我在听…'); sub.setText(line);
      const heard = await listen();
      busy = false;
      if (this.ended || !card.active) return;
      if (heard === null) { // this browser cannot listen: let the child say it and go on
        msg.setText('读出来了吗？').setX(90); sub.setText('这台设备听不见，读完点左边').setX(90);
        mic.destroy();
        card.add(new Button(this, -200, 0, { label: '我读完了 ✓', w: 180, h: 64, size: 20, onClick: () => said(true) }));
        return;
      }
      const v = speakVerdict(line, heard, ++tries, cfg());
      if (v === 'retry') { sfx.bad(); msg.setText('再说一次吧！'); sub.setText(heard[0] ? `我听到：${heard[0]}` : '我没听清，大声一点点'); say(line); return; }
      said(v === 'ok');
    } });
    card.add(mic);
    // 快进演出: the read-aloud stays, but one tap on 我读完了 goes on
    if (this.fast) card.add(new Button(this, 420, 0, { label: '我读完了 ✓', kind: 'alt', w: 180, h: 64, size: 20, onClick: () => { if (!busy) said(true); } }));
    card.setScale(0.85); this.tweens.add({ targets: card, scale: 1, duration: 220, ease: 'Back.out' });
  }

  /** # word (story/reading.ts): three words under the line; the right one fills the blank, a wrong one only says
     再找找 (never a fail, never counted as a wrong turn). Then the line is tapped away as usual. */
  private wordCard(gap: ReturnType<typeof parseWord>, en: string, y: number, onSolved: () => void) {
    const card = this.add.container(W / 2, y);
    card.add(cardShape(this, 900, 150, 28, C.goldSoft, C.sunShade, { strokeW: 4, shadow: 6 }));
    const msg = text(this, 0, -44, '🔍 哪个词能填进 ___ ？往前想想他们说过的话', 22, { display: true });
    card.add(msg);
    const opts = shuffledOptions(gap, en);
    let done = false;
    opts.forEach((o, i) => {
      const btn = new Button(this, (i - 1) * 280, 24, { label: o, kind: 'alt', w: 250, h: 64, size: 26, onClick: () => {
        if (done || this.ended) return;
        if (o !== gap.answer) {
          sfx.bad(); msg.setText('再找找～ 不着急，看看前面的句子');
          this.tweens.add({ targets: btn, x: btn.x + 10, duration: 60, yoyo: true, repeat: 3 });
          return;
        }
        done = true; this.solved = true;
        sfx.good(); msg.setText(`找到了！⭐ ${gap.answer} = ${gap.zh}`);
        void this.payMoment(`word:${gap.answer}:${en}`, W / 2, y);
        onSolved();
        const cur = this.cur;
        this.time.delayedCall(1100, () => { if (!this.ended && this.cur === cur && cur) { this.layer.removeAll(true); this.show(cur, !this.fast); } });
      } });
      card.add(btn);
    });
    this.layer.add(card);
    card.setScale(0.85); this.tweens.add({ targets: card, scale: 1, duration: 220, ease: 'Back.out' });
  }

  /** 跳过 (where offered): 快进演出 or 整章跳过, on a card over the story */
  private skipMenu() {
    if (this.ended || this.skipping || this.children.getByName('skipMenu')) return;
    const menu = this.add.container(0, 0).setDepth(200).setName('skipMenu');
    const close = () => menu.destroy();
    menu.add(this.add.rectangle(W / 2, H / 2, W, H, 0x2a2238, 0.45).setInteractive().on('pointerup', close));
    const box = this.add.container(W / 2, H / 2, [cardShape(this, 860, 400, 34, C.surface, C.line, { strokeW: 4 }),
      text(this, 0, -140, '想怎么跳？', 36, { display: true })]);
    box.add(new Button(this, -200, -20, { label: this.fast ? '已在快进 ✓' : '快进演出 ▶▶', w: 340, h: 84, size: 24, pulse: !this.fast, onClick: () => { close(); this.goFast(); } }));
    box.add(text(this, -200, 44, '台词照看，跳过走位和朗读', 18, { color: C.muted, weight: 800 }));
    box.add(new Button(this, 200, -20, { label: '整章跳过 ⏭', kind: 'alt', w: 300, h: 84, size: 24, onClick: () => { close(); void this.skip(); } }));
    box.add(text(this, 200, 44, '直接到这一段的结尾', 18, { color: C.muted, weight: 800 }));
    box.add(new Button(this, 0, 140, { label: '继续看', kind: 'ghost', w: 200, h: 48, size: 18, onClick: close }));
    box.setScale(0.85); this.tweens.add({ targets: box, scale: 1, duration: 220, ease: 'Back.out' });
    menu.add(box);
  }

  /** 快进演出: the stage jumps to its end from here on, the voice stops; the line on screen is drawn again without it */
  private goFast() {
    if (this.fast || this.ended) return;
    this.fast = true;
    this.stage.fastForward();
    stopVoice(); this.voiceSeq++; this.heard = true;
    if (this.cur) { this.layer.removeAll(true); this.show(this.cur, false); }
  }

  /** the options: English only; the small 中 button next to one shows its Chinese too. A right choice (one that does
     not lead to a wrong turn) pays story gold from where it was tapped. */
  private choices(options: string[]) {
    options.forEach((o, i) => {
      const { en, zh } = splitLine(o);
      const label = en ? (this.zhChoices.has(i) && zh ? `${en}　${zh}` : en) : zh;
      const y = (this.stage.open ? 200 : H - 260) + i * 90 - (options.length - 1) * (this.stage.open ? 0 : 30);
      this.layer.add(new Button(this, W / 2 - (en && zh ? 40 : 0), y, {
        label, kind: 'alt', w: 860, h: 72, size: 24, onClick: () => {
          const right = !this.run.leadsAstray(i);
          this.choicesMade++; this.run.choose(i);
          if (right) void this.payMoment('choice:' + options.join('|'), W / 2, y);
          this.step();
        },
      }));
      if (en && zh) this.layer.add(new Button(this, W / 2 + 440, y, { label: this.zhChoices.has(i) ? '英' : '中', kind: 'ghost', w: 64, h: 56, size: 22, onClick: () => {
        if (this.zhChoices.has(i)) this.zhChoices.delete(i); else this.zhChoices.add(i);
        this.layer.removeAll(true); this.choices(options);
      } }));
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

  private async skip() {
    if (this.ended || this.skipping) return;
    this.skipping = true;
    this.tally.skipped = true;
    stopStage(this.stage); stopListening();
    // skipping takes the first choice each time, and never a wrong turn: on one it goes back and takes the next option
    const tags: Tag[] = [];
    for (let i = 0; i < 600; i++) {
      const b = this.run.next();
      if (!b) break;
      tags.push(...b.tags);
      if (b.kind === 'line' && splitLine(b.text).en) this.tally.total++;
      if (failOf(b) !== null) { if (this.run.retryNextOption()) continue; this.run.restore('start'); break; }
      if (b.kind === 'choice') this.run.choose(0);
    }
    this.pendingFail = null;
    await this.apply(tags);
    if (this.scene.isActive()) await this.end();
  }

  private async end() {
    if (this.ended) return;
    this.ended = true;
    this.layer.removeAll(true);
    const lines = readingLines(this.tally, this.choicesMade, this.fails);
    if (!this.isChapter) {
      if (this.knot.startsWith('bond_')) await tryAct(this, 'story.finish', { regionId: this.regionId, knot: this.knot }); // a bond scene plays once (GDD §10.8)
      if (!this.scene.isActive()) return;
      // a chapter seen again (再看一遍, 故事回顾) ends with what was read too
      if ((region(this.regionId).chapters ?? []).some(c => c.knot === this.knot)) { this.readCard(lines, '返回', () => go(this, this.back, this.backData), region(this.regionId).chapters.find(c => c.knot === this.knot)?.title); return; }
      go(this, this.back, this.backData);
      return;
    }
    const ch = currentChapter(this.regionId);
    // what the child chose carries on into the next chapters
    const r = await tryAct<{ gold?: number }>(this, 'story.finish', { regionId: this.regionId, knot: this.knot, vars: this.run.vars() });
    if (!this.scene.isActive()) return;
    if (!r) { go(this, 'Hub'); return; }
    // story gold for reading the chapter to the end: the fountain plays over the end card
    if (r.gold) this.time.delayedCall(350, () => { if (this.sys.isActive()) coinFountain(this, W / 2, H / 2 + 40, r.gold!, S().currencies.gold, 1300); });
    // the tale was just finished: its 5-second clear animation, then the village (GDD §10.7)
    // (GDD §10.7.1) the first time only: the tale's painted 过场动画 (if it has one) plays first, then the Clear animation
    const film = clearFilm(G().common.films, this.regionId, this.wasCleared, regionState(this.regionId).cleared);
    if (film) { this.readCard(lines, '继续', () => go(this, 'Film', { film: film.id, next: 'Clear', nextData: { region: this.regionId } }), ch?.title); return; }
    if (!this.wasCleared && regionState(this.regionId).cleared) { this.readCard(lines, '继续', () => go(this, 'Clear', { region: this.regionId }), ch?.title); return; }
    const readText = lines.join('　');
    if (ch?.battle && !prepPhase(S())) {
      // before the first pet (the first tale's chapter 1): the story comes first, the battle is fought straight away
      const b = findBattle(ch.battle).battle;
      const box = this.add.container(W / 2, H / 2, [cardShape(this, 820, 360, 30, C.surface, C.line, { strokeW: 3 }),
        text(this, 0, -126, '📖 ' + readText, 22, { weight: 800, color: C.leaf, wrap: 760 }),
        text(this, 0, -70, '⚔️ ' + b.name, 34, { display: true }),
        text(this, 0, -16, `推荐冒险等级 ${b.recLevel}　你现在 ${S().adventure.level} 级`, 22, { color: S().adventure.level >= b.recLevel ? C.leaf : C.coral })]);
      box.add(new Button(this, -150, 90, { label: '开始战斗', w: 240, h: 72, pulse: true, onClick: () => go(this, 'Battle', { battle: b.id }) }));
      box.add(new Button(this, 150, 90, { label: '先回村子', kind: 'alt', w: 240, h: 72, onClick: () => go(this, 'Hub') }));
    } else if (ch?.battle) {
      // 战前修整 (GDD §3.5): the chapter's battle is not fought straight away — back to the village to rest, then train
      // on the region's monsters, and challenge it from the village's story card when ready
      const b = findBattle(ch.battle).battle, lv = S().adventure.level;
      this.add.rectangle(W / 2, H / 2, W, H, 0x2a2238, 0.35).setInteractive();
      const box = this.add.container(W / 2, H / 2, [cardShape(this, 860, 470, 30, C.surface, C.line, { strokeW: 3 }),
        text(this, 0, -190, `📖 「${ch.title}」读完了！`, 30, { display: true }),
        text(this, 0, -142, readText, 22, { weight: 800, color: C.leaf, wrap: 800 }),
        text(this, 0, -96, `前面在等你的是 ⚔️ ${b.name}`, 26, { weight: 800 }),
        text(this, 0, -56, `推荐冒险等级 ${b.recLevel}　你现在 ${lv} 级`, 22, { color: lv >= b.recLevel ? C.leaf : C.coral, weight: 800 }),
        text(this, 0, 18, `先回村子修整一下：
🛏️ 在村里休息，体力魔力回满
🪧 去村外的路牌打区域怪物，升级变强
⚔️ 准备好了，点村里的「挑战」`, 20, { color: C.ink, align: 'left' }).setLineSpacing(8)]);
      box.add(new Button(this, 0, 175, { label: '回村子修整', emoji: '🏡', w: 320, h: 72, pulse: true, onClick: () => go(this, 'Hub', { prep: true }) }));
      box.setScale(0.85); this.tweens.add({ targets: box, scale: 1, duration: 240, ease: 'Back.out' });
    } else this.readCard(lines, '回村子', () => go(this, 'Hub'), ch?.title);
  }

  /** the chapter-end reading card: how many English lines were read, ⭐ / 🌟, and one button on */
  private readCard(lines: string[], label: string, next: () => void, title?: string) {
    this.add.rectangle(W / 2, H / 2, W, H, 0x2a2238, 0.35).setInteractive();
    const h = 252 + (lines.length - 1) * 44, top = -h / 2;
    const box = this.add.container(W / 2, H / 2, [cardShape(this, 760, h, 30, C.surface, C.line, { strokeW: 3 }),
      text(this, 0, top + 56, title ? `📖 「${title}」读完了！` : '📖 这一章看完了！', 30, { display: true })]);
    lines.forEach((l, i) => box.add(text(this, 0, top + 118 + i * 44, l, i ? 26 : 24, { weight: 800, color: i ? C.leaf : C.ink })));
    box.add(new Button(this, 0, h / 2 - 58, { label, w: 260, h: 68, pulse: true, onClick: next }));
    box.setScale(0.85); this.tweens.add({ targets: box, scale: 1, duration: 240, ease: 'Back.out' });
  }
}
