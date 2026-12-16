/* 故事屋 (GDD §10.17): the bookshelf with every book's ending slots, the titles (称谓) to wear, the adventure diary, and
   the picture-book reader (pictures, the English line read out with its Chinese, choices, read-aloud pages, the ending,
   the quiz, then the rewards from the server's tale.finish). All rules are in core/progress/tales.ts. */
import Phaser from 'phaser';
import { C, W, H, Button, text, cardShape, art, css } from '../ui/kit';
import { enter, go, topBar, toast, gainsText, scrollList, tryAct, dialog } from './common';
import { S, commit, heroLook } from '../core/progress/save';
import { bandName, cfg, knowledgeItem } from '../core/data/content';
import type { TaleDef, TaleEndingType, TalePage, WordDef } from '../core/data/types';
import { regionTitles } from '../core/progress/titles';
import { tales, tale, taleLock, endingsRead, quizFor, titleBonusOf, talesOf, nextPageId, previewWords, type TaleResult } from '../core/progress/tales';
import { say, stopVoice, sfx } from '../core/audio';
import { listen, stopListening } from '../ui/speech';
import { speakVerdict } from '../story/stage';
import { charArt } from '../ui/actor';
import { gachaEquip, revealGems } from '../ui/loot';

/** how each kind of ending is shown */
export const ENDING_LOOK: Record<TaleEndingType, { emoji: string; name: string; color: number; soft: number }> = {
  perfect: { emoji: '🌟', name: '完美结局', color: C.sunShade, soft: C.goldSoft },
  warm: { emoji: '💛', name: '温馨结局', color: C.coral, soft: C.coralSoft },
  lesson: { emoji: '🌱', name: '道理结局', color: C.leaf, soft: C.leafSoft },
  nearly: { emoji: '🍂', name: '差一点结局', color: C.muted, soft: C.bg },
};
const showZh = () => S().settings.storyZh !== false;
/** a line with the hero's name in it */
const withHero = (s: string) => s.replace(/\{hero\}/g, S().profile?.heroName ?? '勇者');
const stars = (n: number) => '⭐'.repeat(n) + '☆'.repeat(Math.max(0, 3 - n));
/** the texture key of a book picture, loaded from public/assets/tales/<image id>.webp (tools/art-gen) */
const picKey = (id: string) => 'tale:' + id;
/** a game day as a date (M月D日) */
const dateOf = (day: number) => { const d = new Date(day * 86400000); return `${d.getUTCMonth() + 1}月${d.getUTCDate()}日`; };

type Tab = 'shelf' | 'titles' | 'diary';

/** a bank word as "en 中文" */
const wordEn = (id: string) => { const k = knowledgeItem(id); return k && 'en' in k ? k.en : id; };
/** a study word as "en 中文", the Chinese in the sense the book uses (TaleDef.wordZh) */
const wordLine = (t: TaleDef, id: string) => { const k = knowledgeItem(id); return k && 'en' in k ? `${k.en} ${t.wordZh?.[id] ?? k.zh}` : id; };
/** the book's word study: the words to know first, the opposite pairs and the groups of related words */
function wordStudy(scene: Phaser.Scene, t: TaleDef) {
  const lines = [
    '【要先学会的词】', t.targetWords.map(id => wordLine(t, id)).join(' · '), '',
    '【对比词】', ...t.words.pairs.map(([a, b]) => `${wordLine(t, a)} ↔ ${wordLine(t, b)}`), '',
    '【关联词】', ...t.words.groups.map(g => `${g.zh}：${g.words.map(wordEn).join(' · ')}`),
  ];
  void dialog(scene, lines.join('\n'), ['知道了'], { title: `《${t.titleZh}》里的单词`, w: 900 });
}

