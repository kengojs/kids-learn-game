/* Explore: a scene to look around in before a chapter's story. Every object can be tapped: it shows its English
   and Chinese and reads the English aloud. Some things hide under a cover (a bush, a teddy) until tapped. The
   steps come one at a time in the bottom panel: find things (listen and tap), choose (directions, what to say),
   spell (letter tiles open a lock). A wrong try only counts towards the hint; after two misses the hint shows
   itself and the answer glows. Clues found go into the clue bag. At the end: the reward, then the story. */
import Phaser from 'phaser';
import { C, W, H, Button, Card, art, text, cardShape, darker, groundShadow } from '../ui/kit';
import { enter, go, toast, gainsText, backButton, paintedBackdrop, tryAct } from './common';
import { splitLine } from './Story';
import { scenery } from '../ui/scenery';
import { burst, floatText } from '../ui/fx';
import { region } from '../core/data/content';
import type { ExploreDef, ExploreObject } from '../core/data/types';
import { S, type EquipInstance } from '../core/progress/save';
import type { Gains } from '../core/progress/adventure';
import { ExploreRun, spellTiles, type TapResult } from '../story/explore';
import { speakerInfo } from '../story/story';
import { act, actFailText } from '../core/progress/act';
import { ActionError } from '../core/api/api';
import { rng, day, now } from '../app';
import { sfx, say, stopVoice } from '../core/audio';
import { charArt } from '../ui/actor';
import { PIXEL, pixelizeTexture } from '../ui/pixel';
import { tileFieldTexture, tileRoomTexture, TILE_K } from '../ui/tilemap';
import { chestCount, chestSpots, chestOpened } from '../story/chests';
import { chestArt, chestIdle, chestOpenFx, revealEquip, revealGems } from '../ui/loot';
import { nextQuestion } from '../core/learn/engine';
import { askQuestion } from '../ui/question';
import { recordAnswer } from './learning';

const LOOK_BG: Record<string, [number, number]> = { meadow: [0xbfe6ff, 0xcdeccf], forest: [0xc7d8e6, 0xb9d6b8] };
const showZh = () => S().settings.storyZh !== false;
const spoken = (en: string) => en.replace(/^@\w+\s+/, '').trim();

interface View { obj: ExploreObject; c: Phaser.GameObjects.Container; cover?: Phaser.GameObjects.Container; badge?: Phaser.GameObjects.Container }

export class ExploreScene extends Phaser.Scene {
  constructor() { super('Explore'); }
  private def!: ExploreDef;
  private run!: ExploreRun;
  private regionId = '';
  private views = new Map<string, View>();
  private panel!: Phaser.GameObjects.Container;
  private stepLayer!: Phaser.GameObjects.Container;   // choose buttons / spell tiles
  private glow!: Phaser.GameObjects.Container;         // hint rings
  private bubble?: Phaser.GameObjects.Container;
  private stars!: Phaser.GameObjects.Text;
  private bag!: Phaser.GameObjects.Container;
  private phase: 'intro' | 'steps' | 'outro' | 'end' = 'intro';
  private lineIdx = 0;
  private busy = false;
  private hit!: Phaser.GameObjects.Rectangle;
  private exploreId = '';
  private replay = false; // opened from the story review: ends back in the village, not in the chapter's story
  private chestLabel!: Phaser.GameObjects.Container; // 🎁 opened / all, under the clue bag
  private lastAsked?: string;                         // the last chest question's item, so the next one differs
  private stepAt = 0;                                 // when the current step was shown (learn.answer's time)

