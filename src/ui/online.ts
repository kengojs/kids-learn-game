/* Full-screen offline mask, kick dialog, and party invites above every scene (online-server-spec §1.2 / §3.5). */
import Phaser from 'phaser';
import { C, W, H, Button, text, cardShape } from './kit';
import { RES } from './hdart';
import type { OnlineSession, OnlineState } from '../core/progress/online';
import type { ServerEvent } from '../core/api/api';
import { api } from '../app';
import { go, toast } from '../scenes/common';
import { ActionError } from '../core/api/api';
import { faceArt } from './faces';

export interface OnlineUiHandle { destroy(): void }

/** mount a always-on Phaser scene that paints the offline / kicked / update overlays and party invites */
export function mountOnlineUi(game: Phaser.Game, session: OnlineSession, opts: { onRelogin: () => void }): OnlineUiHandle {
  const key = 'OnlineOverlay';
  if (game.scene.getScene(key)) {
    game.scene.remove(key);
  }
  const scene = new OnlineOverlayScene(session, opts.onRelogin);
  game.scene.add(key, scene, true);
  return {
    destroy() {
      if (game.scene.getScene(key)) game.scene.remove(key);
    },
  };
}

class OnlineOverlayScene extends Phaser.Scene {
  private root: Phaser.GameObjects.Container | null = null;
  private inviteLayer: Phaser.GameObjects.Container | null = null;
  private spinTimer: Phaser.Time.TimerEvent | null = null;
  private unsub: (() => void) | null = null;
  private unsubEv: (() => void) | null = null;
  private inviteQueue: Extract<ServerEvent, { type: 'invite' }>[] = [];
  private showingInvite = false;
  /** 实时 PK: the invite card on show, and the match this overlay already took the player to */
  private pvpInviteLayer: Phaser.GameObjects.Container | null = null;
  private pvpInviteId = '';
  private pvpTaken = '';

  constructor(private session: OnlineSession, private onRelogin: () => void) {
    super({ key: 'OnlineOverlay' });
  }
  create() {
    if (RES !== 1) this.cameras.main.setZoom(RES).centerOn(W / 2, H / 2);
    this.unsub = this.session.subscribe(s => this.paint(s));
    this.paintPartyStrip();
    this.unsubEv = this.session.onEvent(e => {
      if (e.type === 'party') this.paintPartyStrip();
      if (e.type === 'invite') {
        this.inviteQueue.push(e);
        void this.showNextInvite();
      }
      if (e.type === 'round') {
        // a party fight started (or goes on) and this player is not on it: take them there from any scene
        const battle = this.game.scene.getScene('Battle') as (Phaser.Scene & { isPartyFight?: (id: string) => boolean }) | null;
        if (!battle?.isPartyFight?.(e.partyId)) {
          this.session.setPartyLocked(true);
          const active = this.game.scene.getScenes(true).find(s => s.scene.key !== 'OnlineOverlay');
          if (active) go(active, 'Battle', { party: true, partyId: e.partyId });
        }
      }
      if (e.type.startsWith('pvp')) this.onPvp(e);
      if (e.type === 'end') {
        // party fight settled: Battle scene listens too; if nobody is in Battle, go to BattleEnd
        const battle = this.game.scene.getScene('Battle');
        if (!battle || !battle.sys.isActive()) {
          const mine = e.mine;
          const r = mine.result as {
            won?: boolean; gains?: unknown; vit?: unknown; advanced?: boolean;
            floor?: number; fight?: number; fights?: number;
            next?: { fight: number; fights: number } | null;
            floorReward?: { name: string; emoji: string; gains: unknown } | null;
            boss?: { tier: number; first: boolean; nextOpen: boolean };
          };
          const party = this.session.getParty();
          if (!r?.next) this.session.setPartyLocked(false);
          go(this, 'BattleEnd', {
            win: e.result === 'win',
            gains: r?.gains ?? undefined,
            vit: r?.vit,
            battle: '',
            advanced: !!r?.advanced,
            answered: 0,
            correct: 0,
            partyFloor: r?.floor,
            partyFight: r?.fight,
            partyFights: r?.fights,
            partyNext: r?.next ?? null,
            partyFloorReward: r?.floorReward ?? null,
            boss: party?.battle.kind === 'boss' ? { ...(r?.boss ?? { tier: party.battle.tier, first: false, nextOpen: false }), battle: party.battle.battleId, party: true } : undefined,
          });
        }
      }
    });
  }
  shutdown() {
    this.unsub?.(); this.unsub = null;
    this.unsubEv?.(); this.unsubEv = null;
  }

