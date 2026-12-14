/* Pieces shared by every screen: backdrop, top bar (hero, level, rank, gold, points), toasts, dialogs,
   paged lists. */
import Phaser from 'phaser';
import { RES } from '../ui/hdart';
import { C, W, H, Button, text, cardShape, art, Bar, css, roundRect, tabShape, inset, PU, UI } from '../ui/kit';
const snapPU = (v: number) => Math.round(v / PU) * PU;
import { scenery, lookOf } from '../ui/scenery';
import { S, commit, heroAvatar, heroLook } from '../core/progress/save';
import { pointStatIds, heroPointText } from '../core/progress/points';
import { vitLine } from '../core/progress/vitals';
import { stopVoice, sfx, music } from '../core/audio';

/** the background music for each screen; screens not listed play the village tune (Battle picks its own) */
const MOOD: Record<string, string | null> = { Story: 'story', CreateHero: 'story', Explore: 'explore', Battle: null, BattleEnd: null, Clear: 'story', Film: 'story' };
import { G, region } from '../core/data/content';
import { rankName } from '../core/learn/engine';
import { expNeed } from '../core/progress/adventure';
import type { Gains } from '../core/progress/adventure';
import type { Stats, WeaponType } from '../core/data/types';
import { locked } from '../core/progress/subscription';
import { pixelHead, PIXEL } from '../ui/pixel';
import { hdBg, bgScale } from '../ui/hdart';
import { tileVillageTexture, TILE_K } from '../ui/tilemap';
import { queue } from '../core/learn/engine';
import { today, nowMs } from '../core/progress/save';
import { forgeUnlocked } from '../core/forge/forge';
import { act, actFailText } from '../core/progress/act';
import { ActionError } from '../core/api/api';

export function backdrop(scene: Phaser.Scene, top = C.skyTop, bottom = 0xcdeccf) {
  scenery(scene, top, bottom, 'meadow');
}
/** a painted background (hdart.ts) filling the screen at depth -12; false when it is not loaded */
export function paintedBackdrop(scene: Phaser.Scene, name: string, depth = -12) {
  const key = PIXEL ? hdBg(scene, name) : '';
  if (key) scene.add.image(W / 2, H / 2, key).setScale(bgScale(name)).setDepth(depth);
  return !!key;
}
export function regionBackdrop(scene: Phaser.Scene, stage = false) {
  const r = region(S().currentRegion);
  if (!stage && paintedBackdrop(scene, r.id + '_scenery')) return;
  scenery(scene, r.bg[0], r.bg[1], lookOf(r.themeTags), stage);
}

/** standard screen start */
export function enter(scene: Phaser.Scene, opts: { region?: boolean; stage?: boolean; backdrop?: boolean } = {}) {
  stopVoice();
  scene.input.enabled = true; // go() turns input off while fading out of a screen
  const mood = MOOD[scene.scene.key];
  if (mood !== null) music.play(mood ?? 'village');
  if (opts.backdrop === false) { /* the scene draws its own */ } else if (opts.region !== false) regionBackdrop(scene, opts.stage); else backdrop(scene);
  scene.cameras.main.fadeIn(220, 0xff, 0xff, 0xff);
}
/** 统一组队: a hook that may take over a go('Battle') while in a team (ui/partyplay.ts registers it at boot) */
let battleGate: ((scene: Phaser.Scene, data: Record<string, unknown>, proceed: () => void) => boolean) | null = null;
export const setBattleGate = (f: typeof battleGate) => { battleGate = f; };
export function go(scene: Phaser.Scene, key: string, data?: object) {
  if (key === 'Battle' && battleGate?.(scene, (data ?? {}) as Record<string, unknown>, () => goNow(scene, key, data))) return;
  goNow(scene, key, data);
}
function goNow(scene: Phaser.Scene, key: string, data?: object) {
  stopVoice();
  commit();
  // an expired trial sends every move to the paywall (the save itself is kept)
  const target = locked() && key !== 'Paywall' ? 'Paywall' : key, d = target === key ? data : undefined;
  // a short fade to white between screens; a second tap while fading is ignored
  const cam = scene.cameras.main;
  if (cam.fadeEffect.isRunning && cam.fadeEffect.direction === false) return;
  scene.input.enabled = false;
  cam.fadeOut(140, 0xff, 0xff, 0xff);
  cam.once('camerafadeoutcomplete', () => scene.scene.start(target, d));
}
export function backButton(scene: Phaser.Scene, label: string, onClick: () => void, x = 96, y = 40) {
  return new Button(scene, x, y, { label, kind: 'ghost', w: 150, h: 48, onClick });
}
export function title(scene: Phaser.Scene, y: number, s: string, sub?: string) {
  text(scene, W / 2, y, s, 40, { display: true });
  if (sub) text(scene, W / 2, y + 40, sub, 18, { color: C.muted, wrap: 1000 });
}

