/* 竞技场 — real-time PK (GDD §12.3.5). Two tabs:
   - 对战: the 接受 PK switch (关 / 只好友 / 所有人; off by default, so nobody can find or invite a child who has not
     opened it), quick match (all only), the found-match 开始 card, the invite I sent, and the lobby of players who
     opened it to me — each with 邀请 and a ⋯ menu (屏蔽 / 举报). Invites that arrive are popped up by the online overlay.
   - 荣誉商店: the PvP series (one every 30 levels); each piece needs the series' level, the CURRENT 段位 and a number of
     wins, and costs honor. Bought pieces can be made red from series 3 on.
   The fight itself is the Battle scene in PK mode (the online overlay takes both players there). */
import Phaser from 'phaser';
import { C, W, Button, text, cardShape } from '../ui/kit';
import { enter, go, topBar, toast, dialog, scrollList, tryAct, qualityColor } from './common';
import { api } from '../app';
import { ActionError, type PvpCard, type PvpMode, type PvpSettleView, type PvpStatus, type PvpEndWhy } from '../core/api/api';
import { G } from '../core/data/content';
import { S, type EquipInstance } from '../core/progress/save';
import { featureOpen, featureLockText } from '../core/progress/features';
import { botWaitSec, pvpBuyProblem, pvpCfg, pvpOf, pvpToday, pvpUpgradeProblem, seriesOf, tierById, tierLabel, tierOf } from '../core/battle/pvp';
import { weaponType } from '../core/stats/stats';
import { equipArt } from '../ui/actor';
import { showEquipCard } from '../ui/equipcard';
import { getLiveSession } from './Boot';
import { day } from '../app';
import { sfx } from '../core/audio';

type Tab = 'fight' | 'shop';
/** what a finished fight shows on the way back here */
export interface ArenaResult { result: 'win' | 'lose' | 'draw'; why: PvpEndWhy; settle: PvpSettleView | null }

const WHY: Record<PvpEndWhy, string> = {
  ko: '', afk: '（连续几回合没出招）', drop: '（掉线没回来）', leave: '（有人离开了）', rounds: '（回合用完，比剩余体力）', void: '（双方都没打，这场不算）',
};
const MODES: [PvpMode, string][] = [['off', '关'], ['friends', '只好友'], ['all', '所有人']];
const failMsg = (e: unknown) => e instanceof ActionError ? (e.detail ?? e.code) : '没连上，稍后再试';

export class ArenaScene extends Phaser.Scene {
  constructor() { super('Arena'); }
  private tab: Tab = 'fight';
  private body!: Phaser.GameObjects.Container;
  private lists: { destroy(): void }[] = [];
  private status: PvpStatus | null = null;
  private unsub?: () => void;
  private clock?: Phaser.Time.TimerEvent;
  private series = 1;
  private painting = false;
  private repaint = false;

  create(d: { tab?: Tab; result?: ArenaResult } = {}) {
    enter(this);
    this.events.once('shutdown', () => { this.unsub?.(); this.clock?.remove(false); for (const l of this.lists.splice(0)) l.destroy(); });
    topBar(this, { label: '回伙伴', to: 'Social' });
    this.tab = d.tab ?? 'fight';
    text(this, W / 2, 100, '⚔️ 竞技场', 34, { display: true });
    cardShape(this, 1040, 576, 24, C.surface, C.line, { shadow: 6 }).setPosition(W / 2, 494);
    this.body = this.add.container(0, 0);
    // the series that fits the hero's level is shown first
    this.series = [...pvpCfg().series].reverse().find(x => S().adventure.level >= x.level)?.n ?? 1;
    this.unsub = getLiveSession()?.onEvent(e => {
      if (e.type === 'pvpMatch' || e.type === 'pvpInviteGone' || e.type === 'pvpInvite') void this.refresh();
      if (e.type === 'save' && this.tab === 'shop') void this.paint();
    }) ?? undefined;
    // the clock on the queue, the 开始 window and the invite
    this.clock = this.time.addEvent({ delay: 1000, loop: true, callback: () => this.tickLabels() });
    void this.refresh();
    if (d.result) this.time.delayedCall(250, () => void this.showResult(d.result!));
  }

  private async refresh() {
    try { this.status = await api.pvpStatus(); } catch (e) { toast(this, failMsg(e), 'bad'); }
    void this.paint();
  }

  /* ---------------- painting ---------------- */
  private labels: { t: Phaser.GameObjects.Text; f: () => string }[] = [];
  private tickLabels() { for (const l of this.labels) if (l.t.active) l.t.setText(l.f()); }

