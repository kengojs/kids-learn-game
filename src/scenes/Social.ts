/* Social hub: friends / leaderboard / party (online-server-spec §3.5). */
import Phaser from 'phaser';
import { C, W, Button, text, cardShape } from '../ui/kit';
import { enter, go, topBar, toast, askText, dialog, scrollList } from './common';
import { pkCfg, pkLeft, pkOf, pkOpen } from '../core/battle/pk';
import { day } from '../app';
import { api } from '../app';
import { ActionError, type PartyView, type PlayerCard, type RankBoard, type RankPage, type RankPeriod, type RankScope } from '../core/api/api';
import { cfg } from '../core/data/content';
import { S } from '../core/progress/save';
import { dungeonUnlocked } from '../core/progress/dungeon';
import { featureLockText, featureOpen } from '../core/progress/features';
import { getLiveSession } from './Boot';

type Tab = 'friends' | 'rank' | 'party';

export class SocialScene extends Phaser.Scene {
  constructor() { super('Social'); }
  private tab: Tab = 'friends';
  private body!: Phaser.GameObjects.Container;
  private party: PartyView | null = null;
  private unsub?: () => void;
  private tabsLayer!: Phaser.GameObjects.Container;
  /** the scroll lists of the tab on show: scrollList draws outside `body`, so paint() takes them down itself */
  private lists: { destroy(): void }[] = [];

  create(d: { tab?: Tab; board?: RankBoard } = {}) {
    enter(this);
    // Phaser calls no shutdown() method by itself: without this the push listener outlives the scene
    this.events.once('shutdown', () => this.shutdown());
    topBar(this, { label: '回村子', to: 'Hub' });
    this.tab = d.tab ?? 'friends';
    if (d.board) this.board = d.board;
    // 组队 opens with 地宫 and the PK board with PK (GDD §2.4): a closed one is not shown
    if (this.tab === 'party' && !dungeonUnlocked(S()) && !getLiveSession()?.getParty()) this.tab = 'friends'; // a 首领挑战 team shows even before 地宫
    if (this.board === 'pk' && !pkOpen(S())) this.board = 'dungeon';
    this.party = getLiveSession()?.getParty() ?? null;
    text(this, W / 2, 100, '👥 伙伴', 34, { display: true });
    // 实时 PK (GDD §12.3.5) opens with the PK feature
    if (featureOpen(S(), 'pk')) new Button(this, W / 2 + 420, 100, { label: '⚔️ 竞技场', kind: 'go', w: 180, h: 50, size: 20, onClick: () => go(this, 'Arena') });
    this.tabsLayer = this.add.container(0, 0);
    // a cream board behind the tab content (the lists and lobby sit on it, not straight on the picture)
    cardShape(this, 1040, 576, 24, C.surface, C.line, { shadow: 6 }).setPosition(W / 2, 494);
    this.body = this.add.container(0, 0);
    this.unsub = getLiveSession()?.onEvent(e => {
      if (e.type === 'party') { this.party = e.party; if (this.tab === 'party') this.paint(); }
      if (e.type === 'friends' && this.tab === 'friends') this.paint();
      // a fight start (`round`) is taken to Battle by the online overlay, wherever the player is
    }) ?? undefined;
    this.paint();
  }
  shutdown() { this.unsub?.(); }

  private async paint() {
    this.body.removeAll(true);
    for (const l of this.lists.splice(0)) l.destroy();
    this.tabsLayer.removeAll(true);
    const tabs: [Tab, string][] = [['friends', '好友'], ['rank', '排行榜'], ['party', '组队']];
    if (!dungeonUnlocked(S()) && !this.party) tabs.pop(); // 组队 opens with 地宫 (GDD §2.4); a 首领挑战 team (GDD §10.1.1) shows it too
    tabs.forEach(([id, label], i) => {
      this.tabsLayer.add(new Button(this, W / 2 - 220 + i * 220, 160, {
        label, kind: this.tab === id ? 'go' : 'ghost', w: 200, h: 48, size: 20,
        onClick: () => { this.tab = id; this.paint(); },
      }));
    });
    try {
      if (this.tab === 'friends') await this.paintFriends();
      else if (this.tab === 'rank') await this.paintRank();
      else await this.paintParty();
    } catch (e) {
      const msg = e instanceof ActionError ? (e.detail ?? e.code) : '加载失败';
      toast(this, msg, 'bad');
    }
  }

