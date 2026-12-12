/* 👑 首领挑战 (GDD §10.1.1, design/boss-challenge-spec.md): one place for every storybook boss. The list (left, a scroll
   list) shows each book's boss with its four difficulty marks; the card (right) shows the picked boss at the picked
   difficulty — how much stronger it is, its helpers' tricks, the rewards — and starts the fight alone or makes a team.
   A boss not yet beaten in its story is a dark shape with the book to read. */
import Phaser from 'phaser';
import { C, W, Button, text, cardShape } from '../ui/kit';
import { actorBody, tintBody } from '../ui/actor';
import { enter, go, topBar, toast, scrollList } from './common';
import { S } from '../core/progress/save';
import { G } from '../core/data/content';
import { api } from '../app';
import { ActionError } from '../core/api/api';
import { getLiveSession } from './Boot';
import {
  challengeBosses, bestTier, tierOpen, tierOf, tierCount, storyBossBeaten, helperMechs, MECH_INFO, type ChallengeBoss,
} from '../core/battle/challenge';

const LIST = { x: 40, y: 150, w: 520, h: 630 }, ROW = 118;
const CARD_X = 900;

export class BossChallengeScene extends Phaser.Scene {
  private pick = 0;
  private tier = 0;
  private card!: Phaser.GameObjects.Container;
  private list?: { destroy(): void; offset(): number };
  constructor() { super('BossChallenge'); }

  create(d: { battle?: string } = {}) {
    enter(this);
    topBar(this, { label: '回村子', to: 'Hub' });
    text(this, W / 2, 100, '👑 首领挑战', 34, { display: true });
    const all = challengeBosses(), s = S();
    // open on the boss asked for, else the last one beaten in the story
    const at = d.battle ? all.findIndex(c => c.battle.id === d.battle) : -1;
    const lastBeaten = all.reduce((m, c, i) => (storyBossBeaten(s, c.region.id) ? i : m), 0);
    this.pick = at >= 0 ? at : lastBeaten;
    this.tier = this.highestOpen(all[this.pick]);
    this.card = this.add.container(0, 0);
    this.list = undefined; // the scene object is reused: last visit's list is already gone
    this.paintList();
    this.paintCard();
  }

  /** the hardest tier open for this boss (0 when none is) */
  private highestOpen(c: ChallengeBoss) {
    let t = 0;
    while (t + 1 < tierCount() && tierOpen(S(), c.battle.id, t + 1)) t++;
    return t;
  }

  private paintList() {
    // repainting after a pick keeps the list where it was, so the row just tapped stays under the finger
    const keep = this.list?.offset();
    this.list?.destroy();
    const all = challengeBosses(), s = S();
    this.list = scrollList(this, all, LIST, (c, i, layer) => {
      const row = this.add.container(LIST.x, LIST.y + i * ROW);
      layer.add(row);
      const beaten = storyBossBeaten(s, c.region.id), on = i === this.pick;
      row.add(cardShape(this, LIST.w - 20, ROW - 10, 16, on ? C.sun : C.surface, on ? C.sunInk : C.line, { shadow: 4 }).setPosition((LIST.w - 20) / 2, (ROW - 10) / 2));
      const body = actorBody(this, c.boss.id, c.boss.emoji, 78);
      body.setPosition(58, ROW - 26);
      if (!beaten) tintBody(body, 0x222233);
      row.add(body);
      row.add(text(this, 112, 28, beaten ? c.boss.name : '？？？', 21, { display: true, color: beaten ? C.ink : C.muted }).setOrigin(0, 0.5));
      row.add(text(this, 112, 58, `${c.region.emoji} ${c.region.name}`, 15, { color: C.muted, weight: 800 }).setOrigin(0, 0.5));
      if (beaten) {
        const best = bestTier(s, c.battle.id);
        for (let t = 0; t < tierCount(); t++) {
          const T = tierOf(t), won = best >= t, open = tierOpen(s, c.battle.id, t);
          row.add(text(this, 112 + t * 92, 88, `${won ? '✅' : open ? T.emoji : '🔒'}${T.name}`, 15, { weight: 800, color: won ? C.leaf : open ? C.ink : C.muted }).setOrigin(0, 0.5));
        }
      } else row.add(text(this, 112, 88, `读完《${c.region.name}》的故事就能挑战`, 15, { color: C.muted }).setOrigin(0, 0.5));
      // the whole card is the tap target. A container's hit area is measured from its centre shifted by half its size,
      // so the rectangle starts at (w/2, h/2) to cover the card drawn from (0, 0) — (0, 0) covered only its top-left quarter
      const rw = LIST.w - 20, rh = ROW - 10;
      row.setSize(rw, rh).setInteractive({ useHandCursor: true, hitArea: new Phaser.Geom.Rectangle(rw / 2, rh / 2, rw, rh), hitAreaCallback: Phaser.Geom.Rectangle.Contains });
      const bg = row.list[0] as Phaser.GameObjects.Components.Alpha & Phaser.GameObjects.GameObject;
      row.on('pointerover', () => { if (!on) bg.setAlpha(0.8); });
      row.on('pointerout', () => bg.setAlpha(1));
      row.on('pointerup', (p: Phaser.Input.Pointer) => {
        if (p.getDistance() > 16) return; // a drag scrolls the list, a tap picks
        if (on) return;
        this.pick = i; this.tier = this.highestOpen(c);
        this.paintList(); this.paintCard();
      });
    }, { key: 'bosses', start: keep ?? Math.max(0, this.pick - 2) * ROW });
  }

