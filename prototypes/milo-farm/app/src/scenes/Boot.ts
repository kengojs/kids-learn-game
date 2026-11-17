/* Loads content, fonts, art, icons, sprites and voice clips, then starts the memory scheduler and the map. */
import Phaser from 'phaser';
import { W, H, C, ART_FILES, IMG_FILES, text, Bar } from '../ui/kit';
import { makeFxTextures } from '../ui/fx';
import type { Unit } from '../core/types';
import { setUnit } from '../core/rules';
import { initMemory } from '../core/memory';
import { initAudio, warmAudio } from '../core/audio';
import { progress } from '../core/save';

const UNIT_ID = 'unit1-farm';

export class Boot extends Phaser.Scene {
  constructor() { super('Boot'); }
  preload() {
    this.cameras.main.setBackgroundColor(C.skyBot);
    text(this, W / 2, H / 2 - 40, 'Milo 农场英语', 44, { display: true });
    const bar = new Bar(this, W / 2, H / 2 + 20, 420, 22, C.leaf);
    this.load.on('progress', (v: number) => bar.set(v, false));
    this.load.json('unit', `content/${UNIT_ID}.json`);
    this.load.json('manifest', `assets/audio/${UNIT_ID}/manifest.json`);
    ART_FILES.forEach(f => this.load.image('art:' + f, `assets/art/${f}.png`));
    IMG_FILES.forEach(f => this.load.image('img:' + f, `assets/img/${f}.png`));
    this.load.once('filecomplete-json-unit', () => {
      const u = this.cache.json.get('unit') as Unit;
      new Set(Object.values(u.moves).map(m => m.icon).filter((i): i is string => !!i).concat(['sparkles', 'striped-sun', 'heavy-lightning', 'umbrella']))
        .forEach(i => this.load.svg('icon:' + i, `assets/icons/${i}.svg`, { width: 128, height: 128 }));
      // Spine forms: folder names may be Chinese, so encode them for the URL
      Object.values(u.forms ?? {}).forEach(f => {
        const base = `assets/spine/${encodeURIComponent(f.id)}/`;
        if (/\.json$/i.test(f.skeleton)) this.load.spineJson('spine:' + f.id, base + encodeURIComponent(f.skeleton));
        else this.load.spineBinary('spine:' + f.id, base + encodeURIComponent(f.skeleton));
        this.load.spineAtlas('spine:' + f.id + ':atlas', base + encodeURIComponent(f.atlas));
      });
      u.pets.filter(p => p.sprite).forEach(p => this.load.spritesheet('pet:' + p.word, `assets/sprites/${p.sprite}`, { frameWidth: p.frameW!, frameHeight: p.frameH! }));
    });
  }
  async create() {
    const u = this.cache.json.get('unit') as Unit;
    u.forms ??= {};
    setUnit(u);
    u.pets.filter(p => p.sprite && this.textures.exists('pet:' + p.word)).forEach(p => {
      this.anims.create({ key: `pet:${p.word}:idle`, frames: this.anims.generateFrameNumbers('pet:' + p.word, { start: 0, end: (p.idleFrames ?? 1) - 1 }), frameRate: 8, repeat: -1 });
    });
    makeFxTextures(this);
    initAudio(this.game, this.cache.json.get('manifest') ?? {}, `assets/audio/${UNIT_ID}/`);
    this.sound.mute = progress.muted;
    await Promise.all([initMemory(u), document.fonts.load('800 20px "Baloo 2"'), document.fonts.load('700 20px Nunito')]).catch(() => undefined);
    document.getElementById('boot')?.remove();
    this.scene.start('Map');
    setTimeout(() => void warmAudio(), 500);
  }
}