  create(d: { id: string; replay?: boolean }) {
    this.regionId = S().currentRegion;
    this.replay = !!d.replay;
    const def = region(this.regionId).explores?.[d.id];
    if (!def) { enter(this); go(this, 'Hub'); return; }
    this.def = def;
    this.exploreId = d.id;
    this.run = new ExploreRun(def);
    this.views.clear(); this.phase = 'intro'; this.lineIdx = 0; this.busy = false; this.bubble = undefined;
    enter(this, { backdrop: false });
    this.drawPlace();
    def.objects.forEach(o => this.drawObject(o));
    this.glow = this.add.container(0, 0).setDepth(700);
    this.stepLayer = this.add.container(0, 0).setDepth(800);

    // top: back, title with progress stars, clue bag
    backButton(this, '← 村子', () => go(this, 'Hub')).setDepth(900);
    this.add.container(W / 2, 40, [cardShape(this, 420, 56, 28, C.surface, C.sunShade, { shadow: 5 }),
      text(this, 0, -1, `${this.replay ? '📖' : '🔍'} ${def.title}${this.replay ? '（回顾）' : ''}`, 24, { display: true })]).setDepth(900);
    this.stars = text(this, W / 2, 92, '', 30, { weight: 800, color: C.sunShade }).setStroke('#ffffff', 6).setDepth(900);
    this.bag = this.add.container(W - 150, 40).setDepth(900);
    this.drawBag();
    this.drawStars();
    this.chestLabel = this.add.container(W - 150, 98).setDepth(900);
    this.drawChests();

    // the bottom panel; a tap anywhere moves the intro / outro on
    this.panel = this.add.container(W / 2, H - 92).setDepth(850);
    const hit = this.hit = this.add.rectangle(W / 2, H / 2, W, H, 0, 0.001).setDepth(840).setInteractive(); // over the scene, under the panel
    hit.on('pointerup', () => { if (this.phase === 'intro' || this.phase === 'outro') { sfx.page(); this.nextLine(); } });
    this.showLine();
  }

  /* ---------- the place ---------- */
  private drawPlace() {
    if (paintedBackdrop(this, `ex_${this.regionId}_${this.exploreId}`, -10)) return; // the painted place (hdart.ts)
    const tiled = !PIXEL ? '' : this.def.look === 'indoor' ? tileRoomTexture(this) : tileFieldTexture(this, this.def.look === 'forest' ? 'forest' : 'meadow', 'explore');
    if (tiled) { this.add.image(0, 0, tiled).setOrigin(0, 0).setScale(TILE_K).setDepth(-10); return; }
    if (this.def.look !== 'indoor') { const [t, b] = LOOK_BG[this.def.look]; scenery(this, t, b, this.def.look, true); return; }
    const g = this.add.graphics().setDepth(-10);
    g.fillStyle(0xf7e1c4, 1).fillRect(0, 0, W, 480);
    for (let x = 0; x < W; x += 48) g.fillStyle(0xf0d3ae, 1).fillRect(x, 0, 22, 480); // wallpaper stripes
    g.fillStyle(0xb98552, 1).fillRect(0, 470, W, 14);                              // skirting board
    g.fillStyle(0xd1a271, 1).fillRect(0, 484, W, H - 484);                          // floor
    for (let y = 484; y < H; y += 38) g.fillStyle(0xc28f5d, 1).fillRect(0, y, W, 3);
    for (let i = 0; i < 40; i++) g.fillStyle(0xc28f5d, 1).fillRect(((i * 197) % W), 484 + (i % 8) * 38, 3, 38);
    g.fillStyle(0xd9513d, 0.28).fillEllipse(560, 600, 520, 120);                   // rug
    g.fillStyle(0xffffff, 0.2).fillEllipse(560, 600, 420, 80);
    if (PIXEL) { // the room as pixels too
      if (!this.textures.exists('explore:indoor')) { g.generateTexture('explore:indoor', W, H); pixelizeTexture(this, 'explore:indoor'); }
      g.destroy();
      this.add.image(0, 0, 'explore:indoor').setOrigin(0, 0).setDepth(-10);
    }
  }

