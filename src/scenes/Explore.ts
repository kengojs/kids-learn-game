/* Explore → 宝箱关卡 (GDD §10.4, 2026-11-26): the stage before a chapter's story is just one magic chest in the
   scene's painted place. Tap it for a learning question; cfg.chestAnswers right answers (3) open it — a wrong one only
   says "再试一次", it never takes a lock back. The chest opens and its piece of equipment is shown like drawing a card
   (ui/loot.ts gachaEquip). Then the stage is finished (its reward the first time) and the chapter's story starts.
   A chest opened before (an old save, or a replay from the story review) stands open: the stage just goes on. */
import Phaser from 'phaser';
import { C, W, H, Button, text, cardShape } from '../ui/kit';
import { enter, go, toast, gainsText, backButton, paintedBackdrop, tryAct } from './common';
import { scenery } from '../ui/scenery';
import { burst, floatText } from '../ui/fx';
import { cfg, region } from '../core/data/content';
import type { ExploreDef } from '../core/data/types';
import { S, type EquipInstance } from '../core/progress/save';
import type { Gains } from '../core/progress/adventure';
import { act, actFailText } from '../core/progress/act';
import { ActionError } from '../core/api/api';
import { rng, day, now } from '../app';
import { sfx, stopVoice } from '../core/audio';
import { PIXEL } from '../ui/pixel';
import { tileFieldTexture, tileRoomTexture, TILE_K } from '../ui/tilemap';
import { chestOpened } from '../story/chests';
import { chestArt, chestIdle, chestOpenFx, gachaEquip, revealGems } from '../ui/loot';
import { nextQuestion } from '../core/learn/engine';
import { askQuestion } from '../ui/question';
import { recordAnswer } from './learning';

const LOOK_BG: Record<string, [number, number]> = { meadow: [0xbfe6ff, 0xcdeccf], forest: [0xc7d8e6, 0xb9d6b8] };
/** where the one chest stands, and how much bigger than the small chests it is drawn */
const CHEST = { x: W / 2, y: 470, scale: 2 };

export class ExploreScene extends Phaser.Scene {
  constructor() { super('Explore'); }
  private def!: ExploreDef;
  private regionId = '';
  private exploreId = '';
  private replay = false; // opened from the story review: ends back in the village, not in the chapter's story
  private busy = false;
  private right = 0;      // right answers so far
  private wrong = 0;      // wrong answers so far (only for the "一次都没错" star)
  private lastAsked?: string;
  private chest!: Phaser.GameObjects.Container;
  private panel!: Phaser.GameObjects.Container;
  private ended = false;

  create(d: { id: string; replay?: boolean }) {
    this.regionId = S().currentRegion;
    this.replay = !!d.replay;
    const def = region(this.regionId).explores?.[d.id];
    if (!def) { enter(this); go(this, 'Hub'); return; }
    this.def = def;
    this.exploreId = d.id;
    this.busy = this.ended = false; this.right = this.wrong = 0; this.lastAsked = undefined;
    enter(this, { backdrop: false });
    this.drawPlace();
    backButton(this, '← 村子', () => go(this, 'Hub')).setDepth(900);
    this.add.container(W / 2, 40, [cardShape(this, 460, 56, 28, C.surface, C.sunShade, { shadow: 5 }),
      text(this, 0, -1, `🎁 ${def.title}${this.replay ? '（回顾）' : ''}`, 24, { display: true })]).setDepth(900);

    const open = chestOpened(this.regionId, this.exploreId, 0);
    this.chest = chestArt(this, CHEST.x, CHEST.y, open).setScale(CHEST.scale).setDepth(200);
    this.panel = this.add.container(W / 2, H - 110).setDepth(850);
    if (open) { this.drawOpened(); return; }
    chestIdle(this, this.chest);
    this.chest.setInteractive({ useHandCursor: true }).on('pointerup', () => void this.tapChest());
    this.drawLocks();
  }

  /* ---------- the place: the scene's painted picture (or a drawn stand-in) ---------- */
  private drawPlace() {
    if (paintedBackdrop(this, `ex_${this.regionId}_${this.exploreId}`, -10)) return;
    const tiled = !PIXEL ? '' : this.def.look === 'indoor' ? tileRoomTexture(this) : tileFieldTexture(this, this.def.look === 'forest' ? 'forest' : 'meadow', 'explore');
    if (tiled) { this.add.image(0, 0, tiled).setOrigin(0, 0).setScale(TILE_K).setDepth(-10); return; }
    const [t, b] = LOOK_BG[this.def.look] ?? LOOK_BG.meadow;
    scenery(this, t, b, this.def.look === 'forest' ? 'forest' : 'meadow', true);
  }

  /** the panel: what to do, and one lock per right answer still needed (🔒 → ⭐) */
  private drawLocks() {
    const need = cfg().chestAnswers;
    this.panel.removeAll(true);
    this.panel.add(cardShape(this, 760, 150, 30, C.surface, C.sunShade, { shadow: 8, strokeW: 4 }));
    this.panel.add(text(this, 0, -40, `点宝箱答题：答对 ${need} 道题就能打开！`, 26, { display: true }));
    for (let i = 0; i < need; i++) {
      const x = (i - (need - 1) / 2) * 96, got = i < this.right;
      const slot = this.add.container(x, 26, [cardShape(this, 76, 64, 18, got ? C.goldSoft : C.bg, got ? C.sunShade : C.line, { strokeW: 3, shadow: 3 }),
        text(this, 0, 0, got ? '⭐' : '🔒', 32)]);
      this.panel.add(slot);
      if (got && i === this.right - 1) { slot.setScale(0.4); this.tweens.add({ targets: slot, scale: 1, duration: 300, ease: 'Back.out' }); }
    }
  }