  private activeScene() { return this.game.scene.getScenes(true).find(s => s.scene.key !== 'OnlineOverlay'); }

  /** 统一组队 (2026-12-12): while in a team, a small bar at the top of every screen — where the team goes, and each
      member's 头像 (👑 = host, faded = offline). Tapping it opens the team page (not during a fight). */
  private partyStrip: Phaser.GameObjects.Container | null = null;
  private paintPartyStrip() {
    this.partyStrip?.destroy(true); this.partyStrip = null;
    const p = this.session.getParty();
    if (!p) return;
    const name = p.battle.kind === 'open' ? '等队长选地方' : p.battle.name.replace(/^👥\s*/, '');
    const label = text(this, 0, 0, `👥 ${name.length > 14 ? name.slice(0, 13) + '…' : name}${p.state === 'fighting' ? ' · 战斗中' : ''}`, 15, { weight: 900 }).setOrigin(0, 0.5);
    const n = p.members.length, step = 40, w = 24 + label.width + 14 + n * step;
    const c = this.add.container(W / 2, 22).setDepth(9000);
    const bg = cardShape(this, w, 40, 20, C.surface, C.leaf, { shadow: 4, strokeW: 3 });
    c.add(bg);
    label.setX(-w / 2 + 14); c.add(label);
    p.members.forEach((m, i) => {
      const x = -w / 2 + 14 + label.width + 14 + i * step + step / 2;
      const f = faceArt(this, x, 0, m.player.face, 32, m.player.avatar).setAlpha(m.connected ? 1 : 0.45);
      c.add(f);
      if (m.player.playerId === p.hostId) c.add(text(this, x + 12, -14, '👑', 12));
    });
    const hit = this.add.rectangle(0, 0, w, 40, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
    hit.on('pointerup', () => {
      const a = this.activeScene();
      if (a && a.scene.key !== 'Battle' && a.scene.key !== 'Social') go(a, 'Social', { tab: 'party' });
    });
    c.add(hit);
    this.partyStrip = c;
  }

  /** 实时 PK pushes (GDD §12.3.5): the invite card, 找到对手 → the arena's 开始 card, the first round → the fight,
      and a result while not in the fight → the arena */
  private onPvp(e: ServerEvent) {
    if (e.type === 'pvpInvite') { this.showPvpInvite(e.invite); return; }
    if (e.type === 'pvpInviteGone' && e.inviteId === this.pvpInviteId) {
      this.pvpInviteLayer?.destroy(true); this.pvpInviteLayer = null; this.pvpInviteId = '';
      return;
    }
    const active = this.activeScene();
    if (!active) return;
    if (e.type === 'pvpMatch' && e.match?.state === 'found' && active.scene.key !== 'Arena' && active.scene.key !== 'Battle') { go(active, 'Arena'); return; }
    if (e.type === 'pvpRound') {
      const battle = this.game.scene.getScene('Battle') as (Phaser.Scene & { isPvpFight?: (id: string) => boolean }) | null;
      if (battle?.isPvpFight?.(e.matchId) || this.pvpTaken === e.matchId) return;
      this.pvpTaken = e.matchId;
      go(active, 'Battle', { pvp: e.matchId, pvpRound: e });
      return;
    }
    if (e.type === 'pvpEnd') {
      const battle = this.game.scene.getScene('Battle') as (Phaser.Scene & { isPvpFight?: (id: string) => boolean }) | null;
      if (battle?.isPvpFight?.(e.matchId)) return; // the fight shows it
      go(active, 'Arena', { result: { result: e.result, why: e.why, settle: e.settle } });
    }
  }

  /** someone asks for a PK: their name, level and 段位, a countdown, 接受 / 不了. Only one at a time can come
      (the server turns a second inviter away as 对方正忙) */
  private showPvpInvite(inv: { inviteId: string; from: { name: string; level: number; tier: string }; expiresAt: number }) {
    this.pvpInviteLayer?.destroy(true);
    const layer = this.add.container(0, 0).setDepth(11000);
    this.pvpInviteLayer = layer; this.pvpInviteId = inv.inviteId;
    const close = () => { layer.destroy(true); if (this.pvpInviteLayer === layer) { this.pvpInviteLayer = null; this.pvpInviteId = ''; } };
    layer.add(this.add.rectangle(W / 2, H / 2, W, H, 0x17323a, 0.55).setInteractive());
    layer.add(cardShape(this, 720, 300, 28, C.surface, C.line, { shadow: 14, wood: true }).setPosition(W / 2, H / 2));
    layer.add(text(this, W / 2, H / 2 - 90, '⚔️ PK 邀请', 30, { display: true }));
    layer.add(text(this, W / 2, H / 2 - 40, `${inv.from.name}（Lv${inv.from.level}）想和你实时 PK`, 22, { weight: 800 }));
    const left = text(this, W / 2, H / 2 + 4, '', 17, { color: C.muted });
    layer.add(left);
    const tick = () => {
      const n = Math.max(0, Math.ceil((inv.expiresAt - Date.now()) / 1000));
      if (left.active) left.setText(`${n} 秒内回答，不回答就算不去`);
      if (n <= 0) close();
    };
    tick();
    const timer = this.time.addEvent({ delay: 500, loop: true, callback: () => { if (!layer.active) { timer.remove(false); return; } tick(); } });
    layer.add(new Button(this, W / 2 - 130, H / 2 + 90, {
      label: '接受', kind: 'go', w: 220, h: 56, size: 22,
      onClick: async () => {
        close();
        try { await api.pvpAnswerInvite(inv.inviteId, true); } catch (err) { toast(this, err instanceof ActionError ? (err.detail ?? err.code) : '没连上', 'bad'); }
      },
    }));
    layer.add(new Button(this, W / 2 + 130, H / 2 + 90, {
      label: '不了', kind: 'alt', w: 220, h: 56, size: 22,
      onClick: async () => { close(); try { await api.pvpAnswerInvite(inv.inviteId, false); } catch { /* gone */ } },
    }));
  }

  private async showNextInvite() {
    if (this.showingInvite || !this.inviteQueue.length) return;
    this.showingInvite = true;
    const e = this.inviteQueue.shift()!;
    this.inviteLayer?.destroy(true);
    const layer = this.add.container(0, 0).setDepth(11000);
    this.inviteLayer = layer;
    layer.add(this.add.rectangle(W / 2, H / 2, W, H, 0x17323a, 0.55).setInteractive());
    layer.add(cardShape(this, 720, 280, 28, C.surface, C.line, { shadow: 14, wood: true }).setPosition(W / 2, H / 2));
    const battleName = e.party.battle.name;
    layer.add(text(this, W / 2, H / 2 - 70, `${e.from.name} 邀请你一起打`, 28, { display: true }));
    layer.add(text(this, W / 2, H / 2 - 20, battleName, 22, { color: C.muted, wrap: 600 }));
    await new Promise<void>(resolve => {
      layer.add(new Button(this, W / 2 - 130, H / 2 + 70, {
        label: '一起去', kind: 'go', w: 220, h: 56, size: 22,
        onClick: async () => {
          try {
            await api.answerInvite(e.inviteId, true);
            toast(this, '已加入队伍', 'ok');
            const active = this.game.scene.getScenes(true).find(s => s.scene.key !== 'OnlineOverlay');
            if (active) go(active, 'Social', { tab: 'party' });
          } catch (err) {
            const msg = err instanceof ActionError ? (err.detail ?? err.code) : '加入失败';
            toast(this, msg, 'bad');
          }
          layer.destroy(true);
          if (this.inviteLayer === layer) this.inviteLayer = null;
          resolve();
        },
      }));
      layer.add(new Button(this, W / 2 + 130, H / 2 + 70, {
        label: '下次吧', kind: 'alt', w: 220, h: 56, size: 22,
        onClick: async () => {
          try { await api.answerInvite(e.inviteId, false); } catch { /* ignore */ }
          layer.destroy(true);
          if (this.inviteLayer === layer) this.inviteLayer = null;
          resolve();
        },
      }));
    });
    this.showingInvite = false;
    void this.showNextInvite();
  }

  private paint(s: OnlineState) {
    this.root?.destroy(true);
    this.root = null;
    this.spinTimer?.remove();
    this.spinTimer = null;
    if (s.kind === 'ready') {
      if (s.acting) this.paintActing();
      return;
    }

    const layer = this.add.container(0, 0).setDepth(10000);
    this.root = layer;

    if (s.kind === 'offline') {
      const shade = this.add.rectangle(W / 2, H / 2, W, H, 0x17323a, 0.72).setInteractive();
      layer.add(shade);
      layer.add(cardShape(this, 720, 200, 28, C.surface, C.line, { shadow: 14, wood: true }).setPosition(W / 2, H / 2));
      layer.add(text(this, W / 2, H / 2 - 24, '网络断开了', 34, { display: true }));
      layer.add(text(this, W / 2, H / 2 + 30, '正在重新连接…暂时不能继续冒险', 20, { color: C.muted }));
      return;
    }

    if (s.kind === 'kicked') {
      const shade = this.add.rectangle(W / 2, H / 2, W, H, 0x17323a, 0.72).setInteractive();
      layer.add(shade);
      layer.add(cardShape(this, 760, 280, 28, C.surface, C.line, { shadow: 14, wood: true }).setPosition(W / 2, H / 2));
      const elsewhere = (s.authCode ?? 'kicked') === 'kicked';
      layer.add(text(this, W / 2, H / 2 - 60, elsewhere ? '账号已在别处登录' : '登录已过期', 32, { display: true }));
      layer.add(text(this, W / 2, H / 2 - 10, elsewhere ? '你的账号在另一台设备上登录了' : '请重新登录后继续冒险，你的进度都还在。', 20, { color: C.muted, wrap: 640 }));
      layer.add(new Button(this, W / 2, H / 2 + 70, {
        label: '重新登录', kind: 'go', w: 240, h: 60, size: 22,
        onClick: () => this.onRelogin(),
      }));
      return;
    }

    if (s.kind === 'client_too_old' || s.kind === 'save_too_new') {
      const shade = this.add.rectangle(W / 2, H / 2, W, H, 0x17323a, 0.72).setInteractive();
      layer.add(shade);
      const title = s.kind === 'client_too_old' ? '请更新游戏' : '这个存档来自更新版本的游戏';
      const body = s.kind === 'client_too_old'
        ? '这个版本太旧了，更新后再来玩吧。你的进度都还在。'
        : '请先把游戏更新到最新版本再玩，你的进度都还在。';
      layer.add(cardShape(this, 760, 220, 28, C.surface, C.line, { shadow: 14, wood: true }).setPosition(W / 2, H / 2));
      layer.add(text(this, W / 2, H / 2 - 40, title, 32, { display: true }));
      layer.add(text(this, W / 2, H / 2 + 30, body, 20, { color: C.muted, wrap: 640 }));
    }
  }

  /** an action is on its way to the server: swallow clicks (no double taps); a small spinner only if it takes a while */
  private paintActing() {
    const layer = this.add.container(0, 0).setDepth(10000);
    this.root = layer;
    layer.add(this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.001).setInteractive());
    this.spinTimer = this.time.delayedCall(400, () => {
      this.spinTimer = null;
      if (this.root !== layer) return;
      const ring = this.add.arc(W - 56, H - 56, 22, 20, 320, false).setStrokeStyle(6, C.gold, 1).setClosePath(false);
      ring.isFilled = false;
      layer.add(ring);
      this.tweens.add({ targets: ring, angle: 360, duration: 800, repeat: -1 });
    });
  }
}
