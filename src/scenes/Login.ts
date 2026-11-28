/* Phone + SMS login (online-server-spec §1.2 / §1.4). Must log in before playing. */
import Phaser from 'phaser';
import { RES } from '../ui/hdart';
import { C, W, Button, text, cardShape, css } from '../ui/kit';
import { enter, toast } from './common';
import { SmsError, AuthError, ClientTooOldError, OfflineError } from '../core/api/api';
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
  private coolTimer: Phaser.Time.TimerEvent | null = null;
  private sendBtn!: Button;
  private coolLabel!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;
  /** the HTML inputs sit above the canvas, so they are hidden once the game takes over (dialogs, loading) */
  private inputs: HTMLInputElement[] = [];

  constructor() { super('Login'); }

  create() {
    this.inputs = []; // the scene object is reused after a logout
    enter(this, { region: false });
    text(this, W / 2, 120, '语灵勇者', 52, { display: true });
    text(this, W / 2, 180, '用手机号登录后才能开始冒险', 22, { color: C.muted });

    this.add.container(W / 2, 400, [cardShape(this, 560, 420, 30, C.surface, C.line, { strokeW: 3, shadow: 12, wood: true })]);

    text(this, W / 2, 250, '手机号', 18, { color: C.muted, weight: 800 });
    this.add.container(W / 2, 300, [cardShape(this, 420, 64, 20, C.surface, C.line, { strokeW: 3 })]);
    const phone = this.field(W / 2, 300, '11 位手机号', 11);
    phone.inputMode = 'tel';

    text(this, W / 2, 360, '验证码', 18, { color: C.muted, weight: 800 });
    this.add.container(W / 2 - 70, 410, [cardShape(this, 260, 64, 20, C.surface, C.line, { strokeW: 3 })]);
    const code = this.field(W / 2 - 70, 410, '6 位数字', 6);
    code.inputMode = 'numeric';

    this.sendBtn = new Button(this, W / 2 + 160, 410, {
      label: '获取验证码', kind: 'alt', w: 160, h: 56, size: 16,
      onClick: () => void this.send(phone.value),
    });
    this.coolLabel = text(this, W / 2 + 160, 450, '', 14, { color: C.muted });

    this.hint = text(this, W / 2, 470, '', 16, { color: C.leaf, weight: 800 });

    new Button(this, W / 2, 540, {
      label: '登录', kind: 'go', w: 280, h: 64, size: 24,
      onClick: () => void this.login(phone.value, code.value),
    });

    text(this, W / 2, 620, '第一次用这个手机号会自动创建账号', 16, { color: C.muted });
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
    try {
      const s = await api.login(phone.trim(), code.trim());
      setToken(s.token);
      for (const i of this.inputs) i.style.visibility = 'hidden';
      toast(this, `欢迎，${s.phone}`, 'ok');
      await continueAfterLogin(this);
    } catch (e) {
      this.fail(e);
    }
  }

  private fail(e: unknown) {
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