/** hero chip + currencies across the top */
/** the hero's face for the top bar: the pixel sprite's head, else the avatar emoji. A portrait must never stop a
 *  screen from opening: if the head cannot be made (a picture that never loaded, a lost WebGL context) the emoji is
 *  drawn instead of letting the error escape into the scene's create(). */
function heroFace(scene: Phaser.Scene, x: number, y: number, avatar: string, emoji: string) {
  let hk = '';
  try { hk = pixelHead(scene, avatar); } catch { hk = ''; }
  const w = hk ? Number((scene.textures.get(hk)?.getSourceImage() as HTMLImageElement | undefined)?.width ?? 0) : 0;
  return w > 0 ? scene.add.image(x, y, hk).setScale(52 / w) : art(scene, x, y, emoji, 44);
}

/* ---- menu screens: one wooden window over the dimmed village, tabs along its top edge ---- */
/** the menu screens, in tab order: [picture, name, scene key] */
export const MENU_TABS: [string, string, string][] = [
  ['🧙', '英雄', 'Hero'], ['✨', '技能', 'Skills'], ['🎒', '背包', 'Bag'], ['🐾', '宠物', 'Pets'],
  ['🔨', '锻造', 'Forge'], ['📋', '任务', 'Quests'], ['📚', '学习', 'Learn'], ['🗺️', '世界', 'World'],
];
/** where the window sits: everything a menu screen draws goes inside it */
export const MENU_BOX = { x: W / 2, y: 438, w: 1256, h: 712 };

/** the village (tiles) dimmed, as the backdrop of menus and talks; drawn over the scenery the screen started with */
export function dimVillage(scene: Phaser.Scene) {
  if (paintedBackdrop(scene, S().currentRegion + '_village', 0)) { scene.add.rectangle(W / 2, H / 2, W, H, PIXEL ? UI.K : 0x2a160a, 0.5); return; }
  const key = PIXEL ? tileVillageTexture(scene) : '';
  if (key) scene.add.image(0, 0, key).setOrigin(0, 0).setScale(TILE_K);
  scene.add.rectangle(W / 2, H / 2, W, H, PIXEL ? UI.K : 0x2a160a, key ? 0.5 : 0.25);
}

/** a tab on the window's top edge; the open one is paper and joins the window, the others are wood and sit behind */
function menuTab(scene: Phaser.Scene, x: number, w: number, emoji: string, label: string, on: boolean, onClick: () => void, badge?: string) {
  const top = on ? 8 : 16, bot = on ? MENU_BOX.y - MENU_BOX.h / 2 + 22 : MENU_BOX.y - MENU_BOX.h / 2 + 4, h = bot - top;
  const c = scene.add.container(x, 0);
  const g = scene.add.graphics();
  // pixel look: the open tab is white and runs down into the window frame, the others background blue (kit tabShape)
  if (PIXEL) { // the open tab ends at the frame's inner edge (it opens into the window), the others at its top
    const winTop = MENU_BOX.y - MENU_BOX.h / 2;
    if (on) tabShape(g, 0, top, w, winTop - top, on, PU * 4); else tabShape(g, 0, top, w, winTop - top - PU * 2, on);
  }
  else c.add(roundRect(scene, w, h + 20, 14, on ? C.surface : C.line, C.line).setY(top + (h + 20) / 2));
  c.add(g);
  const cy = top + (on ? 30 : 26);
  c.add([art(scene, -w / 2 + 26, cy, emoji, on ? 30 : 26), text(scene, 14, cy, label, on ? 19 : 17, { weight: 800, color: PIXEL ? (on ? UI.PK : UI.PM) : on ? C.ink : 0x5a3018 })]);
  if (badge) c.add([scene.add.circle(w / 2 - 10, top + 6, 13, PIXEL ? UI.R : 0xe2483d).setStrokeStyle(3, PIXEL ? UI.K : 0xffffff), text(scene, w / 2 - 10, top + 6, badge, 13, { weight: 900, color: 0xffffff })]);
  // Phaser tests a container's hit area from its top-left corner (it adds displayOrigin = size / 2 to the local
  // point), so the rectangle is given in those coordinates: x 0..w covers the tab, y starts at top + h / 2
  c.setSize(w, h).setInteractive(new Phaser.Geom.Rectangle(0, top + h / 2, w, h), Phaser.Geom.Rectangle.Contains);
  if (!on) {
    c.input!.cursor = 'pointer';
    c.on('pointerover', () => scene.tweens.add({ targets: c, y: -4, duration: 100 }));
    c.on('pointerout', () => scene.tweens.add({ targets: c, y: 0, duration: 100 }));
    c.on('pointerup', () => { sfx.tap(); onClick(); });
  }
  return c;
}

