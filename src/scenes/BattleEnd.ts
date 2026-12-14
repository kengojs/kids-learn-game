/* After a battle: rewards and level-ups on a win; on a loss, no penalty and a pointer to training or review. */
import Phaser from 'phaser';
import { C, W, H, Button, art, text, cardShape, halo } from '../ui/kit';
import { confetti, burst } from '../ui/fx';
import { sfx, music } from '../core/audio';
import { enter, go, gainsText } from './common';
import type { Gains } from '../core/progress/adventure';
import { G } from '../core/data/content';
import { S } from '../core/progress/save';
import { chapterStep, chapterScene } from '../story/story';
import { heroMax, heroNow, type AfterBattle } from '../core/progress/vitals';
import { cfg } from '../core/data/content';
import { tierOf } from '../core/battle/challenge';
import type { DungeonRun } from '../core/progress/dungeon';
import { revealEquip, revealGems } from '../ui/loot';

/** what a won 地宫 fight did: floor cleared (first time?), endless record, and the floor's clear reward */
type DungeonResult = { cleared: boolean; firstClear: boolean; record: boolean; prize?: { name: string; emoji: string; gains: Gains } | null };

export class BattleEndScene extends Phaser.Scene {
  constructor() { super('BattleEnd'); }
  /** run / dungeon: a 地宫 fight (GDD §5.8) — run is the state after this fight, dungeon what the win did.
      partyFloor / partyNext: 组队地宫结算 (party-dungeon-spec §3); next = more fights coming, no lobby buttons */
  create(d: {
    win: boolean; gains?: Gains;
    /** the fight was won on screen but the server did not record it: why (shown instead of 这次没打赢) */
    refused?: string; vit?: AfterBattle; battle: string; advanced?: boolean;
    answered: number; correct: number; run?: DungeonRun; dungeon?: DungeonResult;
    partyFloor?: number; partyFight?: number; partyFights?: number;
    partyNext?: { fight: number; fights: number } | null;
    partyFloorReward?: { name: string; emoji: string; gains: Gains } | null;
    /** 首领挑战 (GDD §10.1.1): the tier fought, its first win (gift given), the next tier opened; party = a team fight */
    boss?: { battle: string; tier: number; first: boolean; nextOpen: boolean; party?: boolean };
  }) {
    enter(this);
    music.stop();
    if (d.win) sfx.win(); else sfx.lose();
    if (d.win && d.gains?.gold) this.time.delayedCall(1500, () => sfx.coin());
    if (d.win && (d.gains?.levelUp || d.gains?.pets?.some(p => p.to > p.from))) this.time.delayedCall(2000, () => sfx.levelUp());
    // the village tune comes back after the fanfare
    this.time.delayedCall(4200, () => music.play('village'));
    const box = this.add.container(W / 2, H / 2 - 20);
    box.setScale(0.85).setAlpha(0); this.tweens.add({ targets: box, scale: 1, alpha: 1, duration: 260, ease: 'Back.out' });
    // the card is drawn after the lines are laid out (its height follows them); this keeps it behind everything
    const cardAt = box.length;
    if (d.win) { // slow-turning light rays behind the trophy
      const rays = this.add.graphics();
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; rays.fillStyle(C.sun, 0.22).fillTriangle(0, 0, Math.cos(a - 0.12) * 190, Math.sin(a - 0.12) * 190, Math.cos(a + 0.12) * 190, Math.sin(a + 0.12) * 190); }
      rays.setPosition(0, -200); box.add(rays);
      this.tweens.add({ targets: rays, angle: 360, duration: 14000, repeat: -1 });
    }
    const trophy = art(this, 0, -200, d.win ? '🏆' : d.refused ? '🤔' : '🌧️', 110);
    box.add(trophy);
    trophy.y = -420; trophy.setAlpha(0);
    this.tweens.add({ targets: trophy, y: -200, alpha: 1, duration: 520, ease: 'Bounce.out', delay: 120 });
    if (d.win) this.time.delayedCall(560, () => burst(this, W / 2, H / 2 - 220, 22));
    const head = text(this, 0, -110, d.win ? '胜利！' : d.refused ? '打赢了，但没记上' : '这次没打赢', 52, { display: true, color: d.win ? C.leaf : C.muted }).setStroke(halo('#ffffff'), 8);
    box.add(head); head.setScale(0); this.tweens.add({ targets: head, scale: 1, duration: 380, ease: 'Back.out', delay: 380 });
    // the lines under the title stack top-down by their real height, so a long reward list (equipment with +N and
    // quality, milestone items) wraps without running into the next line or the buttons
    const lines: Phaser.GameObjects.Text[] = [];
    const line = (t: Phaser.GameObjects.Text) => { lines.push(t); box.add(t); };
    line(text(this, 0, 0, `答题 ${d.answered} 道，答对 ${d.correct} 道`, 22, { color: C.muted }));
    let vitLine: Phaser.GameObjects.Text | null = null;
    // what happened to HP/MP: blessing, gourd, level-up, or nothing (they carry over)
    if (d.vit) {
      const s = S(), now = heroNow(s), max = heroMax(s), full = now.hp >= max.hp && now.mp >= max.mp;
      const msg = d.vit.blessed ? `🌟 新手祝福：体力和魔力已经回满（${cfg().blessLevel} 级前每场都有）`
        : d.gains?.levelUp ? '⬆️ 升级了：体力和魔力回满！'
        : d.vit.poolUsed ? `🍯 回春葫芦补了 ${d.vit.poolUsed} 点，还剩 ${d.vit.poolLeft}`
        : full ? '' : `❤️ ${now.hp}/${max.hp}　🔷 ${now.mp}/${max.mp}　体力魔力不会自己恢复：喝药，或者买「回春葫芦」`;
      if (msg) vitLine = text(this, 0, 0, msg, 17, { color: d.vit.blessed || d.gains?.levelUp || d.vit.poolUsed ? C.leaf : C.coral, weight: 800, wrap: 840 });
    }
    const buttons: Button[] = [];
    if (d.win && d.gains) {
      const g = d.gains;
      confetti(this);
      const gains = (g.first ? '首次通关！ ' : '') + gainsText(g);
      line(text(this, 0, 0, gains, gains.length > 60 ? 20 : 24, { wrap: 820, weight: 800 }));
      // co-op: many wrong answers this fight cut the reward (answerRewardMul)
      if (g.answerCut) line(text(this, 0, 0, `这场答对 ${g.answerCut.right}/${g.answerCut.asked} 题，奖励只拿到 ${Math.round(g.answerCut.mul * 100)}%——认真答题奖励更多！`, 17, { color: C.coral, weight: 800, wrap: 820 }));
      // exp is per receiver and drops when it is above the monsters' level
      const cut = (got: number, full: number) => (full > 0 && got < full * 0.995 ? `（等级比怪物高，只拿到 ${Math.round((got / full) * 100)}%）` : '');
      const heroCut = cut(g.exp, g.expFull ?? g.exp);
      if (heroCut) line(text(this, 0, 0, `${S().profile?.heroName ?? '勇者'}经验${heroCut}`, 17, { color: C.coral, weight: 800 }));
      if (g.levelUp) line(text(this, 0, 0, `⬆️ 冒险等级 ${g.levelUp.from} → ${g.levelUp.to}` + (g.levelUp.skills.length ? `　学会新技能：${g.levelUp.skills.map(s => G().common.skills[s].name).join('、')}` : '') + (g.levelUp.points ? `　属性点 +${g.levelUp.points}` : ''), 24, { display: true, color: C.dust, wrap: 820 }));
      if (g.pets?.length) line(text(this, 0, 0, g.pets.map(p => {
        const d = G().common.pets[p.base];
        return `${d.emoji}${d.name} 经验 +${p.exp}${p.to > p.from ? ` ⬆️Lv${p.to}` : ''}${cut(p.exp, p.full) ? ' ↓' + Math.round((p.exp / p.full) * 100) + '%' : ''}`;
      }).join('　'), 19, { wrap: 840, color: C.ink, weight: 800 }));
      if (vitLine) line(vitLine);
      if (d.run) this.dungeonButtons(d.run, d.dungeon!, line, buttons);
      else if (d.partyFloor != null && d.partyNext) {
        const k = d.partyFight ?? 1, n = d.partyNext.fights;
        const wait = cfg().dungeon.party?.nextSec ?? 8;
        line(text(this, 0, 0, `第 ${k}/${n} 战胜利！下一战马上开始…`, 26, { display: true, color: C.leaf }));
        const cd = text(this, 0, 0, `${wait} 秒后进入第 ${d.partyNext.fight}/${n} 战`, 22, { color: C.muted, weight: 800 });
        line(cd);
        let left = wait;
        this.time.addEvent({
          delay: 1000, repeat: wait,
          callback: () => {
            if (!this.scene.isActive() || !cd.active) return;
            left = Math.max(0, left - 1);
            cd.setText(left > 0 ? `${left} 秒后进入第 ${d.partyNext!.fight}/${n} 战` : '即将开始…');
          },
        });
        // no buttons — OnlineOverlay round push pulls everyone back into Battle
      } else if (d.partyFloor != null) {
        line(text(this, 0, 0, `🎉 第 ${d.partyFloor} 层通过！`, 26, { display: true, color: C.leaf }));
        if (d.partyFloorReward) {
          line(text(this, 0, 0, `${d.partyFloorReward.emoji} 通关奖励：${gainsText(d.partyFloorReward.gains)}`, 22, { weight: 800, color: C.sunInk, wrap: 820 }));
        }
        buttons.push(new Button(this, 0, 0, { label: '回组队大厅', w: 280, h: 74, pulse: true, onClick: () => go(this, 'Social', { tab: 'party' }) }));
      } else if (d.boss) {
        const t = tierOf(d.boss.tier);
        line(text(this, 0, 0, `👑 ${t.emoji}「${t.name}」难度胜利！` + (d.boss.first ? `　首次通过，奖励：${gainsText({ exp: 0, gold: t.first.gold ?? 0, points: 0, items: t.first.items ?? {}, equip: [], skills: [], pet: null, levelUp: null, first: false })}` : ''), 22, { display: true, color: C.leaf, wrap: 820 }));
        if (d.boss.nextOpen) line(text(this, 0, 0, `🔓「${tierOf(d.boss.tier + 1).emoji}${tierOf(d.boss.tier + 1).name}」难度开放了！`, 22, { weight: 800, color: C.sunInk }));
        this.bossButtons(d.boss, buttons);
      } else {
      const story = d.advanced && chapterStep(S().currentRegion) !== 'done';
      const next = chapterScene(S().currentRegion);
      buttons.push(new Button(this, -170, 0, { label: story ? (next.key === 'Explore' ? '🔍 继续探索' : '📜 继续剧情') : '回村子', w: 280, h: 74, pulse: true, onClick: () => (story ? go(this, next.key, next.data) : go(this, 'Hub')) }));
      buttons.push(new Button(this, 170, 0, { label: '再打一次', kind: 'alt', w: 240, h: 74, onClick: () => go(this, 'Battle', { battle: d.battle }) }));
      }
    } else if (d.run) {
      if (vitLine) line(vitLine);
      const dc = cfg().dungeon;
      line(text(this, 0, 0, (d.run.mode === 'climb' ? (dc.winsPerFloor <= 1 ? `第 ${d.run.floor} 层这次没打过。` : `这一层的连胜断了（${d.run.wins}/${dc.winsPerFloor}），要从第 1 场重新来。`) : `♾️ 这次无尽挑战打退了 ${d.run.wins} 波怪物。`) + (d.run.mode === 'climb' && dc.winsPerFloor <= 1 ? '\n不会损失金币和物品。' : '\n不会损失金币和物品，赢过的那几场奖励都已经拿到。') + '\n喝药补满体力、换更好的装备，或者先去低一层练练再来！', 22, { wrap: 800 }));
      buttons.push(new Button(this, -170, 0, { label: '回地宫', w: 240, h: 74, onClick: () => go(this, 'Dungeon', { floor: d.run!.floor }) }));
      buttons.push(new Button(this, 170, 0, { label: '再试一次', kind: 'alt', w: 240, h: 74, onClick: () => go(this, 'Battle', { run: { ...d.run!, wins: 0 } }) }));
    } else if (d.win && d.partyFloor != null) {
      // left mid-fight: afterBattle only, no gains
      if (vitLine) line(vitLine);
      line(text(this, 0, 0, '你离开了队伍，这一场没有奖励。', 22, { wrap: 800 }));
      buttons.push(new Button(this, 0, 0, { label: '回组队大厅', w: 280, h: 74, onClick: () => go(this, 'Social', { tab: 'party' }) }));
    } else if (d.partyFloor != null) {
      if (vitLine) line(vitLine);
      line(text(this, 0, 0, '这一层没过，回大厅再来。\n不会损失金币和物品，前面赢过的场次奖励已经拿到。', 22, { wrap: 800 }));
      buttons.push(new Button(this, 0, 0, { label: '回组队大厅', w: 280, h: 74, onClick: () => go(this, 'Social', { tab: 'party' }) }));
    } else if (d.boss) {
      if (vitLine) line(vitLine);
      if (d.refused) line(text(this, 0, 0, `原因：${d.refused}。`, 22, { wrap: 800 }));
      else if (d.win) line(text(this, 0, 0, '你离开了队伍，这一场没有奖励。', 22, { wrap: 800 }));
      else line(text(this, 0, 0, `「${tierOf(d.boss.tier).name}」难度的首领很强！不会损失金币和物品。\n看清首领和帮手头上的标记：🛡️护主、💚治疗、📣鼓舞要先打掉，\n💣自爆的帮手倒下时会打全队，🔁复活的要再打一次。`, 21, { wrap: 820 }));
      this.bossButtons(d.boss, buttons);
    } else {
      if (vitLine) line(vitLine);
      if (d.refused) line(text(this, 0, 0, `原因：${d.refused}。\n不会损失金币和物品，再打一次就好！`, 22, { wrap: 800 }));
      else line(text(this, 0, 0, '不会损失金币和物品。\n可以去野外修炼升级、换上更好的装备，\n或者去「学习」里复习一下古语再来！\n小提示：看清敌人的意图，它要放技能打你时先举护盾，用克制它的属性。', 22, { wrap: 800 }));
      buttons.push(new Button(this, -170, 0, { label: '回村子', w: 240, h: 74, onClick: () => go(this, 'Hub') }));
      buttons.push(new Button(this, 170, 0, { label: '再试一次', kind: 'alt', w: 240, h: 74, onClick: () => go(this, 'Battle', { battle: d.battle }) }));
    }
    // lay out: lines from just under the title, LINE_GAP apart; the buttons BUTTON_GAP under the last line; the card
    // wraps it all (at least its old 560 px) and the whole box is centred on the screen
    const LINE_GAP = 10, BUTTON_GAP = 56, top = -280;
    let y = -78;
    for (const t of lines) { t.setOrigin(0.5, 0).setY(y); y += t.height + LINE_GAP; }
    const by = Math.max(200, y + BUTTON_GAP - LINE_GAP);
    buttons.forEach(b => { b.y = by; box.add(b); });
    const bottom = by + 37 + 30, h = Math.max(560, bottom - top);
    box.addAt(cardShape(this, 900, h, 34, C.surface, C.line, { strokeW: 3 }).setY(top + h / 2), cardAt);
    box.y = Math.min(H / 2 - 20, H - 12 - (top + h)) ;
    // equipment won (drops, and a 地宫 floor's prize): shown one by one once the card has landed (GDD §12.4.1)
    const won = d.win ? [...(d.gains?.equip ?? []), ...(d.dungeon?.prize?.gains.equip ?? []), ...(d.partyFloorReward?.gains.equip ?? [])] : [];
    // and socket gems (GDD §7.1.2), each kind with its own sparkle, after the equipment
    const gems = d.win ? [d.gains?.items, d.dungeon?.prize?.gains.items, d.partyFloorReward?.gains.items].flatMap(m => Object.entries(m ?? {})).filter(([id]) => !!G().common.gems[id]).flatMap(([id, n]) => Array(Number(n)).fill(id) as string[]) : [];
    if (won.length || gems.length) this.time.delayedCall(1400, async () => {
      const from = { x: W / 2, y: H / 2 - 220 };
      if (won.length) await revealEquip(this, S(), won, { from });
      if (gems.length && this.scene.isActive()) await revealGems(this, gems, { from });
    });
  }

  /** 首领挑战: back to the boss list, and fight again (alone) or back to the team lobby */
  private bossButtons(boss: { battle: string; tier: number; party?: boolean }, buttons: Button[]) {
    buttons.push(new Button(this, -170, 0, { label: '👑 首领挑战', w: 260, h: 74, pulse: true, onClick: () => go(this, 'BossChallenge', { battle: boss.battle }) }));
    buttons.push(boss.party
      ? new Button(this, 170, 0, { label: '回组队大厅', kind: 'alt', w: 240, h: 74, onClick: () => go(this, 'Social', { tab: 'party' }) })
      : new Button(this, 170, 0, { label: '再打一次', kind: 'alt', w: 240, h: 74, onClick: () => go(this, 'Battle', { boss: { battle: boss.battle, tier: boss.tier } }) }));
  }
  /** after a won 地宫 fight: the run's progress, then 下一战 / 撤退 (or the next floor once a floor is cleared) */
  private dungeonButtons(run: DungeonRun, res: DungeonResult, line: (t: Phaser.GameObjects.Text) => void, buttons: Button[]) {
    const dc = cfg().dungeon, f = run.floor;
    if (run.mode === 'climb' && res.cleared) {
      line(text(this, 0, 0, `🎉 第 ${f} 层通关！` + (res.firstClear && f < dc.floors ? `　第 ${f + 1} 层打开了` : f >= dc.floors ? '　你走到了地宫的最深处！' : ''), 26, { display: true, color: C.leaf }));
      if (res.prize) line(text(this, 0, 0, `${res.prize.emoji} 通关奖励：${gainsText(res.prize.gains)}`, 22, { weight: 800, color: C.sunInk, wrap: 820 }));
      if (f < dc.floors) buttons.push(new Button(this, -170, 0, { label: `⬇️ 挑战第 ${f + 1} 层`, w: 280, h: 74, pulse: true, onClick: () => go(this, 'Battle', { run: { mode: 'climb', floor: f + 1, wins: 0 } }) }));
      buttons.push(new Button(this, f < dc.floors ? 170 : 0, 0, { label: '回地宫', kind: 'alt', w: 240, h: 74, onClick: () => go(this, 'Dungeon', { floor: Math.min(dc.floors, f + 1) }) }));
      return;
    }
    line(text(this, 0, 0, run.mode === 'climb' ? `⚔️ 第 ${f} 层 连胜 ${run.wins}/${dc.winsPerFloor}：再赢 ${dc.winsPerFloor - run.wins} 场就过关` : `♾️ 第 ${f} 层 已连胜 ${run.wins} 场` + (res.record ? '　🏅 新纪录！' : ''), 24, { display: true, color: C.dust }));
    buttons.push(new Button(this, -170, 0, { label: run.mode === 'climb' ? `⚔️ 下一战 ${run.wins + 1}/${dc.winsPerFloor}` : '⚔️ 继续挑战', w: 280, h: 74, pulse: true, onClick: () => go(this, 'Battle', { run }) }));
    buttons.push(new Button(this, 170, 0, { label: run.mode === 'climb' ? '撤退（重新来）' : '🏳️ 撤退', kind: 'alt', w: 240, h: 74, onClick: () => go(this, 'Dungeon', { floor: f }) }));
  }
}
