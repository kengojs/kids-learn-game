/* Region hub: the main-story card, field battles, the region's NPCs, and the menu to every other screen.
   Everything on it comes from the region pack, so a new region needs no code. */
import Phaser from 'phaser';
import { C, W, H, Button, art, text, cardShape, chip, groundShadow, pxBox, pxFrame } from '../ui/kit';
import { PIXEL } from '../ui/pixel';
import { CHARS_ANIM } from '../ui/chars-anim';
import { enter, go, topBar, toast, dialog, tryAct } from './common';
import { hasPetLine } from '../core/progress/evolve';
import { lookOf } from '../ui/scenery';
import { villageTexture, NPC_SPOTS, SIGN_Y, signX } from '../ui/village';
import { showCheckin } from '../ui/checkin';
import { chooseClassDialog } from '../ui/classpick';
import { classDue } from '../core/progress/classes';
import { showReview } from '../ui/review';
import { music } from '../core/audio';
import { canCheckIn } from '../core/progress/checkin';
import { dungeonUnlocked, topFloor } from '../core/progress/dungeon';
import { today } from '../core/progress/save';

let classAsked = false; // the class choice pops up at most once per run of the game
let autoCheckinDay = -1; // the sign-in panel opens by itself once a day, the first time the village is shown
import { G, region, findBattle, cfg } from '../core/data/content';
import { S, regionState, commit, nowMs, type PetInstance } from '../core/progress/save';
import { currentChapter, chapterStep, chapterScene, reviewable, fieldOpen, fieldUnlockChapter, bossRematch, restOpen, prepPhase } from '../story/story';
import { coach, spotOf, guideSeen, markGuide, type GuideStep } from '../ui/guide';
import { skillGuideDue, SKILL_GUIDE_SKILL } from '../core/progress/guides';
import { talesToAnnounce, tale } from '../core/progress/tales';
import { talesWaiting } from './Tales';
import { heroPointsFree } from '../core/progress/points';
import { heroNow, heroMax, petNow, petMax } from '../core/progress/vitals';
import { showStoryPet } from '../ui/storypet';
import { questStatus, rollCommissions, dueBondScene } from '../core/progress/quests';
import { daysLeft } from '../core/progress/subscription';
import { forgeUnlocked } from '../core/forge/forge';
import { featureOpen, featuresToAnnounce, FEATURE_INFO, type FeatureId } from '../core/progress/features';
import { queue } from '../core/learn/engine';
import { DEBUG_TOOLS, day, now, shiftDays, api } from '../app';
import { refreshSubscription, locked } from '../core/progress/subscription';
import { charArt, setPose } from '../ui/actor';
import { tileVillageTexture, TILE_K } from '../ui/tilemap';
import { hdBg, bgScale } from '../ui/hdart';
import { feedbackDialog } from '../ui/feedback';

