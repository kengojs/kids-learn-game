/* Pieces shared by every screen: the farm backdrop, the top bar with a back button, the header pills. */
import Phaser from 'phaser';
import { C, W, H, Button, text, roundRect, art } from '../ui/kit';
import { progress, save } from '../core/save';
import { stopVoice } from '../core/audio';
import { U } from '../core/rules';

export function backdrop(scene: Phaser.Scene) {
  const g = scene.add.graphics();
  g.fillGradientStyle(C.skyTop, C.skyTop, C.skyBot, C.skyBot, 1).fillRect(0, 0, W, H);
  g.fillStyle(0xffd84d, 0.25).fillCircle(W - 120, 96, 62).fillStyle(0xffd84d, 1).fillCircle(W - 120, 96, 44);
  g.fillStyle(C.hill1, 1).fillEllipse(W * 0.22, H + 60, W * 0.9, 380);
  g.fillStyle(C.hill2, 1).fillEllipse(W * 0.8, H + 90, W * 1.0, 400);
  g.setDepth(-10);
  [[0.12, 1, 70], [0.26, 0.7, 95], [0.06, 1.2, 120]].forEach(([top, s, secs], i) => {
    const c = scene.add.container(-200, H * top).setScale(s).setDepth(-9).setAlpha(0.9);
    const cg = scene.add.graphics().fillStyle(C.cloud, 1);
    cg.fillRoundedRect(-60, -19, 120, 38, 19).fillCircle(-16, -18, 27).fillCircle(22, -10, 20);
    c.add(cg);
    const tw = scene.tweens.add({ targets: c, x: W + 220, duration: secs * 1000, repeat: -1 });
    tw.seek(((i * 0.37) % 1) * secs * 1000);
  });
}

/** standard screen start: stop speech, draw the backdrop, fade in */
export function enter(scene: Phaser.Scene) {
  stopVoice();
  backdrop(scene);
  scene.cameras.main.fadeIn(180, 0xbf, 0xe6, 0xff);
}

export function backButton(scene: Phaser.Scene, label: string, go: () => void, x = 110, y = 44) {
  return new Button(scene, x, y, { label, kind: 'ghost', w: 150, h: 50, onClick: go });
}

export function go(scene: Phaser.Scene, key: string, data?: object) {
  stopVoice();
  scene.scene.start(key, data);
}

export function title(scene: Phaser.Scene, y: number, s: string, sub?: string) {
  text(scene, W / 2, y, s, 46, { display: true });
  if (sub) text(scene, W / 2, y + 44, sub, 20, { color: C.muted, wrap: 900 });
}

/** header pills on the map: stars, sound toggle, reset (tap twice) */
export function header(scene: Phaser.Scene, onReset: () => void) {
  const total = U.levels.reduce((s, _, i) => s + (progress.stars[i] ?? 0), 0);
  const starTxt = text(scene, 0, 0, `${total} / ${U.levels.length * 3}`, 22, { weight: 800 });
  const pillW = starTxt.width + 70;
  const pill = scene.add.container(W - 470, 44, [roundRect(scene, pillW, 48, 24, C.surface, C.line, 3), starTxt]);
  starTxt.x = 14; pill.add(art(scene, -pillW / 2 + 26, 0, '⭐', 28));
  const mute: Button = new Button(scene, W - 300, 44, {
    label: progress.muted ? '音效关' : '音效开', emoji: progress.muted ? '🔕' : '🔔', kind: 'ghost', w: 150, h: 50,
    onClick: () => { progress.muted = !progress.muted; save(); scene.sound.mute = progress.muted; scene.scene.restart(); },
  });
  let armed = false;
  const reset: Button = new Button(scene, W - 130, 44, {
    label: '重置进度', kind: 'ghost', w: 150, h: 50,
    onClick: () => {
      if (!armed) { armed = true; reset.setLabel('再点确认'); scene.time.delayedCall(3000, () => { armed = false; if (reset.active) reset.setLabel('重置进度'); }); return; }
      onReset();
    },
  });
  return { pill, mute, reset };
}

/** coins pill; pass a container to redraw it after a purchase */
export function coinPill(scene: Phaser.Scene, x: number, y: number) {
  const c = scene.add.container(x, y);
  const draw = () => {
    c.removeAll(true);
    const t = text(scene, 14, 0, String(progress.coins), 22, { weight: 800 });
    const w = t.width + 66;
    c.add([roundRect(scene, w, 48, 24, C.goldSoft, C.sunShade, 3), text(scene, -w / 2 + 26, 0, '🪙', 24), t]);
    c.setSize(w, 48);
  };
  draw();
  return Object.assign(c, { redraw: draw });
}
