/* Boot: content, FSRS, device login, save (local + mock server), voice manifest, subscription check,
   then route to the paywall, hero creation or the region hub. */
import Phaser from 'phaser';
import { C, W, H, text } from '../ui/kit';
import { makeFxTextures } from '../ui/fx';
import { makeSkillTextures } from '../ui/skillfx';
import { loadContent } from '../core/data/content';
import { initFsrs } from '../core/learn/fsrs';
import { startSave } from '../core/progress/sync';
import { refreshSubscription, locked } from '../core/progress/subscription';
import { initAudio, warmAudio } from '../core/audio';
import { api, kv, day, now } from '../app';
import { queue } from '../core/learn/engine';

/** how many upcoming learning items get their voice clips decoded ahead after boot */
const WARM_ITEMS = 30;
import { S, commit } from '../core/progress/save';
import { rollCommissions } from '../core/progress/quests';
import { usePixelEmoji, installEmojiText, pixelizeEffects, loadCharArt, borrowArt } from '../ui/pixel';
import { G } from '../core/data/content';
import { loadPackArt } from '../ui/packart';
import { loadHdArt } from '../ui/hdart';
import { PIXEL } from '../ui/pixel';

export class Boot extends Phaser.Scene {
  constructor() { super('Boot'); }
  create() {
    installEmojiText();
    makeFxTextures(this);
    makeSkillTextures(this);
    pixelizeEffects(this);
    const msg = text(this, W / 2, H / 2, '正在打开冒险日记…', 26, { color: C.muted });
    this.start().catch(e => { console.error(e); msg.setText('加载失败：' + (e?.message ?? e)); });
  }
  private async start() {
    await loadContent();
    borrowArt(Object.fromEntries(Object.values(G().common.pets).filter(p => p.art).map(p => [p.id, p.art!])));
    if (PIXEL) { await loadPackArt(this); await loadCharArt(this); await loadHdArt(this); }
    await initFsrs();
    let device = kv.getItem('yuling:device');
    if (!device) { device = Math.random().toString(36).slice(2) + Date.now().toString(36); kv.setItem('yuling:device', device); }
    await api.authDevice(device);
    await startSave(api, kv);
    const s = S();
    usePixelEmoji(this);
    if (!G().regions.some(r => r.id === s.currentRegion)) s.currentRegion = G().regions[0].id;
    this.sound.mute = s.settings.muted;
    try {
      const m = await fetch('audio/knowledge/manifest.json').then(r => (r.ok ? r.json() : {}));
      initAudio(this.game, m, 'audio/knowledge/');
      // only what the child will hear soon: every text of the next WARM_ITEMS items in the learning queue
      setTimeout(() => void warmAudio(queue(S(), day(), now()).slice(0, WARM_ITEMS).flatMap(p => Object.values(p.item).filter((v): v is string => typeof v === 'string'))), 2500);
    } catch { initAudio(this.game, {}, ''); }
    await refreshSubscription(api);
    // a hero made before names were unique (save version 5): take its name now; a clash only waits for the real server
    if (s.profile?.playerId) api.claimName(s.profile.playerId, s.profile.heroName).catch(() => {});
    rollCommissions(s);
    commit();
    document.getElementById('boot')?.remove();
    this.scene.start(locked() ? 'Paywall' : !s.profile ? 'CreateHero' : 'Hub');
  }
}