/** the frame of a menu screen: dimmed village, the window, tabs to every other menu, back to the village, money */
function menuFrame(scene: Phaser.Scene, current: string) {
  const s = S();
  dimVillage(scene);
  scene.add.container(MENU_BOX.x, MENU_BOX.y, [cardShape(scene, MENU_BOX.w, MENU_BOX.h, 30, C.surface, C.line, { shadow: 10 })]);
  backButton(scene, '← 村子', () => go(scene, 'Hub'), 66, 42).setScale(0.86);
  const due = queue(s, today(), nowMs()).filter(p => p.source === 'review' || p.source === 'longterm').length;
  const tw = 108, x0 = 140 + tw / 2;
  // the open tab is drawn last so it sits over its neighbours
  const tabs = MENU_TABS.filter(t => t[2] !== 'Forge' || forgeUnlocked(s)); // 锻造 appears with its book (GDD §2.4)
  const order = tabs.map((t, i) => [t, i] as const).sort(([a], [b]) => (a[2] === current ? 1 : 0) - (b[2] === current ? 1 : 0));
  for (const [[emoji, label, key], i] of order) {
    menuTab(scene, x0 + i * (tw + 4), tw, emoji, label, key === current, () => go(scene, key), key === 'Learn' && due ? String(due) : undefined);
  }
  const pill = (x: number, emoji: string, v: number, fill: number, stroke: number) =>
    scene.add.container(x, 40, [cardShape(scene, 112, 46, 22, fill, stroke, { shadow: 4, strokeW: 2 }), text(scene, 0, 0, `${emoji} ${v}`, 19, { weight: 800 })]);
  const gold = pill(W - 178, '🪙', s.currencies.gold, C.goldSoft, C.sunShade);
  const pts = pill(W - 60, '📖', s.currencies.points, C.leafSoft, C.leaf);
  return { gold, pts };
}

/** `back.keepBackdrop`: the screen drew its own background (the village is not painted over it) */
export function topBar(scene: Phaser.Scene, back?: { label: string; to: string; data?: object; keepBackdrop?: boolean }) {
  const s = S();
  const key = scene.scene.key;
  if (back?.to === 'Hub' && MENU_TABS.some(t => t[2] === key)) { const m = menuFrame(scene, key); return { chip: undefined, rk: undefined, ...m }; }
  if (back?.to === 'Hub' && !back.keepBackdrop) dimVillage(scene); // talks and other screens off the village
  if (back) backButton(scene, back.label, () => go(scene, back.to, back.data));
  const a = G().common.avatars.find(x => x.id === heroAvatar(s));
  const x0 = back ? 330 : 190;
  const chip = scene.add.container(x0, 40);
  const need = expNeed(s.adventure.level, s.adventure.rebirth);
  const bar = new Bar(scene, 40, 16, 150, 14, C.exp).set(s.adventure.exp / need, false);
  chip.add([cardShape(scene, 320, 64, 32, C.surface, C.line, { shadow: 5 }), heroFace(scene, -128, 0, heroLook(s), a?.emoji ?? '🧒'),
    text(scene, 40, -12, `${s.profile?.heroName ?? ''}  Lv ${s.adventure.level}${s.adventure.rebirth ? ` · ${s.adventure.rebirth}转` : ''}`, 18, { weight: 800 }), bar]);
  bar.setPosition(40, 16);
  // HP/MP carry over between battles, so the village shows them (and what refills them)
  { const t = text(scene, -146, 52, vitLine(s), 14, { weight: 800, align: 'left' }).setOrigin(0, 0.5);
    chip.add([cardShape(scene, t.width + 24, 28, 14, C.surface, C.line, { shadow: 0, strokeW: 2 }).setPosition(-146 + t.width / 2, 52), t]); }
  const rk = scene.add.container(x0 + 250, 40, [cardShape(scene, 150, 48, 24, C.dustSoft, C.dust, { shadow: 4, strokeW: 2 }), text(scene, 0, 0, '🔮 ' + rankName(s.rank), 18, { weight: 800, color: C.dust })]);
  const pill = (x: number, emoji: string, v: number, fill: number, stroke: number) =>
    scene.add.container(x, 40, [cardShape(scene, 140, 48, 24, fill, stroke, { shadow: 4, strokeW: 2 }), text(scene, 0, 0, `${emoji} ${v}`, 20, { weight: 800 })]);
  const gold = pill(W - 250, '🪙', s.currencies.gold, C.goldSoft, C.sunShade);
  const pts = pill(W - 95, '📖', s.currencies.points, C.leafSoft, C.leaf);
  return { chip, rk, gold, pts };
}