  private async paint() {
    // a push (找到对手, 对方点了开始) can land while the lobby list is still loading: paint again once this one is done,
    // or the found card would not show until the 开始 window ran out
    if (this.painting) { this.repaint = true; return; }
    this.painting = true;
    this.repaint = false;
    try {
      this.body.removeAll(true);
      for (const l of this.lists.splice(0)) l.destroy();
      this.labels = [];
      const s = S();
      if (!featureOpen(s, 'pk')) { this.body.add(text(this, W / 2, 420, featureLockText('pk'), 22, { color: C.muted, wrap: 900 })); return; }
      const r = pvpToday(pvpOf(s), day()), tier = tierOf(r.rating), c = pvpCfg();
      this.body.add(text(this, W / 2, 228, `${tierLabel(tier)} · 段位分 ${r.rating}　🏅 荣誉 ${r.honor}（今天 ${r.honorToday}/${c.honorDayMax}）　胜 ${r.wins} · 负 ${r.losses} · 平 ${r.draws}`, 18, { weight: 800 }));
      ([['fight', '⚔️ 对战'], ['shop', '🏅 荣誉商店']] as [Tab, string][]).forEach(([id, label], i) => {
        this.body.add(new Button(this, W / 2 - 110 + i * 220, 160, { label, kind: this.tab === id ? 'go' : 'ghost', w: 200, h: 48, size: 20, onClick: () => { this.tab = id; void this.paint(); } }));
      });
      if (this.tab === 'fight') await this.paintFight(); else this.paintShop();
    } catch (e) {
      toast(this, failMsg(e), 'bad');
    } finally {
      this.painting = false;
      if (this.repaint && this.sys.isActive()) void this.paint();
    }
  }