  private paintCard() {
    this.card.removeAll(true);
    const c = challengeBosses()[this.pick], s = S(), add = (o: Phaser.GameObjects.GameObject) => { this.card.add(o); return o; };
    add(cardShape(this, 640, 630, 24, C.surface, C.line, { shadow: 6 }).setPosition(CARD_X, LIST.y + 315));
    const beaten = storyBossBeaten(s, c.region.id);
    const body = actorBody(this, c.boss.id, c.boss.emoji, 130);
    body.setPosition(CARD_X - 220, LIST.y + 150);
    if (!beaten) tintBody(body, 0x222233);
    add(body);
    add(text(this, CARD_X - 130, LIST.y + 50, beaten ? c.boss.name : '？？？', 30, { display: true }).setOrigin(0, 0.5));
    add(text(this, CARD_X - 130, LIST.y + 88, `${c.region.emoji} ${c.region.name} · 故事里 ${c.battle.recLevel} 级`, 17, { color: C.muted, weight: 800 }).setOrigin(0, 0.5));
    if (!beaten) {
      add(text(this, CARD_X, LIST.y + 330, `先读完《${c.region.name}》，在故事里打赢它，\n之后就能在这里一次次挑战，难度越高奖励越好。`, 20, { color: C.muted, wrap: 560 }));
      return;
    }
    // the four difficulties
    for (let t = 0; t < tierCount(); t++) {
      const T = tierOf(t), open = tierOpen(s, c.battle.id, t), won = bestTier(s, c.battle.id) >= t;
      add(new Button(this, CARD_X - 225 + t * 150, LIST.y + 200, {
        label: `${won ? '✅' : open ? T.emoji : '🔒'} ${T.name}`, kind: t === this.tier ? 'go' : open ? 'alt' : 'ghost', w: 140, h: 48, size: 18,
        onClick: () => {
          if (!open) { toast(this, `先打赢「${tierOf(t - 1).name}」难度，才能挑战「${T.name}」`, 'info'); return; }
          this.tier = t; this.paintCard();
        },
      }));
    }
    const T = tierOf(this.tier), base = tierOf(0);
    const mechs = c.helper ? [...new Set(Array.from({ length: 4 }, (_, n) => helperMechs(c.boss.id, this.tier, n + 1)).flat())] : [];
    const calls = !c.helper ? '不会叫帮手'
      : `${T.open ? `开场就带着 ${T.open} 个帮手，` : ''}半血时叫帮手${T.every ? `，之后每 ${T.every} 回合再叫` : ''}`;
    const lines = [
      `等级 ${c.battle.recLevel + T.levelAdd}` + (this.tier ? `（+${T.levelAdd}）　体力 ×${T.hp}　攻击 ×${T.atk}　全属性抗性 +${Math.round(T.res * 100)}%` : '　和故事里一样强'),
      `📯 ${calls}${T.enrage ? `；半血后狂暴，攻击再 +${Math.round(T.enrage * 100)}%` : ''}`,
      mechs.length ? `帮手的本领：${mechs.map(m => `${MECH_INFO[m].emoji}${MECH_INFO[m].name}`).join('　')}${T.minionRes ? `　帮手抗性 +${Math.round(T.minionRes * 100)}%` : ''}` : '帮手没有特别的本领',
      `🎁 经验和金币 ×${T.exp}　掉落 ×${T.drop}　传说装备 ×${T.legend}　保底 ${T.equipMin ?? 1} 件装备` + (T.quality && T.quality !== base.quality ? '　装备更容易是蓝色、紫色' : ''),
      bestTier(s, c.battle.id) >= this.tier ? '首次通过奖励：已经领过了' : `首次通过奖励：💰${T.first.gold ?? 0} ${Object.entries(T.first.items ?? {}).map(([id, n]) => `${G().common.items[id]?.name ?? id}×${n}`).join(' ')}`,
      '👥 组队时首领一样强，每多一个人，每次多叫一个帮手',
    ];
    lines.forEach((l, i) => add(text(this, CARD_X - 290, LIST.y + 260 + i * 46, l, 17, { weight: 800, color: i === 2 && mechs.length ? C.coral : C.ink, wrap: 580, align: 'left' }).setOrigin(0, 0.5)));
    add(new Button(this, CARD_X - 140, LIST.y + 580, { label: '⚔️ 单人挑战', w: 240, h: 62, size: 22, pulse: true, onClick: () => go(this, 'Battle', { boss: { battle: c.battle.id, tier: this.tier } }) }));
    add(new Button(this, CARD_X + 140, LIST.y + 580, { label: '👥 组队挑战', kind: 'alt', w: 240, h: 62, size: 22, onClick: () => void this.team(c) }));
  }

  /** make a team for this boss and tier, then go to the team lobby to invite friends */
  private async team(c: ChallengeBoss) {
    if (!getLiveSession()) { toast(this, '要连上网络才能组队', 'info'); return; }
    try {
      // 统一组队 (2026-12-12): the one team; a host already in a team just points it at this boss
      const s = getLiveSession()!, cur = s.getParty();
      if (cur && cur.hostId !== s.getUserId()) { toast(this, '你在别人的队伍里：只有队长能选去哪里打', 'info'); return; }
      const p = cur ?? await api.createOpenParty();
      await api.setPartyTarget(p.id, { kind: 'boss', battleId: c.battle.id, tier: this.tier });
      toast(this, cur ? '队伍的目标换成了这个首领' : '队伍建好了，邀请好友吧', 'ok');
      go(this, 'Social', { tab: 'party' });
    } catch (e) {
      toast(this, e instanceof ActionError ? (e.detail ?? e.code) : '没有连上服务器', 'bad');
    }
  }
}