  private async paintFriends() {
    const list = await api.getFriends();
    this.body.add(new Button(this, W / 2, 220, {
      label: '➕ 按名字加好友', kind: 'go', w: 280, h: 50, size: 20,
      onClick: async () => {
        const name = await askText(this, '加好友', '', 8, { hint: '输入对方的勇者名字', placeholder: '名字' });
        if (!name?.trim()) return;
        try {
          await api.requestFriend(name.trim());
          toast(this, '申请已发出', 'ok');
          this.paint();
        } catch (e) {
          toast(this, e instanceof ActionError ? (e.detail ?? e.code) : '失败', 'bad');
        }
      },
    }));
    const rows: { kind: string; card: PlayerCard }[] = [
      ...list.incoming.map(c => ({ kind: 'in', card: c })),
      ...list.friends.map(c => ({ kind: 'friend', card: c })),
      ...list.outgoing.map(c => ({ kind: 'out', card: c })),
    ];
    if (!rows.length) {
      this.body.add(text(this, W / 2, 400, '还没有好友，去加一个吧', 22, { color: C.muted }));
      return;
    }
    this.lists.push(scrollList(this, rows, { x: W / 2 - 480, y: 260, w: 960, h: 480 }, (row, i, list) => {
      const layer = slot(this, list, W / 2 - 480, 260, i, 82);
      layer.add(cardShape(this, 920, 72, 18, C.surface, C.line, { shadow: 4 }).setPosition(480, 36));
      const dot = row.card.online ? 0x3ecf6a : 0xb0b8c0;
      layer.add(this.add.circle(60, 36, 10, dot));
      layer.add(text(this, 90, 36, `${row.card.name}  Lv${row.card.level}`, 22, { align: 'left', weight: 800 }).setOrigin(0, 0.5));
      if (row.kind === 'in') {
        layer.add(text(this, 420, 36, '想和你做好友', 16, { color: C.muted }).setOrigin(0, 0.5));
        layer.add(new Button(this, 700, 36, {
          label: '同意', kind: 'go', w: 100, h: 40, size: 16,
          onClick: async () => { try { await api.respondFriend(row.card.playerId, true); this.paint(); } catch (e) { toast(this, failMsg(e), 'bad'); } },
        }));
        layer.add(new Button(this, 820, 36, {
          label: '拒绝', kind: 'alt', w: 100, h: 40, size: 16,
          onClick: async () => { try { await api.respondFriend(row.card.playerId, false); this.paint(); } catch (e) { toast(this, failMsg(e), 'bad'); } },
        }));
      } else if (row.kind === 'friend') {
        // an online friend can be asked to a real-time PK (both need 接受 PK switched on; the server says why not)
        if (row.card.online && featureOpen(S(), 'pk')) layer.add(new Button(this, 700, 36, {
          label: '⚔️ PK', kind: 'alt', w: 100, h: 40, size: 16,
          onClick: async () => { try { await api.pvpInvite(row.card.playerId); toast(this, `已邀请 ${row.card.name}，等对方回应`, 'ok'); } catch (e) { toast(this, failMsg(e), 'bad'); } },
        }));
        layer.add(new Button(this, 820, 36, {
          label: '删除', kind: 'ghost', w: 100, h: 40, size: 16,
          onClick: async () => {
            const i = await dialog(this, `真的要和 ${row.card.name} 取消好友吗？`, ['删除', '算了']);
            if (i !== 0) return;
            try { await api.removeFriend(row.card.playerId); this.paint(); } catch (e) { toast(this, failMsg(e), 'bad'); }
          },
        }));
      } else {
        layer.add(text(this, 820, 36, '已发出', 16, { color: C.muted }));
      }
    }));
    void list;
  }

  private board: RankBoard = 'dungeon';
  private period: RankPeriod = 'all';
  private scope: RankScope = 'all';

