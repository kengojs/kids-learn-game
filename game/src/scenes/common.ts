/* Pieces shared by every screen: backdrop, top bar (hero, level, rank, gold, points), toasts, dialogs,
   paged lists. */
import Phaser from 'phaser';
import { C, W, H, Button, text, cardShape, art, Bar, css, WOOD, PU, pxBox, roundRect } from '../ui/kit';
import { scenery, lookOf } from '../ui/scenery';
import { S, commit } from '../core/progress/save';
import { vitLine } from '../core/progress/vitals';
import { stopVoice, sfx, music } from '../core/audio';

/** the background music for each screen; screens not listed play the village tune (Battle picks its own) */
const MOOD: Record<string, string | null> = { Story: 'story', CreateHero: 'story', Explore: 'explore', Battle: null, BattleEnd: null };
import { G, region } from '../core/data/content';
import { rankName } from '../core/learn/engine';
import { expNeed } from '../core/progress/adventure';
import type { Gains } from '../core/progress/adventure';
import { locked } from '../core/progress/subscription';
import { pixelHead, PIXEL } from '../ui/pixel';
import { tileVillageTexture, TILE_K } from '../ui/tilemap';
import { queue } from '../core/learn/engine';
import { today, nowMs } from '../core/progress/save';
import { forgeUnlocked } from '../core/forge/forge';

