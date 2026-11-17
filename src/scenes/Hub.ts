/* Region hub: the main-story card, field battles, the region's NPCs, and the menu to every other screen.
   Everything on it comes from the region pack, so a new region needs no code. */
import Phaser from 'phaser';
import { C, W, H, Button, art, text, cardShape, chip, groundShadow, pxBox, pxFrame } from '../ui/kit';
import { PIXEL } from '../ui/pixel';
import { enter, go, topBar, toast, dialog } from './common';
import { lookOf } from '../ui/scenery';
import { villageTexture, NPC_SPOTS, SIGN_Y, signX } from '../ui/village';
import { showCheckin } from '../ui/checkin';
import { showReview } from '../ui/review';
import { music } from '../core/audio';
import { canCheckIn } from '../core/progress/checkin';
import { today } from '../core/progress/save';

let autoCheckinDay = -1; // the sign-in panel opens by itself once a day, the first time the village is shown
import { region, findBattle, cfg } from '../core/data/content';
import { S, regionState, commit, nowMs } from '../core/progress/save';
import { currentChapter, chapterStep, chapterScene, reviewable, grantStoryPet } from '../story/story';
import { showStoryPet } from '../ui/storypet';
import { questStatus, rollCommissions } from '../core/progress/quests';
import { daysLeft } from '../core/progress/subscription';
import { forgeUnlocked } from '../core/forge/forge';
import { queue } from '../core/learn/engine';
import { DEV, day, now, shiftDays, api } from '../app';
import { refreshSubscription, locked } from '../core/progress/subscription';
import { charArt, setPose } from '../ui/actor';
import { tileVillageTexture, TILE_K } from '../ui/tilemap';