  private drawObject(o: ExploreObject) {
    const size = o.size ?? 60;
    const c = this.add.container(o.x, o.y).setDepth(100 + o.y / 10 + (size < 80 && !o.box ? 30 : 0)); // small things sit on big ones (a bird in a tree)
    c.add(groundShadow(this, 0, size * 0.42, size * 0.9, size * 0.18, o.box ? 0 : 0.14));
    if (o.box) {
      const [bw, bh, hex] = o.box, col = Number(hex);
      c.add(cardShape(this, bw, bh, 14, col, darker(col, 0.3), { strokeW: 4, shadow: 8 }));
      c.add(this.add.rectangle(0, 0, 4, bh - 30, darker(col, 0.3)));
      c.add(this.add.circle(-14, 10, 6, 0xffd34d)).add(this.add.circle(14, 10, 6, 0xffd34d));
      c.setSize(bw, bh);
    } else {
      c.add(art(this, 0, 0, o.emoji, size));
      c.setSize(Math.max(70, size), Math.max(70, size));
    }
    c.setInteractive({ useHandCursor: true }).on('pointerup', () => this.tapObject(o.id));
    const v: View = { obj: o, c };
    if (o.hidden) {
      c.setVisible(false);
      const cs = size * 1.5, cover = this.add.container(o.x, o.y).setDepth(c.depth + 1);
      cover.add(art(this, 0, 0, o.hidden, cs));
      cover.setSize(cs, cs).setInteractive({ useHandCursor: true }).on('pointerup', () => this.uncover(v));
      // the cover rustles now and then, so curious kids poke it
      this.time.addEvent({ delay: 2400 + Math.random() * 1200, loop: true, callback: () => { if (cover.active) this.tweens.add({ targets: cover, angle: { from: -6, to: 6 }, duration: 120, yoyo: true, repeat: 2, onComplete: () => cover.setAngle(0) }); } });
      v.cover = cover;
    }
    this.views.set(o.id, v);
  }

  /** a cover is pushed aside: the thing under it pops up and counts as tapped */
  private uncover(v: View) {
    if (this.phase !== 'steps' || this.busy || !v.cover) return;
    const cover = v.cover; v.cover = undefined;
    sfx.rustle();
    this.tweens.killTweensOf(cover);
    this.tweens.add({ targets: cover, x: cover.x + 70, y: cover.y + 20, alpha: 0, angle: 25, duration: 320, onComplete: () => cover.destroy() });
    v.c.setVisible(true).setScale(0.2);
    this.tweens.add({ targets: v.c, scale: 1, duration: 360, ease: 'Back.out' });
    this.time.delayedCall(200, () => this.tapObject(v.obj.id));
  }

  /* ---------- taps ---------- */
  private tapObject(id: string) {
    if (this.phase !== 'steps' || this.busy) return;
    const v = this.views.get(id)!, o = v.obj;
    this.say(o.en);
    this.showBubble(v);
    const step = this.run.current, before = this.run.misses, clues = this.run.clues.length;
    if (step?.kind !== 'find') { this.tweens.add({ targets: v.c, scale: 1.08, duration: 90, yoyo: true }); this.afterClues(clues); return; }
    const r = this.run.tap(id);
    if (r === 'right' || r === 'stepDone') this.markFound(v);
    if (r === 'wrong') {
      sfx.bad();
      this.tweens.add({ targets: v.c, angle: { from: -8, to: 8 }, duration: 70, yoyo: true, repeat: 1, onComplete: () => v.c.setAngle(0) });
      floatText(this, o.x, o.y - (o.size ?? 60) * 0.6 - 40, '不是这个哦', C.muted);
      if (this.run.showHint) this.showHint();
    }
    if (r === 'again') this.tweens.add({ targets: v.c, scale: 1.08, duration: 90, yoyo: true });
    this.afterClues(clues);
    if (r === 'stepDone') this.stepDone(before);
  }

  private markFound(v: View) {
    sfx.found();
    burst(this, v.obj.x, v.obj.y, 12);
    if (!v.badge) {
      const s = (v.obj.box?.[0] ?? v.obj.size ?? 60) / 2;
      v.badge = this.add.container(v.obj.x + s * 0.7, v.obj.y - (v.obj.box?.[1] ?? v.obj.size ?? 60) / 2, [art(this, 0, 0, '✅', 34)]).setDepth(650);
      v.badge.setScale(0); this.tweens.add({ targets: v.badge, scale: 1, duration: 260, ease: 'Back.out' });
    }
  }

  /** new clues fly into the bag */
  private afterClues(before: number) {
    for (const id of this.run.clues.slice(before)) {
      const o = this.views.get(id)!.obj;
      const fly = art(this, o.x, o.y, o.emoji, 48).setDepth(950);
      this.tweens.add({ targets: fly, x: this.bag.x + 40, y: this.bag.y, scale: 0.5, duration: 600, ease: 'Quad.in', onComplete: () => { fly.destroy(); this.drawBag(); sfx.pop(); } });
      toast(this, `🎒 找到线索：${o.zh}（${o.en}）`, 'ok');
    }
  }