  private async paintRank() {
    const page = await api.getRank(this.board, this.period, this.scope);
    // 地宫最高层 (highest floor cleared), and 无尽 shown floor by floor (floors differ in level): each floor's top 3
    const boards: [RankBoard, string][] = [['dungeon', '🏰 地宫最高层'], ['endless', '♾️ 无尽每层'], ['pk', '⚔️ PK 挑战']];
    if (!pkOpen(S())) boards.pop(); // the PK board opens with its book (GDD §2.4)
    const periods: [RankPeriod, string][] = [['day', '今天'], ['all', '总榜']];
    const scopes: [RankScope, string][] = [['all', '全服'], ['friends', '好友']];
    // the filter row sits inside the board (x 120–1160, top 206)
    let x = 200;
    for (const [id, label] of boards) {
      this.body.add(new Button(this, x, 252, {
        label, kind: this.board === id ? 'go' : 'ghost', w: 150, h: 40, size: 15,
        onClick: () => { this.board = id; this.paint(); },
      }));
      x += 158;
    }
    x = 700;
    for (const [id, label] of periods) {
      this.body.add(new Button(this, x, 252, {
        label, kind: this.period === id ? 'go' : 'ghost', w: 100, h: 40, size: 16,
        onClick: () => { this.period = id; this.paint(); },
      }));
      x += 110;
    }
    x = 950;
    for (const [id, label] of scopes) {
      this.body.add(new Button(this, x, 252, {
        label, kind: this.scope === id ? 'go' : 'ghost', w: 100, h: 40, size: 16,
        onClick: () => { this.scope = id; this.paint(); },
      }));
      x += 110;
    }
    if (page.floors) { this.paintEndless(page); return; }
    if (this.board === 'pk') { this.paintPk(page); return; }
    const rows = page.rows;
    if (!rows.length) this.body.add(text(this, W / 2, 460, '还没有人上榜，去地宫闯一闯吧', 22, { color: C.muted }));
    this.lists.push(scrollList(this, rows, { x: W / 2 - 480, y: 290, w: 960, h: 370 }, (row, i, list) => {
      const layer = slot(this, list, W / 2 - 480, 290, i, 64);
      layer.add(cardShape(this, 920, 56, 14, C.surface, C.line, { shadow: 2 }).setPosition(480, 28));
      layer.add(text(this, 50, 28, `#${row.rank}`, 20, { weight: 800 }).setOrigin(0, 0.5));
      layer.add(text(this, 140, 28, `${row.player.name}  Lv${row.player.level}`, 20, { align: 'left' }).setOrigin(0, 0.5));
      layer.add(text(this, 860, 28, String(row.value), 22, { weight: 800, color: C.dust }).setOrigin(1, 0.5));
    }));
    this.paintMeRow(page);
  }

