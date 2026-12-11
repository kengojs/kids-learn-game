/* Login (online-server-spec §1.2 / §1.4): phone + password, or phone + SMS code (which also makes a new account).
   Must log in before playing. */
import Phaser from 'phaser';
import { RES } from '../ui/hdart';
import { C, W, Button, text, cardShape, css } from '../ui/kit';
import { enter, toast } from './common';
import { SmsError, AuthError, ClientTooOldError, OfflineError, PasswordError, type Session } from '../core/api/api';
import { PASSWORD_MAX, PASSWORD_MIN } from '../core/api/password';
import { api, setToken } from '../app';
import { continueAfterLogin } from './Boot';

const SMS_ZH: Record<SmsError['code'], string> = {
  bad_phone: '请输入正确的手机号',
  rate_limited: '发送太勤了，稍后再试',
  bad_code: '验证码不对',
  expired_code: '验证码过期了，请重新获取',
  too_many_attempts: '试错次数太多，请重新获取验证码',
};

export class LoginScene extends Phaser.Scene {
  private cooldown = 0;
  /** when the code can be sent again (ms since epoch); survives a tab switch */
  private coolUntil = 0;
  private coolTimer: Phaser.Time.TimerEvent | null = null;
  private sendBtn!: Button;
  private coolLabel!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;
  /** the HTML inputs sit above the canvas, so they are hidden once the game takes over (dialogs, loading) */
  private inputs: HTMLInputElement[] = [];

  constructor() { super('Login'); }