  private async paintFight() {
    const st = this.status;
    if (!st) { this.body.add(text(this, W / 2, 420, '连不上服务器，竞技场要联网才能玩', 22, { color: C.muted })); return; }
    // the switch
    this.body.add(text(this, 190, 280, '接受 PK：', 20, { weight: 800 }).setOrigin(0, 0.5));
    MODES.forEach(([m, label], i) => this.body.add(new Button(this, 370 + i * 130, 280, {
      label, kind: st.mode === m ? 'go' : 'ghost', w: 120, h: 44, size: 18,
      onClick: () => void this.setMode(m),
    })));
    this.body.add(text(this, 770, 280, st.autoOff ? '被好几位玩家举报，暂时只能和好友 PK' : st.mode === 'off' ? '关着时谁也看不到你、邀请不了你' : st.mode === 'friends' ? '只有好友能看到你、邀请你' : '大厅里的玩家都能邀请你',
      15, { color: st.autoOff ? C.coral : C.muted, wrap: 380, align: 'left' }).setOrigin(0, 0.5));

    // 已屏蔽: the players I blocked, each can be let back
    if (st.blocked.length) this.body.add(new Button(this, W / 2 + 420, 345, {
      label: `🚫 已屏蔽 ${st.blocked.length}`, kind: 'ghost', w: 150, h: 36, size: 14,
      onClick: async () => {
        const list = st.blocked.slice(0, 8);
        const i = await dialog(this, '点一个名字取消屏蔽', [...list.map(p => `${p.name} Lv${p.level}`), '关闭'], { title: '已屏蔽' });
        if (i >= list.length) return;
        try { this.status = await api.pvpBlock(list[i].playerId, false); toast(this, '已取消屏蔽', 'ok'); } catch (e) { toast(this, failMsg(e), 'bad'); }
        void this.paint();
      },
    }));
    // what is going on right now: a found match, the queue, the invite I sent
    if (st.match && st.match.state === 'found') { this.paintFound(st); return; }
    if (st.match && st.match.state === 'fighting') {
      this.body.add(text(this, W / 2, 420, `正在和 ${st.match.foe.name} PK`, 24, { weight: 800 }));
      this.body.add(new Button(this, W / 2, 490, { label: '回到战斗', kind: 'go', w: 240, h: 56, size: 22, onClick: () => go(this, 'Battle', { pvp: st.match!.matchId }) }));
      return;
    }
    const qx = W / 2;
    if (st.queued) {
      const t = text(this, qx, 350, '', 20, { weight: 800, color: C.sunInk });
      const botSec = botWaitSec(pvpOf(S()).rating);
      this.labels.push({ t, f: () => `正在找对手… ${Math.max(0, Math.round((Date.now() - st.queuedAt) / 1000))} 秒` });
      this.body.add(t);
      // never says a 陪练 may come (GDD §12.3.5 7.5: the child is not told); botWaitSec is the longest wait
      this.body.add(text(this, qx, 448, `一般 ${botSec} 秒左右就能找到对手`, 15, { color: C.muted }));
      this.body.add(new Button(this, qx, 400, { label: '取消匹配', kind: 'alt', w: 200, h: 46, size: 18, onClick: () => void this.queue(false) }));
    } else {
      this.body.add(new Button(this, qx, 360, {
        label: '⚡ 快速匹配', kind: st.mode === 'all' ? 'go' : 'ghost', w: 260, h: 56, size: 22,
        onClick: () => { if (st.mode !== 'all') { toast(this, '把「接受 PK」开到「所有人」才能快速匹配', 'info'); return; } void this.queue(true); },
      }));
    }
    if (st.inviteOut) {
      const inv = st.inviteOut, t = text(this, W / 2, 420, '', 17, { color: C.muted });
      this.labels.push({ t, f: () => `已邀请 ${inv.to.name}，等对方回应…（${Math.max(0, Math.ceil((inv.expiresAt - Date.now()) / 1000))}s）` });
      this.body.add(t);
      this.body.add(new Button(this, W / 2 + 330, 420, { label: '取消邀请', kind: 'ghost', w: 140, h: 38, size: 15, onClick: async () => { try { await api.pvpCancelInvite(); } catch { /* gone already */ } void this.refresh(); } }));
    } else this.body.add(text(this, W / 2, 420, `也可以邀请下面的玩家（今天还能邀请 ${st.invitesLeft} 次）`, 15, { color: C.muted }));

    // the lobby: players who opened PK to me (friends, or everyone near my level), my own invite rules apply
    if (st.mode === 'off') { this.body.add(text(this, W / 2, 560, '打开「接受 PK」后，这里会列出可以邀请的玩家', 18, { color: C.muted })); return; }
    const lobby = await api.pvpLobby();
    if (!this.sys.isActive() || this.tab !== 'fight') return;
    if (!lobby.length) { this.body.add(text(this, W / 2, 560, '现在没有能邀请的玩家，试试快速匹配', 18, { color: C.muted })); return; }
    const top = 450;
    this.lists.push(scrollList(this, lobby, { x: W / 2 - 480, y: top, w: 960, h: 300 }, (p, i, list) => {
      const row = this.add.container(W / 2 - 480, top + i * 70); list.add(row);
      row.add(cardShape(this, 920, 62, 16, C.surface, C.line, { shadow: 3 }).setPosition(480, 31));
      row.add(text(this, 50, 31, `${p.name}  Lv${p.level}`, 20, { weight: 800, align: 'left' }).setOrigin(0, 0.5));
      row.add(text(this, 420, 31, `${tierLabel(tierById(p.tier))} · ${p.rating}`, 17, { color: C.muted }).setOrigin(0, 0.5));
      row.add(new Button(this, 720, 31, { label: '⚔️ 邀请', kind: st.inviteOut || st.queued ? 'ghost' : 'go', w: 130, h: 42, size: 17, onClick: () => void this.invite(p) }));
      row.add(new Button(this, 850, 31, { label: '⋯', kind: 'ghost', w: 70, h: 42, size: 20, onClick: () => void this.more(p) }));
    }, { key: 'lobby' }));
  }

  private paintFound(st: PvpStatus) {
    const m = st.match!;
    this.body.add(cardShape(this, 700, 300, 24, C.goldSoft, C.sunShade, { shadow: 6 }).setPosition(W / 2, 500));
    this.body.add(text(this, W / 2, 400, '找到对手了！', 30, { display: true }));
    this.body.add(text(this, W / 2, 460, `${m.foe.name}  Lv${m.foe.level}　${tierLabel(tierById(m.foe.tier))}`, 24, { weight: 800 }));
    const t = text(this, W / 2, 510, '', 17, { color: C.muted });
    this.labels.push({ t, f: () => `${m.ready ? (m.foeReady ? '马上开打…' : '等对方点开始…') : '点「开始」进入战斗'}（${Math.max(0, Math.ceil((m.readyBy - Date.now()) / 1000))}s）` });
    this.body.add(t);
    if (!m.ready) this.body.add(new Button(this, W / 2 - 110, 580, {
      label: '开始！', kind: 'go', w: 200, h: 56, size: 22,
      onClick: async () => { try { await api.pvpReady(m.matchId); sfx.tap(); } catch (e) { toast(this, failMsg(e), 'bad'); } void this.refresh(); },
    }));
    this.body.add(new Button(this, m.ready ? W / 2 : W / 2 + 110, 580, {
      label: '不打了', kind: 'ghost', w: 200, h: 56, size: 20,
      onClick: async () => { try { await api.pvpLeave(m.matchId); } catch { /* gone */ } void this.refresh(); },
    }));
    this.tickLabels();
  }

