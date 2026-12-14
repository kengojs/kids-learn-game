/* 地宫挑战 (GDD §5.8): pick a floor (1 .. one past the highest cleared), see its monsters, and start a run:
     ⚔️ 闯关 — winsPerFloor wins in a row clear the floor and open the next;
     ♾️ 无尽 — one long fight: wave after stronger wave until the child retreats or everyone is down.
   The fights themselves are the normal Battle scene (data.run carries the run); BattleEnd offers 下一战 / 撤退.
   Picking another floor redraws only that floor's parts in place at once (no scene restart, no fade, no waiting on
   downloads); the floors 1, 2, 10 and 20 away are fetched ahead, and a picture not there yet shows as its emoji until it lands. */
import Phaser from 'phaser';
import { C, W, H, Button, text, cardShape, halo } from '../ui/kit';
import { actorBody, tintBody } from '../ui/actor';
import { dungeonBackground, dungeonArtReady, dungeonTheme } from '../ui/dungeonbg';
import { PIXEL, queueDmonArt, adoptDmonArt, dmonMissing } from '../ui/pixel';
import { enter, go, topBar, toast, qualityLabel } from './common';
import { cfg, G } from '../core/data/content';
import { skillWords } from '../core/battle/battle';
import { S } from '../core/progress/save';
import { featureLockText } from '../core/progress/features';
import { dungeonOf, dungeonUnlocked, topFloor, floorLevel, floorRoster, enemiesRange, floorMonster, floorReward, type DungeonMode } from '../core/progress/dungeon';

export class DungeonScene extends Phaser.Scene {
  constructor() { super('Dungeon'); }
  /** whether the floor's own dungeon background is drawn (the GPT pieces are loaded) */
  private cave = false;
  /** everything drawn for the floor on screen, removed when another floor is picked */
  private floorObjs: Phaser.GameObjects.GameObject[] = [];
  /** the floor the child asked for last (a slow picture load must not draw an older pick over a newer one) */
  private wanted = 1;
  /** whether the floor on screen was drawn with all its monster pictures (else it is redrawn when they arrive) */
  private drawnWithAll = true;
  /** monsters whose card picture (its idle animation frames) is already built, and those waiting to be built */
  private warmed = new Set<string>();
  private warmQueue: string[] = [];

  /** the shown floor's monster pictures are fetched when the screen opens (they are not loaded at start-up) */
  preload() {
    const f = (this.sys.settings.data as { floor?: number } | undefined)?.floor ?? topFloor(S());
    queueDmonArt(this, floorRoster(Math.max(1, Math.min(topFloor(S()), f))).monsters);
  }
  create(d: { floor?: number } = {}) {
    adoptDmonArt(this);
    this.floorObjs = [];
    const s = S();
    const floor = Math.max(1, Math.min(topFloor(s), d.floor ?? topFloor(s)));
    this.cave = PIXEL && dungeonArtReady(this);
    enter(this, this.cave ? { backdrop: false } : {});
    topBar(this, { label: '← 村子', to: 'Hub', keepBackdrop: this.cave });
    // one paper panel (a little see-through over the dungeon), so the small grey lines read on any background
    this.add.container(W / 2, 470, [cardShape(this, 1180, 648, 30, C.surface, C.line, { strokeW: 3, wood: true })]).setAlpha(this.cave ? 0.9 : 1);
    if (!dungeonUnlocked(s)) {
      if (this.cave) dungeonBackground(this, floor, { wallH: 330 });
      text(this, W / 2, 118, '🏰 语灵地宫', 40, { display: true }).setStroke(halo('#fff8e6'), 6);
      text(this, W / 2, 330, `🔒 ${featureLockText('dungeon')}。`, 26, { wrap: 900 });
      return;
    }
    this.wanted = floor;
    this.warmed = new Set(floorRoster(floor).monsters); this.warmQueue = [];
    this.drawFloor(floor);
    this.prefetch(floor);
    // build the fetched floors' card pictures in the background, one monster every few frames (the first drawing of a
    // monster builds its animation frames, ~25 ms; done ahead, a floor switch only redraws, ~7 ms)
    this.time.addEvent({ delay: 50, loop: true, callback: () => this.warmNext() });
  }
  private warmNext() {
    while (this.warmQueue.length) {
      const id = this.warmQueue.shift()!;
      if (this.warmed.has(id) || dmonMissing([id]).length) continue;
      this.warmed.add(id);
      actorBody(this, id, '', 86).destroy();
      return;
    }
  }