  /** two tabs (GDD §12.3 登录): 密码登录 (phone + password, the default) and 验证码登录 (phone + SMS code, which also makes
      a new account). Switching tabs restarts the scene with the typed phone kept. */
  create(d: { mode?: 'password' | 'code'; phone?: string } = {}) {
    this.inputs = []; // the scene object is reused after a logout
    const mode = d.mode ?? 'password';
    enter(this, { region: false });
    text(this, W / 2, 104, '语灵勇者', 52, { display: true });
    text(this, W / 2, 160, '用手机号登录后才能开始冒险', 22, { color: C.muted });

    this.add.container(W / 2, 410, [cardShape(this, 560, 440, 30, C.surface, C.line, { strokeW: 3, shadow: 12, wood: true })]);

    const tab = (x: number, label: string, m: 'password' | 'code') => new Button(this, x, 236, {
      label, kind: m === mode ? 'go' : 'alt', w: 210, h: 50, size: 19,
      onClick: () => { if (m !== mode) this.scene.restart({ mode: m, phone: phone.value }); },
    });
    tab(W / 2 - 112, '🔑 密码登录', 'password');
    tab(W / 2 + 112, '✉️ 验证码登录', 'code');

    text(this, W / 2, 290, '手机号', 18, { color: C.muted, weight: 800 });
    this.add.container(W / 2, 334, [cardShape(this, 420, 64, 20, C.surface, C.line, { strokeW: 3 })]);
    const phone = this.field(W / 2, 334, '11 位手机号', 11);
    phone.inputMode = 'tel';
    phone.autocomplete = 'username';
    phone.value = d.phone ?? '';

    this.hint = text(this, W / 2, 492, '', 16, { color: C.leaf, weight: 800 });
    let second: HTMLInputElement;
    if (mode === 'password') {
      text(this, W / 2, 392, '密码', 18, { color: C.muted, weight: 800 });
      this.add.container(W / 2, 436, [cardShape(this, 420, 64, 20, C.surface, C.line, { strokeW: 3 })]);
      second = this.field(W / 2, 436, `${PASSWORD_MIN}–${PASSWORD_MAX} 位密码`, PASSWORD_MAX * 2);
      second.type = 'password';
      second.autocomplete = 'current-password';
    } else {
      text(this, W / 2, 392, '验证码', 18, { color: C.muted, weight: 800 });
      this.add.container(W / 2 - 70, 436, [cardShape(this, 260, 64, 20, C.surface, C.line, { strokeW: 3 })]);
      second = this.field(W / 2 - 70, 436, '6 位数字', 6);
      second.inputMode = 'numeric';
      this.sendBtn = new Button(this, W / 2 + 160, 436, {
        label: '获取验证码', kind: 'alt', w: 160, h: 56, size: 16,
        onClick: () => void this.send(phone.value),
      });
      this.coolLabel = text(this, W / 2 + 160, 476, '', 14, { color: C.muted });
      // a cooldown still running from before a tab switch carries on
      this.cooldown = Math.max(0, Math.ceil((this.coolUntil - Date.now()) / 1000));
      if (this.cooldown > 0) { this.tickCool(); this.coolTimer = this.time.addEvent({ delay: 1000, loop: true, callback: () => this.tickCool() }); }
    }
    const go = () => void (mode === 'password' ? this.passwordLogin(phone.value, second.value) : this.login(phone.value, second.value));
    second.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });

    new Button(this, W / 2, 556, { label: '登录', kind: 'go', w: 280, h: 64, size: 24, onClick: go });

    text(this, W / 2, 652, mode === 'password'
      ? '还没有密码或忘了密码？用验证码登录后，在村子顶栏「⚙️ 设置」里设置'
      : '第一次用这个手机号会自动创建账号', 16, { color: C.muted });
  }

  private field(x: number, y: number, placeholder: string, max: number): HTMLInputElement {
    const input = document.createElement('input');
    input.maxLength = max;
    input.placeholder = placeholder;
    Object.assign(input.style, {
      width: '380px', height: '48px', font: '700 26px Nunito, "Microsoft YaHei", sans-serif',
      border: 'none', outline: 'none', textAlign: 'center', background: 'transparent', color: css(C.ink),
    });
    this.add.dom(x + ((RES - 1) * 190) / RES, y + ((RES - 1) * 24) / RES, input);
    this.inputs.push(input);
    return input;
  }

  private async send(phone: string) {
    if (this.cooldown > 0) return;
    const p = phone.trim();
    try {
      const r = await api.sendCode(p);
      if (r.devCode) this.hint.setText(`开发验证码：${r.devCode}`);
      else this.hint.setText('验证码已发送');
      this.cooldown = Math.max(1, Math.ceil((r.retryAfterMs ?? 60000) / 1000));
      this.coolUntil = Date.now() + this.cooldown * 1000;
      this.coolTimer?.remove(false);
      this.tickCool();
      this.coolTimer = this.time.addEvent({ delay: 1000, loop: true, callback: () => this.tickCool() });
      toast(this, '验证码已发送', 'ok');
    } catch (e) {
      this.fail(e);
    }
  }

  private tickCool() {
    if (this.cooldown <= 0) {
      this.sendBtn.setLabel('获取验证码');
      this.coolLabel.setText('');
      this.coolTimer?.remove(false);
      this.coolTimer = null;
      return;
    }
    this.sendBtn.setLabel(`${this.cooldown} 秒`);
    this.coolLabel.setText('稍后可以再发');
    this.cooldown--;
  }

  private async login(phone: string, code: string) {
    try { await this.enterGame(await api.login(phone.trim(), code.trim())); }
    catch (e) { this.fail(e); }
  }

  private async passwordLogin(phone: string, password: string) {
    if (!/^1[3-9]\d{9}$/.test(phone.trim())) { toast(this, SMS_ZH.bad_phone, 'bad'); return; }
    if (!password) { toast(this, '请输入密码', 'bad'); return; }
    try { await this.enterGame(await api.passwordLogin(phone.trim(), password)); }
    catch (e) { this.fail(e); }
  }

  private async enterGame(s: Session) {
    setToken(s.token);
    for (const i of this.inputs) i.style.visibility = 'hidden';
    toast(this, `欢迎，${s.phone}`, 'ok');
    await continueAfterLogin(this);
  }

  private fail(e: unknown) {
    if (e instanceof PasswordError) {
      const msg = e.code === 'no_password' ? '这个手机号还没有设置密码，请先用验证码登录'
        : e.code === 'locked' ? `密码错太多次了，${Math.max(1, Math.ceil((e.retryAfterMs ?? 0) / 60000))} 分钟后再试，或者用验证码登录`
          : e.code === 'bad_password' ? `密码不对${e.triesLeft ? `，还能试 ${e.triesLeft} 次` : ''}` : '密码不符合要求';
      toast(this, msg, 'bad');
      return;
    }
    if (e instanceof SmsError) {
      const msg = SMS_ZH[e.code] + (e.code === 'rate_limited' && e.retryAfterMs ? `（${Math.ceil(e.retryAfterMs / 1000)} 秒）` : '');
      toast(this, msg, 'bad');
      return;
    }
    if (e instanceof OfflineError) { toast(this, '网络断开了，请检查网络后再试', 'bad'); return; }
    if (e instanceof ClientTooOldError) {
      this.cameras.main.fadeOut(0);
      this.scene.start('Boot', { forceUpdate: true, minVersion: e.minVersion });
      return;
    }
    if (e instanceof AuthError) { toast(this, '登录已失效，请重新获取验证码', 'bad'); return; }
    toast(this, '登录失败，请稍后再试', 'bad');
    console.error(e);
  }
}