  private showBubble(v: View) {
    this.bubble?.destroy();
    const o = v.obj, top = o.y - (o.box?.[1] ?? o.size ?? 60) / 2 - 30;
    const t = text(this, 0, 0, `${o.en}  ${o.zh}`, 22, { weight: 800 });
    const b = this.add.container(Phaser.Math.Clamp(o.x, 120, W - 120), Math.max(130, top), [cardShape(this, t.width + 36, 44, 22, C.surface, C.blue, { shadow: 4, strokeW: 3, gloss: 0 }), t]).setDepth(960);
    b.setScale(0.5); this.tweens.add({ targets: b, scale: 1, duration: 180, ease: 'Back.out' });
    this.tweens.add({ targets: b, alpha: 0, delay: 1700, duration: 300, onComplete: () => b.destroy() });
    this.bubble = b;
  }

  /* ---------- intro / outro lines ---------- */
  private lines() { return this.phase === 'intro' ? this.def.intro : this.def.outro; }
  private showLine() {
    const line = this.lines()[this.lineIdx];
    if (line === undefined) { if (this.phase === 'intro') this.startSteps(); else void this.finish(); return; }
    this.drawPanel(line, { cont: true });
  }
  private nextLine() { this.lineIdx++; this.showLine(); }

  /** the bottom panel: speaker, English (read aloud) and Chinese; `cont` = tap to continue */
  private drawPanel(line: string, opts: { cont?: boolean; hint?: string } = {}) {
    const P = this.panel;
    P.removeAll(true);
    const m = line.match(/^@(\w+)\s+([\s\S]*)$/), who = m ? speakerInfo(this.regionId, m[1], S()) : null;
    const { en, zh } = splitLine(m ? m[2] : line);
    P.add(cardShape(this, 1220, 170, 30, C.surface, opts.cont ? C.line : C.sunShade, { strokeW: opts.cont ? 3 : 4 }));
    let x0 = -470;
    if (who) { P.add(charArt(this, -540, -6, who.id, who.emoji, 86)); P.add(text(this, -540, 56, who.name, 15, { weight: 800, color: C.muted })); x0 = -380; }
    if (en) P.add(new Button(this, x0 + 10, -18, { emoji: '🔊', kind: 'alt', w: 64, h: 64, onClick: () => this.say(en) }));
    const tx = x0 + 70, wrap = (opts.cont ? 920 : 760) - (who ? 90 : 0);
    const enT = text(this, tx, en ? -28 : 0, en || zh, 28, { weight: 800, wrap, align: 'left' }).setOrigin(0, 0.5);
    P.add(enT);
    const sub = opts.hint ? `💡 ${opts.hint}` : en && showZh() ? zh : '';
    if (sub) P.add(text(this, tx, 30, sub, 20, { color: opts.hint ? C.sunShade : C.muted, wrap, align: 'left', weight: opts.hint ? 800 : 700 }).setOrigin(0, 0.5));
    if (opts.cont) P.add(text(this, 540, 62, '点一下继续 ▶', 16, { color: C.muted }));
    else P.add(new Button(this, 520, -10, { label: '💡 提示', kind: 'alt', w: 140, h: 60, size: 20, onClick: () => this.showHint() }));
    if (en) this.say(en);
  }
  private say(en: string) { const v = spoken(en); if (v) { stopVoice(); void say(v); } }

  /* ---------- steps ---------- */
  private startSteps() { this.phase = 'steps'; this.hit.disableInteractive(); this.showStep(); }

  private showStep() {
    this.stepAt = Date.now();
    this.stepLayer.removeAll(true);
    this.glow.removeAll(true);
    this.drawStars();
    const st = this.run.current;
    if (!st) { this.phase = 'outro'; this.lineIdx = 0; this.hit.setInteractive(); this.showLine(); return; }
    this.drawPanel(st.say);
    if (st.kind === 'choose') this.drawChoose();
    if (st.kind === 'spell') this.drawSpell();
  }

