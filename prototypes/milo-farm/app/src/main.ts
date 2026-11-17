import Phaser from 'phaser';
import { SpinePlugin } from '@esotericsoftware/spine-phaser-v4';
import '@fontsource/baloo-2/600.css';
import '@fontsource/baloo-2/800.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import { W, H, C } from './ui/kit';
import { Boot } from './scenes/Boot';
import { MapScene } from './scenes/Map';
import { LevelScene } from './scenes/Level';
import { ResultScene } from './scenes/Result';
import { FarmScene, PetScene, ReviewResultScene } from './scenes/Farm';
import { TeamScene, BattleScene, BattleEndScene } from './scenes/Battle';
import { CreditsScene } from './scenes/Credits';
import { ShopScene } from './scenes/Shop';
import { FusionScene } from './scenes/Fusion';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W,
  height: H,
  backgroundColor: C.skyBot,
  dom: { createContainer: true }, // Rive and Lottie layers sit in DOM elements over the canvas
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  input: { activePointers: 2 },
  plugins: { scene: [{ key: 'spine.SpinePlugin', plugin: SpinePlugin, mapping: 'spine' }] },
  scene: [Boot, MapScene, LevelScene, ResultScene, FarmScene, PetScene, ReviewResultScene, TeamScene, BattleScene, BattleEndScene, ShopScene, FusionScene, CreditsScene],
});

// handy in the browser console while developing
(window as unknown as { game: Phaser.Game }).game = game;
