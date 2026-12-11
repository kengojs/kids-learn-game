/* The 设置 panel (GDD §12.2.1, 2026-12-11): opened from the ⚙️ button in the village's top row. One row per switch
   (background music, all sounds, the Chinese half of story lines) and the account block: the masked phone, set /
   change the password, and 退出登录. Opens over any scene; `onClose` runs when it is dismissed. The account window
   (accountDialog) is also used by the hero sheet's 账号 button. */
import Phaser from 'phaser';
import { C, W, H, Button, text, cardShape } from './kit';
import { dialog, askText, toast } from '../scenes/common';
import { S, commit } from '../core/progress/save';
import { music } from '../core/audio';
import { api } from '../app';
import { logoutToLogin } from '../scenes/Boot';
import { PasswordError } from '../core/api/api';
import { passwordProblem, PASSWORD_MAX, PASSWORD_MIN } from '../core/api/password';

/** ask for a new password twice and send it (rules in core/api/password.ts) */
export async function setPasswordFlow(scene: Phaser.Scene) {
  const pw = await askText(scene, '设置密码', '', PASSWORD_MAX * 2, { hint: `${PASSWORD_MIN}–${PASSWORD_MAX} 位，什么字符都可以`, password: true, ok: '下一步', cancel: '取消' });
  if (pw === null) return;
  const problem = passwordProblem(pw);
  if (problem) { toast(scene, problem, 'bad'); return; }
  const again = await askText(scene, '再输一次密码', '', PASSWORD_MAX * 2, { hint: '和刚才的一样', password: true, ok: '确定', cancel: '取消' });
  if (again === null) return;
  if (again !== pw) { toast(scene, '两次输的密码不一样，请重新设置', 'bad'); return; }
  try { await api.setPassword(pw); toast(scene, '密码设置好了，下次可以用手机号 + 密码登录', 'ok'); }
  catch (e) { toast(scene, e instanceof PasswordError ? '密码不符合要求' : '没设置成功，稍后再试', 'bad'); }
}

/** confirm, then log out and go back to the login screen; resolves false when the child changed their mind */
export async function logoutFlow(scene: Phaser.Scene): Promise<boolean> {
  if ((await dialog(scene, '退出后需要重新用手机号登录才能继续玩。\n游戏进度都保存在账号里，不会丢。', ['退出登录', '再想想'], { title: '退出登录' })) !== 0) return false;
  try { await api.logout(); } catch { /* already invalid */ }
  logoutToLogin(scene.game);
  return true;
}

/** the 账号 window: the masked phone, whether a password is set, set / change it, or log out */
export async function accountDialog(scene: Phaser.Scene) {
  let me;
  try { me = await api.resume(); } catch { toast(scene, '连不上服务器，稍后再试', 'bad'); return; }
  const pick = await dialog(scene, `手机号：${me.phone}\n${me.hasPassword ? '已经设置了密码，可以用「手机号 + 密码」登录。' : '还没有设置密码，现在只能用验证码登录。'}`,
    [me.hasPassword ? '修改密码' : '设置密码', '退出登录', '关闭'], { title: '👤 账号' });
  if (pick === 0) await setPasswordFlow(scene);
  if (pick === 1) await logoutFlow(scene);
}

interface Switch { emoji: string; name: string; hint: string; on: () => boolean; flip: () => void }

/** open the settings panel over `scene`
 *  @example showSettings(this, () => this.scene.restart({})) */
export function showSettings(scene: Phaser.Scene, onClose?: () => void) {
  const st = S().settings;
  const PW = 760, PH = 660;
  const shade = scene.add.rectangle(W / 2, H / 2, W, H, 0x17323a, 0).setInteractive().setDepth(1400);
  scene.tweens.add({ targets: shade, fillAlpha: 0.45, duration: 180 });
  const box = scene.add.container(W / 2, H / 2).setDepth(1401);
  box.add(cardShape(scene, PW, PH, 30, C.surface, C.line, { shadow: 14, wood: true }));
  box.add(text(scene, 0, -PH / 2 + 48, '⚙️ 设置', 34, { display: true }));

  const switches: Switch[] = [
    { emoji: '🎵', name: '背景音乐', hint: '村子和战斗里的音乐', on: () => st.music !== false && !st.muted,
      flip: () => { st.music = st.music === false; if (st.music) st.muted = false; } },
    { emoji: '🔊', name: '声音', hint: '音效、音乐和英语朗读（关掉就全部静音）', on: () => !st.muted, flip: () => { st.muted = !st.muted; } },
    { emoji: '📖', name: '故事屋显示中文', hint: '故事屋里英文句子下面的中文', on: () => st.storyZh !== false, flip: () => { st.storyZh = st.storyZh === false; } },
  ];
  const layer = scene.add.container(0, 0); box.add(layer);
  const draw = () => {
    layer.removeAll(true);
    switches.forEach((sw, i) => {
      const y = -PH / 2 + 130 + i * 92, on = sw.on();
      layer.add(cardShape(scene, PW - 80, 80, 18, on ? C.leafSoft : C.surface, on ? C.leaf : C.line, { strokeW: 3, shadow: 3 }).setPosition(0, y));
      layer.add(text(scene, -PW / 2 + 70, y, sw.emoji, 34));
      layer.add(text(scene, -PW / 2 + 105, y - 14, sw.name, 22, { weight: 800, color: C.ink, align: 'left' }).setOrigin(0, 0.5));
      layer.add(text(scene, -PW / 2 + 105, y + 16, sw.hint, 15, { color: C.muted, align: 'left' }).setOrigin(0, 0.5));
      layer.add(new Button(scene, PW / 2 - 110, y, { label: on ? '开' : '关', kind: on ? 'go' : 'ghost', w: 110, h: 52, size: 22, onClick: () => {
        sw.flip(); commit(); scene.sound.mute = st.muted; music.level(); draw();
      } }));
    });
  };
  draw();

  // the account block
  const ay = -PH / 2 + 130 + 3 * 92 + 20;
  box.add(text(scene, -PW / 2 + 50, ay, '👤 账号', 22, { weight: 800, color: C.ink, align: 'left' }).setOrigin(0, 0.5));
  const phone = text(scene, -PW / 2 + 160, ay, '…', 18, { color: C.muted, align: 'left' }).setOrigin(0, 0.5);
  box.add(phone);
  const pwBtn = new Button(scene, -150, ay + 66, { label: '设置密码', kind: 'alt', w: 240, h: 56, size: 20, onClick: () => void setPasswordFlow(scene).then(refresh) });
  box.add(pwBtn);
  box.add(new Button(scene, 150, ay + 66, { label: '🚪 退出登录', kind: 'alt', w: 240, h: 56, size: 20, onClick: () => void logoutFlow(scene).then(out => { if (out) close(false); }) }));
  const refresh = async () => {
    try {
      const me = await api.resume();
      if (!box.active) return;
      phone.setText(`手机号 ${me.phone}${me.hasPassword ? '　·　已设置密码' : '　·　还没有密码'}`);
      pwBtn.setLabel(me.hasPassword ? '修改密码' : '设置密码');
    } catch { if (box.active) phone.setText('连不上服务器'); }
  };
  void refresh();

  const close = (notify = true) => { if (!box.active) return; shade.destroy(); box.destroy(); if (notify) onClose?.(); };
  box.add(new Button(scene, 0, PH / 2 - 52, { label: '关闭', kind: 'go', w: 220, h: 60, size: 22, onClick: () => close() }));
  box.setScale(0.85); scene.tweens.add({ targets: box, scale: 1, duration: 220, ease: 'Back.out' });
}