  private drawChoose() {
    const st = this.run.current;
    if (st?.kind !== 'choose') return;
    const n = st.options.length, w = 330;
    st.options.forEach((op, i) => {
      const x = W / 2 + (i - (n - 1) / 2) * (w + 30), y = 520;
      const b = new Button(this, x, y, { label: `${op.emoji ?? ''} ${op.en}`.trim(), kind: 'alt', w, h: 80, size: 26, onClick: () => this.pick(i, b) });
      if (showZh()) b.add(text(this, 0, 54, op.zh, 18, { weight: 800, color: C.ink }).setStroke('#ffffff', 5));
      b.setName('opt' + i);
      this.stepLayer.add(b);
      b.setScale(0); this.tweens.add({ targets: b, scale: 1, duration: 280, ease: 'Back.out', delay: i * 80 });
    });
  }
  private pick(i: number, b: Button) {
    if (this.busy) return;
    const st = this.run.current;
    if (st?.kind !== 'choose') return;
    this.say(st.options[i].en);
    const before = this.run.misses, r: TapResult = this.run.choose(i);
    if (r === 'wrong') {
      sfx.bad();
      const x = b.x; this.tweens.add({ targets: b, x: x + 10, duration: 60, yoyo: true, repeat: 2, onComplete: () => { b.x = x; } });
      if (this.run.showHint) this.showHint();
      return;
    }
    sfx.found(); burst(this, b.x, b.y, 14);
    this.stepDone(before);
  }

  private drawSpell() {
    const st = this.run.current;
    if (st?.kind !== 'spell') return;
    const L = this.stepLayer, n = st.spell.length, slotW = 66;
    L.add(this.add.container(W / 2, 520, [cardShape(this, Math.max(700, (n + st.extra.length) * 82 + 80), 190, 28, C.surface, C.line, { shadow: 8 })]));
    const slots: Phaser.GameObjects.Text[] = [];
    for (let i = 0; i < n; i++) {
      const x = W / 2 + (i - (n - 1) / 2) * (slotW + 8);
      L.add(this.add.rectangle(x, 488, slotW - 6, 6, C.line));
      const t = text(this, x, 462, '', 40, { display: true, color: C.leaf }); slots.push(t); L.add(t);
    }
    const tiles = spellTiles(st.spell, st.extra, rng);
    tiles.forEach((ch, i) => {
      const x = W / 2 + (i - (tiles.length - 1) / 2) * 82;
      const card = new Card(this, x, 565, 70, 70, { label: ch, size: 34 }, c => {
        if (this.busy || !c.input?.enabled) return;
        const before = this.run.misses, pos = this.run.spelled, r = this.run.letter(ch);
        if (r === 'wrong') {
          sfx.bad(); c.setState('bad'); c.shake(); this.time.delayedCall(350, () => c.setState('idle'));
          if (this.run.showHint) this.showHint();
          return;
        }
        if (r === 'again') return;
        sfx.letter(pos);
        c.disableInteractive();
        this.tweens.add({ targets: c, x: slots[pos].x, y: slots[pos].y, scale: 0.6, alpha: 0, duration: 220, onComplete: () => { slots[pos].setText(ch); c.setVisible(false); } });
        this.glow.removeAll(true);
        if (this.run.showHint) this.time.delayedCall(240, () => this.showHint());
        if (r === 'stepDone') this.time.delayedCall(260, () => {
          const lock = this.views.get('lock');
          sfx.unlock();
          if (lock) { lock.c.removeAll(true); lock.c.add(art(this, 0, 0, '🔓', lock.obj.size ?? 46)); burst(this, lock.obj.x, lock.obj.y, 18); }
          this.stepDone(before);
        });
      });
      card.setName('tile' + ch).setDepth(810);
      L.add(card);
    });
  }