  /** the chest was opened before: it stands open, the stage just goes on */
  private drawOpened() {
    this.panel.removeAll(true);
    this.panel.add(cardShape(this, 760, 150, 30, C.surface, C.sunShade, { shadow: 8, strokeW: 4 }));
    this.panel.add(text(this, 0, -36, '这个宝箱已经打开过了', 24, { display: true }));
    this.panel.add(new Button(this, 0, 30, { label: this.replay ? '🏡 回村子' : '📜 继续故事', w: 260, h: 64, pulse: true, onClick: () => void this.finish() }));
  }

  /** a tap on the chest: one learning question. Right → a lock opens (the last one opens the chest); wrong → try again */
  private async tapChest() {
    if (this.busy || this.ended) return;
    this.busy = true;
    stopVoice(); sfx.tap();
    if (this.right >= cfg().chestAnswers) { await this.openChest(); return; } // opening failed before (offline): just try again
    this.tweens.add({ targets: this.chest, scale: CHEST.scale * 1.08, duration: 120, yoyo: true });
    const q = nextQuestion(S(), day(), now(), rng, this.lastAsked);
    let correct = true;
    if (q) { // nothing to ask yet (a brand-new save): it counts as right
      this.lastAsked = q.itemId;
      this.panel.setVisible(false);
      const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x17323a, 0.45).setDepth(490).setInteractive();
      const head = text(this, W / 2, 112, `🎁 第 ${this.right + 1} / ${cfg().chestAnswers} 道题`, 28, { display: true, color: C.sun }).setStroke('#3e1f0e', 7).setDepth(495);
      const t0 = Date.now();
      const a = await askQuestion(this, q, { cx: W / 2, top: 150, w: 1120, h: 600 });
      await recordAnswer(this, q, a.correct, Date.now() - t0);
      correct = a.correct;
      dim.destroy(); head.destroy();
      if (!this.sys.isActive()) return;
      this.panel.setVisible(true);
    }
    if (!correct) {
      this.wrong++;
      sfx.bad();
      const x = this.chest.x;
      this.tweens.add({ targets: this.chest, x: x + 10, duration: 60, yoyo: true, repeat: 3, onComplete: () => { this.chest.x = x; } });
      floatText(this, this.chest.x, this.chest.y - 130, '再试一次吧', C.muted);
      this.busy = false;
      return;
    }
    this.right++;
    sfx.good();
    this.drawLocks();
    if (this.right < cfg().chestAnswers) {
      // the chest feels it: a hop and a brighter glow
      this.tweens.add({ targets: this.chest, y: CHEST.y - 24, duration: 140, yoyo: true, ease: 'Quad.out' });
      burst(this, this.chest.x, this.chest.y - 40, 8 + this.right * 4, 300);
      this.busy = false;
      return;
    }
    await this.openChest();
  }

  /** all locks open: the chest opens and its piece is drawn like a card, then the stage is finished */
  private async openChest() {
    const r = await tryAct<{ equip: EquipInstance; gem: string | null }>(this, 'explore.chest', { regionId: this.regionId, exploreId: this.exploreId, index: 0 });
    if (!this.sys.isActive()) return;
    if (!r) { this.busy = false; return; }
    this.chest.disableInteractive();
    this.panel.setVisible(false);
    await chestOpenFx(this, this.chest, r.equip.quality);
    await gachaEquip(this, S(), r.equip, { from: { x: this.chest.x, y: this.chest.y - 40 } });
    if (r.gem) await revealGems(this, [r.gem], { from: { x: this.chest.x, y: this.chest.y - 40 } });
    if (this.sys.isActive()) await this.finish();
  }

  /* ---------- the end: the stage's reward the first time, then on to the story ---------- */
  private async finish() {
    if (this.ended) return;
    this.ended = true;
    this.panel.setVisible(false);
    // already claimed (a replay) is no failure: the box just says so
    let g: Gains | null = null;
    try { g = await act<Gains>('explore.finish', { regionId: this.regionId, exploreId: this.exploreId }); }
    catch (e) {
      if (!(e instanceof ActionError && e.code === 'already_claimed')) { const m = actFailText(e); if (m) toast(this, m, 'bad'); }
    }
    if (!this.sys.isActive()) return;
    if (!g && this.replay) { go(this, 'Hub', { review: true }); return; }
    if (!g) { go(this, 'Story'); return; }
    sfx.win();
    if (g.gold) this.time.delayedCall(1300, () => sfx.coin());
    burst(this, W / 2, H / 2 - 60, 24);
    const box = this.add.container(W / 2, H / 2 - 20).setDepth(980);
    box.add(cardShape(this, 700, 300, 30, C.surface, C.sunShade, { shadow: 14, strokeW: 4 }));
    box.add(text(this, 0, -100, `🎉 ${this.def.title} 宝箱打开了！`, 32, { display: true }));
    if (this.right && !this.wrong) box.add(text(this, 0, -50, '⭐⭐⭐　一次都没错！', 24, { weight: 800 }));
    box.add(text(this, 0, 0, '奖励：' + gainsText(g), 20, { color: C.leaf, weight: 800, wrap: 620 }));
    if (this.replay) box.add(new Button(this, 0, 90, { label: '🏡 回村子', w: 260, h: 70, pulse: true, onClick: () => go(this, 'Hub', { review: true }) }));
    else box.add(new Button(this, 0, 90, { label: '📜 继续故事', w: 260, h: 70, pulse: true, onClick: () => go(this, 'Story') }));
    box.setScale(0.7); this.tweens.add({ targets: box, scale: 1, duration: 300, ease: 'Back.out' });
  }
}
