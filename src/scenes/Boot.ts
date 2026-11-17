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
import { api, kv } from '../app';
import { S, commit } from '../core/progress/save';
import { rollCommissions } from '../core/progress/quests';
import { usePixelEmoji, installEmojiText, pixelizeEffects, loadCharArt } from '../ui/pixel';
import { G } from '../core/data/content';
import { loadPackArt } from '../ui/packart';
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
  /** Spine characters from the spines table; one that fails to load is simply drawn as its emoji */
  private loadSpines() {
    const list = Object.values(G().common.spines ?? {});
    if (!list.length) return Promise.resolve();
    for (const s of list) {
      const base = `assets/spine/${encodeURIComponent(s.id)}/`;
      if (/.json$/i.test(s.skeleton)) this.load.spineJson('spine:' + s.id, base + encodeURIComponent(s.skeleton));
      else this.load.spineBinary('spine:' + s.id, base + encodeURIComponent(s.skeleton));
      this.load.spineAtlas('spine:' + s.id + ':atlas', base + encodeURIComponent(s.atlas));
    }
    this.load.on('loaderror', (f: { key: string }) => console.warn('[spine] failed to load', f.key));
    return new Promise<void>(r => { this.load.once('complete', () => r()); this.load.start(); });
  }
  private async start() {
    await loadContent();
    await this.loadSpines();
    if (PIXEL) { await loadPackArt(this); await loadCharArt(this); }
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
      setTimeout(() => void warmAudio(), 2500);
    } catch { initAudio(this.game, {}, ''); }
    await refreshSubscription(api);
    rollCommissions(s);
    commit();
    document.getElementById('boot')?.remove();
    this.scene.start(locked() ? 'Paywall' : !s.profile ? 'CreateHero' : 'Hub');
  }
}
