/* Story: plays one Ink knot as a dialogue (speaker, line, choices). Without a knot it plays the
   current chapter of the current region; at its end the chapter battle (if any) is offered.
   Bilingual lines are written "English ｜ 中文": the English is shown large and read aloud (🔊 replays it),
   the Chinese sits underneath and can be hidden with the 中文 switch (remembered in settings.storyZh).
   Branching (GDD §10.5): a beat tagged "# fail: why" is a wrong turn. The scene shows why and offers to redo the part
   from the last checkpoint, or the whole chapter; a chapter finished without a wrong turn earns a ⭐ toast.
   Cutscenes (GDD §10.8): a line's stage tags (# stage, # walk, # emote, # tap, # timing …) are played on the wide stage
   (ui/stage.ts) before the line is shown; while a stage is open the dialogue box moves to the top and the speaker is
   marked on the stage. A hero line tagged # speak waits for the child to read its English aloud (ui/speech.ts). */
import Phaser from 'phaser';
import { C, W, H, Button, text, roundRect, cardShape, halo, UI } from '../ui/kit';
import { enter, go, toast, gainsText, paintedBackdrop, tryAct } from './common';
import { StoryRun, speakerInfo, voiceOf, currentChapter, failOf, firstViewing, prepPhase, type Beat, type Tag } from '../story/story';
import { S, commit, regionState } from '../core/progress/save';
import { G, cfg, region, findBattle } from '../core/data/content';
import { clearFilm } from '../story/film';
import type { Gains } from '../core/progress/adventure';
import { SAVE_TAGS } from '../core/actions/story';
import { sfx, say, stopVoice, voiced } from '../core/audio';
import { charArt } from '../ui/actor';
import { Stage, stopStage } from '../ui/stage';
import { directionsOf, speakVerdict } from '../story/stage';
import { listen, stopListening } from '../ui/speech';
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

  create(d: { knot?: string; back?: string; backData?: object } = {}) {
    enter(this);
    this.ended = this.skipping = false;
    this.fails = 0; this.choicesMade = 0; this.pendingFail = null;
    this.regionId = S().currentRegion;
    this.wasCleared = regionState(this.regionId).cleared;
    this.back = d.back ?? 'Hub'; this.backData = d.backData;
    const ch = currentChapter(this.regionId);
    this.isChapter = !d.knot;
    const knot = d.knot ?? ch?.knot;
    if (!knot) { go(this, 'Hub'); return; }
    this.knot = knot;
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
    if (!this.isChapter) new Button(this, W - 100, 50, { label: '跳过 ⏭', kind: 'ghost', w: 140, h: 48, onClick: () => void this.skip() }).setDepth(100); // above the tap-to-continue area
    this.zhButton();
    this.layer = this.add.container(0, 0);
    this.run = new StoryRun(this.regionId, knot, S().profile?.heroName ?? '勇者');
    this.step();
  }

  /** the 中文 on/off switch; flipping it redraws the beat on screen */
  private zhButton() {
    const btn = new Button(this, this.isChapter ? W - 100 : W - 260, 50, { label: showZh() ? '中文 ✓' : '中文 ✗', kind: 'ghost', w: 140, h: 48, onClick: () => {
      S().settings.storyZh = !showZh(); commit();
      btn.destroy(); this.zhButton();
      if (this.cur && !this.ended) { this.layer.removeAll(true); this.show(this.cur, false); }
    } }).setDepth(100);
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
    await this.apply(b.tags);
    if (this.ended || this.skipping || !this.scene.isActive()) return;
    // the stage directions on this line play first (a cutscene); the line's text comes after them
    const ds = directionsOf(b.tags);
    if (ds.length) {
      await this.stage.run(ds);
      if (this.ended || !this.scene.isActive()) return;
    }
    const why = failOf(b);
    if (why !== null && (b.kind !== 'line' || !b.text)) { this.failCard(why); return; }
    if (why !== null) this.pendingFail = why;
    if (b.kind === 'line' && !b.text) { this.step(); return; }
    this.cur = b;
    this.heard = true;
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
    const { en, zh } = splitLine(b.text), color = who ? C.ink : C.muted;
    if (en) {
      const both = showZh() && zh;
      box.add(text(this, 30, both ? -30 : 0, en, 32, { wrap: 960, color, weight: 800 }));
      if (both) box.add(text(this, 30, 50, zh, 22, { wrap: 960, color: C.muted }));
      const voice = spoken(en) && voiced(spoken(en), voiceOf(this.regionId, b.speaker, S())); // in the speaker's own voice
      if (voice) {
        box.add(new Button(this, -500, both ? -30 : 0, { emoji: '🔊', kind: 'alt', w: 72, h: 72, onClick: () => this.voice(voice) }));
        if (speak) { if (this.firstView) this.heard = false; this.voice(voice); }
      }
    } else box.add(text(this, 0, 0, zh, 28, { wrap: 1060, color }));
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
    card.setScale(0.85); this.tweens.add({ targets: card, scale: 1, duration: 220, ease: 'Back.out' });
  }

  private choices(options: string[]) {
    options.forEach((o, i) => {
      const { en, zh } = splitLine(o);
      const label = en ? (showZh() && zh ? `${en}　${zh}` : en) : zh;
      this.layer.add(new Button(this, W / 2, (this.stage.open ? 200 : H - 260) + i * 90 - (options.length - 1) * (this.stage.open ? 0 : 30), {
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

  private async skip() {
    if (this.ended || this.skipping) return;
    this.skipping = true;
    stopStage(this.stage); stopListening();
    // skipping takes the first choice each time, and never a wrong turn: on one it goes back and takes the next option
    const tags: Tag[] = [];
    for (let i = 0; i < 600; i++) {
      const b = this.run.next();
      if (!b) break;
      tags.push(...b.tags);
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
    if (!this.isChapter) {
      if (this.knot.startsWith('bond_')) await tryAct(this, 'story.finish', { regionId: this.regionId, knot: this.knot }); // a bond scene plays once (GDD §10.8)
      if (this.scene.isActive()) go(this, this.back, this.backData);
      return;
    }
    const ch = currentChapter(this.regionId);
    // what the child chose carries on into the next chapters
    const r = await tryAct(this, 'story.finish', { regionId: this.regionId, knot: this.knot, vars: this.run.vars() });
    if (!this.scene.isActive()) return;
    if (!r) { go(this, 'Hub'); return; }
    if (this.choicesMade > 0 && this.fails === 0) toast(this, '一次都没走偏！⭐', 'ok');
    // the tale was just finished: its 5-second clear animation, then the village (GDD §10.7)
    // (GDD §10.7.1) the first time only: the tale's painted 过场动画 (if it has one) plays first, then the Clear animation
    const film = clearFilm(G().common.films, this.regionId, this.wasCleared, regionState(this.regionId).cleared);
    if (film) { go(this, 'Film', { film: film.id, next: 'Clear', nextData: { region: this.regionId } }); return; }
    if (!this.wasCleared && regionState(this.regionId).cleared) { go(this, 'Clear', { region: this.regionId }); return; }
    if (ch?.battle && !prepPhase(S())) {
      // before the first pet (the first tale's chapter 1): the story comes first, the battle is fought straight away
      const b = findBattle(ch.battle).battle;
      const box = this.add.container(W / 2, H / 2, [cardShape(this, 760, 300, 30, C.surface, C.line, { strokeW: 3 }),
        text(this, 0, -90, '⚔️ ' + b.name, 34, { display: true }),
        text(this, 0, -36, `推荐冒险等级 ${b.recLevel}　你现在 ${S().adventure.level} 级`, 22, { color: S().adventure.level >= b.recLevel ? C.leaf : C.coral })]);
      box.add(new Button(this, -150, 70, { label: '开始战斗', w: 240, h: 72, pulse: true, onClick: () => go(this, 'Battle', { battle: b.id }) }));
      box.add(new Button(this, 150, 70, { label: '先回村子', kind: 'alt', w: 240, h: 72, onClick: () => go(this, 'Hub') }));
    } else if (ch?.battle) {
      // 战前修整 (GDD §3.5): the chapter's battle is not fought straight away — back to the village to rest, then train
      // on the region's monsters, and challenge it from the village's story card when ready
      const b = findBattle(ch.battle).battle, lv = S().adventure.level;
      this.add.rectangle(W / 2, H / 2, W, H, 0x2a2238, 0.35).setInteractive();
      const box = this.add.container(W / 2, H / 2, [cardShape(this, 860, 420, 30, C.surface, C.line, { strokeW: 3 }),
        text(this, 0, -160, `📖 「${ch.title}」读完了！`, 30, { display: true }),
        text(this, 0, -104, `前面在等你的是 ⚔️ ${b.name}`, 26, { weight: 800 }),
        text(this, 0, -62, `推荐冒险等级 ${b.recLevel}　你现在 ${lv} 级`, 22, { color: lv >= b.recLevel ? C.leaf : C.coral, weight: 800 }),
        text(this, 0, 14, `先回村子修整一下：
🛏️ 在村里休息，体力魔力回满
🪧 去村外的路牌打区域怪物，升级变强
⚔️ 准备好了，点村里的「挑战」`, 20, { color: C.ink, align: 'left' }).setLineSpacing(8)]);
      box.add(new Button(this, 0, 150, { label: '回村子修整', emoji: '🏡', w: 320, h: 72, pulse: true, onClick: () => go(this, 'Hub', { prep: true }) }));
      box.setScale(0.85); this.tweens.add({ targets: box, scale: 1, duration: 240, ease: 'Back.out' });
    } else go(this, 'Hub');
  }
}