export class TalesScene extends Phaser.Scene {
  constructor() { super('Tales'); }
  preload() {
    for (const t of tales()) if (t.drawn.includes(t.cover) && !this.textures.exists(picKey(t.cover))) this.load.image(picKey(t.cover), `assets/tales/${t.cover}.webp`);
  }
  create(d: { tab?: Tab } = {}) {
    enter(this);
    topBar(this, { label: '← 村子', to: 'Hub' });
    const tab = d.tab ?? 'shelf', ts = talesOf(S());
    ([['shelf', '📖 书架'], ['titles', '🎖️ 我的称谓'], ['diary', '📔 冒险日记']] as [Tab, string][]).forEach(([k, label], i) =>
      new Button(this, W / 2 + (i - 1) * 200, 142, { label, kind: k === tab ? 'go' : 'alt', w: 186, h: 46, size: 18, onClick: () => k !== tab && this.scene.restart({ tab: k }) }));
    if (ts.buff) {
      const t = text(this, 0, 0, `✨ 故事加成：接下来 ${ts.buff} 场战斗打怪经验 +${Math.round(cfg().tales.buffExp * 100)}%`, 16, { weight: 800, color: C.ink });
      this.add.container(W / 2, 190, [cardShape(this, t.width + 34, 30, 15, C.surface, C.leaf, { strokeW: 2, shadow: 0 }), t]).setDepth(5);
    }
    if (tab === 'shelf') this.shelf(); else if (tab === 'titles') this.titles(); else this.diary();
  }

  /** every book: cover, level, the ending slots (read ones in their colour, the rest grey), its title, read / locked */
  private shelf() {
    const s = S();
    scrollList(this, tales(), { x: 90, y: 214, w: 1100, h: 572 }, (t, i, layer) => {
      const lock = taleLock(s, t), read = endingsRead(s, t.id), rec = talesOf(s).books[t.id], hasTitle = talesOf(s).titles.includes(t.titleReward.id);
      const y = 214 + 84 + i * 176, c = this.add.container(W / 2, y);
      c.add(cardShape(this, 1080, 164, 24, lock ? C.bg : C.surface, rec?.done ? C.sunShade : C.line, { strokeW: 3 }));
      // the cover (its picture once drawn, else a book)
      c.add(this.textures.exists(picKey(t.cover)) ? this.add.image(-450, 0, picKey(t.cover)).setDisplaySize(190, 140) : art(this, -450, 0, lock ? '🔒' : '📕', 80));
      c.add(text(this, -330, -52, `${t.titleZh}`, 26, { display: true, align: 'left' }).setOrigin(0, 0.5));
      c.add(text(this, -330, -20, `${t.title} · 第 ${t.level} 级 · ${bandName(t.band)}`, 15, { color: C.muted, weight: 800, align: 'left' }).setOrigin(0, 0.5));
      // top-anchored so a two-line blurb grows down towards (not into) the ending slots below
      c.add(text(this, -330, -6, lock || t.desc, 14, { color: lock ? C.coral : C.ink, align: 'left', wrap: 380 }).setOrigin(0, 0));
      c.add(new Button(this, 150, 34, { label: '🔤 单词', kind: 'alt', w: 120, h: 50, size: 18, onClick: () => wordStudy(this, t) }));
      // ending slots: a read ending in its colour with its stars, an unread one a grey "?"
      t.endings.forEach((e, k) => {
        const got = rec?.endings[e.id], look = ENDING_LOOK[e.type], x = -330 + 24 + k * 56;
        c.add(cardShape(this, 44, 44, 12, got ? look.soft : 0xd9d4cc, got ? look.color : 0xb9b2a8, { strokeW: 2, shadow: 2 }).setPosition(x, 60));
        c.add(text(this, x, 60, got ? look.emoji : '?', got ? 22 : 20, { weight: 800, color: 0x8c857b }));
      });
      c.add(text(this, -330 + t.endings.length * 56 + 10, 60, `结局 ${read.length}/${t.endings.length}`, 16, { weight: 800, color: C.muted, align: 'left' }).setOrigin(0, 0.5));
      // the title this book gives
      c.add(text(this, 320, -48, hasTitle ? `🎖️ 已得称谓「${t.titleReward.name}」` : `读完得称谓「${t.titleReward.name}」`, 15, { weight: 800, color: hasTitle ? C.sunShade : C.muted }));
      c.add(text(this, 320, -24, `佩戴后技能威力 +${Math.round(titleBonusOf(t.level) * 100)}%`, 14, { color: C.muted }));
      c.add(new Button(this, 320, 34, { label: lock ? '🔒 未开放' : read.length ? '📖 再读一次' : '📖 开始读', kind: lock ? 'ghost' : read.length ? 'alt' : 'go', w: 200, h: 58, size: 21, pulse: !lock && !read.length,
        onClick: () => { if (lock) toast(this, lock, 'bad'); else go(this, 'TaleRead', { bookId: t.id }); } }));
      layer.add(c);
    });
  }