/** a short message that floats down from the top */
export function toast(scene: Phaser.Scene, msg: string, kind: 'ok' | 'bad' | 'info' = 'info') {
  const fill = kind === 'ok' ? C.leafSoft : kind === 'bad' ? C.coralSoft : C.surface, stroke = kind === 'ok' ? C.leaf : kind === 'bad' ? C.coral : C.line;
  const t = text(scene, 0, 0, msg, 22, { weight: 800, wrap: 900 });
  const c = scene.add.container(W / 2, -60, [cardShape(scene, Math.min(980, t.width + 60), t.height + 30, 22, fill, stroke), t]).setDepth(2000);
  scene.tweens.add({ targets: c, y: 110, duration: 260, ease: 'Back.out' });
  scene.tweens.add({ targets: c, alpha: 0, delay: 2200, duration: 300, onComplete: () => c.destroy() });
  if (kind === 'bad') sfx.bad(); else if (kind === 'ok') sfx.good();
}

/** a modal with a message and buttons; resolves with the index tapped */
export function dialog(scene: Phaser.Scene, msg: string, buttons: string[], opts: { title?: string; w?: number } = {}): Promise<number> {
  return new Promise(resolve => {
    const shade = scene.add.rectangle(W / 2, H / 2, W, H, PIXEL ? 0x2a160a : 0x17323a, 0).setInteractive().setDepth(1500);
    scene.tweens.add({ targets: shade, fillAlpha: 0.4, duration: 180 });
    const w = opts.w ?? 760;
    const body = text(scene, 0, 0, msg, 22, { wrap: w - 80 });
    const h = body.height + 190 + (opts.title ? 40 : 0);
    const box = scene.add.container(W / 2, H / 2).setDepth(1501);
    box.add(cardShape(scene, w, h, 30, C.surface, C.line, { shadow: 14, wood: true }));
    let y = -h / 2 + 50;
    if (opts.title) { box.add(text(scene, 0, y, opts.title, 30, { display: true })); y += 44; }
    body.setPosition(0, y + body.height / 2); box.add(body);
    const bw = Math.min(240, (w - 60) / buttons.length - 20);
    buttons.forEach((b, i) => box.add(new Button(scene, (i - (buttons.length - 1) / 2) * (bw + 20), h / 2 - 60, {
      label: b, kind: i === 0 ? 'go' : 'alt', w: bw, h: 60, size: 22,
      onClick: () => { shade.destroy(); box.destroy(); resolve(i); },
    })));
    box.setScale(0.8); scene.tweens.add({ targets: box, scale: 1, duration: 200, ease: 'Back.out' });
    sfx.open();
  });
}

/** a window with one text field (a real <input>, so tablets bring their own keyboard and Chinese input works);
   resolves the typed text, or null when cancelled */
export function askText(scene: Phaser.Scene, title: string, initial: string, max: number, opts: { hint?: string; placeholder?: string; password?: boolean; ok?: string; cancel?: string } = {}): Promise<string | null> {
  return new Promise(resolve => {
    const shade = scene.add.rectangle(W / 2, H / 2, W, H, PIXEL ? UI.K : 0x17323a, 0.4).setInteractive().setDepth(1500);
    const box = scene.add.container(W / 2, H / 2).setDepth(1501);
    box.add(cardShape(scene, 640, 340, 30, C.surface, C.line, { shadow: 14, wood: true }));
    box.add(text(scene, 0, -120, title, 30, { display: true }));
    if (opts.hint) box.add(text(scene, 0, -78, opts.hint, 17, { color: C.muted, weight: 800 }));
    box.add(cardShape(scene, 520, 76, 22, C.surface, C.line, { strokeW: 3 }).setPosition(0, -10));
    const input = document.createElement('input');
    input.maxLength = max; input.value = initial; input.placeholder = opts.placeholder ?? '';
    if (opts.password) { input.type = 'password'; input.autocomplete = 'new-password'; }
    Object.assign(input.style, { width: '460px', height: '56px', font: '700 28px Nunito, "Microsoft YaHei", sans-serif', border: 'none', outline: 'none', textAlign: 'center', background: 'transparent', color: css(C.ink) });
    // under the RES camera zoom (main.ts) Phaser shifts a DOM element by (zoom - 1) × half its size; move it back
    const dom = scene.add.dom(W / 2 + ((RES - 1) * 230) / RES, H / 2 - 10 + ((RES - 1) * 28) / RES, input).setDepth(1502);
    const done = (v: string | null) => { dom.destroy(); shade.destroy(); box.destroy(); resolve(v); };
    box.add(new Button(scene, -130, 110, { label: opts.ok ?? '好了', kind: 'go', w: 220, h: 60, size: 22, onClick: () => done(input.value) }));
    box.add(new Button(scene, 130, 110, { label: opts.cancel ?? '不改了', kind: 'alt', w: 220, h: 60, size: 22, onClick: () => done(null) }));
    input.addEventListener('keydown', e => { if (e.key === 'Enter') done(input.value); });
    setTimeout(() => { input.focus(); input.select(); }, 50);
    sfx.open();
  });
}