export class HubScene extends Phaser.Scene {
  constructor() { super('Hub'); }
  create(d: { review?: boolean } = {}) {
    const tiled = PIXEL ? tileVillageTexture(this) : '';
    enter(this, tiled ? { backdrop: false } : { stage: true });
    const s = S(), r = region(s.currentRegion), rs = regionState(r.id);
    rollCommissions(s);
    topBar(this);
    // saves from before the graded word bank: ask once where learning should start
    if (!s.learn.placed) this.time.delayedCall(600, async () => {
      const i = await dialog(this, '学习内容现在按年级分好了难度（小学 → 初中 → 高中 → 大学 → 雅思）。\n选一下你的年级，再做个小测，就能从刚好合适的地方开始。', ['去选年级', '以后再说']);
      if (i === 0) go(this, 'Placement', { next: 'Hub' }); else { s.learn.placed = true; commit(); }
    });
    const look = lookOf(r.themeTags);
    if (tiled) this.add.image(0, 0, tiled).setOrigin(0, 0).setScale(TILE_K).setDepth(-8);
    else this.add.image(0, 0, villageTexture(this, look)).setOrigin(0, 0).setDepth(-8);

    // the region name on a ribbon
    const ribbon = this.add.graphics();
    ribbon.fillStyle(0xb8432f, 1).fillTriangle(W / 2 - 180, 96, W / 2 - 218, 118, W / 2 - 180, 134).fillTriangle(W / 2 + 180, 96, W / 2 + 218, 118, W / 2 + 180, 134);
    if (PIXEL) { pxFrame(ribbon, W / 2 - 185, 88, 370, 48, 14, C.coral, 0x9e3526); ribbon.fillStyle(0xffffff, 0.3).fillRect(W / 2 - 170, 96, 340, 4); }
    else ribbon.fillStyle(C.coral, 1).fillRoundedRect(W / 2 - 185, 88, 370, 46, 14).fillStyle(0xffffff, 0.25).fillRoundedRect(W / 2 - 175, 92, 350, 13, 6);
    text(this, W / 2, 110, `${r.emoji} ${r.name}`, 30, { display: true, color: 0xffffff }).setStroke('#9e3526', 6);

    // main story: a compact card in the corner
    const ch = currentChapter(r.id), step = chapterStep(r.id);
    const main = this.add.container(240, 185);
    main.add(cardShape(this, 440, 118, 24, step === 'done' ? C.leafSoft : C.goldSoft, step === 'done' ? C.leaf : C.sunShade));
    if (ch) {
      const b = ch.battle ? findBattle(ch.battle).battle : null;
      main.add(text(this, -200, -34, `📖 主线 · 第 ${rs.chapter + 1} 章`, 16, { color: C.muted, align: 'left' }).setOrigin(0, 0.5));
      main.add(text(this, -200, -6, ch.title, 24, { display: true, align: 'left' }).setOrigin(0, 0.5));
      const ex = step === 'explore' ? r.explores[ch.explore] : null;
      main.add(text(this, -200, 26, ex ? `去探索：${ex.title}` : step === 'read' ? '新的故事在等你' : `挑战：${b?.name}（推荐 ${b?.recLevel} 级）`, 14, { color: C.ink, align: 'left', wrap: 230 }).setOrigin(0, 0.5));
      main.add(new Button(this, 130, 4, {
        label: ex ? '🔍 去探索' : step === 'read' ? '📜 看故事' : '⚔️ 挑战', w: 150, h: 58, size: 22, pulse: true,
        onClick: () => { const n = chapterScene(r.id); go(this, n.key, n.data); },
      }));
      if (step === 'battle') main.add(new Button(this, 130, 46, { label: '再看一遍', kind: 'ghost', w: 110, h: 28, size: 14, onClick: () => go(this, 'Story', { knot: ch.knot }) }));
    } else {
      main.add(text(this, -70, -18, rs.cleared ? '🎉 本区域已通关！' : '主线完成', 22, { display: true }));
      main.add(text(this, -70, 16, '去世界地图看看新地方吧', 15, { color: C.muted }));
      main.add(new Button(this, 140, 0, { label: '🗺️ 世界', w: 130, h: 58, size: 22, onClick: () => go(this, 'World') }));
    }

    // the story review, once anything has been read
    if (reviewable(r.id).some(x => x.story)) {
      new Button(this, 125, 272, { label: '📖 故事回顾', kind: 'alt', w: 190, h: 46, size: 19, onClick: () => showReview(this) });
      if (d.review) this.time.delayedCall(250, () => showReview(this)); // back from a replay: reopen the list
    }
    // 魔法试炼: the child's own learning items played as little scene games
    new Button(this, 340, 272, { label: '✨ 魔法试炼', kind: 'go', w: 190, h: 46, size: 19, onClick: () => go(this, 'Trial', { back: 'Hub' }) });

    // fields: wooden signposts on the hills behind the village
    const fields = Object.values(r.battles).filter(b => b.field);
    fields.forEach((b, i) => {
      const lv = s.adventure.level, ok = lv >= b.recLevel - 2;
      const sign = this.add.container(signX(i, fields.length), SIGN_Y);
      const g = this.add.graphics();
      g.fillStyle(0x17323a, 0.15).fillEllipse(0, 2, 40, 10);
      g.fillStyle(0x9a6237, 1).fillRect(-5, -60, 10, 62);
      if (PIXEL) {
        g.fillStyle(0x17323a, 0.15); pxBox(g, -70, -96 + 8, 140, 64, 12);
        pxFrame(g, -70, -96, 140, 64, 12, ok ? 0xe6bb83 : 0xd2c2ad, 0x7a4a26);
        g.fillStyle(0xffffff, 0.3).fillRect(-58, -88, 116, 4);
        g.fillStyle(0x7a4a26, 1).fillRect(-62, -88, 4, 4).fillRect(58, -88, 4, 4);
      } else {
        g.fillStyle(0x17323a, 0.15).fillRoundedRect(-70, -96 + 6, 140, 64, 12);
        g.fillStyle(ok ? 0xe6bb83 : 0xd2c2ad, 1).fillRoundedRect(-70, -96, 140, 64, 12);
        g.fillStyle(0xffffff, 0.25).fillRoundedRect(-62, -92, 124, 12, 6);
        g.lineStyle(3, 0x9a6237, 1).strokeRoundedRect(-70, -96, 140, 64, 12);
        g.fillStyle(0x7a4a26, 1).fillCircle(-60, -86, 3).fillCircle(60, -86, 3);
      }
      sign.add([g, text(this, 0, -76, b.name, 19, { display: true, color: 0x4a2c14 }),
        text(this, 0, -50, `${ok ? '' : '🔒'}${b.recLevel}级 ${[...new Set(b.waves.flat())].map(m => r.monsters[m]?.emoji ?? '').join('')}`, 13, { weight: 800, color: 0x6b4426 })]);
      sign.setSize(150, 110).setInteractive({ useHandCursor: true, hitArea: new Phaser.Geom.Rectangle(0, -55, 150, 110), hitAreaCallback: Phaser.Geom.Rectangle.Contains });
      this.tweens.add({ targets: sign, angle: { from: -1.5, to: 1.5 }, duration: 1800 + i * 200, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      sign.on('pointerover', () => sign.setScale(1.06)).on('pointerout', () => sign.setScale(1))
        .on('pointerup', () => { if (!ok) toast(this, `${b.name} 推荐 ${b.recLevel} 级，现在去会很难哦（也可以试试）`); go(this, 'Battle', { battle: b.id }); });
      sign.setScale(0); this.tweens.add({ targets: sign, scale: 1, duration: 320, ease: 'Back.out', delay: 100 + i * 70 });
    });

    // villagers standing around the village; the nearer ones are drawn in front
    Object.values(r.npcs).filter(n => n.knot).forEach((n, i) => { // story-only characters (no knot) are not in the village
      const spot = NPC_SPOTS[i % NPC_SPOTS.length];
      const qs = Object.values(r.quests).filter(q => q.giver === n.id).map(q => questStatus(s, r.id, q));
      const mark = qs.includes('ready') ? '✅' : qs.includes('available') ? '❗' : '';
      const c = this.add.container(spot.x, spot.y - 50).setDepth(spot.y);
      const face = charArt(this, 0, 0, n.id, n.emoji, 84);
      const name = text(this, 0, 0, n.name, 17, { weight: 800, color: n.companion ? C.dust : C.ink });
      const pillW = name.width + 26;
      const pill = this.add.container(0, 70, [cardShape(this, pillW, 30, 15, n.companion ? C.dustSoft : C.surface, n.companion ? C.dust : C.line, { shadow: 3, strokeW: 2, gloss: 0 }), name]);
      c.add([groundShadow(this, 0, 50, 76, 16, 0.18), face, pill]);
      if (face.getData('pose')) this.stroll(c, face, spot.x, i);
      else this.tweens.add({ targets: face, y: -6, scaleY: 1.03, duration: 900 + (i % 3) * 140, yoyo: true, repeat: -1, ease: 'Sine.inOut', delay: i * 170 });
      if (mark) {
        const m = art(this, 0, -66, mark, 34); c.add(m);
        this.tweens.add({ targets: m, y: -78, duration: 420, yoyo: true, repeat: -1, ease: 'Quad.out' });
      }
      c.setSize(120, 170).setInteractive({ useHandCursor: true })
        .on('pointerover', () => this.tweens.add({ targets: c, scale: 1.08, duration: 120 }))
        .on('pointerout', () => this.tweens.add({ targets: c, scale: 1, duration: 120 }))
        .on('pointerup', () => { this.tweens.add({ targets: face, y: -24, duration: 120, yoyo: true }); this.time.delayedCall(140, () => go(this, 'Npc', { npc: n.id })); });
      c.setScale(0.5).setAlpha(0);
      this.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 320, ease: 'Back.out', delay: 200 + i * 70 });
    });

    // trial / subscription
    const sub = s.subscription;
    const left = daysLeft(nowMs());
    chip(this, W - 140, 112, sub.status === 'trial' ? `免费体验还剩 ${left} 天` : sub.status === 'active' ? `VIP 还剩 ${left} 天` : '已到期', sub.status === 'trial' ? 'gold' : 'full')
      .setInteractive({ useHandCursor: true }).on('pointerup', () => go(this, 'Paywall', { back: true }));

    // sound switches: 🎵 background music, 🔊 every sound (effects, music and the English voice)
    this.soundButtons();

    // daily sign-in: a calendar button (with a red dot while today's box is waiting), and the panel once a day
    const can = canCheckIn(s);
    const cal = new Button(this, 860, 38, { label: '签到', emoji: '📅', kind: can ? 'go' : 'alt', w: 136, h: 52, size: 20, pulse: can, onClick: () => showCheckin(this, () => this.scene.restart({})) });
    if (can) { const dot = this.add.circle(62, -22, 9, 0xe2483d).setStrokeStyle(3, 0xffffff); cal.add(dot); }
    // a finished tale gives its own pet (also for saves that finished it earlier); the sign-in waits for the next visit
    const storyPet = s.profile ? grantStoryPet(s, r.id) : null;
    if (storyPet) { commit(); this.time.delayedCall(450, () => showStoryPet(this, storyPet, r.name, () => this.scene.restart({}))); }
    else if (can && s.profile && autoCheckinDay !== today()) { autoCheckinDay = today(); this.time.delayedCall(500, () => showCheckin(this, () => this.scene.restart({}))); }

    // menu
    const due = queue(s, day(), now()).filter(p => p.source === 'review' || p.source === 'longterm').length;
    const menu: [string, string, string, boolean?][] = [
      ['🧙', '英雄', 'Hero'], ['✨', '技能', 'Skills'], ['🎒', '背包', 'Bag'], ['🐾', '宠物', 'Pets'],
      [forgeUnlocked(s) ? '🔨' : '🔒', forgeUnlocked(s) ? '锻造' : `${cfg().forgeUnlockLevel}级锻造`, 'Forge'], ['📋', '任务', 'Quests'], ['📚', due ? `学习·${due}待复习` : '学习', 'Learn', due > 0], ['🗺️', '世界', 'World'],
    ];
    menu.forEach(([emoji, label, key, hot], i) => {
      const b = new Button(this, 90 + i * 157, H - 50, { label, emoji, kind: hot ? 'go' : 'alt', w: 148, h: 64, size: 18, onClick: () => go(this, key) });
      b.y = H + 60; this.tweens.add({ targets: b, y: H - 50, duration: 360, ease: 'Back.out', delay: 60 + i * 35 });
    });
    if (DEV) new Button(this, W - 50, 680, { label: '🛠', kind: 'ghost', w: 70, h: 44, onClick: () => this.debug() });
  }