  /** every title: earned ones can be worn (only the worn one counts), the others say which book gives them */
  private titles() {
    const s = S(), ts = talesOf(s);
    text(this, W / 2, 228, '每本书读完一遍（读到任意结局）就得到它的称谓，一本书一个。只有戴着的称谓生效，书越难加成越高。', 17, { color: C.muted, weight: 800 });
    scrollList(this, [...regionTitles(), ...tales()], { x: 140, y: 252, w: 1000, h: 534 }, (t, i, layer) => {
      const id = t.titleReward.id, got = ts.titles.includes(id), worn = ts.title === id;
      const c = this.add.container(W / 2, 252 + 50 + i * 104);
      c.add(cardShape(this, 980, 92, 20, worn ? C.goldSoft : got ? C.surface : C.bg, worn ? C.sunShade : C.line, { strokeW: 3 }));
      c.add(art(this, -440, 0, got ? '🎖️' : '🔒', 46));
      c.add(text(this, -390, -16, got ? t.titleReward.name : '？？？', 24, { display: true, align: 'left', color: got ? C.ink : C.muted }).setOrigin(0, 0.5));
      c.add(text(this, -390, 18, `来自《${t.titleZh}》 · 技能威力 +${Math.round(titleBonusOf(t.level) * 100)}%`, 15, { color: C.muted, align: 'left' }).setOrigin(0, 0.5));
      if (got) c.add(new Button(this, 380, 0, { label: worn ? '摘下' : '佩戴', kind: worn ? 'alt' : 'go', w: 150, h: 54, size: 20, onClick: async () => {
        const r = await tryAct(this, 'title.wear', { id: worn ? null : id });
        if (r) { toast(this, worn ? '称谓已摘下' : `戴上了「${t.titleReward.name}」！`, 'ok'); this.scene.restart({ tab: 'titles' }); }
      } }));
      else c.add(text(this, 380, 0, 'regionId' in t ? '通关故事' : '读到任意结局', 16, { weight: 800, color: C.muted }));
      layer.add(c);
    });
  }

  /** every ending read, newest first: the day, the book, the ending and its stars */
  private diary() {
    const s = S(), rows: { day: number; t: TaleDef; e: TaleDef['endings'][number]; stars: number }[] = [];
    for (const t of tales()) for (const [eid, r] of Object.entries(talesOf(s).books[t.id]?.endings ?? {})) {
      const e = t.endings.find(x => x.id === eid);
      if (e) rows.push({ day: r.day, t, e, stars: r.stars });
    }
    rows.sort((a, b) => b.day - a.day);
    if (!rows.length) { text(this, W / 2, 400, '还没有日记。去书架读一本书吧！\n每读到一个新结局，这里就会记下一页。', 22, { color: C.muted, weight: 800 }); return; }
    scrollList(this, rows, { x: 140, y: 214, w: 1000, h: 572 }, (r, i, layer) => {
      const look = ENDING_LOOK[r.e.type], c = this.add.container(W / 2, 214 + 46 + i * 96);
      c.add(cardShape(this, 980, 84, 20, look.soft, look.color, { strokeW: 2 }));
      c.add(text(this, -460, 0, dateOf(r.day), 18, { weight: 800, color: C.muted, align: 'left' }).setOrigin(0, 0.5));
      c.add(art(this, -330, 0, look.emoji, 40));
      c.add(text(this, -290, -14, `《${r.t.titleZh}》 ${r.e.titleZh}`, 21, { weight: 800, align: 'left' }).setOrigin(0, 0.5));
      c.add(text(this, -290, 16, `${look.name} · ${withHero(r.e.zh)}`, 15, { color: C.muted, align: 'left', wrap: 560 }).setOrigin(0, 0.5));
      c.add(text(this, 400, 0, stars(r.stars), 24, {}));
      layer.add(c);
    });
  }
}

/** the reader: one page at a time, then the ending, the quiz and the rewards */
export class TaleReadScene extends Phaser.Scene {
  constructor() { super('TaleRead'); }
  private t!: TaleDef;
  private page!: TalePage;
  private choices: number[] = [];
  private spoken = new Set<string>();
  private path: TalePage[] = [];
  private layer!: Phaser.GameObjects.Container;
  private ended = false;
  /** the things the child took along (TaleDef.items), which send check pages their way */
  private items = new Set<string>();