  /** the hint: the text in the panel, and a glow on the answer (or on its cover) */
  private showHint() {
    const st = this.run.current;
    if (!st || this.phase !== 'steps') return;
    this.drawPanel(st.say, { hint: st.hint });
    this.glow.removeAll(true);
    const ring = (x: number, y: number, r: number) => {
      const g = this.add.circle(x, y, r).setStrokeStyle(6, C.sun, 1);
      this.glow.add(g);
      this.tweens.add({ targets: g, scale: 1.15, alpha: 0.4, duration: 520, yoyo: true, repeat: -1 });
    };
    if (!this.run.showHint) return; // asked for early: words only, no glow yet
    if (st.kind === 'find') for (const id of st.answer) {
      const v = this.views.get(id)!;
      if (this.run.found.has(id)) continue;
      ring(v.obj.x, v.obj.y, ((v.obj.box ? Math.max(v.obj.box[0], v.obj.box[1]) * 0.55 : (v.obj.size ?? 60) * (v.cover ? 0.9 : 0.7))));
    }
    if (st.kind === 'choose') { const b = this.stepLayer.getByName('opt' + st.answer) as Button | null; if (b) ring(b.x, b.y, 120); }
    if (st.kind === 'spell') {
      const want = this.run.wantLetter?.toUpperCase();
      const tile = this.stepLayer.list.find(o => o.name === 'tile' + want && (o as Card).visible && (o as Card).input?.enabled) as Card | undefined;
      if (tile) ring(tile.x, tile.y, 50);
    }
  }

  /** a step finished: note the word for review, cheer, move on */
  private stepDone(misses: number) {
    this.busy = true;
    const st = this.def.steps[this.run.step - 1];
    if (st?.word && S().knowledge[st.word]) // only words the child has met already, so a scene never starts a new word
      void act('learn.answer', { itemId: st.word, source: 'extra', questionType: 'explore', correct: misses === 0, ms: Date.now() - this.stepAt })
        .catch(() => undefined); // a quick step is simply not counted; the scene goes on either way
    this.glow.removeAll(true);
    this.drawStars();
    this.time.delayedCall(250, () => sfx.step());
    floatText(this, W / 2, 380, ['太棒了！', '找到啦！', '真聪明！', 'Great!'][this.run.step % 4], C.leaf, true);
    this.time.delayedCall(1100, () => { this.busy = false; this.showStep(); });
  }

  private drawStars() {
    const n = this.def.steps.length, d = Math.min(this.run.step, n);
    this.stars.setText('★'.repeat(d) + '☆'.repeat(n - d));
  }
  private drawBag() {
    this.bag.removeAll(true);
    const icons = this.run.clues.map(id => this.views.get(id)?.obj.emoji ?? '').join('');
    const t = text(this, 0, 0, `🎒 线索 ${icons || '…'}`, 20, { weight: 800 });
    this.bag.add([cardShape(this, Math.max(150, t.width + 34), 52, 26, C.goldSoft, C.sunShade, { shadow: 4, strokeW: 2 }), t]);
  }