  /** show another floor at once, never waiting on the loader: a picture still on its way shows as the emoji and is
      swapped in when it lands (fast clicking stays instant; the downloads carry on behind) */
  private showFloor(f: number) {
    const floor = Math.max(1, Math.min(topFloor(S()), f));
    this.wanted = floor;
    adoptDmonArt(this);
    this.drawFloor(floor);
    this.prefetch(floor);
  }
  /** fetch the shown floor's pictures and those of the floors the −1 / +1 / −10 / +10 / 最深 buttons lead to. One
      download batch at a time: when it ends, the shown floor is redrawn if it was missing a picture, and the next
      batch (for whatever floor is shown by then) starts */
  private prefetch(floor: number) {
    const top = topFloor(S());
    const near = [floor, floor + 1, floor - 1, floor + 2, floor + 10, floor - 10, floor + 20, top].filter(f => f >= 1 && f <= top);
    if (this.load.isLoading()) { // the running batch calls back here when it ends; meanwhile build what is here, nearest first
      this.warmQueue = [...near.flatMap(f => floorRoster(f).monsters).filter(id => !this.warmed.has(id)), ...this.warmQueue];
      return;
    }
    for (const f of near) queueDmonArt(this, floorRoster(f).monsters);
    // nearest floors first (+1, −1, +2 before the +10 / +20 jumps), ahead of whatever an earlier floor left waiting
    this.warmQueue = [...near.flatMap(f => floorRoster(f).monsters).filter(id => !this.warmed.has(id)), ...this.warmQueue];
    if (this.load.list.size === 0) return;
    this.load.once(Phaser.Loader.Events.COMPLETE, () => {
      if (!this.scene.isActive()) return;
      adoptDmonArt(this);
      if (!this.drawnWithAll) this.drawFloor(this.wanted); // it showed an emoji for a picture that has now arrived
      this.prefetch(this.wanted);
    });
    this.load.start();
  }

  /** remove the last floor's parts (and their looping tweens: torch glow, dust, pulsing buttons), then draw `floor` */
  private drawFloor(floor: number) {
    const old = this.floorObjs;
    const all = (o: Phaser.GameObjects.GameObject): Phaser.GameObjects.GameObject[] => [o, ...(o instanceof Phaser.GameObjects.Container ? o.list.flatMap(all) : [])];
    for (const o of old) { this.tweens.killTweensOf(all(o)); o.destroy(); }
    const before = new Set(this.children.list);
    this.drawnWithAll = dmonMissing(floorRoster(floor).monsters).length === 0;
    for (const id of floorRoster(floor).monsters) this.warmed.add(id);
    this.buildFloor(floor);
    this.floorObjs = this.children.list.filter(o => !before.has(o));
  }