  preload() {
    // the book's pictures; a missing one is simply drawn as a placeholder
    const t = tale((this.scene.settings.data as { bookId: string }).bookId);
    if (!t) return;
    for (const id of t.drawn) if (!this.textures.exists(picKey(id))) this.load.image(picKey(id), `assets/tales/${id}.webp`);
  }
  create(d: { bookId: string }) {
    enter(this, { backdrop: false });
    this.t = tale(d.bookId)!;
    this.choices = []; this.spoken = new Set(); this.path = []; this.ended = false; this.items = new Set();
    this.add.rectangle(W / 2, H / 2, W, H, 0xf7efe0);
    new Button(this, 96, 40, { label: '← 书架', kind: 'ghost', w: 150, h: 50, size: 18, onClick: () => go(this, 'Tales') });
    text(this, W / 2, 38, `《${this.t.titleZh}》 ${this.t.title}`, 22, { display: true });
    const zh = new Button(this, W - 100, 40, { label: showZh() ? '中文 ✓' : '中文 ✗', kind: 'ghost', w: 140, h: 48, onClick: () => {
      S().settings.storyZh = !showZh(); commit(); zh.setLabel(showZh() ? '中文 ✓' : '中文 ✗'); this.show(this.page, false);
    } });
    this.layer = this.add.container(0, 0);
    this.events.once('shutdown', () => { stopVoice(); stopListening(); });
    this.preview(0);
  }

  /** before the first page: the book's words one card at a time (the ones not known yet first, marked 新词), then its
      opposite pairs; the child can go back, hear each again or skip straight to the story */
  private preview(i: number) {
    this.layer.removeAll(true);
    const L = this.layer, words = previewWords(S(), this.t), n = words.length, cy = 76 + 260;
    L.add(cardShape(this, 1040, 520, 28, 0xfff8e8, 0xe0cfa8, { strokeW: 4 }).setPosition(W / 2, cy));
    L.add(new Button(this, W / 2 + 420, 116, { label: '跳过 ▶▶', kind: 'ghost', w: 140, h: 46, size: 17, onClick: () => { stopVoice(); this.show(this.t.pages[0]); } }));
    if (i < n) {
      const { id, isNew } = words[i], k = knowledgeItem(id) as WordDef | undefined;
      const en = k?.en ?? id, zh = this.t.wordZh?.[id] ?? k?.zh ?? '';
      L.add(text(this, W / 2, 116, `开始读之前，先认识这本书的单词（${i + 1}/${n}）`, 20, { weight: 800, color: C.muted }));
      L.add(art(this, W / 2, cy - 70, k?.emoji || '🔤', 110));
      L.add(text(this, W / 2, cy + 50, en, 60, { display: true }));
      L.add(text(this, W / 2, cy + 108, zh, 28, { weight: 800, color: C.muted }));
      if (k?.example?.en) L.add(text(this, W / 2, cy + 160, `${k.example.en}  ${k.example.zh}`, 18, { color: C.muted, wrap: 900 }));
      if (isNew) {
        const b = text(this, 0, 0, '新词', 18, { weight: 800, color: 0xffffff });
        L.add(this.add.container(W / 2 + 150, cy + 20, [cardShape(this, 70, 34, 17, C.coral, C.coral, { strokeW: 0, shadow: 0 }), b]));
      }
      L.add(new Button(this, W / 2 - 300, cy + 50, { emoji: '🔊', kind: 'round', w: 72, h: 72, onClick: () => void say(en) }));
      void say(en);
    } else {
      L.add(text(this, W / 2, 116, '这本书里的对比词（点一行听一听）', 20, { weight: 800, color: C.muted }));
      this.t.words.pairs.forEach(([a, b], j) => {
        const ka = knowledgeItem(a) as WordDef | undefined, kb = knowledgeItem(b) as WordDef | undefined;
        const line = text(this, W / 2, 180 + j * 62, `${ka?.emoji ?? ''} ${ka?.en} ${this.t.wordZh?.[a] ?? ka?.zh}   ↔   ${kb?.emoji ?? ''} ${kb?.en} ${this.t.wordZh?.[b] ?? kb?.zh}`, 30, { display: true });
        line.setInteractive({ useHandCursor: true }).on('pointerdown', () => void say(ka?.en ?? '', kb?.en ?? ''));
        L.add(line);
      });
    }
    // the line under the picture: what to do
    L.add(cardShape(this, 1180, 150, 26, 0xffffff, C.line, { strokeW: 3 }).setPosition(W / 2, 680));
    L.add(text(this, W / 2 - 80, 680, i < n ? '听一听，跟着说一说。读故事的时候，点任何一个单词都能看中文。' : '故事里会用到这些反义词，留心找一找！', 20, { weight: 800, wrap: 800 }));
    if (i > 0) L.add(new Button(this, 130, 680, { label: '◀ 上一个', kind: 'alt', w: 150, h: 58, size: 19, onClick: () => this.preview(i - 1) }));
    L.add(new Button(this, W - 160, 680, { label: i < n ? '下一个 ▶' : '开始读故事 ▶', w: 200, h: 62, size: 21, pulse: true,
      onClick: () => { if (i < n) this.preview(i + 1); else this.show(this.t.pages[0]); } }));
  }

