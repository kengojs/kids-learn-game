/* Boot: content → login (or resume) → server save → voice → subscription → paywall / create hero / hub. */
import Phaser from 'phaser';
import { C, W, H, text } from '../ui/kit';
import { makeFxTextures } from '../ui/fx';
import { makeSkillTextures } from '../ui/skillfx';
import { loadContent } from '../core/data/content';
import { initFsrs } from '../core/learn/fsrs';
import { startSave } from '../core/progress/sync';
import { refreshSubscription, locked } from '../core/progress/subscription';
import { initAudio, warmAudio } from '../core/audio';
import { api, kv, day, now, getToken, setToken } from '../app';
import { queue } from '../core/learn/engine';
import { AuthError, ClientTooOldError, OfflineError } from '../core/api/api';

/** how many upcoming learning items get their voice clips decoded ahead after boot */
const WARM_ITEMS = 30;
import { S, commit } from '../core/progress/save';
import { setActor } from '../core/progress/act';
import { usePixelEmoji, installEmojiText, pixelizeEffects, loadCharArt, charArtProgress, queueEquipArt, borrowArt } from '../ui/pixel';
import { G } from '../core/data/content';
import { loadPackArt } from '../ui/packart';
import { loadHdArt } from '../ui/hdart';
import { PIXEL } from '../ui/pixel';
import { dialog, toast, go, setBattleGate } from './common';
import { mountOnlineUi, type OnlineUiHandle } from '../ui/online';
import { partyBattleGate } from '../ui/partyplay';
import type { OnlineSession } from '../core/progress/online';

/** the HTML loading screen (index.html #boot): its label and bar (0..1); false once the game has removed it */
function bootNote(label: string, frac: number): boolean {
  const el = document.getElementById('boot');
  if (!el) return false;
  const l = document.getElementById('boot-label'), f = document.getElementById('boot-fill');
  if (l) l.textContent = label;
  if (f) f.style.width = Math.round(Math.max(0, Math.min(1, frac)) * 100) + '%';
  return true;
}

/** wait for the character pictures (they load behind the login page), showing how far they are */
async function waitCharArt(scene: Phaser.Scene): Promise<void> {
  const ready = loadCharArt();
  if (charArtProgress() >= 1) { await ready; return; }
  const label = () => `正在准备角色… ${Math.round(charArtProgress() * 100)}%`;
  let note = null as Phaser.GameObjects.Text | null;
  const paint = () => {
    if (bootNote(label(), charArtProgress())) return;
    note ??= text(scene, W / 2, H / 2 + 50, '', 22, { color: C.muted }).setDepth(51);
    if (note.active) note.setText(label());
  };
  paint();
  const timer = setInterval(paint, 150);
  try { await ready; } finally { clearInterval(timer); note?.destroy(); }
}

let liveSession: OnlineSession | null = null;
let onlineUi: OnlineUiHandle | null = null;

export function getLiveSession(): OnlineSession | null { return liveSession; }

/** clear token, stop sync / overlays, go to the login scene */
export function logoutToLogin(game: Phaser.Game): void {
  setToken(null);
  liveSession?.stop();
  liveSession = null;
  setActor(null);
  onlineUi?.destroy();
  onlineUi = null;
  for (const s of game.scene.scenes) {
    if (s.sys.settings.active && s.scene.key !== 'Login') s.scene.stop();
  }
  game.scene.start('Login', {});
}

/** after a successful login (or resume): load save, mount overlays, enter the game */
export async function continueAfterLogin(scene: Phaser.Scene): Promise<void> {
  const msg = text(scene, W / 2, H / 2, '正在打开冒险日记…', 26, { color: C.muted }).setDepth(50);
  try {
    await enterGame(scene);
  } catch (e) {
    console.error(e);
    msg.setText('加载失败：' + ((e as Error)?.message ?? e));
  }
}