  /* ---------------- fight-tab actions ---------------- */
  private async setMode(m: PvpMode) {
    try { this.status = await api.pvpSetMode(m); sfx.tap(); } catch (e) { toast(this, failMsg(e), 'bad'); }
    void this.paint();
  }
  private async queue(join: boolean) {
    try { this.status = await api.pvpQueue(join); } catch (e) { toast(this, failMsg(e), 'bad'); }
    void this.paint();
  }
  private async invite(p: PvpCard) {
    try { await api.pvpInvite(p.playerId); toast(this, `已邀请 ${p.name}`, 'ok'); } catch (e) { toast(this, failMsg(e), 'bad'); }
    void this.refresh();
  }
  /** 屏蔽 (both sides stop seeing each other) or 举报 with a fixed reason; no free text anywhere */
  private async more(p: PvpCard) {
    const i = await dialog(this, `${p.name}`, ['🚫 屏蔽', '⚠️ 举报', '取消'], { title: '更多' });
    if (i === 0) {
      const ok = await dialog(this, `屏蔽后你们互相看不到，也不能邀请对方。可以在「已屏蔽」里取消。`, ['屏蔽', '算了'], { title: `屏蔽 ${p.name}？` });
      if (ok !== 0) return;
      try { this.status = await api.pvpBlock(p.playerId, true); toast(this, '已屏蔽', 'ok'); } catch (e) { toast(this, failMsg(e), 'bad'); }
      void this.paint();
    } else if (i === 1) {
      const reasons: ['name' | 'spam' | 'afk', string][] = [['spam', '一直发邀请'], ['afk', '打一半挂机'], ['name', '名字不文明']];
      const j = await dialog(this, '为什么举报？', [...reasons.map(r => r[1]), '取消'], { title: `举报 ${p.name}` });
      if (j >= reasons.length) return;
      try { await api.pvpReport(p.playerId, reasons[j][0]); toast(this, '收到了，谢谢你告诉我们', 'ok'); } catch (e) { toast(this, failMsg(e), 'bad'); }
    }
  }