  /** draw a page: its picture with the hero standing in it, the line, and what comes next */
  private show(p: TalePage, fresh = true) {
    this.page = p;
    this.bubbleBox?.destroy(); this.bubbleBox = undefined;
    if (fresh) this.path.push(p);
    this.layer.removeAll(true);
    const L = this.layer, PW = 1040, PH = 520, cy = 76 + PH / 2;
    // the picture (or a placeholder until it is drawn)
    if (this.textures.exists(picKey(p.image))) {
      const img = this.add.image(W / 2, cy, picKey(p.image));
      img.setScale(Math.min(PW / img.width, PH / img.height));
      L.add(img);
    } else {
      L.add(cardShape(this, PW, PH, 28, 0xfff8e8, 0xe0cfa8, { strokeW: 4 }).setPosition(W / 2, cy));
      L.add(art(this, W / 2, cy - 60, '🖼️', 90));
      L.add(text(this, W / 2, cy + 40, '（插图还在画）', 18, { color: C.muted, weight: 800 }));
    }
    // the bag: what the child took along
    const held = (this.t.items ?? []).filter(x => this.items.has(x.id));
    if (held.length) {
      const bt = text(this, 0, 0, `🎒 ${held.map(x => `${x.emoji} ${x.en}`).join('  ')}`, 17, { weight: 800, color: C.ink });
      L.add(this.add.container(W / 2 + PW / 2 - bt.width / 2 - 30, 106, [cardShape(this, bt.width + 30, 36, 18, C.surface, C.line, { strokeW: 2, shadow: 0 }), bt]));
    }
    // the hero is not in the pictures (every child's hero looks different): drawn standing at the left
    L.add(charArt(this, W / 2 - PW / 2 + 90, cy + PH / 2 - 80, heroLook(S()), '🧒', 150));
    // the line
    const en = withHero(p.en);
    L.add(cardShape(this, 1180, 150, 26, 0xffffff, C.line, { strokeW: 3 }).setPosition(W / 2, 680));
    const zhY = this.tapWords(p, showZh());
    if (showZh()) L.add(text(this, W / 2 - 60, zhY, withHero(p.zh), 20, { color: C.muted, weight: 800, wrap: 900 }));
    L.add(new Button(this, 100, 648, { emoji: '🔊', kind: 'round', w: 60, h: 60, onClick: () => void say(en) }));
    L.add(new Button(this, 100, 714, { label: '译', kind: 'round', w: 60, h: 60, size: 24, onClick: () => this.bubble(W / 2, 580, withHero(p.zh), 900) }));
    L.add(text(this, W / 2 - 60, 772, '👆 点单词看中文 · 点「译」看整句', 14, { color: C.muted, weight: 800 }));
    if (fresh) void say(en);
    if (p.choices) this.choiceButtons(p);
    else {
      if (p.speak) L.add(new Button(this, W - 150, 640, { label: this.spoken.has(p.id) ? '读过了 ⭐' : '🎤 跟读', kind: this.spoken.has(p.id) ? 'ghost' : 'alt', w: 170, h: 52, size: 19, onClick: () => void this.readAloud(p, en) }));
      L.add(new Button(this, W - 150, p.speak ? 712 : 680, { label: p.ending ? '看结局 ▶' : '下一页 ▶', w: 170, h: 58, size: 21, pulse: true, onClick: () => {
        if (p.ending) { this.ending(p.ending); return; }
        const used = p.check && this.items.has(p.check.item) ? this.t.items?.find(x => x.id === p.check!.item) : null;
        if (used) toast(this, `🎒 你带着 ${used.emoji} ${used.en}（${used.zh}）！`, 'ok');
        this.show(this.t.pages.find(x => x.id === nextPageId(p, this.items))!);
      } }));
    }
  }