async function enterGame(scene: Phaser.Scene): Promise<void> {
  liveSession?.stop();
  onlineUi?.destroy();
  liveSession = null;
  setActor(null);
  onlineUi = null;

  let userId = '';
  try { userId = (await api.resume()).userId; } catch { /* token already validated upstream */ }

  const result = await startSave(api, kv, {
    userId,
    offerLocal: async () => {
      const i = await dialog(scene, '这台设备上还有以前的进度。要把它们带到这个账号吗？', ['带上', '不要，重新开始'], { title: '发现本地进度' });
      return i === 0;
    },
    onConflict: () => {
      // the boot / login scene is long gone by now: move the screen the player is looking at
      const active = scene.game.scene.getScenes(true).find(s => s.scene.key !== 'OnlineOverlay');
      if (!active) return;
      if (active.scene.key !== 'Hub') go(active, 'Hub');
      // the overlay scene sits above every screen and outlives the move to the village
      toast(scene.game.scene.getScene('OnlineOverlay') ?? active, '进度已从服务器同步', 'info');
    },
    isOnline: () => typeof navigator === 'undefined' ? true : navigator.onLine,
    onBrowserOnline: fn => {
      if (typeof window === 'undefined') return () => {};
      window.addEventListener('online', fn);
      return () => window.removeEventListener('online', fn);
    },
    onBrowserOffline: fn => {
      if (typeof window === 'undefined') return () => {};
      window.addEventListener('offline', fn);
      return () => window.removeEventListener('offline', fn);
    },
  });

  if (result.clientTooOld) {
    showUpdate(scene, result.minVersion);
    return;
  }
  if (result.blocked) {
    showSaveTooNew(scene);
    return;
  }

  liveSession = result.session;
  setActor(liveSession);
  if (liveSession) {
    onlineUi = mountOnlineUi(scene.game, liveSession, {
      onRelogin: () => logoutToLogin(scene.game),
    });
  }
  setBattleGate(partyBattleGate); // 统一组队: in a team, fights start as team fights (ui/partyplay.ts)

  const s = S();
  usePixelEmoji(scene);
  if (!G().regions.some(r => r.id === s.currentRegion)) { s.currentRegion = G().regions[0].id; commit(); }
  scene.sound.mute = s.settings.muted;
  try {
    const m = await fetch('audio/knowledge/manifest.json').then(r => (r.ok ? r.json() : {}));
    initAudio(scene.game, m, 'audio/knowledge/');
    setTimeout(() => void warmAudio(queue(S(), day(), now()).slice(0, WARM_ITEMS).flatMap(p => Object.values(p.item).filter((v): v is string => typeof v === 'string'))), 2500);
  } catch { initAudio(scene.game, {}, ''); }
  await refreshSubscription(api);
  if (s.profile?.playerId) api.claimName(s.profile.playerId, s.profile.heroName).catch(() => {});
  await waitCharArt(scene);
  document.getElementById('boot')?.remove();
  if (locked()) { scene.scene.start('Paywall'); return; }
  if (!s.profile) { scene.scene.start('CreateHero'); return; }
  // mid-fight reconnect: jump straight into the party battle
  try {
    const snap = await api.getParty();
    if (snap.party?.state === 'fighting') {
      liveSession?.handleServerEvent({ type: 'party', party: snap.party });
      if (snap.round) liveSession?.handleServerEvent(snap.round);
      scene.scene.start('Battle', { party: true, partyId: snap.party.id });
      return;
    }
    if (snap.party) liveSession?.handleServerEvent({ type: 'party', party: snap.party });
  } catch { /* no party / offline: fall through to Hub */ }
  scene.scene.start('Hub');
}

function showSaveTooNew(scene: Phaser.Scene) {
  document.getElementById('boot')?.remove();
  scene.children.removeAll();
  scene.add.rectangle(W / 2, H / 2, W, H, C.bg);
  text(scene, W / 2, H / 2 - 30, '这个存档来自更新版本的游戏', 34, { display: true });
  text(scene, W / 2, H / 2 + 30, '请先把游戏更新到最新版本再玩，你的进度都还在。', 22, { color: C.muted });
}

function showUpdate(scene: Phaser.Scene, _min?: number) {
  document.getElementById('boot')?.remove();
  scene.children.removeAll();
  scene.add.rectangle(W / 2, H / 2, W, H, C.bg);
  text(scene, W / 2, H / 2 - 30, '请更新游戏', 34, { display: true });
  text(scene, W / 2, H / 2 + 30, '这个版本太旧了，更新后再来玩吧。你的进度都还在。', 22, { color: C.muted });
}

export class Boot extends Phaser.Scene {
  constructor() { super('Boot'); }
  create(data: { forceUpdate?: boolean; minVersion?: number } = {}) {
    installEmojiText();
    makeFxTextures(this);
    makeSkillTextures(this);
    pixelizeEffects(this);
    if (data.forceUpdate) { showUpdate(this, data.minVersion); return; }
    const msg = text(this, W / 2, H / 2, '正在打开冒险日记…', 26, { color: C.muted });
    this.start().catch(e => { console.error(e); msg.setText('加载失败：' + (e?.message ?? e)); });
  }
  private async start() {
    bootNote('正在加载…', 0.05);
    await loadContent();
    borrowArt(Object.fromEntries(Object.values(G().common.pets).filter(p => p.art).map(p => [p.id, p.art!])));
    if (PIXEL) {
      // the big character pictures load on behind the login page (waitCharArt before the game opens); the icons,
      // effects and equipment pictures the first screens need come first
      void loadCharArt();
      let [from, span] = [0.1, 0.2]; // the pack's icons and effects, then the icons, backgrounds and equipment
      const onProgress = (v: number) => bootNote(`正在加载… ${Math.round((from + v * span) * 100)}%`, from + v * span);
      this.load.on('progress', onProgress);
      await loadPackArt(this);
      [from, span] = [0.3, 0.65];
      queueEquipArt(this);
      await loadHdArt(this);
      this.load.off('progress', onProgress);
    }
    await initFsrs();

    const token = getToken();
    if (token) {
      try {
        await api.resume();
        await enterGame(this);
        return;
      } catch (e) {
        if (e instanceof ClientTooOldError) { showUpdate(this, e.minVersion); return; }
        if (e instanceof OfflineError) {
          // cannot play offline: stay and retry resume, or go login if token is bad after reconnect
          text(this, W / 2, H / 2 + 50, '网络断开了，正在重新连接…', 22, { color: C.muted });
          await this.waitOnlineResume();
          return;
        }
        if (e instanceof AuthError) setToken(null);
        else setToken(null);
      }
    }
    document.getElementById('boot')?.remove();
    this.scene.start('Login', {});
  }

  private async waitOnlineResume() {
    for (;;) {
      await new Promise(r => setTimeout(r, 2000));
      if (typeof navigator !== 'undefined' && !navigator.onLine) continue;
      try {
        await api.resume();
        await enterGame(this);
        return;
      } catch (e) {
        if (e instanceof ClientTooOldError) { showUpdate(this, e.minVersion); return; }
        if (e instanceof AuthError) { setToken(null); document.getElementById('boot')?.remove(); this.scene.start('Login', {}); return; }
        if (!(e instanceof OfflineError)) { setToken(null); document.getElementById('boot')?.remove(); this.scene.start('Login', {}); return; }
      }
    }
  }
}
