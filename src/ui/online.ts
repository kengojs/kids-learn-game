/* Full-screen offline mask and kick dialog above every scene (online-server-spec §1.2). Subscribes to OnlineSession. */
import Phaser from 'phaser';
import { C, W, H, Button, text, cardShape } from './kit';
import { RES } from './hdart';
import type { OnlineSession, OnlineState } from '../core/progress/online';

export interface OnlineUiHandle { destroy(): void }

/** mount a always-on Phaser scene that paints the offline / kicked / update overlays */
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
  private spinTimer: Phaser.Time.TimerEvent | null = null;
  private unsub: (() => void) | null = null;
  constructor(private session: OnlineSession, private onRelogin: () => void) {
    super({ key: 'OnlineOverlay' });
  }
  create() {
    if (RES !== 1) this.cameras.main.setZoom(RES).centerOn(W / 2, H / 2);
    this.unsub = this.session.subscribe(s => this.paint(s));
  }
  shutdown() { this.unsub?.(); this.unsub = null; }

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