/** run an action on the server (online-server-spec §2.1) and give back its result; on a refusal the child is told why
    and null comes back (a 409, a kick or a dropped connection already have their own screen) */
export async function tryAct<R = any>(scene: Phaser.Scene, name: string, args: object = {}): Promise<R | null> {
  try { return await act<R>(name, args); }
  catch (e) {
    if (!(e instanceof ActionError)) console.warn('[act]', name, e);
    const msg = actFailText(e);
    if (msg && scene.sys.isActive()) toast(scene, msg, 'bad');
    return null;
  }
}

/** the add-points window (GDD §6.1; points.alloc / points.reset on `target`: 'hero' or a pet uid). One fixed panel:
    the free points in big type on top, then one row per stat — its name, the points already in it, what one point
    gives, and +1 / +5 — then 重置 (what it costs, `costLine` = resetCostText, asked again before it is paid) and 完成.
    Every tap updates the panel in place; resolves when 完成 is tapped. A pet's per-point numbers come in `gains`
    (petPointGain), the hero's from the table. */
export function pointsDialog(scene: Phaser.Scene, who: string, target: string, free: () => number, alloc: () => Record<string, number>, costLine: () => string, gains?: Record<string, Stats>) {
  return new Promise<void>(resolve => {
    const ids = pointStatIds(), name = (k: string) => G().common.attributes.find(a => a.id === k)?.name ?? k;
    const w = 860, rowH = 74, h = 280 + ids.length * rowH + (gains ? 30 : 0);
    const shade = scene.add.rectangle(W / 2, H / 2, W, H, PIXEL ? 0x2a160a : 0x17323a, 0).setInteractive().setDepth(1500);
    scene.tweens.add({ targets: shade, fillAlpha: 0.4, duration: 180 });
    const box = scene.add.container(W / 2, H / 2).setDepth(1501);
    box.add(cardShape(scene, w, h, 30, C.surface, C.line, { shadow: 14, wood: true }));
    let y = -h / 2 + 46;
    box.add(text(scene, 0, y, `✨ ${who} 加点`, 30, { display: true }));
    y += 50;
    const freeT = text(scene, 0, y, '', 26, { display: true }); box.add(freeT);
    y += 34;
    if (gains) { box.add(text(scene, 0, y, '宠物每点加多少看它天生哪项强：天生攻击高的，加攻击更多', 14, { color: C.muted })); y += 30; }
    const L = -w / 2 + 40, R = w / 2 - 40;
    let busy = false;
    const add = async (k: string, n: number) => {
      if (busy) return;
      const f = free();
      if (f <= 0) { toast(scene, '没有剩余属性点了', 'bad'); return; }
      busy = true;
      const ok = await tryAct(scene, 'points.alloc', { target, stat: k, n: Math.min(n, f) });
      busy = false;
      if (ok) { sfx.levelUp(); refresh(); }
    };
    const rows = ids.map((k, i) => {
      const ry = y + i * rowH + rowH / 2;
      const bg = scene.add.graphics(); bg.fillStyle(i % 2 ? C.surface : C.line, i % 2 ? 0 : 0.25).fillRoundedRect(L - 14, ry - rowH / 2 + 4, R - L + 28, rowH - 8, 14);
      const nameT = text(scene, L, ry - 13, name(k), 22, { display: true, align: 'left' }).setOrigin(0, 0.5);
      const hasT = text(scene, L + 120, ry - 13, '', 18, { weight: 800, align: 'left', color: C.blue }).setOrigin(0, 0.5);
      const eachT = text(scene, L, ry + 17, `每 1 点：${heroPointText(k, gains?.[k])}`, 15, { color: C.muted, align: 'left' }).setOrigin(0, 0.5);
      const b1 = new Button(scene, R - 190, ry, { label: '+1', kind: 'go', w: 96, h: 50, size: 22, onClick: () => void add(k, 1) });
      const b5 = new Button(scene, R - 60, ry, { label: '+5', kind: 'alt', w: 110, h: 50, size: 22, onClick: () => void add(k, 5) });
      box.add([bg, nameT, hasT, eachT, b1, b5]);
      return { k, hasT, b1, b5 };
    });
    const by = h / 2 - 84;
    const resetB = new Button(scene, -150, by, { label: '重置', kind: 'alt', w: 220, h: 60, size: 22, onClick: async () => {
      if (busy) return;
      if (!Object.values(alloc()).some(n => n)) { toast(scene, '还没加过点，不用重置', 'info'); return; }
      if ((await dialog(scene, `重置要花：${costLine()}\n确定把 ${who} 的属性点全部退回吗？`, ['重置', '算了'])) !== 0) return;
      busy = true;
      const ok = await tryAct(scene, 'points.reset', { target });
      busy = false;
      if (ok) { toast(scene, '属性点已重置', 'ok'); refresh(); }
    } });
    const doneB = new Button(scene, 150, by, { label: '完成', kind: 'go', w: 220, h: 60, size: 22, onClick: () => { shade.destroy(); box.destroy(); resolve(); } });
    const costT = text(scene, 0, by + 48, '', 14, { color: C.muted, wrap: w - 100 });
    box.add([resetB, doneB, costT]);
    const refresh = () => {
      const f = free(), a = alloc();
      freeT.setText(`剩余属性点：${f}`).setColor('#' + (f > 0 ? C.leaf : C.muted).toString(16).padStart(6, '0'));
      for (const r of rows) { r.hasT.setText(a[r.k] ? `已加 ${a[r.k]} 点` : ''); r.b1.setEnabled(f > 0); r.b5.setEnabled(f > 0); }
      costT.setText(`重置全部属性点要：${costLine()}`);
    };
    refresh();
    const fit = Math.min(1, (H - 30) / h);
    box.setScale(0.8 * fit); scene.tweens.add({ targets: box, scale: fit, duration: 200, ease: 'Back.out' });
    sfx.open();
  });
}