  /** the parts that change with the floor: background, title, picker, monster cards, mode cards with the reward */
  private buildFloor(floor: number) {
    const s = S(), dc = cfg().dungeon, rec = dungeonOf(s), top = topFloor(s);
    // behind it all: the picked floor's own dungeon (dungeonbg.ts), else the village
    if (this.cave) dungeonBackground(this, floor, { wallH: 330 });
    text(this, W / 2, 118, this.cave ? `🏰 语灵地宫 · ${dungeonTheme(floor).name}` : '🏰 语灵地宫', 40, { display: true }).setStroke(halo('#fff8e6'), 6);
    text(this, W / 2, 178, `已通关：第 ${rec.cleared} / ${dc.floors} 层　　♾️ 无尽最佳：${rec.endlessBest} 波${rec.endlessBest ? `（第 ${rec.endlessFloor} 层）` : ''}`, 19, { color: C.muted, weight: 800 });

    // floor picker: −10 / −1 / the floor / +1 / +10, and a jump to the highest open floor
    const pick = this.add.container(W / 2, 256);
    pick.add(cardShape(this, 760, 104, 26, C.surface, C.line, { strokeW: 3 }));
    pick.add(text(this, 0, -16, `第 ${floor} 层`, 38, { display: true }));
    pick.add(text(this, 0, 24, `怪物 Lv ${floorLevel(floor)} · 每场 ${enemiesRange().join('–')} 只一起上${floor === top && floor > rec.cleared ? ' · 新的一层' : ''}`, 16, { color: C.muted }));
    ([[-300, '−10', -10], [-200, '−1', -1], [200, '+1', 1], [300, '+10', 10]] as const).forEach(([x, label, step]) => {
      const ok = floor + step >= 1 && floor + step <= top;
      pick.add(new Button(this, x, 0, { label, kind: ok ? 'alt' : 'ghost', w: 84, h: 60, size: 22, onClick: () => (ok ? this.showFloor(floor + step) : toast(this, step > 0 ? '先打通这一层，才能去更深的地方' : '已经是最上面一层了', 'bad')) }));
    });
    if (floor !== top) new Button(this, W / 2 + 470, 256, { label: `最深 ${top} 层`, kind: 'alt', w: 150, h: 50, size: 17, onClick: () => this.showFloor(top) });

    // this floor's monsters (always the same kinds on a floor); a boss floor shows its boss
    const roster = floorRoster(floor);
    const show = [...roster.monsters.map(id => ({ id, boss: false })), ...(roster.boss ? [{ id: roster.boss, boss: true }] : [])];
    text(this, W / 2, 336, !roster.boss ? '本层怪物' : dc.winsPerFloor <= 1 ? '本层怪物 · 👑 首领和小怪一起出场' : `本层怪物 · 👑 首领层：每 ${dc.winsPerFloor} 场的最后一场是首领`, 18, { weight: 800 });
    // each card: the picture, name and level, and its own skill attack (what it does, in a few words)
    show.forEach((x, i) => {
      const m = floorMonster(x.id, floor), cx = W / 2 + (i - (show.length - 1) / 2) * 250;
      const c = this.add.container(cx, 446);
      c.add(cardShape(this, 236, 184, 20, x.boss ? C.goldSoft : C.surface, x.boss ? C.sunShade : C.line, { strokeW: 2 }));
      const body = actorBody(this, m.id, m.emoji, x.boss ? 80 : 86); body.y = -40; c.add(body);
      if (m.tint !== undefined) tintBody(body, m.tint);
      c.add(text(this, 0, 14, `${x.boss ? '👑 ' : ''}${m.name}  Lv ${m.level}`, 16, { weight: 800 }));
      const sk = m.intents.find(t => t.kind === 'skill');
      c.add(text(this, 0, 56, sk ? `💥 ${sk.name}\n${skillWords(sk)}` : x.boss ? '首领：会横扫和重击' : '', 13, { color: C.muted, wrap: 216 }));
    });

    // the two modes
    const mode = (x: number, m: DungeonMode, head: string, desc: string, label: string, note = '') => {
      const c = this.add.container(x, 640);
      c.add(cardShape(this, 500, 190, 26, m === 'climb' ? C.goldSoft : C.leafSoft, m === 'climb' ? C.sunShade : C.leaf, { strokeW: 3 }));
      c.add(text(this, 0, -72, head, 28, { display: true }));
      c.add(text(this, 0, -34, desc, 16, { wrap: 440, color: C.ink }));
      if (note) c.add(text(this, 0, 9, note, 14, { wrap: 480, weight: 800, color: C.sunInk }));
      c.add(new Button(this, 0, 58, { label, w: 240, h: 60, size: 22, pulse: m === 'climb' && floor > rec.cleared, onClick: () => go(this, 'Battle', { run: { mode: m, floor, wins: 0 } }) }));
    };
    // the floor's clear reward (first clear only): every floor small, every 5 medium, every 10 big
    const prize = floorReward(floor), itemName = (id: string) => G().common.items[id]?.name ?? id;
    const prizeText = !prize ? '' : floor <= rec.cleared ? `${prize.tier.emoji} 这一层的通关奖励已经领过了`
      : `${prize.tier.emoji} 首次通关奖励：🪙${prize.gold} ` + Object.entries(prize.items).map(([id, n]) => `${itemName(id)}×${n}`).join(' ') + (prize.equip ? ` ${qualityLabel(prize.equip)}装备` : '');
    mode(W / 2 - 270, 'climb', '⚔️ 闯关模式', dc.winsPerFloor <= 1 ? '打赢这一场（首领和小怪一起上）就通过这一层，\n打开下一层。输了可以马上再来。' : `连续赢 ${dc.winsPerFloor} 场就通过这一层，打开下一层。\n中途输了或撤退，要从第 1 场重新来。`, '开始闯关', prizeText);
    mode(W / 2 + 270, 'endless', '♾️ 无尽模式', '一场打到底：一波打完下一波马上来，\n怪物越来越强、越来越多。撤退或全倒下才结束。', '开始无尽');
    text(this, W / 2, H - 42, '地宫的战斗和野外一样：经验、金币、掉落照拿，体力和魔力会带到下一场，记得带药。', 15, { color: C.muted });
  }
}