export function backdrop(scene: Phaser.Scene, top = C.skyTop, bottom = 0xcdeccf) {
  scenery(scene, top, bottom, 'meadow');
}
export function regionBackdrop(scene: Phaser.Scene, stage = false) {
  const r = region(S().currentRegion);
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
export function go(scene: Phaser.Scene, key: string, data?: object) {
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
/** the hero's face for the top bar: the pixel sprite's head, else the avatar emoji */
function heroFace(scene: Phaser.Scene, x: number, y: number, avatar: string, emoji: string) {
  const hk = pixelHead(scene, avatar);
  return hk ? scene.add.image(x, y, hk).setScale(52 / scene.textures.get(hk).getSourceImage().width) : art(scene, x, y, emoji, 44);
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
  const key = PIXEL ? tileVillageTexture(scene) : '';
  if (key) scene.add.image(0, 0, key).setOrigin(0, 0).setScale(TILE_K);
  scene.add.rectangle(W / 2, H / 2, W, H, 0x2a160a, key ? 0.5 : 0.25);
}

/** a tab on the window's top edge; the open one is paper and joins the window, the others are wood and sit behind */
function menuTab(scene: Phaser.Scene, x: number, w: number, emoji: string, label: string, on: boolean, onClick: () => void, badge?: string) {
  const top = on ? 8 : 16, bot = on ? MENU_BOX.y - MENU_BOX.h / 2 + 22 : MENU_BOX.y - MENU_BOX.h / 2 + 4, h = bot - top;
  const c = scene.add.container(x, 0);
  const g = scene.add.graphics();
  if (PIXEL) {
    g.fillStyle(WOOD.outline, 1); pxBox(g, -w / 2, top, w, h + 12, 16);
    g.fillStyle(on ? WOOD.paperDeep : WOOD.light, 1); pxBox(g, -w / 2 + PU, top + PU, w - PU * 2, h + 12, 10);
    g.fillStyle(on ? 0xfff6dd : 0xf0b874, 1).fillRect(-w / 2 + PU * 3, top + PU, w - PU * 6, PU);
    if (on) g.fillStyle(WOOD.paperDeep, 1).fillRect(-w / 2 + PU, bot - PU * 2, w - PU * 2, PU * 4); // cut through the window's frame
  } else c.add(roundRect(scene, w, h + 20, 14, on ? C.surface : C.line, C.line).setY(top + (h + 20) / 2));
  c.add(g);
  const cy = top + (on ? 30 : 26);
  c.add([art(scene, -w / 2 + 26, cy, emoji, on ? 30 : 26), text(scene, 14, cy, label, on ? 19 : 17, { weight: 800, color: on ? C.ink : 0x5a3018 })]);
  if (badge) c.add([scene.add.circle(w / 2 - 10, top + 6, 13, 0xe2483d).setStrokeStyle(3, 0xffffff), text(scene, w / 2 - 10, top + 6, badge, 13, { weight: 900, color: 0xffffff })]);
  c.setSize(w, h).setInteractive(new Phaser.Geom.Rectangle(-w / 2, top, w, h), Phaser.Geom.Rectangle.Contains);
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
  scene.add.container(MENU_BOX.x, MENU_BOX.y, [cardShape(scene, MENU_BOX.w, MENU_BOX.h, 30, PIXEL ? WOOD.paperDeep : C.surface, C.line, { shadow: 10 })]);
  backButton(scene, '← 村子', () => go(scene, 'Hub'), 66, 42).setScale(0.86);
  const due = queue(s, today(), nowMs()).filter(p => p.source === 'review' || p.source === 'longterm').length;
  const tw = 108, x0 = 140 + tw / 2;
  // the open tab is drawn last so it sits over its neighbours
  const order = MENU_TABS.map((t, i) => [t, i] as const).sort(([a], [b]) => (a[2] === current ? 1 : 0) - (b[2] === current ? 1 : 0));
  for (const [[emoji, label, key], i] of order) {
    const lock = key === 'Forge' && !forgeUnlocked(s);
    menuTab(scene, x0 + i * (tw + 4), tw, lock ? '🔒' : emoji, label, key === current, () => go(scene, key), key === 'Learn' && due ? String(due) : undefined);
  }
  const pill = (x: number, emoji: string, v: number, fill: number, stroke: number) =>
    scene.add.container(x, 40, [cardShape(scene, 112, 46, 22, fill, stroke, { shadow: 4, strokeW: 2 }), text(scene, 0, 0, `${emoji} ${v}`, 19, { weight: 800 })]);
  const gold = pill(W - 178, '🪙', s.currencies.gold, C.goldSoft, C.sunShade);
  const pts = pill(W - 60, '📖', s.currencies.points, C.leafSoft, C.leaf);
  return { gold, pts };
}

export function topBar(scene: Phaser.Scene, back?: { label: string; to: string; data?: object }) {
  const s = S();
  const key = scene.scene.key;
  if (back?.to === 'Hub' && MENU_TABS.some(t => t[2] === key)) { const m = menuFrame(scene, key); return { chip: undefined, rk: undefined, ...m }; }
  if (back?.to === 'Hub') dimVillage(scene); // talks and other screens off the village
  if (back) backButton(scene, back.label, () => go(scene, back.to, back.data));
  const a = G().common.avatars.find(x => x.id === s.profile?.avatar);
  const x0 = back ? 330 : 190;
  const chip = scene.add.container(x0, 40);
  const need = expNeed(s.adventure.level, s.adventure.rebirth);
  const bar = new Bar(scene, 40, 16, 150, 14, C.exp).set(s.adventure.exp / need, false);
  chip.add([cardShape(scene, 320, 64, 32, C.surface, C.line, { shadow: 5 }), heroFace(scene, -128, 0, s.profile?.avatar ?? '', a?.emoji ?? '🧒'),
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

/** text listing for reward toasts */
export function gainsText(g: Gains | null) {
  if (!g) return '';
  const parts: string[] = [];
  if (g.exp) parts.push(`经验 +${g.exp}`);
  if (g.gold) parts.push(`🪙 +${g.gold}`);
  if (g.points) parts.push(`📖 +${g.points}`);
  for (const [id, n] of Object.entries(g.items)) { const it = G().common.items[id]; if (it) parts.push(`${it.emoji}${it.name} ×${n}`); }
  for (const e of g.equip) parts.push(`${G().common.equipment[e.base].emoji}${G().common.equipment[e.base].name}`);
  for (const s of g.skills) parts.push(`技能「${G().common.skills[s].name}」`);
  if (g.pet) parts.push(`宠物「${G().common.pets[g.pet].name}」`);
  return parts.join('  ');
}

/** page through a list of rows; draws page `p` and the ◀ ▶ buttons */
export function paged<T>(scene: Phaser.Scene, items: T[], perPage: number, draw: (item: T, i: number, layer: Phaser.GameObjects.Container) => void, y = H - 50, x = W / 2) {
  const layer = scene.add.container(0, 0);
  let page = 0;
  const pages = Math.max(1, Math.ceil(items.length / perPage));
  const label = text(scene, x, y, '', 20, { color: C.muted });
  const prev = new Button(scene, x - 130, y, { label: '◀', kind: 'alt', w: 80, h: 50, onClick: () => show(page - 1) });
  const next = new Button(scene, x + 130, y, { label: '▶', kind: 'alt', w: 80, h: 50, onClick: () => show(page + 1) });
  const show = (p: number) => {
    page = Phaser.Math.Clamp(p, 0, pages - 1);
    layer.removeAll(true);
    items.slice(page * perPage, (page + 1) * perPage).forEach((it, i) => draw(it, i, layer));
    label.setText(`${page + 1} / ${pages}`);
    prev.setEnabled(page > 0); next.setEnabled(page < pages - 1);
    const vis = pages > 1; label.setVisible(vis); prev.setVisible(vis); next.setVisible(vis);
  };
  show(0);
  return { layer, refresh: () => show(page) };
}

export const qualityColor = (q: string) => G().common.qualities.find(x => x.id === q)?.color ?? C.muted;
export const qualityName = (q: string) => G().common.qualities.find(x => x.id === q)?.name ?? '';
export { css };
