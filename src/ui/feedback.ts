/* 意见反馈 window (GDD §12.3.4): the child picks 「报告问题」 or 「提建议」, types into a real <textarea> (so tablets bring
   their own keyboard and Chinese input works) and may add up to three screenshots or photos. Pictures never leave the
   device as the child chose them: each is decoded and drawn again on a canvas and sent as a fresh JPEG at most 1280 px
   wide, which drops the photo's metadata (EXIF, GPS position) and keeps the upload small. The server checks and
   rebuilds everything again (server/feedback.ts) — the checks here are only for a friendly message. */
import Phaser from 'phaser';
import { C, W, H, Button, text, cardShape, css, UI } from './kit';
import { RES } from './hdart';
import { PIXEL } from './pixel';
import { sfx } from '../core/audio';
import { api } from '../app';
import { toast } from '../scenes/common';
import { ActionError, OfflineError, FEEDBACK_LIMITS, type FeedbackInput } from '../core/api/api';
import { base64Bytes, feedbackProblem } from '../core/feedback';

/** longest side of a sent picture, px */
const MAX_SIDE = 1280;
/** a picture file bigger than this is not even opened */
const MAX_FILE = 20 * 1024 * 1024;

/** a picture file → a JPEG data URL no larger than FEEDBACK_LIMITS.imageMaxBytes (quality, then size, stepped down) */
export async function shrinkImage(file: Blob): Promise<string> {
  if (!file.type.startsWith('image/') || file.size > MAX_FILE) throw new Error('not_image');
  const bmp = await createImageBitmap(file);
  try {
    for (const [side, q] of [[MAX_SIDE, 0.82], [MAX_SIDE, 0.65], [960, 0.6], [720, 0.55]] as const) {
      const k = Math.min(1, side / Math.max(bmp.width, bmp.height));
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(bmp.width * k)); cv.height = Math.max(1, Math.round(bmp.height * k));
      const g = cv.getContext('2d')!;
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, cv.width, cv.height); // transparent screenshots get a white ground
      g.drawImage(bmp, 0, 0, cv.width, cv.height);
      const url = cv.toDataURL('image/jpeg', q);
      if (base64Bytes(url) <= FEEDBACK_LIMITS.imageMaxBytes) return url;
    }
  } finally { bmp.close(); }
  throw new Error('too_large');
}