  /** a pixel villager now and then walks a few steps to one side of its spot, then stands (breathing) again */
  private stroll(c: Phaser.GameObjects.Container, face: Phaser.GameObjects.Container, home: number, i: number) {
    const next = () => {
      if (!c.active) return;
      const to = home + Phaser.Math.Between(-60, 60), dist = Math.abs(to - c.x);
      if (dist < 16) { this.time.delayedCall(1500, next); return; }
      setPose(face, 'walk', to < c.x);
      this.tweens.add({ targets: c, x: to, duration: dist * 22, ease: 'Linear', onComplete: () => {
        setPose(face, 'idle');
        this.time.delayedCall(Phaser.Math.Between(2500, 6000), next);
      } });
    };
    this.time.delayedCall(1200 + i * 900 + Phaser.Math.Between(0, 1500), next);
  }
  private soundButtons() {
    const st = S().settings;
    // off = the same picture, greyed, with one red slash across it (the 🔇 glyph already has its own slash, so it
    // is not used: that drew two)
    const mk = (x: number, on: boolean, emoji: string, flip: () => void) => {
      const b = new Button(this, x, 38, { emoji, kind: on ? 'alt' : 'ghost', w: 58, h: 52, size: 28, onClick: () => { flip(); commit(); this.sound.mute = S().settings.muted; music.level(); b.destroy(); this.soundButtons(); } });
      if (!on) {
        const face = b.list[1] as Phaser.GameObjects.Container;
        face.setAlpha(0.55);
        const g = this.add.graphics();
        for (let i = -4; i <= 4; i++) { // a stepped diagonal, outlined, centred on the button
          g.fillStyle(0x3e1f0e, 1).fillRect(i * 4 - 4, -i * 4 - 4, 8, 8);
        }
        for (let i = -4; i <= 4; i++) g.fillStyle(C.coral, 1).fillRect(i * 4 - 2, -i * 4 - 2, 4, 4);
        b.add(g);
      }
      return b;
    };
    mk(585, st.music !== false && !st.muted, '🎵', () => { st.music = st.music === false; if (st.music) st.muted = false; });
    mk(655, !st.muted, '🔊', () => { st.muted = !st.muted; });
  }

  /** developer panel: move the clock (reviews, trial), add currencies, reset */
  private async debug() {
    const i = await dialog(this, '开发者工具：时间快进用来测试复习节点和试用期。', ['+1 天', '+7 天', '+1000 金币/积分', '清空存档'], { title: '🛠 调试', w: 1000 });
    const s = S();
    if (i === 0 || i === 1) {
      shiftDays(i === 0 ? 1 : 7);
      await refreshSubscription(api);
      toast(this, `时间前进了 ${i === 0 ? 1 : 7} 天`);
      if (locked()) { go(this, 'Paywall'); return; }
    }
    if (i === 2) { s.currencies.gold += 1000; s.currencies.points += 1000; }
    if (i === 3) { localStorage.clear(); location.reload(); return; }
    commit();
    this.scene.restart({});
  }
}
