import Phaser from 'phaser';
import { SpinePlugin } from '@esotericsoftware/spine-phaser-v4';
import '@fontsource/baloo-2/600.css';
import '@fontsource/baloo-2/800.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import { W, H, C } from './ui/kit';
import { Boot } from './scenes/Boot';
import { CreateHeroScene } from './scenes/CreateHero';
import { PlacementScene } from './scenes/Placement';
import { TrialScene } from './scenes/Trial';
import { StoryScene } from './scenes/Story';
import { ExploreScene } from './scenes/Explore';
import { HubScene } from './scenes/Hub';
import { BattleScene } from './scenes/Battle';
import { BattleEndScene } from './scenes/BattleEnd';
import { NpcScene } from './scenes/Npc';
import { HeroScene, SkillsScene, BagScene, PetsScene } from './scenes/Hero';
import { ForgeScene } from './scenes/Forge';
import { QuestsScene, LearnScene, WorldScene, PaywallScene } from './scenes/Menu';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W,
  height: H,
  backgroundColor: C.skyBot,
  dom: { createContainer: true }, // the hero-name <input>
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  input: { activePointers: 2 },
  plugins: { scene: [{ key: 'spine.SpinePlugin', plugin: SpinePlugin, mapping: 'spine' }] },
  scene: [Boot, CreateHeroScene, PlacementScene, StoryScene, ExploreScene, HubScene, BattleScene, BattleEndScene, NpcScene, HeroScene, SkillsScene, BagScene, PetsScene, ForgeScene, QuestsScene, LearnScene, TrialScene, WorldScene, PaywallScene],
});

// handy in the browser console while developing
(window as unknown as { game: Phaser.Game }).game = game;