  /** the PK 挑战榜 (battle/pk.ts): points, highest first, then players with none yet (rank 0) so there is always someone to
      fight; each row other than mine has a 挑战 button. The fight is against a copy of that player run by the game: its
      hero casts its strongest skill every turn and its 首发 pet fights beside it. A win adds points; a loss takes none. */
  private paintPk(page: RankPage) {
    const s = S(), open = pkOpen(s), left = pkLeft(s, day()), me = page.me?.player.playerId ?? getLiveSession()?.getUserId() ?? '';
    const tip = open ? `对手由电脑操控：每回合放最强技能，带着它的首发宠物 · 赢了加积分，输了不扣分 · 今天还能挑战 ${left} / ${pkCfg().dailyMax} 次`
      : featureLockText('pk');
    this.body.add(text(this, W / 2, 292, tip, 15, { color: C.muted }));
    const rows = page.rows;
    if (!rows.length) this.body.add(text(this, W / 2, 460, '还没有可以挑战的勇者', 22, { color: C.muted }));
    this.lists.push(scrollList(this, rows, { x: W / 2 - 480, y: 312, w: 960, h: 350 }, (row, i, list) => {
      const layer = slot(this, list, W / 2 - 480, 312, i, 64);
      layer.add(cardShape(this, 920, 56, 14, C.surface, C.line, { shadow: 2 }).setPosition(480, 28));
      layer.add(text(this, 50, 28, row.rank ? `#${row.rank}` : '—', 20, { weight: 800 }).setOrigin(0, 0.5));
      layer.add(text(this, 140, 28, `${row.player.name}  Lv${row.player.level}`, 20, { align: 'left' }).setOrigin(0, 0.5));
      layer.add(text(this, 720, 28, row.rank ? `${row.value} 分` : '新挑战者', 20, { weight: 800, color: C.dust }).setOrigin(1, 0.5));
      if (row.player.playerId === me) { layer.add(text(this, 830, 28, '我', 18, { weight: 800 })); return; }
      layer.add(new Button(this, 830, 28, {
        label: '⚔️ 挑战', kind: open && left > 0 ? 'go' : 'ghost', w: 120, h: 42, size: 17,
        onClick: () => void this.challengePk(row.player.playerId, row.player.name),
      }));
    }));
    // my row: points and wins / losses (from my own save)
    const y = 700, rec = pkOf(s);
    this.body.add(cardShape(this, 960, 56, 14, C.goldSoft, C.sunShade, { shadow: 4 }).setPosition(W / 2, y));
    this.body.add(text(this, W / 2 - 400, y, `我  ${page.me ? `#${page.me.rank}` : '还没上榜'}  ·  ${rec.wins} 胜 ${rec.losses} 负`, 20, { weight: 800, align: 'left' }).setOrigin(0, 0.5));
    this.body.add(text(this, W / 2 + 400, y, `${rec.score} 分`, 22, { weight: 800 }).setOrigin(1, 0.5));
  }
  private async challengePk(id: string, name: string) {
    const s = S();
    if (!pkOpen(s)) { toast(this, featureLockText('pk'), 'info'); return; }
    if (pkLeft(s, day()) <= 0) { toast(this, `今天的 ${pkCfg().dailyMax} 次 PK 用完了，明天再来`, 'info'); return; }
    const i = await dialog(this, `挑战 ${name}？\n对手是电脑操控的分身：每回合都放最强的技能，还带着首发宠物。\n双方都满血开打，不能喝药水。赢了加 PK 积分，输了不扣分。`, ['开打！', '算了'], { title: '⚔️ PK 挑战' });
    if (i === 0) go(this, 'Battle', { pk: id });
  }

  /** the 无尽 board: one row per floor (highest first) with its top 3 and the waves each beat; my best floor below */
  private paintEndless(page: RankPage) {
    const floors = page.floors ?? [], medal = ['🥇', '🥈', '🥉'];
    if (!floors.length) this.body.add(text(this, W / 2, 460, '还没有人上榜，去地宫无尽模式打一打吧', 22, { color: C.muted }));
    this.lists.push(scrollList(this, floors, { x: W / 2 - 480, y: 290, w: 960, h: 370 }, (f, i, list) => {
      const layer = slot(this, list, W / 2 - 480, 290, i, 64);
      const mineHere = !!f.me && f.rows.some(r => r.player.playerId === f.me!.player.playerId);
      layer.add(cardShape(this, 920, 56, 14, mineHere ? C.goldSoft : C.surface, mineHere ? C.sunShade : C.line, { shadow: 2 }).setPosition(480, 28));
      layer.add(text(this, 40, 28, `第 ${f.floor} 层`, 19, { weight: 800 }).setOrigin(0, 0.5));
      f.rows.forEach((r, k) => {
        layer.add(text(this, 160 + k * 255, 28, `${medal[k] ?? '#' + r.rank} ${r.player.name}  ${r.value} 波`, 17, { align: 'left' }).setOrigin(0, 0.5));
      });
    }));
    const me = page.me, y = 700;
    this.body.add(cardShape(this, 960, 56, 14, C.goldSoft, C.sunShade, { shadow: 4 }).setPosition(W / 2, y));
    if (me && page.meFloor) {
      this.body.add(text(this, W / 2 - 400, y, `我  第 ${page.meFloor} 层  #${me.rank}  ${me.player.name}`, 20, { weight: 800, align: 'left' }).setOrigin(0, 0.5));
      this.body.add(text(this, W / 2 + 400, y, `${me.value} 波`, 22, { weight: 800 }).setOrigin(1, 0.5));
    } else this.body.add(text(this, W / 2, y, '我还没有无尽成绩（打退 1 波就上榜）', 18, { color: C.muted }));
  }

  private paintMeRow(page: RankPage) {
    const me = page.me;
    const y = 700;
    this.body.add(cardShape(this, 960, 56, 14, C.goldSoft, C.sunShade, { shadow: 4 }).setPosition(W / 2, y));
    if (me) {
      this.body.add(text(this, W / 2 - 400, y, `我  #${me.rank}  ${me.player.name}`, 20, { weight: 800, align: 'left' }).setOrigin(0, 0.5));
      this.body.add(text(this, W / 2 + 400, y, String(me.value), 22, { weight: 800 }).setOrigin(1, 0.5));
    } else {
      this.body.add(text(this, W / 2, y, '我还没有上榜（成绩为 0 不上榜）', 18, { color: C.muted }));
    }
  }

  private async paintParty() {
    if (this.party && this.party.state !== 'over') {
      await this.paintLobby(this.party);
      return;
    }
    // party-dungeon-spec §7: dungeon-only — one create button, no region battles
    const dgOpen = dungeonUnlocked(S());
    this.body.add(text(this, W / 2, 260, '先建队，再选挑战哪一层地宫', 18, { color: C.muted }));
    this.body.add(cardShape(this, 720, 140, 22, C.surface, C.line, { shadow: 6 }).setPosition(W / 2, 400));
    this.body.add(text(this, W / 2, 370,
      '🏰 组队挑战地宫',
      26, { display: true, color: dgOpen ? C.ink : C.muted }));
    this.body.add(text(this, W / 2, 410, '按队伍最低可达层选关 · 最多五人', 16, { color: C.muted }));
    this.body.add(new Button(this, W / 2, 460, {
      label: '建队', kind: dgOpen ? 'go' : 'ghost', w: 220, h: 56, size: 22,
      onClick: async () => {
        if (!dgOpen) { toast(this, featureLockText('dungeon'), 'info'); return; }
        try {
          this.party = await api.createDungeonParty();
          toast(this, '地宫队伍建好了', 'ok');
          this.paint();
        } catch (e) { toast(this, failMsg(e), 'bad'); }
      },
    }));
  }

  private async paintLobby(p: PartyView) {
    const title = `${p.battle.name} · ${p.state === 'lobby' ? '准备中' : '战斗中'}`;
    this.body.add(text(this, W / 2, 236, title, 24, { display: true }));
    const myId = getLiveSession()?.getUserId() ?? '';
    const host = p.hostId === myId;
    if (p.battle.kind === 'dungeon') {
      const { floor, maxFloor } = p.battle;
      if (host && p.state === 'lobby') {
        this.body.add(text(this, W / 2 - 200, 278, `挑战：第 ${floor} 层`, 18, { weight: 800 }).setOrigin(0, 0.5));
        this.body.add(new Button(this, W / 2 + 20, 278, {
          label: '‹', kind: floor <= 1 ? 'ghost' : 'alt', w: 48, h: 40, size: 20,
          onClick: async () => {
            if (floor <= 1) return;
            try { this.party = await api.setPartyFloor(p.id, floor - 1); this.paint(); }
            catch (e) { toast(this, failMsg(e), 'bad'); }
          },
        }));
        this.body.add(new Button(this, W / 2 + 80, 278, {
          label: '›', kind: floor >= maxFloor ? 'ghost' : 'alt', w: 48, h: 40, size: 20,
          onClick: async () => {
            if (floor >= maxFloor) return;
            try { this.party = await api.setPartyFloor(p.id, floor + 1); this.paint(); }
            catch (e) { toast(this, failMsg(e), 'bad'); }
          },
        }));
        this.body.add(new Button(this, W / 2 + 190, 278, {
          label: '最高层', kind: floor >= maxFloor ? 'ghost' : 'go', w: 120, h: 40, size: 16,
          onClick: async () => {
            if (floor >= maxFloor) return;
            try { this.party = await api.setPartyFloor(p.id, maxFloor); this.paint(); }
            catch (e) { toast(this, failMsg(e), 'bad'); }
          },
        }));
      } else {
        const tip = host ? '' : '（队长选）';
        this.body.add(text(this, W / 2, 278, `挑战：第 ${floor} 层${tip}`, 18, { color: C.muted }));
      }
    }
    if (p.battle.kind === 'boss') {
      // 首领挑战 (GDD §10.1.1): the boss and tier were picked on the 首领挑战 page; every member needs that tier open
      this.body.add(text(this, W / 2, 278, '每个队员都要已经打开这个难度 · 首领和单人一样强，人越多帮手越多', 16, { color: C.muted }));
    }
    const max = cfg().partyMax ?? 5;
    this.body.add(text(this, W / 2, 312, `人数 ${p.members.length}/${max}`, 16, { color: C.muted }));
    // members in a scroll list so 5 fit without stretching the panel
    this.lists.push(scrollList(this, p.members, { x: W / 2 - 420, y: 330, w: 720, h: 310 }, (m, i, list) => {
      const layer = slot(this, list, W / 2 - 420, 330, i, 60);
      layer.add(cardShape(this, 680, 52, 14, C.surface, C.line).setPosition(360, 26));
      const dot = m.connected ? 0x3ecf6a : 0xb0b8c0;
      layer.add(this.add.circle(40, 26, 8, dot));
      layer.add(text(this, 70, 26, `${m.player.name}${m.player.playerId === p.hostId ? '（队长）' : ''}  ${m.ready ? '✓ 准备好了' : '还没准备'}`, 17, { align: 'left' }).setOrigin(0, 0.5));
    }));

    this.body.add(new Button(this, W / 2 - 280, 700, {
      label: p.members.find(m => m.player.playerId === myId)?.ready ? '取消准备' : '准备好了',
      kind: 'alt', w: 200, h: 52, size: 18,
      onClick: async () => {
        const ready = !p.members.find(m => m.player.playerId === myId)?.ready;
        try { await api.setReady(p.id, ready); } catch (e) { toast(this, failMsg(e), 'bad'); }
      },
    }));
    if (host) {
      this.body.add(new Button(this, W / 2, 700, {
        label: '邀请好友', kind: 'go', w: 200, h: 52, size: 18,
        onClick: async () => {
          try {
            const fl = await api.getFriends();
            // friends already in this team are not offered again
            const online = fl.friends.filter(f => f.online && !p.members.some(m => m.player.playerId === f.playerId));
            if (!online.length) { toast(this, '没有可以邀请的在线好友', 'info'); return; }
            const picked = await pickOnlineFriend(this, online);
            if (!picked) return;
            await api.inviteToParty(p.id, picked.playerId);
            toast(this, '邀请已发出', 'ok');
          } catch (e) { toast(this, failMsg(e), 'bad'); }
        },
      }));
      this.body.add(new Button(this, W / 2 + 280, 700, {
        label: '开打', kind: 'go', w: 200, h: 52, size: 18,
        onClick: async () => {
          try {
            await api.startParty(p.id);
            getLiveSession()?.setPartyLocked(true);
          } catch (e) { toast(this, failMsg(e), 'bad'); }
        },
      }));
    }
    this.body.add(new Button(this, W / 2 + 430, 244, {
      label: '离开', kind: 'ghost', w: 120, h: 44, size: 16,
      onClick: async () => {
        try {
          await api.leaveParty(p.id);
          this.party = null;
          this.paint();
        } catch (e) { toast(this, failMsg(e), 'bad'); }
      },
    }));
  }
}

/** one row of a scrollList: scrollList draws in screen space, so each row sits at its own slot inside the view */
function slot(scene: Phaser.Scene, list: Phaser.GameObjects.Container, x: number, y: number, i: number, step: number) {
  const c = scene.add.container(x, y + i * step);
  list.add(c);
  return c;
}

function failMsg(e: unknown) { return e instanceof ActionError ? (e.detail ?? e.code) : '失败'; }

/** scrollable friend picker — lists every online friend (party-dungeon-spec §3) */
function pickOnlineFriend(scene: Phaser.Scene, online: PlayerCard[]): Promise<PlayerCard | null> {
  return new Promise(resolve => {
    const shade = scene.add.rectangle(W / 2, 400, W, 800, 0x17323a, 0.45).setInteractive().setDepth(2000);
    const box = scene.add.container(W / 2, 400).setDepth(2001);
    box.add(cardShape(scene, 640, 520, 28, C.surface, C.line, { shadow: 14, wood: true }));
    box.add(text(scene, 0, -220, '邀请谁？', 28, { display: true }));
    const list = scrollList(scene, online, { x: W / 2 - 280, y: 220, w: 560, h: 340 }, (f, i, layer) => {
      const row = scene.add.container(W / 2 - 280, 220 + i * 64);
      layer.add(row);
      row.add(cardShape(scene, 520, 56, 14, C.surface, C.line).setPosition(280, 28));
      row.add(text(scene, 40, 28, `${f.name}  Lv${f.level}`, 20, { align: 'left', weight: 800 }).setOrigin(0, 0.5));
      row.add(new Button(scene, 460, 28, {
        label: '邀请', kind: 'go', w: 100, h: 40, size: 16,
        onClick: () => { list.destroy(); shade.destroy(); box.destroy(); resolve(f); },
      }));
    }, { depth: 2002 });
    box.add(new Button(scene, 0, 220, {
      label: '取消', kind: 'alt', w: 200, h: 52, size: 18,
      onClick: () => { list.destroy(); shade.destroy(); box.destroy(); resolve(null); },
    }));
  });
}