  /* ---------- magic chests (GDD §10.4.1) ---------- */
  private chestsLeft() { let n = 0; for (let i = 0; i < chestCount(this.exploreId); i++) if (!chestOpened(this.regionId, this.exploreId, i)) n++; return n; }
  private drawChestLabel() {
    const all = chestCount(this.exploreId), got = all - this.chestsLeft();
    this.chestLabel.removeAll(true);
    const t = text(this, 0, 0, `🎁 宝箱 ${got}/${all}`, 18, { weight: 800 });
    this.chestLabel.add([cardShape(this, Math.max(150, t.width + 30), 44, 22, got === all ? C.leafSoft : C.surface, C.sunShade, { shadow: 3, strokeW: 2 }), t]);
  }
  private drawChests() {
    chestSpots(this.def, chestCount(this.exploreId)).forEach((p, i) => {
      const open = chestOpened(this.regionId, this.exploreId, i);
      const c = chestArt(this, p.x, p.y, open).setDepth(100 + p.y / 10);
      if (!open) {
        chestIdle(this, c);
        c.setInteractive({ useHandCursor: true }).on('pointerup', () => void this.tapChest(i, c));
      }
    });
    this.drawChestLabel();
  }
  /** a chest tapped while looking around: a learning question; right opens it and shows the equipment inside */
  private async tapChest(i: number, c: Phaser.GameObjects.Container) {
    if (this.phase !== 'steps' || this.busy || chestOpened(this.regionId, this.exploreId, i)) return;
    this.busy = true;
    stopVoice();
    sfx.tap();
    this.tweens.add({ targets: c, scale: 1.12, duration: 120, yoyo: true });
    const q = nextQuestion(S(), day(), now(), rng, this.lastAsked);
    let correct = true;
    if (q) { // nothing to ask yet (a brand-new save): the chest just opens
      this.lastAsked = q.itemId;
      const hide = [this.panel, this.stepLayer, this.glow, this.bubble, this.stars].filter((x): x is Phaser.GameObjects.Container | Phaser.GameObjects.Text => !!x);
      hide.forEach(x => x.setVisible(false));
      const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x17323a, 0.45).setDepth(490).setInteractive();
      const head = text(this, W / 2, 112, '🎁 魔法宝箱：答对这道题就能打开！', 26, { display: true, color: C.sun }).setStroke('#3e1f0e', 7).setDepth(495);
      const t0 = Date.now();
      const a = await askQuestion(this, q, { cx: W / 2, top: 150, w: 1120, h: 600 });
      await recordAnswer(this, q, a.correct, Date.now() - t0);
      correct = a.correct;
      dim.destroy(); head.destroy();
      hide.forEach(x => x.setVisible(true));
    }
    if (!correct) {
      sfx.bad();
      const x = c.x;
      this.tweens.add({ targets: c, x: x + 8, duration: 60, yoyo: true, repeat: 3, onComplete: () => { c.x = x; } });
      floatText(this, c.x, c.y - 70, '再试一次吧', C.muted);
      this.busy = false;
      return;
    }
    const r = await tryAct<{ equip: EquipInstance; gem: string | null }>(this, 'explore.chest', { regionId: this.regionId, exploreId: this.exploreId, index: i });
    if (!this.sys.isActive()) return;
    if (!r) { this.busy = false; return; }
    c.disableInteractive();
    await chestOpenFx(this, c, r.equip.quality);
    await revealEquip(this, S(), [r.equip], { from: { x: c.x, y: c.y - 30 } });
    if (r.gem) await revealGems(this, [r.gem], { from: { x: c.x, y: c.y - 30 } });
    this.drawChestLabel();
    this.busy = false;
  }

  /* ---------- the end ---------- */
  private async finish() {
    if (this.phase === 'end') return;
    this.phase = 'end';
    this.hit.disableInteractive();
    this.panel.removeAll(true);
    // already claimed (a replay) is no failure: the box just says so
    let g: Gains | null = null;
    try { g = await act<Gains>('explore.finish', { regionId: this.regionId, exploreId: this.exploreId }); }
    catch (e) {
      if (!(e instanceof ActionError && e.code === 'already_claimed')) { const m = actFailText(e); if (m) toast(this, m, 'bad'); }
    }
    if (!this.sys.isActive()) return;
    sfx.win();
    if (g?.gold) this.time.delayedCall(1300, () => sfx.coin());
    burst(this, W / 2, H / 2 - 60, 24);
    const box = this.add.container(W / 2, H / 2 - 20).setDepth(980);
    box.add(cardShape(this, 700, 300, 30, C.surface, C.sunShade, { shadow: 14, strokeW: 4 }));
    box.add(text(this, 0, -100, `🎉 ${this.def.title} 探索完成！`, 32, { display: true }));
    box.add(text(this, 0, -50, '⭐'.repeat(this.def.steps.length) + (this.run.missesTotal === 0 ? '　一次都没错！' : ''), 24, { weight: 800 }));
    box.add(text(this, 0, 0, g ? '奖励：' + gainsText(g) : '（奖励已经领过了）', 20, { color: C.leaf, weight: 800, wrap: 620 }));
    const left = this.chestsLeft();
    if (left) box.add(text(this, 0, 32, `🎁 还有 ${left} 个宝箱没打开，以后在「再看一遍」里还能来开`, 16, { color: C.sunShade, weight: 800, wrap: 620 }));
    if (this.replay) box.add(new Button(this, 0, 90, { label: '🏡 回村子', w: 260, h: 70, pulse: true, onClick: () => go(this, 'Hub', { review: true }) }));
    else box.add(new Button(this, 0, 90, { label: '📜 继续故事', w: 260, h: 70, pulse: true, onClick: () => go(this, 'Story') }));
    box.setScale(0.7); this.tweens.add({ targets: box, scale: 1, duration: 300, ease: 'Back.out' });
  }
}