/** text listing for reward toasts */
export function gainsText(g: Gains | null) {
  if (!g) return '';
  const parts: string[] = [];
  if (g.exp) parts.push(`经验 +${g.exp}`);
  if (g.gold) parts.push(`🪙 +${g.gold}`);
  if (g.points) parts.push(`📖 +${g.points}`);
  for (const [id, n] of Object.entries(g.items)) { const it = G().common.items[id]; if (it) parts.push(`${it.emoji}${it.name} ×${n}`); }
  for (const e of g.equip) parts.push(`${G().common.equipment[e.base].emoji}${G().common.equipment[e.base].name}${e.enhance ? ` +${e.enhance}` : ""}${e.quality !== "white" ? `（${qualityName(e.quality)}）` : ""}`);
  // white drops sold themselves (equipment 3.0 §8); their gold is already in 🪙 above
  if (g.sold?.count) parts.push(`白装 ${g.sold.count} 件已自动卖出（🪙${g.sold.gold}）`);
  for (const s of g.skills) parts.push(`技能「${G().common.skills[s].name}」`);
  if (g.pet) parts.push(`宠物「${G().common.pets[g.pet].name}」`);
  // the level milestone's own reward (every 5 levels)
  if (g.levelUp?.gold) parts.push(`升级奖励 🪙 +${g.levelUp.gold}`);
  for (const [id, n] of Object.entries(g.levelUp?.items ?? {})) { const it = G().common.items[id]; if (it) parts.push(`升级奖励 ${it.emoji}${it.name} ×${n}`); }
  return parts.join('  ');
}

/** weapon types in Chinese */
export const WEAPON_ZH: Record<WeaponType, string> = { staff: '法杖', sword: '剑', blade: '短刀', hammer: '锤子', bow: '弓' };

