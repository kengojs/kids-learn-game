import Phaser from 'phaser';
import '@fontsource/baloo-2/600.css';
import '@fontsource/baloo-2/800.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import { W, H, C } from './ui/kit';
import { RES, queueRegionBgs } from './ui/hdart';
import { loadingPreload } from './ui/loading';
import { S } from './core/progress/save';
import { act } from './core/progress/act';
import { Boot } from './scenes/Boot';
import { LoginScene } from './scenes/Login';
import { CreateHeroScene } from './scenes/CreateHero';
import { PlacementScene } from './scenes/Placement';
import { TrialScene } from './scenes/Trial';
import { HatchScene } from './scenes/Hatch';
import { StoryScene } from './scenes/Story';
import { ExploreScene } from './scenes/Explore';
import { HubScene } from './scenes/Hub';
import { SocialScene } from './scenes/Social';
import { ArenaScene } from './scenes/Arena';
import { BattleScene } from './scenes/Battle';
import { BattleEndScene } from './scenes/BattleEnd';
import { ClearScene } from './scenes/Clear';
import { FilmScene } from './scenes/Film';
import { NpcScene } from './scenes/Npc';
import { HeroScene, SkillsScene, BagScene, PetsScene } from './scenes/Hero';
import { ForgeScene } from './scenes/Forge';
import { DungeonScene } from './scenes/Dungeon';
import { BossChallengeScene } from './scenes/BossChallenge';
import { QuestsScene, LearnScene, WorldScene, PaywallScene } from './scenes/Menu';
import { TalesScene, TaleReadScene } from './scenes/Tales';

const SCENES = [Boot, LoginScene, CreateHeroScene, PlacementScene, StoryScene, ExploreScene, HubScene, SocialScene, ArenaScene, BattleScene, BattleEndScene, ClearScene, FilmScene, NpcScene, HeroScene, SkillsScene, BagScene, PetsScene, ForgeScene, DungeonScene, BossChallengeScene, QuestsScene, LearnScene, TrialScene, HatchScene, WorldScene, PaywallScene, TalesScene, TaleReadScene];

// every screen (but Boot) first fetches the painted backgrounds of the region the child is in, and frees the other
// regions' ones (hdart.ts queueRegionBgs): start-up no longer loads all of them
const regionNow = () => (S()?.profile ? S().currentRegion : '');
for (const K of SCENES) {
  if (K === Boot) continue;
  const proto = K.prototype as unknown as { preload?: () => void };
  const own = proto.preload;
  proto.preload = function (this: Phaser.Scene) { loadingPreload(this); queueRegionBgs(this, regionNow()); own?.call(this); };
}

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  // drawn RES times bigger on sharp screens; every scene's camera zooms by RES, so scenes keep using 1280 x 800
  width: W * RES,
  height: H * RES,
  backgroundColor: C.skyBot,
  dom: { createContainer: true }, // the hero-name <input>
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  input: { activePointers: 2 },
  scene: SCENES,
});

// every scene sees the 1280 x 800 world through a camera zoomed by RES (input follows the camera)
if (RES !== 1) game.events.once(Phaser.Core.Events.READY, () => {
  for (const sc of game.scene.scenes) {
    const fit = () => sc.cameras.main.setZoom(RES).centerOn(W / 2, H / 2);
    sc.sys.events.on(Phaser.Scenes.Events.CREATE, fit);
    if (sc.sys.settings.status >= Phaser.Scenes.CREATING) fit();
  }
});

// handy in the browser console while developing
(window as unknown as { game: Phaser.Game }).game = game;
// development only: run an action from the console, e.g. __act('debug.grant', { equip: [...] }) (the server still needs DEV_CHEATS=1)
if (import.meta.env.DEV) (window as unknown as { __act: typeof act }).__act = act;

// the web build keeps the art, voice and built scripts on the device (public/sw.js), so a second visit opens almost at
// once; not in development (Vite serves files that change all the time) nor inside the Android app (files are local)
const native = !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();
if (import.meta.env.PROD && !native && 'serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(e => console.warn('sw', e)); });
}