  /** the page's English as one word per text, laid out in centred lines; tapping a word shows its Chinese (built per
      page, TalePage.gl) and says it. Returns where the Chinese line goes. */
  private tapWords(p: TalePage, withZh: boolean): number {
    const toks = p.en.split(' '), size = 30, gap = 10, maxW = 900, lineH = 38;
    const objs = toks.map(tk => text(this, 0, 0, withHero(tk), size, { display: true }).setOrigin(0, 0.5));
    const lines: Phaser.GameObjects.Text[][] = [[]];
    let w = 0;
    for (const o of objs) {
      if (w && w + gap + o.width > maxW) { lines.push([]); w = 0; }
      w += (w ? gap : 0) + o.width; lines[lines.length - 1].push(o);
    }
    const n = lines.length, top = withZh ? (n === 1 ? 654 : 640 - (n - 2) * lineH) : 680 - ((n - 1) * lineH) / 2;
    lines.forEach((row, r) => {
      const rowW = row.reduce((a, o) => a + o.width, 0) + gap * (row.length - 1);
      let x = W / 2 - 60 - rowW / 2;
      for (const o of row) { o.setPosition(x, top + r * lineH); x += o.width + gap; }
    });
    objs.forEach((o, i) => {
      const zh = p.gl?.[i];
      this.layer.add(o);
      if (!zh) return;
      const word = toks[i].replace(/\{hero\}/g, '').replace(/^[^A-Za-z]+|[^A-Za-z']+$/g, '');
      o.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
        o.setColor('#d9534f');
        this.time.delayedCall(1200, () => o.active && o.setColor(css(C.ink)));
        this.bubble(o.x + o.width / 2, o.y - 52, `${word || withHero(toks[i])}　${zh}`);
        if (word) void say(word);
      });
    });
    return top + (n - 1) * lineH + 52;
  }

  private bubbleBox?: Phaser.GameObjects.Container;
  /** a short-lived bubble with a translation over the page */
  private bubble(x: number, y: number, s: string, wrap = 520) {
    this.bubbleBox?.destroy();
    const t = text(this, 0, 0, s, 22, { weight: 800, wrap });
    const bw = t.width + 40, bh = t.height + 22;
    x = Phaser.Math.Clamp(x, bw / 2 + 20, W - bw / 2 - 20);
    const c = this.add.container(x, y, [cardShape(this, bw, bh, 16, C.goldSoft, C.sunShade, { strokeW: 3, shadow: 4 }), t]).setDepth(60);
    this.bubbleBox = c;
    this.time.delayedCall(2800, () => { if (this.bubbleBox === c) { c.destroy(); this.bubbleBox = undefined; } });
  }

  /** a choice page: the options over the picture */
  private choiceButtons(p: TalePage) {
    p.choices!.forEach((c, i) => {
      const label = showZh() ? `${c.en}　${c.zh}` : c.en;
      this.layer.add(new Button(this, W / 2, 420 - (p.choices!.length - 1) * 44 + i * 88, { label, kind: 'go', w: 760, h: 74, size: 24, onClick: () => {
        this.choices.push(i);
        sfx.good();
        const got = c.gets ? this.t.items?.find(x => x.id === c.gets) : null;
        if (got) { this.items.add(got.id); toast(this, `🎒 带上了 ${got.emoji} ${got.en}（${got.zh}）`, 'ok'); }
        this.show(this.t.pages.find(x => x.id === c.next)!);
      } }));
    });
  }