/** a paged list with ◀ ▶; `start` = the page to open on (kept across a scene restart by the caller) */
export function paged<T>(scene: Phaser.Scene, items: T[], perPage: number, draw: (item: T, i: number, layer: Phaser.GameObjects.Container) => void, y = H - 50, x = W / 2, start = 0) {
  const layer = scene.add.container(0, 0);
  let page = 0;
  const pages = Math.max(1, Math.ceil(items.length / perPage));
  const label = text(scene, x, y, '', 20, { color: C.muted });
  const prev = new Button(scene, x - 150, y, { label: '‹ 上一页', kind: 'alt', w: 130, h: 48, size: 18, onClick: () => show(page - 1) });
  const next = new Button(scene, x + 150, y, { label: '下一页 ›', kind: 'alt', w: 130, h: 48, size: 18, onClick: () => show(page + 1) });
  const show = (p: number) => {
    page = Phaser.Math.Clamp(p, 0, pages - 1);
    layer.removeAll(true);
    items.slice(page * perPage, (page + 1) * perPage).forEach((it, i) => draw(it, i, layer));
    label.setText(`${page + 1} / ${pages}`);
    prev.setEnabled(page > 0); next.setEnabled(page < pages - 1);
    const vis = pages > 1; label.setVisible(vis); prev.setVisible(vis); next.setVisible(vis);
  };
  show(start);
  return { layer, refresh: () => show(page), page: () => page };
}

/* ---- scrolling lists (bag, forge, skills, pets) ---- */
const scrollMemory = new Map<string, number>();
export interface ScrollView { x: number; y: number; w: number; h: number }
/** every object in `o` and below it that takes input */
function eachInput(o: Phaser.GameObjects.GameObject, fn: (o: Phaser.GameObjects.GameObject) => void) {
  if (o.input) fn(o);
  if (o instanceof Phaser.GameObjects.Container) o.list.forEach(c => eachInput(c, fn));
}
/** A list that scrolls instead of paging: every item is drawn once (draw gets the item's index in the whole list,
   so its position formula just keeps going) into a layer that slides inside `view`. Drag it or use the mouse wheel;
   a drag never counts as a tap. Outside the view the layer is masked off, and items whose middle is outside it can
   not be clicked. A scrollbar shows on the right edge when there is more than fits. The offset is remembered per
   scene (and `key`) across restarts, so clicking an item keeps the place; `start` overrides that (e.g. 0 after a
   filter change). Inside a pop-up, pass `depth` (above the pop-up's card) so the list draws over it and only things
   above that depth block it, and call `destroy()` when the pop-up closes. `axis: 'x'` scrolls sideways instead (a
   route laid out left to right; the bar then runs along the bottom edge). Returns the layer, the current offset and
   destroy. */