  /* ---------------- the honor shop ---------------- */
  private paintShop() {
    const s = S(), c = pvpCfg(), r = pvpOf(s);
    c.series.forEach((se, i) => this.body.add(new Button(this, W / 2 + (i - (c.series.length - 1) / 2) * 230, 280, {
      label: `${se.name} Lv${se.level}`, kind: this.series === se.n ? 'go' : 'ghost', w: 210, h: 44, size: 16,
      onClick: () => { this.series = se.n; void this.paint(); },
    })));
    const se = c.series.find(x => x.n === this.series)!;
    this.body.add(text(this, W / 2, 330, `这一套都要：冒险 Lv${se.level} · 段位 ${tierLabel(tierById(se.tier))}${se.wins ? ` · 赢 ${se.wins} 场（你赢了 ${r.wins} 场）` : ''}${se.redTier ? ` · 升红要 ${tierLabel(tierById(se.redTier))}` : ''}`, 15, { color: C.muted }));
    const wt = weaponType(s);
    const rows = Object.values(G().common.pvpShop).filter(x => x.series === se.n)
      .filter(x => x.slot !== 'weapon' || G().common.equipment[x.id]?.wtype === wt) // only the weapon this hero fights with
      .sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot));
    const owned = (id: string) => s.inventory.equipment.filter(e => e.base === id);
    const top = 356;
    this.lists.push(scrollList(this, rows, { x: W / 2 - 480, y: top, w: 960, h: 410 }, (row, i, list) => {
      const def = G().common.equipment[row.id], have = owned(row.id), why = pvpBuyProblem(s, row.id);
      const c0 = this.add.container(W / 2 - 480, top + i * 84); list.add(c0);
      c0.add(cardShape(this, 920, 76, 16, C.surface, C.line, { shadow: 3 }).setPosition(480, 38));
      c0.add(equipArt(this, 60, 38, row.id, 56));
      c0.add(text(this, 110, 24, def.name, 20, { weight: 800, align: 'left', color: qualityColor('orange') }).setOrigin(0, 0.5));
      c0.add(text(this, 110, 54, why ?? (have.length ? `已有 ${have.length} 件` : '可以兑换'), 14, { color: why ? C.coral : C.leaf, weight: 800, align: 'left', wrap: 470 }).setOrigin(0, 0.5));
      c0.add(new Button(this, 640, 38, { label: '看看', kind: 'ghost', w: 90, h: 42, size: 16, onClick: () => this.preview(row.id) }));
      c0.add(new Button(this, 780, 38, { label: `🏅 ${row.price}`, kind: why ? 'ghost' : 'go', w: 150, h: 46, size: 18, onClick: () => void this.buy(row.id, row.price, why) }));
      const up = have.find(e => e.quality !== 'red');
      if (row.redPrice && up) c0.add(new Button(this, 890, 38, { label: '升红', kind: pvpUpgradeProblem(s, up.uid) ? 'ghost' : 'alt', w: 70, h: 42, size: 15, onClick: () => void this.upgrade(up, row.redPrice) }));
    }, { key: 'shop' + se.n }));
  }
  /** the piece as it would come out of the shop */
  private preview(id: string) {
    const row = G().common.pvpShop[id];
    const e: EquipInstance = { uid: 'preview:' + id, base: id, quality: 'orange', enhance: 0, shop: true,
      affixes: Object.entries(row.affixes).map(([attr, value]) => ({ attr, value, locked: false })), sockets: row.slot === 'weapon' ? [] : [null] };
    showEquipCard(this, S(), e, seriesOf(id) ? '荣誉商店 · 词条固定，不能洗练、不能合成' : '', { quiet: true });
  }
  private async buy(id: string, price: number, why: string | null) {
    if (why) { toast(this, why, 'bad'); return; }
    const i = await dialog(this, `用 ${price} 荣誉兑换 ${G().common.equipment[id].name}？`, ['兑换', '算了']);
    if (i !== 0) return;
    const r = await tryAct<{ item: EquipInstance }>(this, 'pvp.buy', { id });
    if (!r || !this.sys.isActive()) return;
    sfx.good();
    showEquipCard(this, S(), r.item, '兑换成功！', { wear: true });
    void this.paint();
  }
  private async upgrade(e: EquipInstance, price: number) {
    const why = pvpUpgradeProblem(S(), e.uid);
    if (why) { toast(this, why, 'bad'); return; }
    const i = await dialog(this, `用 ${price} 荣誉把 ${G().common.equipment[e.base].name} 升成红色？会多一条属性。`, ['升红', '算了']);
    if (i !== 0) return;
    const r = await tryAct<{ item: EquipInstance }>(this, 'pvp.upgrade', { uid: e.uid });
    if (!r || !this.sys.isActive()) return;
    sfx.good();
    showEquipCard(this, S(), r.item, '升红成功！', { wear: true });
    void this.paint();
  }

  /* ---------------- after a fight ---------------- */
  private async showResult(res: ArenaResult) {
    const st = res.settle, head = res.result === 'win' ? '🎉 胜利！' : res.result === 'lose' ? '这次输了' : '平局';
    const lines = [WHY[res.why] ? WHY[res.why].replace(/[（）]/g, '') : ''];
    if (st) {
      if (st.honor) lines.push(`🏅 荣誉 +${st.honor}`);
      if (!st.scored) lines.push(st.why === 'same_foe' ? '今天和这位对手已经打过好几场，这场不计荣誉和段位分' : st.why === 'day_cap' ? '今天的荣誉拿满了，明天再来' : '今天这类对手的计分场次用完了，这场不计荣誉和段位分');
      const d = st.rating - st.ratingBefore;
      if (d) lines.push(`段位分 ${st.ratingBefore} → ${st.rating}（${d > 0 ? '+' : ''}${d}）`);
      if (st.tier !== st.tierBefore) lines.push(`段位 ${tierLabel(tierById(st.tierBefore))} → ${tierLabel(tierById(st.tier))}`);
      if (st.removed.length) lines.push(`段位不够了，${st.removed.length} 件 PvP 装备已脱下放回背包`);
    }
    await dialog(this, lines.filter(Boolean).join('\n') || '再接再厉！', ['好的'], { title: head });
  }
}

const SLOT_ORDER = ['weapon', 'head', 'body', 'hands', 'feet', 'acc'];