  /** 跟读: the child says the line; half the words heard is enough, after two tries it counts anyway, and with no
      recogniser an "I read it" button (as in the story's # speak) */
  private async readAloud(p: TalePage, line: string) {
    stopVoice();
    const card = this.add.container(W / 2, 330).setDepth(50);
    card.add(cardShape(this, 640, 200, 28, C.goldSoft, C.sunShade, { strokeW: 4, shadow: 8 }));
    const msg = text(this, 0, -50, '🎤 我在听…', 28, { display: true }), sub = text(this, 0, 0, line, 20, { weight: 800, wrap: 560 });
    card.add([msg, sub]);
    const close = (ok: boolean) => {
      if (ok) { this.spoken.add(p.id); sfx.good(); msg.setText('读得真好！⭐'); }
      this.time.delayedCall(800, () => { card.destroy(); if (!this.ended) this.show(p, false); });
    };
    let tries = 0;
    const once = async () => {
      const heard = await listen();
      if (!card.active) return;
      if (heard === null) {
        msg.setText('读出来了吗？'); sub.setText('这台设备听不见，读完点下面');
        card.add(new Button(this, 0, 64, { label: '我读完了 ✓', w: 200, h: 56, size: 20, onClick: () => close(true) }));
        return;
      }
      const v = speakVerdict(line, heard, ++tries, cfg());
      if (v === 'retry') { sfx.bad(); msg.setText('再读一次吧！'); sub.setText(heard[0] ? `我听到：${heard[0]}` : '大声一点点'); void say(line); this.time.delayedCall(1800, () => void once()); return; }
      close(true);
    };
    void once();
  }

  /** the ending card, then the quiz */
  private ending(id: string) {
    const e = this.t.endings.find(x => x.id === id)!, look = ENDING_LOOK[e.type], isNew = !talesOf(S()).books[this.t.id]?.endings[id];
    this.layer.removeAll(true);
    const L = this.layer;
    L.add(this.add.rectangle(W / 2, H / 2, W, H, 0x2a2238, 0.35));
    const box = this.add.container(W / 2, H / 2, [cardShape(this, 800, 460, 34, look.soft, look.color, { strokeW: 5, shadow: 10 }),
      art(this, 0, -150, look.emoji, 90),
      text(this, 0, -70, `${look.name}${isNew ? ' · 新结局！' : ''}`, 22, { weight: 800, color: look.color }),
      text(this, 0, -24, `「${e.titleZh}」`, 36, { display: true }),
      text(this, 0, 34, withHero(e.en), 24, { weight: 800, wrap: 700 }),
      text(this, 0, 76, withHero(e.zh), 18, { color: C.muted, wrap: 700 })]);
    void say(withHero(e.en));
    box.add(new Button(this, 0, 160, { label: `答 ${quizFor(this.t, this.path).length} 道小题，拿星星 ⭐`, w: 380, h: 66, size: 22, pulse: true, onClick: () => this.quiz(e.id) }));
    box.setScale(0.8); this.tweens.add({ targets: box, scale: 1, duration: 260, ease: 'Back.out' });
    L.add(box);
    sfx.open();
  }

  /** the quiz of this path, one question at a time; a wrong answer shows the right one */
  private quiz(endingId: string) {
    const qs = quizFor(this.t, this.path), answers: number[] = [];
    const ask = (k: number) => {
      this.layer.removeAll(true);
      if (k >= qs.length) { void this.finish(endingId, answers); return; }
      const q = qs[k], L = this.layer;
      L.add(text(this, W / 2, 130, `小测验 ${k + 1}/${qs.length}`, 22, { weight: 800, color: C.muted }));
      L.add(text(this, W / 2, 210, withHero(q.en), 36, { display: true, wrap: 1000 }));
      if (showZh()) L.add(text(this, W / 2, 262, q.zh, 20, { color: C.muted, weight: 800 }));
      void say(withHero(q.en));
      let done = false;
      // the options in a random order (in the book the right one is written first); the server gets the book's index
      const order = Phaser.Utils.Array.Shuffle(q.options.map((_, i) => i));
      const btns: Button[] = [];
      order.forEach((i, row) => btns[i] = new Button(this, W / 2, 360 + row * 96, { label: q.options[i], kind: 'alt', w: 620, h: 78, size: 28, onClick: () => {
        if (done) return;
        done = true; answers.push(i);
        const ok = i === q.answer;
        if (ok) sfx.good(); else sfx.bad();
        L.add(text(this, W / 2, 360 + q.options.length * 96 + 10, ok ? '答对了！⭐' : `正确答案是：${q.options[q.answer]}`, 24, { weight: 800, color: ok ? C.leaf : C.coral }));
        void say(q.options[q.answer]);
        btns[q.answer].setScale(1.06);
        this.time.delayedCall(ok ? 900 : 1700, () => ask(k + 1));
      } }));
      L.add(order.map(i => btns[i]));
    };
    ask(0);
  }