/** open the window over `scene`; resolves true once something was sent */
export function feedbackDialog(scene: Phaser.Scene): Promise<boolean> {
  return new Promise(resolve => {
    let kind: FeedbackInput['kind'] = 'bug', busy = false;
    const images: string[] = [];
    const shade = scene.add.rectangle(W / 2, H / 2, W, H, PIXEL ? UI.K : 0x17323a, 0.45).setInteractive().setDepth(1500);
    const box = scene.add.container(W / 2, H / 2).setDepth(1501);
    box.add(cardShape(scene, 900, 640, 30, C.surface, C.line, { shadow: 14, wood: true }));
    box.add(text(scene, 0, -270, '💬 意见反馈', 32, { display: true }));

    // kind: two buttons, the chosen one green
    const kinds: Button[] = [];
    const drawKinds = () => {
      kinds.splice(0).forEach(b => b.destroy());
      ([['bug', '🐞 报告问题'], ['idea', '💡 提建议']] as const).forEach(([k, label], i) => {
        const b = new Button(scene, (i - 0.5) * 260, -205, { label, kind: kind === k ? 'go' : 'ghost', w: 230, h: 52, size: 20,
          onClick: () => { kind = k; hint.setText(HINT[k]); drawKinds(); } });
        kinds.push(b); box.add(b);
      });
    };
    const HINT = { bug: '哪里出了问题？在做什么的时候发生的？（截图会很有帮助）', idea: '你希望游戏里多一点什么？说说你的想法！' };
    const hint = text(scene, 0, -152, HINT.bug, 17, { color: C.muted, weight: 800 });
    box.add(hint);
    drawKinds();

    // the text: a real <textarea> on a paper box
    box.add(cardShape(scene, 800, 210, 22, C.surface, C.line, { strokeW: 3 }).setPosition(0, -30));
    const ta = document.createElement('textarea');
    ta.maxLength = FEEDBACK_LIMITS.textMax * 2; // characters, not code units: the real limit is checked on send
    ta.placeholder = '在这里写…';
    Object.assign(ta.style, { width: '760px', height: '180px', font: '700 22px Nunito, "Microsoft YaHei", sans-serif', border: 'none', outline: 'none', resize: 'none', background: 'transparent', color: css(C.ink), lineHeight: '1.4' });
    // under the RES camera zoom (main.ts) Phaser shifts a DOM element by (zoom - 1) × half its size; move it back
    const taDom = scene.add.dom(W / 2 + ((RES - 1) * 380) / RES, H / 2 - 30 + ((RES - 1) * 90) / RES, ta).setDepth(1502);
    const count = text(scene, 390, 88, `0 / ${FEEDBACK_LIMITS.textMax}`, 15, { color: C.muted, align: 'right' }).setOrigin(1, 0.5);
    box.add(count);
    ta.addEventListener('input', () => {
      const n = [...ta.value].length;
      count.setText(`${n} / ${FEEDBACK_LIMITS.textMax}`).setColor(css(n > FEEDBACK_LIMITS.textMax ? C.coral : C.muted));
    });

    // pictures: a hidden file picker, the thumbnails as <img> in one DOM row (tap one to take it out)
    const pick = document.createElement('input');
    pick.type = 'file'; pick.accept = 'image/png,image/jpeg,image/webp'; pick.multiple = true; pick.style.display = 'none';
    document.body.appendChild(pick);
    const row = document.createElement('div');
    Object.assign(row.style, { width: '520px', height: '96px', display: 'flex', gap: '14px', alignItems: 'center' });
    const rowDom = scene.add.dom(W / 2 + 100 + ((RES - 1) * 260) / RES, H / 2 + 150 + ((RES - 1) * 48) / RES, row).setDepth(1502);
    const drawThumbs = () => {
      row.replaceChildren(...images.map((url, i) => {
        const im = document.createElement('img');
        im.src = url; im.alt = `图片 ${i + 1}`; im.title = '点一下拿掉这张';
        Object.assign(im.style, { height: '88px', maxWidth: '150px', objectFit: 'cover', border: `3px solid ${css(C.line)}`, borderRadius: '8px', cursor: 'pointer' });
        im.addEventListener('click', () => { images.splice(i, 1); drawThumbs(); });
        return im;
      }));
      if (!images.length) {
        const none = document.createElement('span');
        none.textContent = '可以加 3 张截图或照片（点图片可以拿掉）';
        Object.assign(none.style, { font: '700 16px Nunito, "Microsoft YaHei", sans-serif', color: css(C.muted) });
        row.append(none);
      }
    };
    drawThumbs();
    pick.addEventListener('change', async () => {
      const files = [...(pick.files ?? [])];
      pick.value = '';
      for (const f of files) {
        if (images.length >= FEEDBACK_LIMITS.maxImages) { toast(scene, `最多 ${FEEDBACK_LIMITS.maxImages} 张图片`, 'bad'); break; }
        try { images.push(await shrinkImage(f)); }
        catch { toast(scene, '这张图片打不开，换一张试试', 'bad'); }
      }
      drawThumbs();
    });
    box.add(new Button(scene, -320, 150, { label: '📷 加图片', kind: 'alt', w: 180, h: 56, size: 20,
      onClick: () => { if (images.length >= FEEDBACK_LIMITS.maxImages) toast(scene, `最多 ${FEEDBACK_LIMITS.maxImages} 张图片`, 'bad'); else pick.click(); } }));
    box.add(text(scene, 0, 220, '🔒 不要写手机号、家庭住址、学校名字这些个人信息哦', 16, { color: C.muted, weight: 800 }));

    const close = (sent: boolean) => { taDom.destroy(); rowDom.destroy(); pick.remove(); shade.destroy(); box.destroy(); resolve(sent); };
    box.add(new Button(scene, -130, 272, { label: '发送', kind: 'go', w: 220, h: 60, size: 22, onClick: async () => {
      if (busy) return;
      const f: FeedbackInput = { kind, text: ta.value, images: [...images], context: { scene: scene.scene.key, device: navigator.userAgent.slice(0, 160) } };
      const why = feedbackProblem(f);
      if (why) { toast(scene, why, 'bad'); return; }
      busy = true; toast(scene, '正在发送…', 'info');
      try {
        await api.sendFeedback(f);
        sfx.levelUp();
        toast(scene, '收到啦！谢谢你帮我们把游戏变得更好 🌟', 'ok');
        close(true);
      } catch (e) {
        busy = false;
        toast(scene, e instanceof ActionError ? (e.detail ?? '没发出去，稍后再试') : e instanceof OfflineError ? '网络不通，等一下再发' : /too_large/.test(String(e)) ? '图片太大了，少放一张试试' : '没发出去，稍后再试', 'bad');
      }
    } }));
    box.add(new Button(scene, 130, 272, { label: '取消', kind: 'alt', w: 220, h: 60, size: 22, onClick: () => close(false) }));
    box.setScale(0.8); scene.tweens.add({ targets: box, scale: 1, duration: 200, ease: 'Back.out' });
    sfx.open();
    setTimeout(() => ta.focus(), 80);
  });
}