export class HubScene extends Phaser.Scene {
  constructor() { super('Hub'); }
  private restBtn?: Button;
  /** the 🧙 英雄 menu button: the first-level-up guide points at it */
  private heroBtn?: Button;
  /** the ✨ 技能 menu button: the new-skill guide points at it */
  private skillsBtn?: Button;
  private fightBtn?: Button;
  /** the 📚 故事屋 button: the new-book card points at it */
  private talesBtn?: Button;
  /** the buttons of the features that open with the books (GDD §2.4): the 新功能 card points at them */
  private featureBtns: Partial<Record<FeatureId, Button>> = {};
  private signs: Phaser.GameObjects.Container[] = [];
  create(d: { review?: boolean; prep?: boolean } = {}) {
    this.restBtn = this.fightBtn = undefined; this.signs = []; this.featureBtns = {};
    const painted = PIXEL ? hdBg(this, S().currentRegion + '_village') : ''; // the painted village (hdart.ts) first
    const tiled = PIXEL && !painted ? tileVillageTexture(this) : '';
    enter(this, tiled || painted ? { backdrop: false } : { stage: true });
    const s = S(), r = region(s.currentRegion), rs = regionState(r.id);
    rollCommissions(s);
    topBar(this);
    // online social (friends / rank / party): in the top row, between the sound switches and 签到
    // shown once the first book is finished (GDD §2.4)
    if (featureOpen(s, 'social')) this.featureBtns.social = this.featureBtns.pk = new Button(this, 738, 38, { label: '伙伴', emoji: '👥', kind: 'alt', w: 96, h: 52, size: 18, onClick: () => go(this, 'Social') });
    // saves from before the graded word bank: ask once where learning should start
    if (!s.learn.placed) this.time.delayedCall(600, async () => {
      const i = await dialog(this, '学习内容现在按年级分好了难度（小学 → 初中 → 高中 → 大学 → 雅思）。\n选一下你的年级，再做个小测，就能从刚好合适的地方开始。', ['去选年级', '以后再说']);
      if (i === 0) go(this, 'Placement', { next: 'Hub' }); else { s.learn.placed = true; commit(); }
    });
    const look = lookOf(r.themeTags);
    if (painted) this.add.image(W / 2, H / 2, painted).setScale(bgScale(S().currentRegion + '_village')).setDepth(-8);
    else if (tiled) this.add.image(0, 0, tiled).setOrigin(0, 0).setScale(TILE_K).setDepth(-8);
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
      const lv = s.adventure.level;
      main.add(text(this, -200, 26, ex ? `去探索：${ex.title}` : step === 'read' ? '新的故事在等你' : `挑战：${b?.name}（推荐 ${b?.recLevel} 级 · 你 ${lv} 级）`, 14, { color: step === 'battle' && b && lv < b.recLevel ? C.coral : C.ink, align: 'left', wrap: 230 }).setOrigin(0, 0.5));
      const fight = new Button(this, 130, step === 'battle' ? -8 : 4, {
        label: ex ? '🔍 去探索' : step === 'read' ? '📜 看故事' : '⚔️ 挑战', w: 150, h: step === 'battle' ? 52 : 58, size: 22, pulse: true,
        onClick: () => { if (step === 'battle' && b) void this.challenge(b.id, b.name, b.recLevel); else { const n = chapterScene(r.id); go(this, n.key, n.data); } },
      });
      main.add(fight);
      if (step === 'battle') {
        this.fightBtn = fight;
        // 战前修整 (GDD §3.5): one free rest per chapter before its battle
        const rest = restOpen(r.id);
        if (rest) main.add(this.restBtn = new Button(this, 83, 40, { label: '🛏️ 休息', kind: 'go', w: 92, h: 30, size: 15, onClick: () => void this.rest() }));
        main.add(new Button(this, rest ? 177 : 130, 40, { label: '再看一遍', kind: 'ghost', w: rest ? 92 : 120, h: 30, size: 15, onClick: () => go(this, 'Story', { knot: ch.knot }) }));
      }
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
    // 地宫挑战 (GDD §5.8): floors 1..999 of ordinary battles; shown once its book is finished (GDD §2.4)
    if (dungeonUnlocked(s))
      this.featureBtns.dungeon = new Button(this, 232, 384, { label: `🏰 地宫挑战 · 第 ${topFloor(s)} 层`, kind: 'go', w: 405, h: 46, size: 19, onClick: () => go(this, 'Dungeon') });
    // the boss again (GDD §10.1): once the story's boss is beaten it can be fought here as often as the child likes;
    // a boss drops better colours than other monsters
    const fb = r.battles[r.finalBattle];
    if (fb) {
      const again = bossRematch(r.id);
      new Button(this, 125, 328, { label: again ? `👑 再战首领` : '👑 再战首领 🔒', kind: again ? 'alt' : 'ghost', w: 190, h: 46, size: 19, onClick: async () => {
        if (!again) { toast(this, `先在故事里打赢「${fb.name.replace(/^Boss：/, '')}」，之后就能在这里一次次再挑战`, 'bad'); return; }
        const boss = fb.waves.flat().map(id => r.monsters[id]).find(m => m?.boss);
        const k = await dialog(this, `再挑战 ${boss?.emoji ?? ''} ${boss?.name ?? fb.name}（推荐 ${fb.recLevel} 级）
首领会横扫、吸血、叫帮手，和故事里那次一样难。
首领掉的装备更容易是蓝色、紫色，还有机会掉它的传说装备。`, ['开打', '算了'], { title: '👑 再战首领' });
        if (k === 0) go(this, 'Battle', { battle: fb.id });
      } });
    }

    // 故事屋 (GDD §10.17): picture books with several endings; a red dot while a new book waits
    const waiting = talesWaiting();
    this.talesBtn = new Button(this, 340, 328, { label: '📚 故事屋', kind: waiting ? 'go' : 'alt', w: 190, h: 46, size: 19, pulse: waiting > 0, onClick: () => go(this, 'Tales') });
    if (waiting) this.talesBtn.add(this.add.circle(86, -18, 9, 0xe2483d).setStrokeStyle(3, 0xffffff));

    // fields: wooden signposts on the hills behind the village
    const fields = Object.values(r.battles).filter(b => b.field);
    fields.forEach((b, i) => {
      const lv = s.adventure.level, ok = lv >= b.recLevel - 2;
      // fields open with the story (GDD §10.1): a locked sign is greyed and cannot start a battle
      const open = fieldOpen(r.id, b.id), at = fieldUnlockChapter(r, b), atNo = at ? r.chapters.indexOf(at) + 1 : 0;
      const sign = this.add.container(signX(i, fields.length), SIGN_Y);
      const g = this.add.graphics();
      g.fillStyle(0x17323a, 0.15).fillEllipse(0, 2, 40, 10);
      g.fillStyle(0x9a6237, 1).fillRect(-5, -60, 10, 62);
      if (PIXEL) {
        g.fillStyle(0x17323a, 0.15); pxBox(g, -70, -96 + 8, 140, 64, 12);
        pxFrame(g, -70, -96, 140, 64, 12, !open ? 0xb9ada0 : ok ? 0xe6bb83 : 0xd2c2ad, 0x7a4a26);
        g.fillStyle(0xffffff, 0.3).fillRect(-58, -88, 116, 4);
        g.fillStyle(0x7a4a26, 1).fillRect(-62, -88, 4, 4).fillRect(58, -88, 4, 4);
      } else {
        g.fillStyle(0x17323a, 0.15).fillRoundedRect(-70, -96 + 6, 140, 64, 12);
        g.fillStyle(!open ? 0xb9ada0 : ok ? 0xe6bb83 : 0xd2c2ad, 1).fillRoundedRect(-70, -96, 140, 64, 12);
        g.fillStyle(0xffffff, 0.25).fillRoundedRect(-62, -92, 124, 12, 6);
        g.lineStyle(3, 0x9a6237, 1).strokeRoundedRect(-70, -96, 140, 64, 12);
        g.fillStyle(0x7a4a26, 1).fillCircle(-60, -86, 3).fillCircle(60, -86, 3);
      }
      sign.add([g, text(this, 0, -76, b.name, 19, { display: true, color: 0x4a2c14 }),
        text(this, 0, -50, open ? `${b.recLevel}级 ${[...new Set(b.waves.flat())].map(m => r.monsters[m]?.emoji ?? '').join('')}` : `🔒 第 ${atNo} 章后开放`, 13, { weight: 800, color: open ? 0x6b4426 : 0x5a5048 })]);
      if (!open) sign.setAlpha(0.8);
      sign.setSize(150, 110).setInteractive({ useHandCursor: true, hitArea: new Phaser.Geom.Rectangle(0, -55, 150, 110), hitAreaCallback: Phaser.Geom.Rectangle.Contains });
      this.tweens.add({ targets: sign, angle: { from: -1.5, to: 1.5 }, duration: 1800 + i * 200, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      sign.on('pointerover', () => sign.setScale(1.06)).on('pointerout', () => sign.setScale(1))
        .on('pointerup', () => {
          if (!open) { toast(this, `${b.name} 还没开放：读完第 ${atNo} 章「${at?.title ?? ''}」的故事就能来这里战斗`, 'bad'); return; }
          if (!ok) toast(this, `${b.name} 推荐 ${b.recLevel} 级，现在去会很难哦（也可以试试）`);
          go(this, 'Battle', { battle: b.id });
        });
      sign.setScale(0); this.tweens.add({ targets: sign, scale: 1, duration: 320, ease: 'Back.out', delay: 100 + i * 70 });
      if (open) this.signs.push(sign);
    });

    // villagers standing around the village; the nearer ones are drawn in front
    Object.values(r.npcs).filter(n => n.knot).forEach((n, i) => { // story-only characters (no knot) are not in the village
      const spot = NPC_SPOTS[i % NPC_SPOTS.length];
      const qs = Object.values(r.quests).filter(q => q.giver === n.id).map(q => questStatus(s, r.id, q));
      // a bond scene waiting (GDD §10.8) shows a speech bubble; tapping the villager then plays it
      const scene = dueBondScene(r.id, n.id);
      const mark = qs.includes('ready') ? '✅' : scene ? '💬' : qs.includes('available') ? '❗' : '';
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
        .on('pointerup', () => { this.tweens.add({ targets: face, y: -24, duration: 120, yoyo: true }); this.time.delayedCall(140, () => mark === '💬' ? go(this, 'Story', { knot: scene, back: 'Hub' }) : go(this, 'Npc', { npc: n.id })); });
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

    // 意见反馈 (GDD §12.3.4): bug reports and ideas with screenshots; on the second row left of the trial / VIP chip (the
    // top row's free slot is 伙伴's, and the village's corners have walking NPCs over them)
    new Button(this, 968, 112, { label: '反馈', emoji: '💬', kind: 'alt', w: 108, h: 44, size: 17, onClick: () => void feedbackDialog(this) });

    // daily sign-in: a calendar button (with a red dot while today's box is waiting), and the panel once a day
    const can = canCheckIn(s);
    const cal = new Button(this, 860, 38, { label: '签到', emoji: '📅', kind: can ? 'go' : 'alt', w: 136, h: 52, size: 20, pulse: can, onClick: () => showCheckin(this, () => this.scene.restart({})) });
    if (can) { const dot = this.add.circle(62, -22, 9, 0xe2483d).setStrokeStyle(3, 0xffffff); cal.add(dot); }
    // a finished tale gives its own pet (also for saves that finished it earlier); the sign-in waits for the next visit
    const petDue = !!s.profile && !!r.storyPet && rs.cleared && !hasPetLine(s, r.storyPet);
    // back from a chapter's story with its battle next: the prep guide first (the other pop-ups wait for the next visit)
    if (d.prep && step === 'battle' && prepPhase(s)) this.time.delayedCall(600, async () => { await this.prepGuide(); await this.skillsGuide(); });
    // a new story skill (圣光, before the first boss): point at ✨ 技能, where it is put into battle and levelled up (once)
    else if (s.profile && skillGuideDue(s, guideSeen)) this.time.delayedCall(700, () => void this.skillsGuide());
    else if (petDue) this.time.delayedCall(450, async () => {
      const p = await tryAct<PetInstance>(this, 'storyPet.claim', { regionId: r.id });
      if (p && this.sys.isActive()) showStoryPet(this, p, r.name, () => this.scene.restart({}));
    });
    // the first level-up: point at 🧙 英雄, where the new attribute points are spent (GDD §6.1 加点引导, shown once)
    // a feature its book has just opened (GDD §2.4): a 新功能 card pointing at it, once each
    else if (s.profile && featuresToAnnounce(s, guideSeen).length) this.time.delayedCall(700, () => void this.announceFeatures());
    // a book whose words the child has now learnt (GDD §10.17): "故事屋来了新书！", once per book
    else if (s.profile && talesToAnnounce(s, guideSeen).length) this.time.delayedCall(700, () => void this.announceTales());
    else if (s.profile && heroPointsFree(s) > 0 && !guideSeen('points')) this.time.delayedCall(700, () => void this.pointsGuide());
    // the class choice opens by itself once per visit to the game when the level is reached and none is picked (GDD §5)
    else if (s.profile && classDue(s) && !classAsked) this.time.delayedCall(700, async () => { classAsked = true; if (await chooseClassDialog(this)) this.scene.restart({}); }); // marked only once it really shows
    else if (can && s.profile && autoCheckinDay !== today()) { autoCheckinDay = today(); this.time.delayedCall(500, () => showCheckin(this, () => this.scene.restart({}))); }

    // menu
    const due = queue(s, day(), now()).filter(p => p.source === 'review' || p.source === 'longterm').length;
    const menu: [string, string, string, boolean?][] = [
      ['🧙', '英雄', 'Hero'], ['✨', '技能', 'Skills'], ['🎒', '背包', 'Bag'], ['🐾', '宠物', 'Pets'],
      ['🔨', '锻造', 'Forge'], ['📋', '任务', 'Quests'], ['📚', due ? `学习·${due}待复习` : '学习', 'Learn', due > 0], ['🗺️', '世界', 'World'],
    ];
    const shown = menu.filter(([, , key]) => key !== 'Forge' || forgeUnlocked(s)); // 锻造 appears with its book (GDD §2.4)
    shown.forEach(([emoji, label, key, hot], i) => {
      const b = new Button(this, W / 2 + (i - (shown.length - 1) / 2) * 157, H - 50, { label, emoji, kind: hot || (key === 'Hero' && heroPointsFree(s) > 0) ? 'go' : 'alt', w: 148, h: 64, size: 18, onClick: () => go(this, key) });
      if (key === 'Hero') this.heroBtn = b;
      if (key === 'Skills') this.skillsBtn = b;
      if (key === 'Forge') this.featureBtns.forge = this.featureBtns.socket = b;
      b.y = H + 60; this.tweens.add({ targets: b, y: H - 50, duration: 360, ease: 'Back.out', delay: 60 + i * 35 });
    });
    if (DEBUG_TOOLS) new Button(this, W - 40, 616, { label: '🛠', kind: 'ghost', w: 56, h: 40, onClick: () => this.debug() });
  }

  /** 新功能开放 (GDD §2.4): each feature a finished book has opened gets one card pointing at its button (in opening
      order; 地宫 and PK open together after 《三只小猪》, so that visit shows two) */
  private async announceFeatures() {
    for (const id of featuresToAnnounce(S(), guideSeen)) {
      if (!this.sys.isActive()) return;
      const f = FEATURE_INFO[id], b = this.featureBtns[id];
      await coach(this, [{ spot: b ? spotOf(b, 8) : null, say: `✨ 新功能开放：${f.emoji} ${f.name}！
${f.say}` }], 'feature:' + id);
    }
  }
  /** 故事屋来了新书 (GDD §10.17): one card for the books not read yet, pointing at the 故事屋 button */
  private async announceTales() {
    const ids = talesToAnnounce(S(), guideSeen);
    if (!ids.length || !this.sys.isActive()) return;
    const names = ids.map(id => `《${tale(id)!.titleZh}》`).join('');
    await coach(this, [{ spot: this.talesBtn ? spotOf(this.talesBtn, 8) : null, say: `📚 故事屋来了新书！${names}
每本书随时都能读：开头先认识新单词，读的时候点单词就能看中文。读完会有结局、宝箱和星星，每本书读完还能得到一个称谓！` }], 'tale:' + ids[0]);
    for (const id of ids.slice(1)) markGuide('tale:' + id);
  }
  /** 加点引导 (GDD §6.1): after the first level-up the village points at 🧙 英雄 once; the hero page then shows the 加点 button */
  private async pointsGuide() {
    if (!this.heroBtn || !this.sys.isActive()) return;
    const n = heroPointsFree(S());
    await coach(this, [{ spot: spotOf(this.heroBtn, 8), say: `升级啦！🎉 每升 1 级，勇者得 ${cfg().pointsPerLevel} 个属性点，现在有 ${n} 个没用。点「英雄」去加点，让勇者变强！` }], 'points');
  }
  /** 新技能引导 (GDD §5): once, after the story gives 圣光 — points at ✨ 技能, where the skills page shows how to put it
      into battle (换技能) and level it up */
  private async skillsGuide() {
    const s = S(), k = G().common.skills[SKILL_GUIDE_SKILL];
    if (!this.skillsBtn || !k || !this.sys.isActive() || !skillGuideDue(s, guideSeen)) return;
    const inL = s.skills.loadout.includes(k.id);
    await coach(this, [{ spot: spotOf(this.skillsBtn, 8), say: `学会新技能啦！${k.emoji}「${k.name}」：${k.desc}。
${inL ? '它已经放进出战技能里了。' : '出战技能满了，它还没带上。'}点「技能」去看看怎么换技能、怎么升级！` }], 'skills.new');
  }
  /** 战前修整 guide (GDD §3.5): once, the first time (rest → train on the signs → challenge) */
  private async prepGuide() {
    const r = region(S().currentRegion), ch = currentChapter(r.id), b = ch?.battle ? findBattle(ch.battle).battle : null;
    if (!b || !this.sys.isActive()) return;
    const lv = S().adventure.level, signs = this.signsSpot();
    const need = lv >= b.recLevel ? `你已经 ${lv} 级，够推荐等级 ${b.recLevel} 级了，也可以再多练练` : `首领推荐 ${b.recLevel} 级，你现在 ${lv} 级，去打怪升级吧`;
    const steps: GuideStep[] = [];
    if (!guideSeen('prep')) {
      if (this.restBtn) steps.push({ spot: spotOf(this.restBtn, 8), say: '首领战之前，先在村里 🛏️ 休息一下：体力和魔力都会回满（每章一次）。' });
      if (signs) steps.push({ spot: signs, say: `这些路牌通往村外，点一个就能打区域里的怪物。打赢了得经验，升级变强！${need}。` });
      if (this.fightBtn) steps.push({ spot: spotOf(this.fightBtn, 8), say: `准备好了，就点这里挑战 ⚔️ ${b.name}！输了也没关系，回来再练练。` });
      await coach(this, steps, 'prep');
    } // later chapters: no spotlight again (every guide is shown once); the chapter card already says where to train
  }
  /** the open signposts together (each board is 140 × 64 above its post, drawn from SIGN_Y − 96) */
  private signsSpot() {
    if (!this.signs.length) return null;
    const xs = this.signs.map(c => c.x);
    return { x: Math.min(...xs) - 82, y: SIGN_Y - 106, w: Math.max(...xs) - Math.min(...xs) + 164, h: 116 };
  }
  /** rest in the village: the hero and every pet full again (once per chapter, before its battle) */
  private async rest() {
    const ok = await tryAct(this, 'village.rest', { regionId: S().currentRegion });
    if (!ok || !this.sys.isActive()) return;
    toast(this, '💤 在村里好好睡了一觉，体力和魔力都回满了！', 'ok');
    this.time.delayedCall(700, () => this.scene.restart({}));
  }
  /** the chapter's battle: below its level, suggest training on the signs first; with the rest unused and someone
     not full, offer it before setting off. Neither one stops the child. */
  private async challenge(battleId: string, name: string, rec: number) {
    const s = S(), lv = s.adventure.level, r = region(s.currentRegion);
    if (lv < rec && prepPhase(s)) { // before the first pet there is nothing to train with yet: the story comes first
      const i = await dialog(this, `「${name}」推荐 ${rec} 级，你现在 ${lv} 级。\n先去村外的路牌打打区域怪物，升级了再来会更稳哦！`, ['去打怪升级', '直接挑战'], { title: '⚔️ 准备好了吗？' });
      if (i === 0) {
        const signs = this.signsSpot();
        if (signs) await coach(this, [{ spot: signs, say: '点一个路牌，去打这里的怪物。打赢了得经验，升级变强！' }], 'prep.train');
        return;
      }
    }
    const tired = (() => { const h = heroNow(s), m = heroMax(s); return h.hp < m.hp || h.mp < m.mp || s.pets.some(p => { const v = petNow(p), x = petMax(p); return v.hp < x.hp || v.mp < x.mp; }); })();
    if (restOpen(r.id) && tired) {
      const i = await dialog(this, '出发前在村里休息一下吗？\n体力和魔力都会回满（每章首领战前一次）。', ['休息再出发', '直接出发'], { title: '🛏️ 休息' });
      if (i === 0 && !await tryAct(this, 'village.rest', { regionId: r.id })) return;
      if (i === 0) toast(this, '💤 休息好了，出发！', 'ok');
    }
    if (this.sys.isActive()) go(this, 'Battle', { battle: battleId });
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
    const i = await dialog(this, '开发者工具：时间快进用来测试复习节点和试用期。', ['+1 天', '+7 天', '+10万金币积分', '+1 级', '+10 级', '清空存档', '+动画宠物'], { title: '🛠 调试', w: 1180 });
    if (i === 0 || i === 1) {
      // the save's debug clock: only a DEV_CHEATS=1 server takes it (online-server-spec §2.4)
      shiftDays(i === 0 ? 1 : 7);
      await refreshSubscription(api);
      toast(this, `时间前进了 ${i === 0 ? 1 : 7} 天`);
      if (locked()) { go(this, 'Paywall'); return; }
    }
    if (i === 2 && !await tryAct(this, 'debug.grant', { gold: 100000, points: 100000 })) return;
    // level-ups with their usual rewards (2026-12-03, user asked for a level button in the debug panel)
    if (i === 3 || i === 4) {
      const r = await tryAct<{ level: number }>(this, 'debug.grant', { levels: i === 3 ? 1 : 10 });
      if (!r) return;
      toast(this, `冒险等级 ${r.level}`);
    }
    if (i === 5) { localStorage.clear(); location.reload(); return; }
    // the pets drawn with real animation frames (ui/chars-anim.ts), to look at them in battle
    if (i === 6 && !await tryAct(this, 'debug.grant', { pets: Object.keys(CHARS_ANIM).filter(id => id in G().common.pets) })) return;
    this.scene.restart({});
  }
}