export function scrollList<T>(scene: Phaser.Scene, items: T[], view: ScrollView, draw: (item: T, i: number, layer: Phaser.GameObjects.Container) => void, opts: { key?: string; start?: number; depth?: number; axis?: 'x' | 'y' } = {}) {
  const X = opts.axis === 'x';
  const layer = scene.add.container(0, 0);
  if (opts.depth !== undefined) layer.setDepth(opts.depth);
  items.forEach((it, i) => draw(it, i, layer));
  const memKey = scene.scene.key + ':' + (opts.key ?? '');
  // how far it can scroll: the lowest (rightmost) child's edge (in layer space) past the view's, plus a little air
  const bounds = (c: unknown) => (c as Phaser.GameObjects.Components.GetBounds).getBounds?.();
  const far = layer.list.reduce((m, c) => Math.max(m, (X ? bounds(c)?.right : bounds(c)?.bottom) ?? 0), 0);
  const max = Math.max(0, far + (X ? 40 : 12) - (X ? view.x + view.w : view.y + view.h));
  let offset = Phaser.Math.Clamp(opts.start ?? scrollMemory.get(memKey) ?? 0, 0, max);
  // the mask: only the view rectangle shows (a Phaser 4 filter mask, in screen space)
  const shape = new Phaser.GameObjects.Graphics(scene).fillStyle(0xffffff, 1).fillRect(view.x, view.y, view.w, view.h);
  layer.enableFilters();
  layer.filters?.external.addMask(shape, false, scene.cameras.main);
  const bar = scene.add.graphics();
  if (opts.depth !== undefined) bar.setDepth(opts.depth + 1);
  const inView = (p: Phaser.Input.Pointer) => p.worldX >= view.x && p.worldX <= view.x + view.w && p.worldY >= view.y && p.worldY <= view.y + view.h; // world space: the camera may zoom (main.ts RES)
  const apply = () => {
    if (X) layer.x = -offset; else layer.y = -offset;
    scrollMemory.set(memKey, offset);
    for (const c of layer.list) {
      const b = bounds(c);
      if (!b) continue;
      const on = X ? b.right > view.x && b.left < view.x + view.w : b.bottom > view.y && b.top < view.y + view.h;
      const mid = X ? b.centerX > view.x && b.centerX < view.x + view.w : b.centerY > view.y && b.centerY < view.y + view.h;
      (c as unknown as Phaser.GameObjects.Components.Visible).setVisible(on);
      eachInput(c, o => { o.input!.enabled = mid && !dragging; });
    }
    bar.clear();
    if (max > 0 && PIXEL) { // pixel look (design/pixel-art-system.md 4.5): a sunken groove and a steel thumb, 3 art pixels wide
      const t = PU * 3;
      if (X) {
        const tw = snapPU(Math.max(60, view.w * view.w / (view.w + max))), tx = snapPU(view.x + (view.w - tw) * offset / max), y = view.y + view.h - t;
        inset(bar, view.x, y, view.w, t);
        bar.fillStyle(UI.K, 1).fillRect(tx, y, tw, t).fillStyle(UI.S, 1).fillRect(tx + PU, y + PU, tw - PU * 2, PU).fillStyle(UI.L, 1).fillRect(tx + PU, y + PU, PU, PU);
      } else {
        const th = snapPU(Math.max(40, view.h * view.h / (view.h + max))), ty = snapPU(view.y + (view.h - th) * offset / max), x = view.x + view.w - t;
        inset(bar, x, view.y, t, view.h);
        bar.fillStyle(UI.K, 1).fillRect(x, ty, t, th).fillStyle(UI.S, 1).fillRect(x + PU, ty + PU, PU, th - PU * 2).fillStyle(UI.L, 1).fillRect(x + PU, ty + PU, PU, PU * 2);
      }
    } else if (max > 0 && X) {
      const tw = Math.max(60, view.w * view.w / (view.w + max)), tx = view.x + (view.w - tw) * offset / max;
      bar.fillStyle(C.line, 0.5).fillRoundedRect(view.x, view.y + view.h - 8, view.w, 6, 3);
      bar.fillStyle(C.sunShade, 0.9).fillRoundedRect(tx, view.y + view.h - 8, tw, 6, 3);
    } else if (max > 0) {
      const th = Math.max(40, view.h * view.h / (view.h + max)), ty = view.y + (view.h - th) * offset / max;
      bar.fillStyle(C.line, 0.5).fillRoundedRect(view.x + view.w - 8, view.y, 6, view.h, 3);
      bar.fillStyle(C.sunShade, 0.9).fillRoundedRect(view.x + view.w - 8, ty, 6, th, 3);
    }
  };
  // a pop-up (depth 1500) over the list takes the pointer, not the list
  const blockAt = Math.max(1000, (opts.depth ?? 0) + 2);
  const blocked = (over: Phaser.GameObjects.GameObject[]) => over.some(o => ((o as unknown as { depth?: number }).depth ?? 0) >= blockAt);
  let startY: number | null = null, startOff = 0, dragging = false;
  const at = (p: Phaser.Input.Pointer) => (X ? p.worldX : p.worldY);
  const down = (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => { if (max > 0 && inView(p) && !blocked(over)) { startY = at(p); startOff = offset; } };
  const move = (p: Phaser.Input.Pointer) => {
    if (startY === null || !p.isDown) return;
    if (!dragging && Math.abs(at(p) - startY) > 10) dragging = true;
    if (dragging) { offset = Phaser.Math.Clamp(startOff - (at(p) - startY), 0, max); apply(); }
  };
  const up = () => { startY = null; if (dragging) scene.time.delayedCall(0, () => { dragging = false; apply(); }); };
  const wheel = (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[], dx: number, dy: number) => {
    if (max > 0 && inView(p) && !blocked(over)) { offset = Phaser.Math.Clamp(offset + (X && Math.abs(dx) > Math.abs(dy) ? dx : dy) * 0.8, 0, max); apply(); }
  };
  scene.input.on('pointerdown', down); scene.input.on('pointermove', move); scene.input.on('pointerup', up); scene.input.on('wheel', wheel);
  const off = () => { scene.input.off('pointerdown', down); scene.input.off('pointermove', move); scene.input.off('pointerup', up); scene.input.off('wheel', wheel); shape.destroy(); };
  scene.events.once('shutdown', off);
  apply();
  /** remove the list (for a pop-up that closes while its scene keeps running) */
  const destroy = () => { scene.events.off('shutdown', off); off(); layer.destroy(); bar.destroy(); };
  return { layer, offset: () => offset, destroy };
}

export const qualityColor = (q: string) => G().common.qualities.find(x => x.id === q)?.color ?? C.muted;
export const qualityName = (q: string) => G().common.qualities.find(x => x.id === q)?.name ?? '';
export const qualityLabel = (q: string) => q === 'set' ? '套装' : `${qualityName(q)}色`;
export { css };