  /** send the reading to the server and show what it gave */
  private async finish(endingId: string, answers: number[]) {
    this.ended = true;
    const r = await tryAct<TaleResult>(this, 'tale.finish', { bookId: this.t.id, choices: this.choices, answers, spoken: [...this.spoken] });
    if (!r || !this.sys.isActive()) { if (this.sys.isActive()) go(this, 'Tales'); return; }
    const look = ENDING_LOOK[r.type], L = this.layer;
    L.removeAll(true);
    L.add(text(this, W / 2, 120, stars(r.stars), 56, {}));
    L.add(text(this, W / 2, 186, `答对 ${r.right}/${r.total} 题`, 22, { weight: 800, color: C.muted }));
    const lines: string[] = [];
    if (r.isNew) lines.push(`${look.emoji} 新结局「${this.t.endings.find(e => e.id === endingId)!.titleZh}」！`);
    else lines.push('这个结局读过了，奖励只给一次（星星更多会补学识积分）');
    // 学识积分 from stars and read-aloud get their own lines below
    const g = gainsText({ ...r.gains, equip: [], points: r.gains.points - r.starPoints - r.speakPoints });
    if (g) lines.push(g);
    if (r.speakPoints) lines.push(`🎤 跟读奖励 📖 +${r.speakPoints}`);
    if (r.starPoints) lines.push(`⭐ 星星奖励 📖 +${r.starPoints}`);
    if (r.isNew) lines.push(`✨ 故事加成：接下来 ${r.buff} 场战斗打怪经验 +${Math.round(cfg().tales.buffExp * 100)}%`);
    lines.push(`结局 ${r.read}/${r.of}${r.read < r.of ? ' · 换个选择，还有别的结局等你发现！' : ' · 全部集齐！'}`);
    L.add(cardShape(this, 900, 70 + lines.length * 40, 28, C.surface, C.line, { strokeW: 3 }).setPosition(W / 2, 250 + (70 + lines.length * 40) / 2));
    lines.forEach((t, i) => L.add(text(this, W / 2, 290 + i * 40, t, 21, { weight: 800, wrap: 840 })));
    const btnY = Math.min(H - 70, 330 + lines.length * 40 + 70);
    L.add(new Button(this, W / 2 - 170, btnY, { label: '📖 再读一次', kind: 'alt', w: 300, h: 66, size: 22, onClick: () => this.scene.restart({ bookId: this.t.id }) }));
    L.add(new Button(this, W / 2 + 170, btnY, { label: '回书架', w: 300, h: 66, size: 22, onClick: () => go(this, 'Tales') }));
    if (r.chest) await gachaEquip(this, S(), r.chest, { from: { x: W / 2, y: 300 }, note: '故事屋的魔法宝箱！装备已经放进背包。' });
    if (r.gem && this.sys.isActive()) await revealGems(this, [r.gem]);
    if (r.title && this.sys.isActive()) this.titleCard(r.title.name);
  }

  /** a new title (称谓) */
  private titleCard(name: string) {
    const shade = this.add.rectangle(W / 2, H / 2, W, H, 0x2a2238, 0.5).setInteractive().setDepth(100);
    const box = this.add.container(W / 2, H / 2, [cardShape(this, 760, 380, 34, C.goldSoft, C.sunShade, { strokeW: 5, shadow: 12 }),
      art(this, 0, -110, '🎖️', 90),
      text(this, 0, -30, '获得称谓', 22, { weight: 800, color: C.muted }),
      text(this, 0, 16, `「${name}」`, 40, { display: true, color: C.sunShade }),
      text(this, 0, 66, `戴着它，勇者的技能威力 +${Math.round(titleBonusOf(this.t.level) * 100)}%（可在故事屋「我的称谓」更换）`, 17, { weight: 800, wrap: 680 })]).setDepth(101);
    box.add(new Button(this, 0, 140, { label: '太棒了！', w: 220, h: 60, size: 22, onClick: () => { shade.destroy(); box.destroy(); } }));
    box.setScale(0.6); this.tweens.add({ targets: box, scale: 1, duration: 320, ease: 'Back.out' });
    sfx.good();
  }
}

/** the 故事屋 button's label: a dot of new books waiting */
export const talesWaiting = () => tales().filter(t => !taleLock(S(), t) && !endingsRead(S(), t.id).length).length;
